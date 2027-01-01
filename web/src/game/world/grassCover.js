// How grassy a spot is, 0..1 (pure: no Three.js / React; +test). The ground material paints the same pattern
// (COVER_GLSL), so the grass blades stand on green ground and the bare earth between them stays bare.
export function grassCover(x, z) {
  const a = Math.sin(x * 0.071 + Math.sin(z * 0.053) * 1.7) * Math.sin(z * 0.063 + Math.sin(x * 0.041) * 2.1);
  const b = Math.sin(x * 0.23 + z * 0.11) * Math.sin(z * 0.19 - x * 0.07);
  return Math.min(1, Math.max(0, 0.66 + 0.42 * a + 0.16 * b));
}
export const COVER_GLSL = `
float grassCover(vec2 p) {
  float a = sin(p.x * 0.071 + sin(p.y * 0.053) * 1.7) * sin(p.y * 0.063 + sin(p.x * 0.041) * 2.1);
  float b = sin(p.x * 0.23 + p.y * 0.11) * sin(p.y * 0.19 - p.x * 0.07);
  return clamp(0.66 + 0.42 * a + 0.16 * b, 0.0, 1.0);
}`;

/** The square cells (size m, route coordinates s/lat) within `along` × `across` metres of a spot. */
export function grassCells(s, lat, { cell, along, across }) {
  const out = [];
  for (let i = Math.floor((s - along) / cell); i <= Math.floor((s + along) / cell); i++) {
    for (let j = Math.floor((lat - across) / cell); j <= Math.floor((lat + across) / cell); j++) out.push(i * 4096 + j);
  }
  return out;
}
/** Cell key → [i, j]. */
export const cellOf = (key) => {
  const i = Math.round(key / 4096);
  return [i, key - i * 4096];
};
