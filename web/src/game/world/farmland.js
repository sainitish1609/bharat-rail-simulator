// The patchwork of small fields that covers the Indian plain (pure: no Three.js / React; +test). One pattern in world metres,
// written twice: here for everything that stands on the fields (crops, trees and bushes on the banks) and as GLSL for the ground
// itself, so a tree line always follows the edge of a painted field. After photos of Telangana: paddy in every shade of green,
// straw, red ploughed earth, cotton; low earth banks between them; a part always lies fallow.
export const CROP = { FALLOW: 0, PADDY: 1, YOUNG: 2, STRAW: 3, PLOUGHED: 4, COTTON: 5 };

/** Share of the land that is farmed, and how much of that is watered (paddy) rather than dry crops, per biome. */
export const FARMING = {
  plains: [0.84, 0.5], delhi: [0.6, 0.45], ravines: [0.3, 0.2], scrub: [0.5, 0.25], forest: [0.42, 0.5], blacksoil: [0.86, 0.12],
  plateau: [0.76, 0.5], delta: [0.95, 0.85], odisha: [0.84, 0.75], bengal: [0.9, 0.85], coastal: [0.55, 0.6], konkan: [0.35, 0.9], ghats: [0.1, 0.8],
};
export const farmingOf = (biome) => FARMING[biome] ?? FARMING.plains;

const ROW = 46; // m, mean depth of a field
const LEN = 74; // m, mean length
const fract = (v) => v - Math.floor(v);

/**
 * The field at a spot: crop, distance to its nearest edge (m), how far along its rows, a number of its own 0..1.
 * Hashes are plain multiples (no sin × 43758), so the 32-bit floats of the GPU give the same answer.
 */
export function fieldAt(x, z, [share, wet], out = {}) {
  const u = 0.94 * x + 0.342 * z + 9 * Math.sin(z * 0.0113) + 5 * Math.sin(x * 0.017 + 1.3);
  const v = -0.342 * x + 0.94 * z + 8 * Math.sin(x * 0.0131) + 4 * Math.sin(z * 0.021);
  const j = Math.floor(v / ROW);
  const fv = v / ROW - j;
  const len = LEN * (0.62 + 0.76 * fract(j * 0.7548777 + 0.31));
  const uu = u / len + fract(j * 0.6180339);
  const i = Math.floor(uu);
  const fu = uu - i;
  const id = fract(i * 0.5698403 + j * 0.7548777 + 0.17);
  const id2 = fract(i * 0.3819660 + j * 0.2360680 + 0.53);
  out.edge = Math.min(Math.min(fu, 1 - fu) * len, Math.min(fv, 1 - fv) * ROW);
  out.along = v;
  out.id = id;
  out.crop = id2 > share ? 0 : id < wet * 0.55 ? 1 : id < wet ? 2 : id < wet + (1 - wet) * 0.28 ? 3 : id < wet + (1 - wet) * 0.38 ? 4 : 5;
  return out;
}

/** The same in GLSL: vec4(crop, edge, along, id). */
export const FIELD_GLSL = `
vec4 fieldAt(vec2 p, vec2 farming) {
  float u = 0.94 * p.x + 0.342 * p.y + 9.0 * sin(p.y * 0.0113) + 5.0 * sin(p.x * 0.017 + 1.3);
  float v = -0.342 * p.x + 0.94 * p.y + 8.0 * sin(p.x * 0.0131) + 4.0 * sin(p.y * 0.021);
  float j = floor(v / ${ROW}.0);
  float fv = v / ${ROW}.0 - j;
  float len = ${LEN}.0 * (0.62 + 0.76 * fract(j * 0.7548777 + 0.31));
  float uu = u / len + fract(j * 0.6180339);
  float i = floor(uu);
  float fu = uu - i;
  float id = fract(i * 0.5698403 + j * 0.7548777 + 0.17);
  float id2 = fract(i * 0.3819660 + j * 0.2360680 + 0.53);
  float edge = min(min(fu, 1.0 - fu) * len, min(fv, 1.0 - fv) * ${ROW}.0);
  float w = farming.y;
  float crop = id2 > farming.x ? 0.0 : id < w * 0.55 ? 1.0 : id < w ? 2.0 : id < w + (1.0 - w) * 0.28 ? 3.0 : id < w + (1.0 - w) * 0.38 ? 4.0 : 5.0;
  return vec4(crop, edge, v, id);
}`;

/** Fields begin this far from the nearest main line (railway land comes first). */
export const FARM_FROM = 19;
