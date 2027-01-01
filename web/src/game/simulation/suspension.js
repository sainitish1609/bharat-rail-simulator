// Vehicle suspension: how a coach or locomotive BODY moves on its springs above
// the bogies. Pure JS (no Three.js), stepped once per drawn frame per vehicle.
//
// Three damped springs per body:
//   heave (m)     up and down, shaken by the vertical unevenness of the rails
//   roll  (rad)   rocking side to side; leans outwards on a curve
//   pitch (rad)   nodding; nose down when braking, nose up when pulling
//   sway  (m)     sideways shuffle of the body on the secondary springs
// The unevenness is a function of the PLACE on the line (`trackBump`), so every
// coach dips at the same rail joint as the one before it, one after another,
// and a run is repeatable. Frequencies are typical for passenger bogies
// (~1.2 Hz heave, ~0.7 Hz roll). Amplitudes: a few millimetres, as in a well kept coach
// (owner, 2026-12-31: the larger, visible movement felt too shaky); game assumptions.
const TAU = Math.PI * 2;

export const SUSPENSION = {
  coach: { fz: 1.15, dz: 0.28, fr: 0.75, dr: 0.28, fp: 1.0, dp: 0.3, fy: 0.95, dy: 0.3, gain: 0.34 },
  locomotive: { fz: 1.7, dz: 0.34, fr: 1.0, dr: 0.32, fp: 1.35, dp: 0.34, fy: 1.2, dy: 0.34, gain: 0.24 },
  wagon: { fz: 2.4, dz: 0.12, fr: 1.2, dr: 0.12, fp: 1.9, dp: 0.16, fy: 1.5, dy: 0.16, gain: 0.6 },
};
export const LIMITS = { z: 0.014, roll: 0.018, pitch: 0.004, y: 0.018 };

const clamp = (v, m) => (v > m ? m : v < -m ? -m : v);

/** Vertical unevenness (m) of the rails at place s; `rail` −1 right, +1 left (they differ: that rocks the body). */
export function trackBump(s, rail = 0) {
  const joint = Math.abs(Math.sin((Math.PI * s) / 13)); // dips at the 13 m rail joints
  return (
    0.0028 * (joint ** 0.5 - 0.76) +
    0.0032 * Math.sin((TAU * s) / 27.3 + rail * 0.9) +
    0.0024 * Math.sin((TAU * s) / 11.7 + 1.3 + rail * 1.4) +
    0.0036 * Math.sin((TAU * s) / 63 + 0.4 - rail * 0.7)
  );
}
/** Sideways unevenness (m) of the track at place s. */
export function trackAlign(s) {
  return 0.0035 * Math.sin((TAU * s) / 33.1 + 2.1) + 0.0022 * Math.sin((TAU * s) / 17.9 + 0.6);
}

export function createSuspension(kind = 'coach') {
  return { kind, z: 0, vz: 0, roll: 0, vr: 0, pitch: 0, vp: 0, y: 0, vy: 0, awake: false };
}

/** One spring: semi-implicit Euler, stable for the small steps used below. */
function spring(st, x, v, target, f, d, h) {
  const w = TAU * f;
  st[v] += (w * w * (target - st[x]) - 2 * d * w * st[v]) * h;
  st[x] += st[v] * h;
}

/**
 * Advance by dt seconds.
 * env: { s (body centre), base (bogie spacing), speed (m/s, ≥ 0), accel (m/s², + = faster towards the front),
 *        curvature (1/m, + = left turn) }
 */
export function stepSuspension(st, env, dt) {
  if (!(dt > 0)) return st;
  const c = SUSPENSION[st.kind] ?? SUSPENSION.coach;
  const { s, base = 14.9, speed = 0, accel = 0, curvature = 0 } = env;
  const time = Math.min(dt, 0.1);
  const n = Math.max(1, Math.ceil(time / (1 / 120)));
  const h = time / n;
  const go = Math.min(1, speed / 3) * c.gain; // standing still: no shaking, the springs settle
  const amp = go * (1 + speed / 60);
  const lat = speed * speed * curvature; // + = the track turns left, the body leans right
  const rollEq = clamp(lat * 0.014, 0.012);
  const yEq = clamp(-lat * 0.008, 0.01);
  const pitchEq = clamp(accel * 0.0025, 0.003);
  for (let i = 0; i < n; i++) {
    const at = s - speed * h * (n - 1 - i);
    const f = at + base / 2;
    const r = at - base / 2;
    const zf = trackBump(f);
    const zr = trackBump(r);
    const cross = (trackBump(at, 1) - trackBump(at, -1)) / 1.676; // left rail higher = body rolls right
    spring(st, 'z', 'vz', ((zf + zr) / 2) * amp, c.fz, c.dz, h);
    spring(st, 'roll', 'vr', rollEq + cross * amp * 0.9, c.fr, c.dr, h);
    spring(st, 'pitch', 'vp', pitchEq + ((zf - zr) / base) * amp, c.fp, c.dp, h);
    spring(st, 'y', 'vy', yEq + trackAlign(at) * amp, c.fy, c.dy, h);
  }
  st.z = clamp(st.z, LIMITS.z);
  st.roll = clamp(st.roll, LIMITS.roll);
  st.pitch = clamp(st.pitch, LIMITS.pitch);
  st.y = clamp(st.y, LIMITS.y);
  const energy = Math.abs(st.z) + Math.abs(st.vz) + Math.abs(st.y) + Math.abs(st.vy) + (Math.abs(st.roll) + Math.abs(st.vr) + Math.abs(st.pitch) + Math.abs(st.vp)) * 2;
  st.awake = speed > 0.01 || energy > 4e-4;
  if (!st.awake) st.z = st.vz = st.roll = st.vr = st.pitch = st.vp = st.y = st.vy = 0;
  return st;
}
