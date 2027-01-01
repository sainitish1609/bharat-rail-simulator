// Wheel on rail: the weight each axle carries, how hard and on how small a spot it presses, and how steadily the body rides.
// Pure (+test). Sources (looked up 2026-12-31): WAP-7 axle load 20.5 t and wheel 1,092 mm (Wikipedia, RDSO); LHB wheel 915 mm,
// bogie wheelbase 2,560 mm (RDSO brake disc FRS); contact patch about 260 mm² and about 620 MPa on average under a 16 t wheel
// (Railway Age); ride index wanted ≤ 2.75, allowed ≤ 3.25, accelerations < 0.3 g (coach testing notes, aitd.net.in).
const G = 9.81;
const STEEL = 1.13e11; // E / (2(1 − ν²)) of steel on steel, Pa
const RAIL_HEAD = 0.3; // crown radius of the rail head, m

/**
 * Contact of one wheel (Hertz): load kN, wheel radius m → area mm², mean and peak pressure MPa.
 * The two different radii are taken as one round contact of their geometric mean, close enough here.
 */
export function wheelContact(load_kN, radius) {
  const R = Math.sqrt(radius * RAIL_HEAD);
  const a = Math.cbrt((3 * load_kN * 1000 * R) / (4 * STEEL));
  const area = Math.PI * a * a;
  return { area: area * 1e6, mean: (load_kN * 1000) / area / 1e6, peak: (1.5 * load_kN * 1000) / area / 1e6 };
}

/**
 * Load on each axle (kN, front to back) of a vehicle of `massT` that gains `accel` m/s² (+ = faster): braking presses the
 * front axles down and eases the back ones, pulling does the opposite. xs: axle places from the middle (+ = front), m;
 * h: height of the centre of gravity above the rails, m.
 */
export function axleLoads(massT, xs, accel = 0, h = 1.75) {
  const inertia = xs.reduce((s, x) => s + x * x, 0);
  return xs.map((x) => (massT * G) / xs.length - (massT * accel * h * x) / inertia);
}

/** How far a bogie frame nods on its axle springs (rad, + = nose up) at this acceleration: brakes hold the wheels, the frame dips. */
export const bogieNod = (accel) => Math.max(-0.009, Math.min(0.009, accel * 0.0075));

/** Sperling's ride index of a vertical acceleration record (m/s², `rate` samples a second): 2 good, 2.75 wanted, 3.25 the limit. */
export function rideIndex(a, rate) {
  const n = a.length;
  const mean = a.reduce((s, x) => s + x, 0) / n;
  let sum = 0;
  for (let k = 1; k < n / 2; k++) {
    const f = (k * rate) / n;
    if (f < 0.4) continue;
    if (f > 25) break;
    let re = 0, im = 0;
    for (let i = 0; i < n; i++) {
      re += (a[i] - mean) * Math.cos((2 * Math.PI * k * i) / n);
      im += (a[i] - mean) * Math.sin((2 * Math.PI * k * i) / n);
    }
    const amp = (2 / n) * Math.hypot(re, im) * 100; // cm/s²
    const felt = f < 5.9 ? 0.325 * f * f : f < 20 ? 400 / (f * f) : 1;
    sum += ((amp ** 3) / f) * felt;
  }
  return 0.896 * sum ** 0.1;
}
