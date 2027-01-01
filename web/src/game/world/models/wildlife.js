// The animals' bodies: skinned meshes sculpted by scripts/animals (original work), a hide drawn in the shader in the body's own
// rest position (wrinkles and freckles, stripes, spots, coat), and the way each walks: every hoof or pad stands still on the
// ground while the body goes over it. Near mesh 28–37 k triangles, far mesh 4–6 k; one draw call an animal (+ its shadow).
import * as THREE from 'three';
import { assetUrl } from '../../assetUrl.js';
import { trackLoad } from '../../state/loadSettle.js';
import { whenLoadAllowed } from '../../state/loadGate.js';

const cache = new Map();
/** One species: { head, near, far, extra } geometries (shared), downloaded on first use. */
export function loadAnimal(kind) {
  if (!cache.has(kind)) cache.set(kind, trackLoad(whenLoadAllowed().then(() => fetch(assetUrl(`models/animals/${kind}.bin`))).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${kind}.bin ${r.status}`)))).then(read)).catch((err) => { console.warn('an animal failed to load:', err); return null; }));
  return cache.get(kind);
}
function read(buf) {
  const n = new DataView(buf).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  const base = 4 + n;
  const out = { head, names: Object.keys(head.bones) };
  for (const [key, m] of Object.entries(head.meshes)) {
    const g = new THREE.BufferGeometry();
    const raw = new Int16Array(buf, base + m.pos, m.n * 3);
    g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(raw, (v) => v * head.scale), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, base + m.nor, m.n * 4), 4, true));
    g.setAttribute('aHide', new THREE.BufferAttribute(new Uint8Array(buf, base + m.col, m.n * 4), 4, false));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(buf, base + m.bi, m.n * 4), 4, false));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(buf, base + m.bw, m.n * 4), 4, true));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(buf, base + m.tri, m.t), 1));
    g.computeBoundingSphere();
    out[key] = g;
  }
  // the middle of the eyes, for a round eye drawn in the shader
  const e = [0, 0, 0], at = out.near.attributes, tone = at.aHide, pos = at.position;
  let n4 = 0;
  for (let i = 0; i < tone.count; i++) if (tone.getY(i) === 4) { n4++; e[0] += pos.getX(i); e[1] += pos.getY(i); e[2] += Math.abs(pos.getZ(i)); }
  out.eye = new THREE.Vector4(...e.map((v) => v / Math.max(1, n4)), n4 ? 1 : 0);
  return out;
}
const EYE_R = { elephant: 0.03, tiger: 0.0185, chital: 0.018, nilgai: 0.02, zebu: 0.022 };

const NOISE = /* glsl */ `
float h31(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vn(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { return vn(p) * 0.5 + vn(p * 2.03 + 7.1) * 0.27 + vn(p * 4.1 + 3.7) * 0.15 + vn(p * 8.3) * 0.08; }
`;
/** Hide of each kind: sets `c` (linear colour) and `h` (height for the relief) from rest position p, rest normal n. uv1 = this animal's own number. */
const HIDE = {
  elephant: `
  float f = fbm(p * 3.0 + uVar * 9.0);
  // creases: nets of fine cracks, rings round the trunk and legs, long folds on the flank
  float a = abs(vn(p * vec3(26.0, 58.0, 26.0)) - 0.5), b = abs(vn(p * vec3(70.0, 120.0, 70.0) + 5.0) - 0.5);
  float crease = (smoothstep(0.16, 0.0, a) * 0.5 + smoothstep(0.2, 0.0, b) * 0.45) * (0.45 + 0.9 * vn(p * 2.3 + 11.0));
  float trunk = smoothstep(1.95, 2.1, p.x) * step(abs(p.z), 0.34);
  float ring = trunk * (0.5 + 0.5 * sin(p.y * 92.0 + vn(p * 9.0) * 5.0)) + (1.0 - trunk) * smoothstep(1.2, 0.5, p.y) * smoothstep(0.45, 0.6, vn(vec3(p.x * 3.0, p.y * 24.0, p.z * 3.0)));
  c = mix(vec3(0.125, 0.11, 0.098), vec3(0.215, 0.188, 0.163), f * 1.25);
  c = mix(c, vec3(0.21, 0.135, 0.085), smoothstep(0.35, 0.75, f) * smoothstep(0.2, 0.9, n.y) * 0.75); // red dust thrown over the back
  c = mix(c, vec3(0.16, 0.115, 0.08), smoothstep(0.75, 0.0, p.y) * 0.5 * f * 1.6);                      // mud on the legs
  float pale = (tone == 3.0 ? 0.55 : 0.0) + trunk * 0.38 * smoothstep(2.1, 1.2, p.y) + smoothstep(1.5, 1.7, p.x) * 0.16;
  float freck = smoothstep(0.52, 0.66, vn(p * 30.0 + 2.0) * 0.6 + vn(p * 75.0) * 0.4 + pale * 0.22);
  c = mix(c, vec3(0.30, 0.185, 0.15), freck * min(1.0, pale) * (1.0 - uYoung));
  c *= 1.0 - 0.3 * min(1.0, crease + ring * 0.45);
  h = -(crease * 0.55 + ring * 0.6) * 0.005 + f * 0.01;
  hair = uYoung * 0.3; rough = 0.93;`,
  tiger: `
  float fine = vn(p * vec3(150.0, 420.0, 420.0)), fur = vn(p * vec3(55.0, 170.0, 170.0)) * 0.6 + fine * 0.4;
  float fray = (fur - 0.5) * 0.34 + (vn(p * vec3(40.0, 85.0, 85.0)) - 0.5) * 0.2; // hair crossing the edge of every mark
  float head = smoothstep(0.86, 0.93, p.x), legs = smoothstep(0.5, 0.36, p.y) * step(p.x, 0.8), side = sign(p.z), az = abs(p.z);
  float tail = smoothstep(-0.8, -0.87, p.x) * (1.0 - legs * step(-0.8, p.x));
  float b = fbm(p * 4.0 + uVar * 5.0);
  vec3 tawny = mix(vec3(0.36, 0.15, 0.045), vec3(0.50, 0.255, 0.1), b + (fur - 0.5) * 0.5);
  tawny = mix(tawny, vec3(0.30, 0.115, 0.035), smoothstep(0.2, 0.9, n.y) * 0.55);     // darker along the back
  tawny = mix(tawny, vec3(0.56, 0.37, 0.2), smoothstep(0.66, 0.5, p.y) * 0.6);         // paler towards the belly
  vec3 white = vec3(0.60, 0.53, 0.43) * (0.85 + 0.3 * fur);
  float under = smoothstep(0.0, -0.7, n.y + fray) * step(0.3, p.y) * (1.0 - tail);
  float inner = legs * smoothstep(0.35, -0.35, n.z * side + fray);
  float w = max(under, inner) * (1.0 - head);
  w = max(w, tail * smoothstep(0.2, -0.6, n.y + fray) * 0.7);
  // the face, in the head's own measure (the skull is built 1.12 x larger about this point)
  vec3 hp = (p - vec3(0.93, 0.9, 0.0)) / 1.12 + vec3(0.93, 0.9, 0.0), eye = (uEye.xyz - vec3(0.93, 0.9, 0.0)) / 1.12 + vec3(0.93, 0.9, 0.0);
  az = abs(hp.z);
  vec2 fe = vec2(hp.x - eye.x, hp.y - eye.y);
  float fw = smoothstep(1.07, 1.11, hp.x + fray * 0.03) * smoothstep(0.897, 0.872, hp.y + fray * 0.02);                        // the broad white muzzle
  fw = max(fw, smoothstep(0.85, 0.825, hp.y + fray * 0.03));                                                                // chin and throat
  fw = max(fw, smoothstep(0.085, 0.112, az + fray * 0.02) * smoothstep(0.935, 0.895, hp.y + fray * 0.03) * smoothstep(1.06, 1.0, hp.x)); // the ruff
  fw = max(fw, smoothstep(0.034, 0.014, length((vec3(fe, az - eye.z) - vec3(-0.012, 0.036, 0.004)) * vec3(0.8, 1.0, 0.55)) + fray * 0.008)); // over the eyes
  fw = max(fw, smoothstep(0.02, 0.008, abs(fe.y + 0.026) + fray * 0.004) * smoothstep(0.045, 0.0, abs(fe.x)) * smoothstep(0.04, 0.06, az) * 0.85); // under the eyes
  w = mix(w, fw, head);
  c = mix(tawny, white, clamp(w, 0.0, 1.0));
  // stripes: each bends and tapers to nothing its own way; some split in two
  float warp = (fbm(vec3(p.x * 3.0, p.y * 4.5, side * 4.0 + uVar * 20.0)) - 0.5);
  float stripe = 0.0;
  for (int q = 0; q < 3; q++) {
    float part = q == 0 ? (1.0 - legs) * (1.0 - tail) : q == 1 ? legs * (1.0 - tail) : tail;
    if (part < 0.01) continue;
    float u = q == 0 ? p.x * 9.5 + warp * 3.4 + (p.y - 0.7) * 1.8 * sin(p.x * 5.0 + side) : q == 1 ? p.y * 15.0 + warp * 2.5 + n.x * 0.5 : length(vec2(p.x + 0.8, p.y - 0.78)) * 12.5 + warp;
    float k = floor(u), band = abs(fract(u) - 0.5) * 2.0;
    float life = vn(vec3(k * 3.7 + side * 5.0, p.y * 6.5 + k, uVar * 9.0));
    float thick = q == 2 ? 0.34 : smoothstep(0.24, 0.62, life) * 0.52;
    if (q == 0) thick *= smoothstep(0.42, 0.62, p.y) * 0.75 + 0.25;
    if (q == 1) thick *= (0.72 * smoothstep(-0.5, 0.3, n.z * side) + 0.28) * (step(p.x, 0.1) * 0.45 + 0.55); // few on the front of the forelegs
    float one = smoothstep(thick + 0.13, thick - 0.13, band + fray) * smoothstep(0.02, 0.1, thick);
    if (q == 0) one *= 1.0 - 0.9 * smoothstep(0.1, 0.03, band + abs(fray) * 0.2) * smoothstep(0.5, 0.62, vn(vec3(k * 1.9, p.y * 5.0, side + 8.0))); // some are split
    stripe += one * part;
  }
  stripe = max(stripe, smoothstep(-1.58, -1.62, p.x + fray * 0.05));                                                    // tip of the tail
  // face lines: chevrons on the forehead, curved bars round the cheek
  float top = smoothstep(0.085, 0.055, az) * smoothstep(0.0, 0.4, n.y) * smoothstep(1.085, 1.05, hp.x) * step(0.93, hp.y);
  float chev = abs(fract(hp.x * 30.0 - az * (8.0 + 5.0 * warp) + warp * 2.0) - 0.5) * 2.0;
  float face = smoothstep(0.42, 0.14, chev + fray) * top * smoothstep(0.3, 0.5, vn(hp * vec3(40.0, 20.0, 26.0) + 3.0) + 0.14);
  float arc = length(fe * vec2(1.0, 0.8) + vec2(0.014, 0.0)), bars = abs(fract(arc * 19.0 + warp * 0.9 + 0.1) - 0.5) * 2.0;
  face = max(face, smoothstep(0.46, 0.16, bars + fray) * smoothstep(0.05, 0.068, arc) * smoothstep(0.21, 0.16, arc) * smoothstep(0.066, 0.086, az) * smoothstep(1.06, 1.02, hp.x) * smoothstep(0.3, 0.5, vn(vec3(floor(arc * 19.0), hp.y * 15.0, side)) + 0.12));
  face = max(face, smoothstep(0.009, 0.003, abs(az - 0.046 + fe.x * 0.25) + fray * 0.003) * smoothstep(0.0, 0.012, fe.x) * smoothstep(0.045, 0.03, fe.x) * smoothstep(0.012, 0.0, fe.y) * step(-0.035, fe.y) * 0.85); // the dark corner of the eye
  stripe = mix(stripe, face, head);
  c = mix(c, vec3(0.026, 0.019, 0.015) * (0.7 + 0.8 * fur), stripe * 0.94);
  // lips, the line under the nose, rows of whisker roots
  float mouth = smoothstep(0.006, 0.0015, abs(hp.y - 0.8215 + max(0.0, 1.13 - hp.x) * 0.16)) * smoothstep(1.045, 1.075, hp.x);
  mouth = max(mouth, smoothstep(0.0035, 0.001, az) * step(1.16, hp.x) * step(0.82, hp.y) * step(hp.y, 0.888));
  c = mix(c, vec3(0.03, 0.018, 0.016), mouth * 0.9 * head);
  vec2 wr = vec2(hp.x * 95.0, (hp.y - 0.84) * 105.0);
  c = mix(c, vec3(0.05, 0.03, 0.02), smoothstep(0.24, 0.1, length(fract(wr) - 0.5)) * smoothstep(0.028, 0.018, abs(hp.y - 0.855)) * smoothstep(1.085, 1.1, hp.x) * smoothstep(1.185, 1.17, hp.x) * 0.65);
  if (tone == 3.0) {
    vec3 back = mix(vec3(0.022, 0.017, 0.014), white, smoothstep(0.02, 0.011, length(vec2(hp.y - 1.045, az - 0.125)) + fray * 0.01));
    c = mix(back, mix(vec3(0.34, 0.2, 0.15), white, 0.45 + 0.35 * fur), smoothstep(0.0, 0.35, n.x));
  }
  if (legs > 0.5) c *= mix(1.0, 0.45, smoothstep(0.02, 0.0, p.y)) * mix(1.0, 0.86, smoothstep(0.1, 0.03, p.y));
  c *= 0.74 + 0.52 * fur; h = fur * 0.0022; hair = 1.0; rough = 0.86;`,
  chital: `
  float fur = vn(p * vec3(90.0, 260.0, 260.0)) * 0.6 + vn(p * vec3(160.0, 500.0, 500.0)) * 0.4;
  c = mix(vec3(0.29, 0.125, 0.045), vec3(0.37, 0.175, 0.07), fbm(p * 6.0));
  float spine = smoothstep(0.05, 0.02, abs(p.z)) * smoothstep(0.3, 0.8, n.y) * step(p.x, 0.5);
  c = mix(c, vec3(0.09, 0.045, 0.02), spine * 0.8);
  float body = smoothstep(0.52, 0.58, p.y) * smoothstep(0.52, 0.44, p.x);
  float best = 9.0;
  vec2 q = vec2(p.x * 21.0, (p.y + abs(p.z) * 0.5) * 23.0); q.x += floor(q.y) * 0.5 + sign(p.z) * 3.3 + uVar * 11.0;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
    vec2 k = floor(q) + vec2(float(i), float(j));
    vec2 o = vec2(h31(vec3(k, 1.0)), h31(vec3(k, 2.0))) * 0.6 + 0.2;
    best = min(best, length(k + o - q) / (0.75 + 0.5 * h31(vec3(k, 3.0))));
  }
  c = mix(c, vec3(0.74, 0.68, 0.58), smoothstep(0.24, 0.17, best) * body * (1.0 - spine));
  float pale = max(smoothstep(-0.3, -0.8, n.y) * step(0.45, p.y), smoothstep(0.1, -0.5, n.z * sign(p.z)) * smoothstep(0.55, 0.4, p.y));
  float az = abs(p.z), fq = fur - 0.5;
  float throat = smoothstep(0.48, 0.56, p.x) * smoothstep(0.15, -0.45, n.y + fq * 0.4) * step(0.8, p.y);
  c = mix(c, vec3(0.60, 0.53, 0.43), max(pale, throat));
  vec3 fe = vec3(p.xy, az) - uEye.xyz;
  c = mix(c, vec3(0.52, 0.42, 0.31), smoothstep(0.036, 0.024, length(fe * vec3(0.8, 1.0, 1.0)) + fq * 0.006) * 0.7 * step(0.6, p.x));     // pale ring round the eye
  c = mix(c, vec3(0.10, 0.05, 0.025), smoothstep(0.03, 0.012, az + fq * 0.01) * smoothstep(0.35, 0.8, n.y) * smoothstep(0.64, 0.66, p.x) * smoothstep(0.765, 0.7, p.x) * 0.6); // dark blaze down the nose
  c = mix(c, vec3(0.035, 0.022, 0.016), smoothstep(0.009, 0.003, abs(p.x - fe.y * 0.0 - 0.692) * 0.45 + abs(p.y - 1.052 + (p.x - 0.692) * 0.7)) * step(0.015, az)); // the gland before the eye
  c = mix(c, vec3(0.07, 0.04, 0.025), smoothstep(0.011, 0.005, abs(p.x - 0.779 + fq * 0.004)) * step(0.99, p.y) * 0.75);                           // the dark band behind the nose
  c = mix(c, vec3(0.64, 0.58, 0.48), smoothstep(0.785, 0.795, p.x) * smoothstep(1.0, 0.992, p.y) * 0.8);
  c = mix(c, vec3(0.03, 0.02, 0.016), smoothstep(0.0022, 0.0006, abs(p.y - 0.985 + (0.8 - p.x) * 0.1)) * smoothstep(0.735, 0.75, p.x) * 0.8);     // mouth
  if (tone == 3.0) c = mix(c, mix(vec3(0.36, 0.22, 0.16), vec3(0.62, 0.55, 0.45), 0.45 + 0.35 * fur), smoothstep(0.0, 0.4, n.x));
  c *= 0.82 + 0.36 * fur; h = fur * 0.0012; hair = 1.0; rough = 0.8;`,
  nilgai: `
  float fur = vn(p * vec3(70.0, 210.0, 210.0)) * 0.6 + vn(p * vec3(140.0, 430.0, 430.0)) * 0.4;
  vec3 bull = mix(vec3(0.115, 0.112, 0.108), vec3(0.19, 0.182, 0.17), fbm(p * 4.0));
  vec3 cow = mix(vec3(0.28, 0.165, 0.08), vec3(0.37, 0.235, 0.125), fbm(p * 4.0));
  c = mix(cow, bull, uMale);
  float low = smoothstep(0.5, 0.42, p.y);
  c = mix(c, c * 0.45, low * 0.75 * (0.4 + 0.6 * uMale));
  c = mix(c, vec3(0.7, 0.66, 0.58), low * (smoothstep(0.012, 0.0, abs(p.y - 0.15) - 0.018) + smoothstep(0.012, 0.0, abs(p.y - 0.075) - 0.01))); // white rings at the fetlocks
  c = mix(c, vec3(0.6, 0.55, 0.46), max(smoothstep(-0.45, -0.85, n.y) * step(0.6, p.y) * step(p.x, 0.5), smoothstep(0.032, 0.022, length(p - vec3(1.1, 1.44, sign(p.z) * 0.06)) + (fur - 0.5) * 0.008)));
  c = mix(c, c * 0.4, smoothstep(0.035, 0.02, abs(p.z)) * smoothstep(0.35, 0.8, n.y) * step(p.x, 0.9) * 0.8);
  vec3 fe = vec3(p.xy, abs(p.z)) - uEye.xyz;
  c = mix(c, c * 1.5 + 0.05, smoothstep(0.045, 0.03, length(fe)) * 0.5);
  c = mix(c, vec3(0.58, 0.53, 0.44), smoothstep(1.2, 1.23, p.x) * smoothstep(1.36, 1.345, p.y) * 0.9);                       // white chin and lips
  c = mix(c, vec3(0.03, 0.022, 0.018), smoothstep(0.0035, 0.001, abs(p.y - 1.348 + (1.25 - p.x) * 0.3)) * smoothstep(1.15, 1.17, p.x) * 0.8);
  if (tone == 3.0) c = mix(c, mix(vec3(0.3, 0.2, 0.15), vec3(0.62, 0.56, 0.47), 0.45 + 0.35 * fur), smoothstep(0.0, 0.4, n.x));
  c *= 0.74 + 0.52 * fur; h = fur * 0.002; hair = 1.0; rough = 0.84;`,
  zebu: `
  float fine = vn(p * vec3(130.0, 360.0, 360.0)), fur = vn(p * vec3(48.0, 150.0, 150.0)) * 0.6 + fine * 0.4;
  float f = fbm(p * 2.6 + uVar * 13.0), az = abs(p.z), g = fbm(p * 7.0 + 4.0);
  vec3 grey = mix(vec3(0.33, 0.30, 0.255), vec3(0.56, 0.52, 0.445), smoothstep(0.25, 0.7, f)), red = mix(vec3(0.19, 0.072, 0.028), vec3(0.33, 0.145, 0.06), f), black = vec3(0.04, 0.032, 0.026);
  c = uVar < 0.62 ? grey : uVar < 0.84 ? red : mix(black, grey, smoothstep(0.5, 0.53, f + (fur - 0.5) * 0.06));
  c = mix(c, c * (uMale > 0.5 ? 0.38 : 0.72), smoothstep(0.1, 0.6, p.x + (f - 0.5) * 0.5) * smoothstep(0.85, 1.3, p.y) * smoothstep(1.3, 1.0, p.x)); // darker hump and neck
  c = mix(c, c * 0.5, smoothstep(0.03, 0.012, az + (fur - 0.5) * 0.02) * smoothstep(0.5, 0.9, n.y) * step(p.x, 0.5) * 0.5);                             // line of the back
  c = mix(c, c * vec3(0.78, 0.66, 0.5), smoothstep(0.42, 0.62, g) * 0.75);                                                // dust and stains
  c = mix(c, vec3(0.17, 0.11, 0.062), smoothstep(0.62, 0.15, p.y + (g - 0.5) * 0.35) * 0.7);                              // field mud on the legs
  c = mix(c, vec3(0.13, 0.085, 0.05), smoothstep(-0.6, -0.9, p.x) * smoothstep(0.55, 0.7, g) * smoothstep(1.1, 0.8, p.y) * 0.8); // dung on the thighs
  float side = smoothstep(-0.5, -0.4, p.x) * smoothstep(0.3, 0.18, p.x);
  float ribs = sin(p.x * 46.0 + p.y * 9.0 + (g - 0.5) * 3.0) * side * smoothstep(0.78, 0.92, p.y) * smoothstep(1.16, 1.02, p.y) * (0.5 + 0.8 * f);
  float folds = smoothstep(0.45, 0.72, p.x) * smoothstep(1.16, 0.95, p.y) * sin(p.x * 62.0 + p.y * 30.0 + (g - 0.5) * 9.0) * step(0.55, p.y) * step(p.x, 1.05);
  c *= 1.0 + 0.07 * ribs + 0.12 * folds;
  c = mix(c, c * 0.45, smoothstep(0.02, -0.02, abs(p.y - 0.46) - 0.05) * step(0.2, n.x) * 0.5);                            // worn knees
  c = mix(c, vec3(0.045, 0.036, 0.03), smoothstep(1.23, 1.35, p.x + (fur - 0.5) * 0.04) * 0.9);
  c = mix(c, vec3(0.05, 0.04, 0.035), smoothstep(0.17, 0.1, p.y) * 0.7);
  if (tone == 3.0) c = mix(c, vec3(0.3, 0.17, 0.13), smoothstep(0.1, 0.5, n.x) * 0.7);
  c *= 0.72 + 0.56 * fur; h = fur * 0.0022 + ribs * 0.006 + folds * 0.005 + g * 0.006; hair = 0.8; rough = 0.86;`,
};
const TONE = `
  if (tone == 1.0 && uKind != 1.0 && !(uKind == 3.0 && uMale < 0.5 && p.x > 0.6 && p.x < 0.85 && p.y > 0.9)) { c = vec3(0.028, 0.023, 0.02) * (0.7 + 0.6 * vn(p * 90.0)); rough = 0.75; }
  else if (tone == 2.0) { c = vec3(0.68, 0.62, 0.54); }
  else if (tone == 5.0) { c = mix(vec3(0.27, 0.125, 0.1), vec3(0.06, 0.035, 0.03), smoothstep(0.45, 0.75, vn(p * 120.0))); rough = 0.5; }
  else if (tone == 6.0) { c = vec3(0.33, 0.27, 0.21); rough = 0.6; h = 0.0; }
  else if (tone == 7.0) { c = mix(vec3(0.68, 0.6, 0.46), vec3(0.4, 0.3, 0.19), vn(p * vec3(9.0, 40.0, 40.0)) * 0.7); rough = 0.38; h = 0.0; }
  else if (tone == 8.0) { c = mix(vec3(0.2, 0.145, 0.095), vec3(0.36, 0.28, 0.19), vn(p * 30.0)) ; rough = 0.55; }
  if (uEye.w > 0.0) {
    vec3 ev = vec3(p.xy, abs(p.z)) - uEye.xyz;
    float e = length(ev) / uEye.w, ey = ev.y / uEye.w, ex = clamp(1.0 - (e * e - ey * ey) * 0.62, 0.0, 1.0);
    float upper = mix(uKind == 1.0 ? 0.62 : 0.72, -0.72, uBlink) * sqrt(ex), lower = (uKind == 1.0 ? -0.6 : -0.68) * sqrt(ex);
    float open = smoothstep(0.07, -0.07, ey - upper) * smoothstep(0.07, -0.07, lower - ey) * step(e, 1.5);
    c = mix(c, vec3(0.022, 0.015, 0.012), smoothstep(uKind == 1.0 ? 1.6 : 1.9, 1.05, e) * (uKind == 0.0 ? 0.5 : uKind == 1.0 ? 0.9 : 0.7)); // the dark rim of the lids
    vec3 iris = uKind == 1.0 ? mix(vec3(0.5, 0.33, 0.07), vec3(0.3, 0.2, 0.03), smoothstep(0.35, 0.8, e)) * (0.75 + 0.5 * vn(vec3(atan(ev.y, ev.x) * 9.0, e * 3.0, 1.0))) : uKind == 0.0 ? vec3(0.15, 0.07, 0.025) : vec3(0.032, 0.018, 0.011);
    float pupil = uKind == 1.0 ? 0.3 : uKind == 0.0 ? 0.42 : 0.6;
    iris = mix(vec3(0.004), iris, smoothstep(pupil - 0.05, pupil + 0.06, e)) * (1.0 - 0.75 * smoothstep(0.8, 1.02, e));
    iris *= 1.0 - 0.6 * smoothstep(upper - 0.45, upper, ey); // shaded by the upper lid
    iris += vec3(0.5, 0.54, 0.58) * smoothstep(0.15, 0.05, length(vec2(ey - 0.26, (e - abs(ey)) * 0.8 - 0.05))); // the sky in the eye
    c = mix(c, iris, open);
    rough = mix(rough, 0.05, open); h *= 1.0 - open; hair *= 1.0 - open;
  }`;

/** Length of the hair (m) at rest position p with normal n; uDen = strands per metre. Elephants have none worth drawing. */
const FUR = {
  tiger: `float L = 0.013; float az = abs(p.z);
    L = mix(L, 0.03, smoothstep(-0.2, -0.8, n.y) * step(0.4, p.y) * step(p.x, 0.9));
    L = mix(L, 0.006, smoothstep(0.45, 0.2, p.y) * step(-0.8, p.x)); L = mix(L, 0.003, smoothstep(0.1, 0.03, p.y));
    p = (p - vec3(0.93, 0.9, 0.0)) / 1.12 + vec3(0.93, 0.9, 0.0); az = abs(p.z);
    float hd = smoothstep(0.88, 0.95, p.x);
    L = mix(L, mix(0.006, 0.034, smoothstep(0.085, 0.12, az) * smoothstep(1.04, 0.97, p.x) * smoothstep(0.97, 0.92, p.y)), hd);
    L = mix(L, 0.024, hd * smoothstep(0.83, 0.79, p.y) * smoothstep(1.1, 1.04, p.x)); L = mix(L, 0.0028, smoothstep(1.02, 1.08, p.x));
    if (tone == 3.0) L = n.x > 0.2 ? 0.016 : 0.005;`,
  chital: 'float L = 0.008; L = mix(L, 0.004, smoothstep(0.5, 0.35, p.y)); L = mix(L, 0.0035, smoothstep(0.58, 0.66, p.x)); if (tone == 2.0) L = 0.03; if (tone == 3.0) L = 0.006;',
  nilgai: 'float L = 0.009; L = mix(L, 0.004, smoothstep(0.7, 0.45, p.y)); L = mix(L, 0.004, smoothstep(0.92, 1.05, p.x)); L = mix(L, 0.05, smoothstep(0.03, 0.01, abs(p.z)) * smoothstep(0.5, 0.9, n.y) * step(0.35, p.x) * step(p.x, 0.9)); if (tone == 1.0) L = (p.x > 0.0 && uMale < 0.5 ? 0.008 : 0.035) * step(0.3, p.y);',
  zebu: 'float L = 0.007; L = mix(L, 0.0035, smoothstep(0.6, 0.35, p.y)); L = mix(L, 0.004, smoothstep(0.95, 1.1, p.x)); if (tone == 1.0) L = 0.04 * step(0.3, p.y);',
};
const SHELLS = 14;

const BREATH = { elephant: 'smoothstep(0.9, 0.4, abs(p0.x + 0.1)) * step(1.0, p0.y)', tiger: 'smoothstep(0.55, 0.1, abs(p0.x - 0.05)) * smoothstep(0.42, 0.55, p0.y)', chital: 'smoothstep(0.4, 0.1, abs(p0.x + 0.05)) * smoothstep(0.5, 0.58, p0.y)', nilgai: 'smoothstep(0.6, 0.2, abs(p0.x + 0.05)) * smoothstep(0.72, 0.84, p0.y)', zebu: 'smoothstep(0.6, 0.2, abs(p0.x + 0.05)) * smoothstep(0.65, 0.78, p0.y)' };
for (const k in BREATH) BREATH[k] = BREATH[k].replaceAll('p0', 'position');

const KIND_NO = { elephant: 0, tiger: 1, chital: 2, nilgai: 3, zebu: 4 };
/** The hide of one animal; shell = its coat of hair, drawn as layers over the skin. Same programs for a whole kind. */
function hideFor(kind, m, eye, uniforms, shell) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, envMapIntensity: 0.55 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 aHide;\nuniform float uBreath;\n${shell ? 'attribute float aShell;\nvarying float vShell;\nuniform vec4 uEye;\nuniform float uMale;' : ''}\nvarying vec3 vRest;\nvarying vec3 vRestN;\nflat varying float vTone;\nvarying float vShade;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vRest = position; vRestN = normal.xyz; vShade = aHide.x / 255.0; vTone = aHide.y;
transformed += normal.xyz * uBreath * ${BREATH[kind]}; // the ribs fill and fall
${shell ? `{
  vec3 p = position, n = normal.xyz; float tone = aHide.y;
  ${FUR[kind]}
  if (tone > 3.5) L = 0.0;
  L *= smoothstep(1.5, 3.2, length(vec3(p.xy, abs(p.z)) - uEye.xyz) / max(uEye.w, 0.001));
  vec3 comb = vec3(-1.0, -0.45, 0.0); comb = normalize(comb - n * dot(comb, n) + 1e-4);
  transformed += (n * (1.0 - 0.35 * aShell) + comb * aShell * 1.25) * L * aShell;
  vShell = L < 0.0005 ? 2.0 : aShell;
}` : ''}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRest;\nvarying vec3 vRestN;\nflat varying float vTone;\nvarying float vShade;\nuniform float uVar, uMale, uYoung, uKind;\nuniform vec4 uEye;\nuniform float uBlink;\n${shell ? 'varying float vShell;\nuniform float uDen;' : ''}\nfloat hideH = 0.0, hideRough = 0.9, hideHair = 0.0;\n${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec3 p = vRest, n = normalize(vRestN), c = vec3(0.3);
  float h = 0.0, hair = 0.0, rough = 0.9, tone = floor(vTone + 0.5);
  ${shell ? `if (vShell > 1.5) discard;
  vec3 cq = p * uDen, ci = floor(cq), cf = fract(cq) - 0.5; cf -= n * dot(cf, n);
  float strand = h31(ci + 0.5);
  if (strand * 0.8 + 0.2 < vShell || length(cf) > 0.66 * (1.0 - vShell * 0.72)) discard;` : ''}
  ${HIDE[kind]}
  ${TONE}
  ${shell ? 'c *= mix(0.62, 1.22, vShell) * (0.86 + 0.28 * strand);' : ''}
  diffuseColor.rgb = c * mix(0.35, 1.0, vShade);
  hideH = h; hideRough = rough; hideHair = hair;
}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = hideRough;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  // relief of the hide from its height, fading before it can shimmer
  vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
  float fade = 1.0 - smoothstep(18.0, 55.0, length(vViewPosition));
  vec3 r1 = cross(dy, normal), r2 = cross(normal, dx);
  float det = dot(dx, r1) * faceDirection;
  vec3 grad = sign(det) * (dFdx(hideH) * r1 + dFdy(hideH) * r2) * fade;
  normal = normalize(abs(det) * normal - grad);
}`)
      .replace('#include <opaque_fragment>', `{ // light caught in the hair along the outline
  float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 4.0);
  outgoingLight += diffuseColor.rgb * rim * hideHair * 0.5 * (reflectedLight.indirectDiffuse / max(vec3(0.02), diffuseColor.rgb));
}
#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `brs-hide-${kind}${shell ? '-fur' : ''}`;
  return mat;
}

let steps = null;
const shellSteps = () => (steps ??= new THREE.InstancedBufferAttribute(Float32Array.from({ length: SHELLS }, (_, i) => (i + 1) / SHELLS), 1));
/** White whiskers in rows on both pads: thin bent blades. o = the head bone at rest. */
function whiskers(o) {
  const pos = [];
  for (const s of [1, -1]) for (let r = 0; r < 4; r++) for (let i = 0; i < 4; i++) {
    const at = [1.118 + i * 0.016 - r * 0.003, 0.873 - r * 0.0115, s * (0.0905 - i * 0.0045 - Math.abs(r - 1.2) * 0.003)];
    const x = (at[0] - 0.93) * 1.12 + 0.93 - o[0], y = (at[1] - 0.9) * 1.12 + 0.9 - o[1], z = at[2] * 1.12;
    const len = 0.13 - i * 0.02, up = 0.012 - r * 0.016;
    let p = [x, y, z], w = 0.0007;
    for (let k = 1; k <= 4; k++) {
      const t = k / 4, q = [x - 0.02 * t - 0.055 * t * t, y + up * t - 0.03 * t * t, z + s * len * t * (1 - 0.18 * t)], v = 0.0007 * (1 - t * 0.9);
      pos.push(p[0], p[1] - w, p[2], q[0], q[1] - v, q[2], q[0], q[1] + v, q[2], p[0], p[1] - w, p[2], q[0], q[1] + v, q[2], p[0], p[1] + w, p[2]);
      p = q; w = v;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, whiskerMaterial());
  return mesh;
}
let whisker = null;
const whiskerMaterial = () => (whisker ??= new THREE.MeshStandardMaterial({ color: '#efe9dc', roughness: 0.5, side: THREE.DoubleSide }));

const LEGS = ['h1L', 'f1L', 'h1R', 'f1R'];
const DUTY = 0.66; // share of a step a foot stands on the ground at a walk
const wrap = (x) => x - Math.floor(x);
const ease = (x) => x * x * (3 - 2 * x);

/** One animal: { group, pose(m, t, dt, far) }. */
export function createAnimal(model, kind, m) {
  const { bones: defs } = model.head;
  const bones = {};
  const list = model.names.map((name) => {
    const b = new THREE.Bone();
    bones[name] = b;
    const [parent, p] = defs[name];
    const q = parent ? defs[parent][1] : [0, 0, 0];
    b.position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    if (parent) bones[parent].add(b);
    return b;
  });
  const group = new THREE.Group();
  group.add(bones.body);
  group.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(list);
  const eye = model.eye;
  const uniforms = {
    uVar: { value: Math.floor(m.tone * 1000) / 1000 }, uMale: { value: m.male ? 1 : 0 }, uYoung: { value: m.young ? 1 : 0 }, uKind: { value: KIND_NO[kind] },
    uEye: { value: new THREE.Vector4(eye.x, eye.y, eye.z, eye.w * EYE_R[kind]) }, uBlink: { value: 0 }, uBreath: { value: 0 }, uDen: { value: 300 },
  };
  const skin = hideFor(kind, m, eye, uniforms, false);
  const mats = [skin];
  const make = (g, mat = skin) => {
    const mesh = new THREE.SkinnedMesh(g, mat);
    mesh.bind(skeleton, new THREE.Matrix4());
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false; // the herd is hidden as a whole when it is far or behind (Wildlife.jsx)
    group.add(mesh);
    return mesh;
  };
  const near = make(model.near), far = make(model.far);
  const extra = model.extra && m.male && !m.young ? make(model.extra) : null;
  let coat = null;
  if (FUR[kind]) {
    const g = new THREE.InstancedBufferGeometry();
    for (const [k, a] of Object.entries(model.near.attributes)) g.setAttribute(k, a);
    g.setIndex(model.near.index);
    g.setAttribute('aShell', shellSteps());
    g.instanceCount = SHELLS;
    g.boundingSphere = model.near.boundingSphere;
    mats.push(hideFor(kind, m, eye, uniforms, true));
    coat = make(g, mats[1]);
    coat.castShadow = false;
    coat.visible = false;
  }
  if (kind === 'tiger') bones.head.add(whiskers(defs.head[1]));
  if (extra) extra.castShadow = kind !== 'elephant';
  group.scale.setScalar(m.scale);
  const y0 = defs.body[1][1];
  const legs = LEGS.map((name, i) => {
    const f = name.replace('1', '2'), g = name.replace('1', '3');
    const A = defs[name][1], B = defs[f][1], C = defs[g][1];
    const l1 = Math.hypot(B[0] - A[0], B[1] - A[1]), l2 = Math.hypot(C[0] - B[0], C[1] - B[1]);
    const side = Math.sign((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0])) || 1;
    return { a: bones[name], b: bones[f], c: bones[g], A, C, l1, l2, side, d0: Math.atan2(B[1] - A[1], B[0] - A[0]), e0: Math.atan2(C[1] - B[1], C[0] - B[0]), front: name[0] === 'f', off: [0, 0.25, 0.5, 0.75][i] };
  });
  const S = { walk: 0, graze: 0, look: 0, trunk: 0 };
  const big = kind === 'elephant';
  return {
    group,
    m,
    /** m: live state (simulation/wildlife.js). stride: m a full step covers. */
    pose(t, dt, stride, distant, away = 99, look = null, hairs = 0) {
      if (coat) {
        coat.visible = hairs > 0 && !distant;
        coat.geometry.instanceCount = hairs;
        uniforms.uDen.value = 330 / Math.pow(2, Math.max(0, Math.ceil(Math.log2(away / 3.2) * 2) / 2)); // strands never finer than the picture can show
      }
      // blinks: a quick one every few seconds, sometimes two
      const beat = (t * 0.23 + m.turn * 3) % 1, twice = Math.sin(Math.floor(t * 0.23 + m.turn * 3) * 7.7) > 0.5;
      const lid = (at) => Math.max(0, 1 - Math.abs(beat - at) / 0.02);
      uniforms.uBlink.value = Math.max(lid(0.3), twice ? lid(0.37) : 0, 0.12);
      uniforms.uBreath.value = Math.sin(t * (big ? 1.1 : 1.9) + m.turn * 5) * (big ? 0.014 : kind === 'zebu' || kind === 'nilgai' ? 0.007 : 0.006);
      // the head follows the train
      S.yaw = (S.yaw ?? 0) + ((look ?? 0) - (S.yaw ?? 0)) * Math.min(1, dt * 2.2);
      S.alert = (S.alert ?? 0) + ((look === null ? 0 : 1) - (S.alert ?? 0)) * Math.min(1, dt * 2);
      near.visible = !distant;
      far.visible = distant;
      const k = Math.min(1, dt * 3);
      S.walk += (Math.min(1, m.v / 0.5) - S.walk) * k;
      S.graze += ((m.act === 'graze' && look === null && Math.sin(t * 0.09 + m.turn * 7) > -0.45 ? 1 : 0) - S.graze) * k * 0.4;
      S.look += ((m.act === 'watch' ? 1 : 0) - S.look) * k * 0.5;
      const run = Math.max(0, Math.min(1, (m.v - stride * 1.4) / 2));
      const len = stride * m.scale * (1 + run * 0.9);
      S.phase = (S.phase ?? m.turn) + (m.v * dt) / len;
      const ph = S.phase, w = S.walk;
      const breath = Math.sin(t * (big ? 1.1 : 1.9) + m.turn * 5) * 0.004;
      const reach = (len / m.scale) * DUTY * 0.5;
      const body = bones.body;
      const bob = -0.012 * y0 * w * (1 - Math.cos(ph * 4 * Math.PI)) - 0.018 * y0 * w;
      body.position.y = y0 + bob + breath;
      body.rotation.set(Math.sin(ph * 2 * Math.PI) * 0.018 * w, Math.sin(ph * 2 * Math.PI + 1) * 0.02 * w, Math.sin(ph * 4 * Math.PI + 0.6) * 0.01 * w + run * 0.05 * Math.sin(ph * 2 * Math.PI));
      for (const q of legs) {
        const off = q.off + run * (q.front ? 0.12 : -0.1);
        const u = wrap(ph + off);
        // the foot under the body: back with the ground while it stands, forward through the air
        let x, up = 0, toe = 0;
        if (u < DUTY) x = reach - (2 * reach * u) / DUTY;
        else {
          const g = (u - DUTY) / (1 - DUTY);
          x = -reach + 2 * reach * ease(g);
          up = Math.sin(Math.PI * g) * y0 * (big ? 0.085 : 0.11) * (1 + run);
          toe = Math.sin(Math.PI * Math.min(1, g * 1.5)) * (big ? 0.35 : 0.9);
        }
        x *= w; up *= w; toe *= w;
        const tx = q.C[0] + x - q.A[0], ty = q.C[1] + up - q.A[1] - bob - breath;
        let d = Math.hypot(tx, ty);
        const dm = (q.l1 + q.l2) * 0.9995;
        d = Math.min(dm, Math.max(Math.abs(q.l1 - q.l2) + 0.01, d));
        const aim = Math.atan2(ty, tx);
        const in1 = Math.acos(Math.max(-1, Math.min(1, (q.l1 * q.l1 + d * d - q.l2 * q.l2) / (2 * q.l1 * d))));
        const a1 = aim - q.side * in1;
        const kx = Math.cos(a1) * q.l1, ky = Math.sin(a1) * q.l1;
        const a2 = Math.atan2(Math.sin(aim) * d - ky, Math.cos(aim) * d - kx);
        const r1 = a1 - q.d0, r2 = a2 - q.e0 - r1;
        q.a.rotation.z = r1 - body.rotation.z;
        q.b.rotation.z = r2;
        q.c.rotation.z = -(r1 + r2) - toe;
      }
      const sway = Math.sin(ph * 2 * Math.PI), nod = Math.sin(ph * 4 * Math.PI);
      const slow = Math.sin(t * 0.31 + m.turn * 3), slow2 = Math.sin(t * 0.47 + m.turn * 9);
      if (big) {
        bones.head.rotation.set(sway * 0.02 * w, slow * 0.12 * (1 - w) * (1 - S.alert) + S.yaw * 0.45, -0.05 - 0.05 * nod * w - 0.08 * S.graze);
        // the trunk hangs and swings; feeding, it picks from the ground and curls up to the mouth
        const eat = S.graze * Math.max(0, Math.sin(t * 0.5 + m.turn * 2));
        const curl = ease(Math.min(1, eat * 1.4));
        const swing = 0.07 * nod * w + 0.05 * slow2;
        bones.t1.rotation.set(0, 0.1 * slow2, swing - curl * 0.1);
        bones.t2.rotation.set(0.05 * slow, 0, swing - curl * 0.55);
        bones.t3.rotation.set(0.07 * slow2, 0, swing * 1.3 - curl * 1.25);
        bones.t4.rotation.set(0.06 * slow, 0, swing * 1.4 - curl * 1.35);
        const flap = 0.5 + 0.5 * Math.sin(t * 1.25 + m.turn * 4);
        for (const s of [1, -1]) bones[s > 0 ? 'earR' : 'earL'].rotation.set(0, s * (0.08 + 0.42 * flap * flap + S.look * 0.5) * -1, 0);
      } else {
        const down = kind === 'tiger' ? 0 : S.graze;
        const drop = { chital: 1.55, nilgai: 1.5, zebu: 1.0 }[kind] ?? 0;
        bones.neck.rotation.set(0, (slow * 0.3 * (1 - S.alert) * (1 - w * 0.8) + S.yaw * 0.55) * (1 - down), -drop * down + (kind === 'tiger' ? -0.16 * w : 0.03) + nod * 0.03 * w);
        bones.head.rotation.set(0, (slow2 * 0.22 * (1 - w * 0.7) * (1 - S.alert * 0.7) + S.yaw * 0.45) * (1 - down), (kind === 'zebu' ? 0.12 : 0.3) * down + 0.03 * Math.sin(t * 5.2 + m.turn) * down - nod * 0.02 * w);
        for (const s of ['earR', 'earL']) if (bones[s]) {
          const f = Math.sin(t * 0.9 + m.turn * 6 + (s === 'earL' ? 2 : 0));
          bones[s].rotation.x = f > 0.93 ? Math.sin(t * 26) * 0.25 : 0.05 * f;
          bones[s].rotation.y = (s === 'earR' ? 1 : -1) * (0.18 * Math.sin(t * 0.37 + m.turn * 2 + (s === 'earL' ? 1.4 : 0)) * (1 - S.alert));
        }
      }
      const wag = Math.sin(t * (kind === 'tiger' ? 1.1 : 1.9) + m.turn * 8);
      bones.tail1.rotation.set(wag * (kind === 'tiger' ? 0.1 : 0.14), kind === 'tiger' ? wag * 0.12 : 0, kind === 'tiger' ? 0.25 * w : 0);
      bones.tail2.rotation.set(Math.sin(t * 1.9 + m.turn * 8 - 0.8) * 0.22, kind === 'tiger' ? Math.sin(t * 1.1 + m.turn * 8 - 0.9) * 0.25 : 0, 0);
      if (bones.tail3) bones.tail3.rotation.set(0, Math.sin(t * 1.1 + m.turn * 8 - 1.8) * 0.3, 0.12 * slow);
    },
    dispose() {
      skeleton.dispose();
      for (const q of mats) q.dispose();
      coat?.geometry.dispose();
    },
  };
}
