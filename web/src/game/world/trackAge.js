// No two hundred metres of a real line look alike: here the gang has just dropped fresh stone, there oil has dripped for years,
// weeds stand in the six-foot, sleepers were renewed, the rail dips at a soft spot (pure: no Three.js / React; +test).
// Everything follows the distance along the line, so it is the same on every run. Used by TrackRoute, GrassField and TrackSide.

const hash = (n, seed) => {
  let h = Math.imul(n ^ (seed * 7919), 0x5bd1e995);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};
/** Slow change along the line, 0..1: a new value every `len` metres, blended in between. */
export function drift(s, len, seed) {
  const i = Math.floor(s / len), f = s / len - i;
  const t = f * f * (3 - 2 * f);
  return hash(i, seed) * (1 - t) + hash(i + 1, seed) * t;
}
const ramp = (a, b, v) => Math.min(1, Math.max(0, (v - a) / (b - a)));

/** State of one track (`id` = a number per track) at `s`; all 0..1. Lengths and shares are game assumptions after photos. */
export function trackAge(s, id = 0, out = {}) {
  out.fresh = ramp(0.66, 0.76, drift(s, 170, 3 + id)); // new pale stone
  out.oil = ramp(0.55, 0.85, drift(s, 38, 11 + id)) * (1 - out.fresh); // dark stretches between the rails
  out.mud = ramp(0.68, 0.84, drift(s, 23, 19 + id)) * (1 - out.fresh); // slurry pumped up at soft spots
  out.weeds = ramp(0.45, 0.85, drift(s, 74, 27 + id)) * (1 - out.fresh);
  out.low = drift(s, 9, 35 + id); // how full the bank is with stone
  return out;
}

/** How far the track has strayed from the drawn line at `s`: down/up and sideways, metres (the same for every part of it). */
export function trackStray(s, out = {}) {
  out.y = (drift(s, 11, 51) - 0.5) * 0.02 + (drift(s, 31, 52) - 0.5) * 0.022;
  out.lat = (drift(s, 19, 53) - 0.5) * 0.022 + (drift(s, 47, 54) - 0.5) * 0.026;
  return out;
}

/** Sleeper `n` of track `id` at `s`: brightness and warmth, turned (rad), shifted along (m). Renewed in batches; a few odd ones. */
export function sleeperLook(n, s, id = 0, out = {}) {
  const batch = hash(Math.floor(s / 130 + hash(Math.floor(s / 900), 61 + id)), 62 + id);
  const own = hash(n, 63 + id);
  const odd = own > 0.965;
  out.tone = (batch > 0.72 ? 1.16 : batch < 0.3 ? 0.66 : 0.88) * (0.88 + 0.24 * hash(n, 64 + id)) * (odd ? 1.3 : 1);
  out.warm = batch < 0.3 ? 0.13 : 0.05 + 0.05 * own;
  out.yaw = (hash(n, 65 + id) - 0.5) * (odd ? 0.05 : 0.018);
  out.along = (hash(n, 66 + id) - 0.5) * 0.05;
  return out;
}
export const unit = hash;
