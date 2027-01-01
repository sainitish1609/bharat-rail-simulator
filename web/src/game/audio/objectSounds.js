// The sound of single things, made in code (pure: samples in, samples out; +test): footsteps, broom, tea stall, fans, taps,
// engines of the road, waterfalls. Original sounds after how each thing makes its noise; levels and pitches are game
// assumptions. Loops start and end at the same place (their last stretch is faded into the start).
const TAU = Math.PI * 2;

function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Two-pole band filter, one sample at a time. */
function band(rate, freq, q) {
  const w = (TAU * Math.min(freq, rate * 0.45)) / rate;
  const al = Math.sin(w) / (2 * q);
  const a0 = 1 + al;
  const [b0, a1, a2] = [al / a0, (-2 * Math.cos(w)) / a0, (1 - al) / a0];
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  return (x) => {
    const y = b0 * (x - x2) - a1 * y1 - a2 * y2;
    [x2, x1, y2, y1] = [x1, x, y1, y];
    return y;
  };
}
const low = (rate, freq) => {
  const k = 1 - Math.exp((-TAU * freq) / rate);
  let y = 0;
  return (x) => (y += k * (x - y));
};

/** seconds, loop?, peak, and make(rate, random) → the sample at time t */
const SOUNDS = {
  // heel, then the sole, on a stone floor
  step: [0.22, false, 0.9, (r, n) => {
    const [heel, sole, grit] = [band(r, 1500, 1.1), band(r, 2600, 0.8), band(r, 5200, 0.7)];
    return (t) => {
      const u = t - 0.055;
      return Math.sin(TAU * 105 * t) * Math.exp(-t * 60) * 0.5 + heel(n() - 0.5) * Math.exp(-t * 95) * 5 + (u > 0 ? sole(n() - 0.5) * Math.exp(-u * 55) * 1.9 + grit(n() - 0.5) * Math.exp(-u * 26) * 0.5 : 0);
    };
  }],
  // a stroke of a stiff grass broom: many blades dragged over the floor
  broom: [0.55, false, 0.8, (r, n) => {
    const [a, b] = [band(r, 2900, 0.7), band(r, 6200, 0.9)];
    return (t) => Math.sin(Math.PI * Math.min(1, t / 0.5)) ** 1.5 * (a(n() - 0.5) * (1.2 + 1.5 * (n() < 0.02)) + b(n() - 0.5) * 0.8);
  }],
  // glasses touching in the wire rack
  clink: [0.5, false, 0.8, (r, n) => {
    const hits = [0, 0.07 + n() * 0.03, 0.19 + n() * 0.05].map((at) => [at, 0.9 + n() * 0.25, 0.5 + n() * 0.5]);
    return (t) => hits.reduce((s, [at, p, l]) => (t < at ? s : s + l * [[2350, 22, 1], [5480, 38, 0.6], [8900, 60, 0.35]].reduce((q, [f, d, g]) => q + g * Math.sin(TAU * f * p * (t - at)) * Math.exp(-(t - at) * d), 0)), 0);
  }],
  // the policeman's bamboo stick on the floor
  tap: [0.2, false, 0.9, (r, n) => {
    const k = band(r, 1900, 1.5);
    return (t) => Math.sin(TAU * 410 * t) * Math.exp(-t * 48) + 0.6 * Math.sin(TAU * 1040 * t) * Math.exp(-t * 75) + k(n() - 0.5) * Math.exp(-t * 220) * 4;
  }],
  // a drop into the steel basin
  drip: [0.3, false, 0.7, () => (t) => Math.sin(TAU * (820 * t + 2100 * t * t)) * Math.exp(-t * 26) + 0.35 * Math.sin(TAU * 1730 * t) * Math.exp(-t * 15)],
  // a coach door thrown open
  door: [0.5, false, 0.95, (r, n) => {
    const k = band(r, 700, 0.9);
    return (t) => Math.sin(TAU * 74 * t) * Math.exp(-t * 15) + k(n() - 0.5) * Math.exp(-t * 30) * 5 + 0.3 * Math.sin(TAU * 388 * t) * Math.exp(-t * 17) + (t > 0.13 ? 0.35 * Math.sin(TAU * 910 * (t - 0.13)) * Math.exp(-(t - 0.13) * 40) : 0);
  }],
  // tea stall: gas flame, and milk and water on the boil
  stall: [2.6, true, 0.5, (r, n) => {
    const [flame, steam] = [low(r, 900), band(r, 4300, 0.6)];
    const pops = Array.from({ length: 64 }, () => [n() * 2.5, 180 + n() * 420, 0.3 + n() * 0.7]);
    return (t) => flame(n() - 0.5) * 1.1 + steam(n() - 0.5) * 0.22 + pops.reduce((s, [at, f, l]) => (t < at || t > at + 0.05 ? s : s + 0.5 * l * Math.sin(TAU * (f * (t - at) + f * 9 * (t - at) ** 2)) * Math.exp(-(t - at) * 75)), 0);
  }],
  // ceiling fan: three blades at five turns a second, and the motor's hum
  fan: [2, true, 0.5, (r, n) => {
    const a = low(r, 420);
    return (t) => a(n() - 0.5) * (1.6 + 0.9 * Math.sin(TAU * 15 * t) + 0.3 * Math.sin(TAU * 5 * t)) + 0.05 * Math.sin(TAU * 100 * t) + 0.018 * Math.sin(TAU * 200 * t) + 0.05 * Math.max(0, Math.sin(TAU * 5 * t)) ** 24;
  }],
  // compressor of the water cooler
  cooler: [2, true, 0.5, (r, n) => {
    const a = low(r, 300);
    return (t) => 0.3 * Math.sin(TAU * 50 * t) + 0.34 * Math.sin(TAU * 100 * t) * (1 + 0.15 * Math.sin(TAU * 2 * t)) + 0.12 * Math.sin(TAU * 200 * t) + 0.06 * Math.sin(TAU * 350 * t) + a(n() - 0.5) * 0.6;
  }],
  petrol: [2, true, 0.6, (r, n) => engine(r, n, 27, 0.25, 900)],
  diesel: [2, true, 0.7, (r, n) => engine(r, n, 30, 0.8, 1500)],
  // three-wheeler: one cylinder, each stroke heard
  auto: [2, true, 0.7, (r, n) => engine(r, n, 12, 0.55, 1900, 26)],
  // tyres on tar
  tyres: [2, true, 0.5, (r, n) => {
    const [a, b] = [band(r, 850, 0.5), low(r, 260)];
    return () => a(n() - 0.5) + b(n() - 0.5) * 0.9;
  }],
  // freewheel and chain of a cycle
  cycle: [2, true, 0.35, (r, n) => {
    const k = band(r, 4100, 2.4);
    return (t) => k((t * 14) % 1 < 0.02 ? n() - 0.5 : (n() - 0.5) * 0.03) * 4 + 0.05 * Math.sin(TAU * 230 * t) * Math.max(0, Math.sin(TAU * 1 * t)) ** 6;
  }],
  // bullock cart: slow hooves and a wooden axle
  cart: [2, true, 0.6, (r, n) => {
    const k = band(r, 620, 1.6);
    return (t) => k(n() - 0.5) * 6 * [0, 0.55, 1.02, 1.5].reduce((s, at) => s + (t > at ? Math.exp(-(t - at) * 42) : 0), 0) + 0.1 * Math.sin(TAU * (310 + 40 * Math.sin(TAU * 0.5 * t)) * t) * Math.max(0, Math.sin(TAU * 0.5 * t)) ** 8;
  }],
  // falling water: everything from deep to bright
  water: [3, true, 0.6, (r, n) => {
    const [a, b, c] = [low(r, 180), band(r, 700, 0.4), band(r, 3600, 0.5)];
    return () => a(n() - 0.5) * 2.2 + b(n() - 0.5) * 0.9 + c(n() - 0.5) * 0.45;
  }],
};
/** An engine loop: `fire` strokes a second, each a short thump with its own strength; knock = the hard diesel rattle. */
function engine(rate, n, fire, knock, bright, decay = 0) {
  const k = band(rate, bright, 1.2);
  const body = low(rate, 480);
  const count = Math.round(fire * 2);
  const power = Array.from({ length: count }, (_, i) => 0.8 + 0.25 * n() + (i % 4 === 0 ? 0.12 : 0));
  return (t) => {
    const p = (t * fire) % 1;
    const g = power[Math.floor(t * fire) % count];
    const e = p / fire;
    return body(g * Math.exp(-e * (decay || fire * 2.4)) * Math.sin(TAU * (fire * 2.1) * e) * 1.6) + k(n() - 0.5) * g * Math.exp(-e * fire * 7) * knock * 1.7 + k(n() - 0.5) * 0.12;
  };
}

export const OBJECT_SOUNDS = Object.keys(SOUNDS);
export const isLoop = (kind) => SOUNDS[kind][1];

/** Samples of one sound at `rate` Hz. */
export function makeObjectSound(kind, rate = 44100) {
  const [seconds, loop, peak, build] = SOUNDS[kind];
  const n = Math.round(seconds * rate);
  const seam = loop ? Math.round(0.12 * rate) : 0;
  const sample = build(rate, random(OBJECT_SOUNDS.indexOf(kind) * 977 + 11));
  const raw = new Float32Array(n + seam);
  for (let i = 0; i < raw.length; i++) raw[i] = sample(i / rate);
  const out = raw.slice(0, n);
  for (let i = 0; i < seam; i++) {
    const a = ((i / seam) * Math.PI) / 2;
    out[i] = raw[i] * Math.sin(a) + raw[n + i] * Math.cos(a);
  }
  if (!loop) for (let i = 0; i < 200; i++) out[n - 1 - i] *= i / 200;
  let max = 0;
  for (const v of out) max = Math.max(max, Math.abs(v));
  for (let i = 0; i < n; i++) out[i] *= peak / max;
  return out;
}
