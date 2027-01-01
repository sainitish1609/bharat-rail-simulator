// The parts you cannot see, as physics: couplers with slack and springs, brakes that reach each vehicle in turn and heat
// up, traction motors that heat up. Pure JS, stepped with the train's fixed step.
//
// The train itself is moved by stepTrain (as one body). This module hangs every vehicle behind the locomotive on its own
// coupler and works out how each one lags or runs up: u[i] = metres vehicle i is displaced from its usual place (+ = forward).
// It gives back two factors to stepTrain: brakeScale (hot brakes grip less) and teScale (a hot motor is held back).
// In ordinary driving both stay 1. All figures marked G are game assumptions, chosen to be of the right order.

/** slack: free play each way (m); k: spring (kN/m); c: damping (kN·s/m) of one coupling between two vehicles. All G. */
export const COUPLERS = {
  lhb: { slack: 0.004, k: 14000, c: 1500, name: 'tight-lock centre buffer coupler' },
  icf: { slack: 0.008, k: 9000, c: 1200, name: 'screw coupling and side buffers' },
  boxn: { slack: 0.022, k: 16000, c: 2200, name: 'centre buffer coupler with friction draft gear' },
};
/** Brakes of one vehicle. heatKJ: kJ to warm them 1 °C (G: discs ~0.9 t, wheel treads ~1.6 t of steel × 0.5 kJ/kg·°C). */
export const BRAKES = {
  lhb: { heatKJ: 440, cool: 0.35, fadeFrom: 380, kind: 'disc' },
  icf: { heatKJ: 800, cool: 0.3, fadeFrom: 320, kind: 'tread' },
  boxn: { heatKJ: 800, cool: 0.3, fadeFrom: 320, kind: 'tread' },
};
export const PIPE_MPS = 250; // speed at which a brake application runs back along the pipe, m/s (G)
export const MOTOR = { ambient: 35, rise: 125, tau: 900, limit: 150, full: 180 }; // °C at full effort for ever; s; °C (G)
const AMBIENT = 30;
const FADE_MAX = 0.35;
const HIST = 256; // brake-cylinder history, one value a step
const G = 9.81;

export function createRunningParts({ type = 'lhb', count, vehicleT, spacing }) {
  const n = Math.max(0, count);
  return {
    type,
    n,
    vehicleT,
    spacing,
    u: new Float32Array(n + 1), // 0 = the locomotive, always 0
    v: new Float32Array(n + 1),
    force: new Float32Array(n + 1), // coupler in front of vehicle i, kN: + pulled (draft), − pushed (buff)
    bc: new Float32Array(n + 1),
    brakeC: new Float32Array(n + 1).fill(AMBIENT),
    hist: new Float32Array(HIST),
    at: 0,
    lastV: null,
    motorC: MOTOR.ambient,
    jolt: 0, // 0…1, how hard the slack just ran in or out (fades in about 0.3 s)
    draft: 0, // largest pull and push in the rake now, kN
    buff: 0,
    brakeScale: 1,
    teScale: 1,
  };
}

/** Force in a coupling stretched by x metres and opening at w m/s, kN. */
export function couplerForce(c, x, w) {
  if (x > c.slack) return Math.max(0, c.k * (x - c.slack) + c.c * w);
  if (x < -c.slack) return Math.min(0, c.k * (x + c.slack) + c.c * w);
  return 0;
}

/** How much of its grip a brake keeps at this temperature. */
export const brakeGrip = (b, temp) => 1 - FADE_MAX * Math.min(1, Math.max(0, (temp - b.fadeFrom) / 250));

/** After stepTrain. cfg: the train's config (bcEmergencyMax, decelAtEmergency, startingTE_kN, coachRes). */
export function stepRunningParts(p, train, dt, cfg) {
  const speed = train.speedMps;
  const sign = train.direction === -1 ? -1 : 1;
  const accel = p.lastV === null || dt <= 0 ? 0 : ((speed - p.lastV) / dt) * sign;
  p.lastV = speed;
  if (p.at === 0 && p.hist[0] === 0) p.hist.fill(train.bc);
  p.at = (p.at + 1) % HIST;
  p.hist[p.at] = train.bc;

  const moving = speed > 0.02;
  const kmh = speed * 3.6;
  const r = cfg.coachRes;
  const resist = r ? (r[0] + r[1] * kmh + r[2] * kmh * kmh) * 0.00981 * p.vehicleT : 0;
  const B = BRAKES[p.type] ?? BRAKES.lhb;
  let grip = 0;
  for (let i = 1; i <= p.n; i++) {
    const back = Math.min(HIST - 1, Math.round((i * p.spacing) / PIPE_MPS / Math.max(dt, 1e-3)));
    p.bc[i] = p.hist[(p.at - back + HIST) % HIST];
    const g = brakeGrip(B, p.brakeC[i]);
    grip += g;
    const brake = (p.bc[i] / cfg.bcEmergencyMax) * cfg.decelAtEmergency * p.vehicleT * g;
    p.brakeC[i] += ((brake * speed - B.cool * (1 + speed / 8) * (p.brakeC[i] - AMBIENT)) / B.heatKJ) * dt;
  }
  p.brakeScale = p.n ? grip / p.n : 1;

  // --- couplers: each vehicle against its neighbours, in the locomotive's own (accelerating) frame
  const C = COUPLERS[p.type] ?? COUPLERS.lhb;
  const sub = 4;
  const h = dt / sub;
  let hit = 0;
  for (let q = 0; q < sub; q++) {
    for (let i = 1; i <= p.n; i++) {
      const f = couplerForce(C, p.u[i - 1] - p.u[i], p.v[i - 1] - p.v[i]);
      hit = Math.max(hit, Math.abs(f - p.force[i]) / (p.vehicleT * G));
      p.force[i] = f;
    }
    for (let i = 1; i <= p.n; i++) {
      let out = p.force[i] - (i < p.n ? p.force[i + 1] : 0);
      if (moving) {
        const g = brakeGrip(B, p.brakeC[i]);
        out -= sign * (resist + (p.bc[i] / cfg.bcEmergencyMax) * cfg.decelAtEmergency * p.vehicleT * g);
        out -= p.vehicleT * G * (train.grade ?? 0) + p.vehicleT * accel;
        out -= p.vehicleT * 0.5 * p.v[i]; // rubbing of the draft gear and centre pivots (G)
      } else out -= p.vehicleT * 2.5 * p.v[i]; // standing: the springs settle
      p.v[i] += (out / p.vehicleT) * h;
      p.u[i] += p.v[i] * h;
    }
  }
  p.draft = 0;
  p.buff = 0;
  for (let i = 1; i <= p.n; i++) {
    p.draft = Math.max(p.draft, p.force[i]);
    p.buff = Math.max(p.buff, -p.force[i]);
  }
  p.jolt = Math.max(p.jolt * Math.exp(-dt / 0.3), Math.min(1, hit * 2));

  // --- traction motors: heat goes with the square of the effort; above the limit the loco holds them back
  const load = Math.min(1, Math.abs(train.teActual) / cfg.startingTE_kN);
  p.motorC += ((MOTOR.ambient + MOTOR.rise * 2 * load * load - p.motorC) * dt) / MOTOR.tau;
  p.teScale = 1 - 0.5 * Math.min(1, Math.max(0, (p.motorC - MOTOR.limit) / (MOTOR.full - MOTOR.limit)));
  return p;
}
