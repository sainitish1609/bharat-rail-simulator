// Real rooms behind station walls (Realistic look only). Two kinds:
//  - `platformRange`: the ground floor facing the platform is hollow. Station master, waiting hall, booking, cloak room,
//    refreshments, railway police, book stall… are built and furnished, with doors and barred windows you look (and fly) through.
//  - `pane`: upper windows and the city side. The room is worked out in the shader (interior mapping): walls, ceiling, tube
//    light, fan, desk, cupboards, beds, curtains, each window its own. One quad per window, +1 draw call per station.
// Original work; which rooms a station has, their order and furniture are game assumptions.
import * as THREE from 'three';
import { onEnvironmentChange } from './environment.js';
import { seededRandom } from './geometry.js';

export const bx = (b, x0, x1, y0, y1, z0, z1, col, opts) =>
  b.box([Math.min(x0, x1), Math.max(x0, x1)], [Math.min(y0, y1), Math.max(y0, y1)], [Math.min(z0, z1), Math.max(z0, z1)], col, opts);

/** Kinds of shader room. */
export const ROOM = { office: 0, hall: 1, retiring: 2, store: 3 };

/** One window looking into its own room. `x, y` = the window's bottom middle as seen from outside; rotY turns it (0 = faces +z). */
export function pane(b, { pos: [x, y, z], w, h, rotY = 0, arch = null, kind = 0, seed = 0.5, roomW = 4, roomH = 3.2, sill = 0.9 }) {
  let geo;
  if (arch) {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0);
    s.lineTo(w / 2, 0);
    s.lineTo(w / 2, h);
    if (arch === 'round') s.absarc(0, h, w / 2, 0, Math.PI, false);
    else {
      s.quadraticCurveTo(w / 2, h + w * 0.45, 0, h + w * 0.8);
      s.quadraticCurveTo(-w / 2, h + w * 0.45, -w / 2, h);
    }
    geo = new THREE.ShapeGeometry(s, 8).toNonIndexed();
  } else geo = new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0).toNonIndexed();
  const p = geo.attributes.position;
  const uv = new Float32Array(p.count * 2);
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = p.getX(i) + roomW / 2;
    uv[i * 2 + 1] = p.getY(i) + sill;
    col.set([(kind + Math.min(0.99, Math.max(0, seed))) / 8, roomW / 16, roomH / 16], i * 3);
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.rotateY(rotY);
  geo.translate(x, y, z);
  if (!b.groups.has('room')) b.groups.set('room', []);
  b.groups.get('room').push(geo);
}

const uRoom = { value: new THREE.Vector2(1, 0) }; // daylight, lamps
onEnvironmentChange((env) => uRoom.value.set(1 - 0.96 * env.night, 0.35 + 0.65 * env.lamps));

const ROOM_GLSL = `
varying vec2 vRoomUv; varying vec3 vRoomDir; varying vec3 vRoomK; uniform vec2 uRoom;
float rH(float n) { return fract(sin(n * 91.17) * 4375.85); }
// nearest hit of a box, kept if closer than t
void rBox(vec3 o, vec3 d, vec3 lo, vec3 hi, vec3 c, inout float t, inout vec3 col, inout vec3 nor) {
  vec3 a = (lo - o) / d, e = (hi - o) / d; vec3 n = min(a, e), f = max(a, e);
  float tn = max(n.x, max(n.y, n.z)), tf = min(f.x, min(f.y, f.z));
  if (tn < tf && tn > 0.0 && tn < t) { t = tn; col = c; nor = step(vec3(tn - 1e-4), n) * -sign(d); }
}
vec3 roomColor(out float lamp) {
  float ks = vRoomK.x * 8.0, kind = floor(ks + 0.001), seed = fract(ks);
  float W = vRoomK.y * 16.0, H = vRoomK.z * 16.0, D = kind == 1.0 ? 9.0 : 5.0;
  vec3 o = vec3(vRoomUv, 0.0), d = normalize(vRoomDir); d += vec3(1e-4) * (1.0 - step(1e-4, abs(d)));
  vec3 far = (mix(vec3(0.0), vec3(W, H, D), step(0.0, d)) - o) / d;
  float t = min(far.x, min(far.y, far.z));
  vec3 q = o + d * t, col, nor = -sign(d) * step(far, vec3(t + 1e-4));
  float h1 = rH(seed * 17.0), h2 = rH(seed * 31.0 + 2.0), h3 = rH(seed * 53.0 + 5.0);
  vec3 wall = h1 < 0.3 ? vec3(0.62, 0.66, 0.52) : h1 < 0.6 ? vec3(0.72, 0.64, 0.48) : h1 < 0.8 ? vec3(0.55, 0.66, 0.68) : vec3(0.76, 0.72, 0.64);
  if (nor.y > 0.5) { vec2 f = fract(q.xz / 0.6); col = mix(vec3(0.42, 0.38, 0.33), vec3(0.2), step(0.96, max(f.x, f.y))); col = mix(col, vec3(0.5, 0.44, 0.38), 0.5 * step(0.5, fract((floor(q.x / 0.6) + floor(q.z / 0.6)) * 0.5))); }
  else if (nor.y < -0.5) col = vec3(0.78, 0.77, 0.72);
  else {
    col = q.y < 1.25 ? wall * vec3(0.55, 0.62, 0.6) : wall; // oil paint below, distemper above
    col = mix(col, vec3(0.25, 0.2, 0.16), step(abs(q.y - 1.27), 0.025));
    if (nor.z < -0.5) {
      float door = step(abs(q.x - W * (0.2 + 0.6 * h2)), 0.48) * step(q.y, 2.15);
      col = mix(col, vec3(0.26, 0.16, 0.09) * (0.8 + 0.3 * step(0.5, fract(q.y * 1.0))), door);
      vec2 nb = vec2(q.x - W * (0.75 - 0.5 * h2), q.y - 1.75); // notice board with papers, or a calendar
      float board = step(abs(nb.x), 0.6) * step(abs(nb.y), 0.38) * (1.0 - door);
      vec2 pc = floor((nb + 2.0) / vec2(0.24, 0.25));
      vec2 pf = abs(fract((nb + 2.0) / vec2(0.24, 0.25)) - 0.5);
      vec3 paper = mix(vec3(0.85, 0.83, 0.75), vec3(0.85, 0.7, 0.3), step(0.75, rH(pc.x * 3.0 + pc.y * 7.0 + seed)));
      col = mix(col, mix(vec3(0.12, 0.27, 0.16), paper, step(max(pf.x, pf.y), 0.38) * step(0.3, rH(pc.x + pc.y * 5.0 + seed * 3.0))), board);
    }
  }
  vec3 steel = h3 < 0.5 ? vec3(0.34, 0.38, 0.36) : vec3(0.3, 0.36, 0.42), wood = vec3(0.3, 0.17, 0.085);
  if (kind < 0.5) {
    float dx = W * (0.3 + 0.35 * h2);
    rBox(o, d, vec3(dx - 0.75, 0.72, 1.7), vec3(dx + 0.75, 0.77, 2.5), wood, t, col, nor);
    rBox(o, d, vec3(dx - 0.72, 0.0, 1.75), vec3(dx - 0.35, 0.72, 2.45), wood * 0.8, t, col, nor);
    rBox(o, d, vec3(dx + 0.66, 0.0, 1.75), vec3(dx + 0.72, 0.72, 2.45), wood * 0.8, t, col, nor);
    rBox(o, d, vec3(dx - 0.28, 0.45, 2.75), vec3(dx + 0.24, 1.25, 3.2), h1 < 0.5 ? vec3(0.1, 0.16, 0.3) : vec3(0.05), t, col, nor);
    rBox(o, d, vec3(dx + 0.05, 0.77, 1.95), vec3(dx + 0.5, 1.13, 2.02), vec3(0.03), t, col, nor); // monitor
    rBox(o, d, vec3(dx - 0.6, 0.77, 1.85), vec3(dx - 0.3, 0.92, 2.2), vec3(0.75, 0.68, 0.5), t, col, nor); // files
    rBox(o, d, vec3(0.05, 0.0, D - 0.55), vec3(0.95, 1.95, D - 0.05), steel, t, col, nor);
    rBox(o, d, vec3(W - 1.0, 0.0, D - 1.9), vec3(W - 0.5, 1.3, D - 1.0), steel * 0.85, t, col, nor);
  } else if (kind < 1.5) {
    for (int i = 0; i < 3; i++) { float z = 2.0 + float(i) * 2.0;
      rBox(o, d, vec3(0.4, 0.42, z), vec3(W - 0.4, 0.47, z + 0.45), vec3(0.5, 0.52, 0.55), t, col, nor);
      rBox(o, d, vec3(0.4, 0.5, z + 0.45), vec3(W - 0.4, 0.92, z + 0.5), vec3(0.45, 0.47, 0.5), t, col, nor); }
  } else if (kind < 2.5) {
    rBox(o, d, vec3(0.2, 0.1, 2.6), vec3(1.3, 0.5, 4.7), wood, t, col, nor);
    rBox(o, d, vec3(0.22, 0.5, 2.6), vec3(1.28, 0.64, 4.7), h1 < 0.5 ? vec3(0.8, 0.79, 0.75) : vec3(0.5, 0.56, 0.68), t, col, nor);
    rBox(o, d, vec3(W - 0.9, 0.0, D - 0.6), vec3(W - 0.1, 2.0, D - 0.05), wood * 1.15, t, col, nor);
  } else {
    for (int i = 0; i < 3; i++) rBox(o, d, vec3(0.1, 0.45 + 0.65 * float(i), D - 0.6), vec3(W - 0.1, 0.5 + 0.65 * float(i), D), steel, t, col, nor);
    rBox(o, d, vec3(0.3, 0.0, 2.4), vec3(1.4, 0.8 + h2 * 0.5, 3.4), vec3(0.5, 0.36, 0.2), t, col, nor);
    rBox(o, d, vec3(W - 1.5, 0.0, 2.9), vec3(W - 0.4, 0.6 + h3, 3.9), vec3(0.42, 0.33, 0.2), t, col, nor);
  }
  // ceiling fan: a disc of turning blades; the tube light on the back or side wall
  float tc = (H - 0.5 - o.y) / d.y;
  if (tc > 0.0 && tc < t) { vec2 f = (o + d * tc).xz - vec2(W * 0.5, 2.3); float r = length(f);
    float bl = step(0.55, cos(atan(f.y, f.x) * 3.0 + seed * 20.0)); if (r < 0.62 && (bl > 0.5 || r < 0.12)) { col = vec3(0.55, 0.52, 0.45); nor = vec3(0.0, -1.0, 0.0); t = tc; } }
  vec3 hit = o + d * t;
  float on = step(0.32, h3); // not every room has its light on
  float tube = on * step(abs(hit.x - W * 0.5), 0.6) * step(abs(hit.y - (H - 0.75)), 0.03) * step(D - 0.01, hit.z);
  vec3 L = vec3(W * 0.5, H - 0.75, D - 0.1) - hit; float ld = length(L);
  float art = on * (0.25 + 1.6 * max(0.15, dot(nor, L / ld)) / (1.0 + 0.3 * ld * ld));
  float day = 0.9 * max(0.25, -nor.z) * exp(-hit.z * 0.42) + 0.08;
  float corner = smoothstep(0.0, 0.35, min(hit.x, W - hit.x)) * smoothstep(0.0, 0.35, min(hit.y, H - hit.y)) * 0.35 + 0.65;
  vec3 warm = h2 < 0.25 ? vec3(1.0, 0.78, 0.5) : vec3(0.95, 1.0, 0.97);
  lamp = art * uRoom.y;
  vec3 c = col * corner * (vec3(0.9, 0.95, 1.0) * day * uRoom.x + warm * lamp) + warm * tube * 2.2 * uRoom.y;
  // a curtain drawn part of the way
  float cu = kind < 2.5 && h1 > 0.55 ? step(vRoomUv.x, W * (0.28 + 0.22 * h2)) : 0.0;
  vec3 cloth = (h2 < 0.35 ? vec3(0.42, 0.3, 0.18) : h2 < 0.7 ? vec3(0.2, 0.3, 0.38) : vec3(0.48, 0.44, 0.34)) * (0.7 + 0.3 * sin(vRoomUv.x * 42.0));
  return mix(c, cloth * (0.4 * uRoom.x + 0.35 * lamp), cu);
}`;

/** Material of every `pane`: dark glass that mirrors the sky, with the room glowing through it. */
export function makeRoomMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: '#050607', roughness: 0.12, metalness: 0, envMapIntensity: 0.55 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uRoom = uRoom;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 color;\nvarying vec2 vRoomUv; varying vec3 vRoomDir; varying vec3 vRoomK;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vRoomUv = uv; vRoomK = color;
{ vec3 cam = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz; vec3 v = position - cam; vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), normal));
  vRoomDir = vec3(dot(v, r), v.y, -dot(v, normal)); }`,
      );
    // the attribute is declared by hand: three only adds it with vertexColors, which would tint the glass
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${ROOM_GLSL}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float lamp; totalEmissiveRadiance += roomColor(lamp) * 0.8; }');
  };
  m.customProgramCacheKey = () => 'brs-rooms';
  return m;
}

/** A wall along x between z0 and z1 with holes [xa, xb, ya, yb] cut right through. */
export function wallX(b, x0, x1, y0, y1, z0, z1, holes, col, opts) {
  const cuts = [...new Set([x0, x1, ...holes.flatMap((h) => [h[0], h[1]])])].filter((x) => x >= x0 && x <= x1).sort((p, q) => p - q);
  for (let i = 0; i + 1 < cuts.length; i++) {
    const [a, c] = [cuts[i], cuts[i + 1]];
    if (c - a < 1e-4) continue;
    const here = holes.filter((h) => h[0] < c - 1e-4 && h[1] > a + 1e-4).sort((p, q) => p[2] - q[2]);
    let y = y0;
    for (const h of here) {
      if (h[2] > y + 1e-3) bx(b, a, c, y, h[2], z0, z1, col, opts);
      y = Math.max(y, h[3]);
    }
    if (y < y1 - 1e-3) bx(b, a, c, y, y1, z0, z1, col, opts);
  }
}

/** Fills the top corners of a hole of width w so that it ends in an arch; the hole must reach y + rise. */
export function archTop(b, x, y, w, z0, z1, col, kind = 'round', opts = {}) {
  const rise = kind === 'round' ? w / 2 : w * 0.8;
  const s = new THREE.Shape();
  s.moveTo(-w / 2, rise);
  s.lineTo(-w / 2, 0);
  if (kind === 'round') s.absarc(0, 0, w / 2, Math.PI, 0, true);
  else {
    s.quadraticCurveTo(-w / 2, w * 0.45, 0, rise);
    s.quadraticCurveTo(w / 2, w * 0.45, w / 2, 0);
  }
  s.lineTo(w / 2, rise);
  b.add(new THREE.ExtrudeGeometry(s, { depth: Math.abs(z1 - z0), bevelEnabled: false, curveSegments: 10 }), { ...opts, color: col, position: [x, y, Math.min(z0, z1)] });
  return rise;
}

/** A raised band round an arch or a square-headed opening (out = +1 faces +z). */
export function surround(b, x, y, w, h, z, out, col, arch = null, t = 0.18, proud = 0.12) {
  const z1 = z + out * proud;
  for (const s of [-1, 1]) bx(b, x + s * (w / 2), x + s * (w / 2 + t), y, y + h, z, z1, col);
  if (!arch) return bx(b, x - w / 2 - t - 0.05, x + w / 2 + t + 0.05, y + h, y + h + t, z, z1 + out * 0.04, col);
  const n = 10;
  const at = (k, r) => {
    if (arch === 'round') return [x - Math.cos((k / n) * Math.PI) * r, y + h + Math.sin((k / n) * Math.PI) * r];
    const u = (k / n) * 2 - 1;
    const e = 1 - Math.abs(u);
    const grow = r / (w / 2);
    return [x + Math.sign(u) * (1 - e * e) * (w / 2) * grow, y + h + (2 * e * (1 - e) * 0.45 + e * e * 0.8) * w * grow];
  };
  for (let k = 0; k < n; k++) {
    const p = at(k, w / 2 + t / 2);
    const q = at(k + 1, w / 2 + t / 2);
    b.beam([p[0], p[1], z + (out * proud) / 2], [q[0], q[1], z + (out * proud) / 2], proud, t, col);
  }
}

/**
 * A window with a real room behind it: frame, mullions, bars or louvres, sill and sun shade.
 * style: 'casement' | 'sash' | 'grille' | 'modern'
 */
export function windowUnit(b, x, y, w, h, z, out, { frame = '#4a3524', trim = '#e6dcc6', arch = null, style = 'casement', shade = false, kind = 0, seed = 0.5, roomW, sill = 0.9 } = {}) {
  const rotY = out > 0 ? 0 : Math.PI;
  const zp = z + out * 0.02;
  pane(b, { pos: [x, y, zp], w, h, rotY, arch, kind, seed, sill, roomW: roomW ?? Math.max(3.4, w + 1.2), roomH: Math.max(3, sill + h + (arch ? w * 0.8 : 0) + 0.3) });
  const f = 0.06;
  const bar = (xa, xb, ya, yb, d = 0.07) => bx(b, xa, xb, ya, yb, zp, zp + out * d, frame);
  for (const s of [-1, 1]) bar(x + s * (w / 2) - f / 2, x + s * (w / 2) + f / 2, y, y + h);
  bar(x - w / 2, x + w / 2, y, y + f);
  bar(x - w / 2, x + w / 2, y + h - f / 2, y + h + f / 2);
  const n = style === 'modern' ? Math.max(1, Math.round(w / 1.3)) : Math.max(2, Math.round(w / 0.62));
  for (let i = 1; i < n; i++) bar(x - w / 2 + (w * i) / n - 0.022, x - w / 2 + (w * i) / n + 0.022, y, y + h, 0.05);
  if (style !== 'modern') bar(x - w / 2, x + w / 2, y + h * 0.66 - 0.02, y + h * 0.66 + 0.02, 0.05);
  if (style === 'grille') for (let v = y + 0.16; v < y + h * 0.66; v += 0.17) bx(b, x - w / 2, x + w / 2, v - 0.008, v + 0.008, zp + out * 0.06, zp + out * 0.076, '#6d7275');
  surround(b, x, y, w + f, h, z, out, trim, arch, 0.16, 0.13);
  bx(b, x - w / 2 - 0.22, x + w / 2 + 0.22, y - 0.14, y, z, z + out * 0.24, trim);
  if (shade) {
    bx(b, x - w / 2 - 0.35, x + w / 2 + 0.35, y + h + 0.2, y + h + 0.28, z, z + out * 0.65, trim);
    for (const s of [-1, 1]) b.beam([x + s * (w / 2 + 0.2), y + h - 0.15, z], [x + s * (w / 2 + 0.2), y + h + 0.2, z + out * 0.5], 0.06, 0.08, trim);
  }
}

// ---------------------------------------------------------------- the furnished ground floor
const STEEL = '#8d959a';
const WOOD = '#6a4427';

function chair(b, x, y, z, turn, col) {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  bx(b, x - 0.22, x + 0.22, y + 0.42, y + 0.47, z - 0.22, z + 0.22, col);
  const px = x + s * 0.21;
  const pz = z + c * 0.21;
  bx(b, px - (Math.abs(c) > 0.5 ? 0.22 : 0.02), px + (Math.abs(c) > 0.5 ? 0.22 : 0.02), y + 0.5, y + 0.92, pz - (Math.abs(c) > 0.5 ? 0.02 : 0.22), pz + (Math.abs(c) > 0.5 ? 0.02 : 0.22), col);
  for (const a of [-0.19, 0.19]) for (const d of [-0.19, 0.19]) bx(b, x + a - 0.014, x + a + 0.014, y, y + 0.43, z + d - 0.014, z + d + 0.014, '#33373a');
}
function desk(b, x, y, z, w, rand) {
  bx(b, x - w / 2, x + w / 2, y + 0.72, y + 0.76, z - 0.4, z + 0.4, WOOD);
  bx(b, x - w / 2 + 0.03, x - w / 2 + 0.45, y, y + 0.72, z - 0.36, z + 0.36, '#5b3a22');
  bx(b, x + w / 2 - 0.07, x + w / 2 - 0.03, y, y + 0.72, z - 0.36, z + 0.36, '#5b3a22');
  for (const k of [0.15, 0.4]) bx(b, x - w / 2 + 0.2, x - w / 2 + 0.3, y + k + 0.1, y + k + 0.13, z + 0.36, z + 0.38, '#c8b070');
  for (let i = 0; i < 3; i++) bx(b, x - w / 2 + 0.1, x - w / 2 + 0.38, y + 0.76 + i * 0.045, y + 0.8 + i * 0.045, z - 0.2, z + 0.14, ['#c8a35a', '#9db4c9', '#c4785a'][i]); // files
  bx(b, x + 0.05, x + 0.52, y + 0.84, y + 1.14, z - 0.13, z - 0.1, '#15181a'); // monitor
  bx(b, x + 0.24, x + 0.33, y + 0.76, y + 0.86, z - 0.14, z - 0.08, '#15181a');
  bx(b, x + 0.05, x + 0.5, y + 0.76, y + 0.78, z + 0.05, z + 0.2, '#2b2e31'); // keyboard
  if (rand() < 0.7) bx(b, x - 0.2, x - 0.02, y + 0.76, y + 0.84, z + 0.02, z + 0.22, rand() < 0.5 ? '#a11d1d' : '#1f2326'); // telephone
  b.cylinder({ radius: 0.035, length: 0.11, axis: 'y', position: [x + w / 2 - 0.16, y + 0.815, z + 0.1], color: '#dfe3e5', segments: 8 }); // tea glass
}
function almirah(b, x, y, z, col = '#77807d') {
  bx(b, x - 0.46, x + 0.46, y, y + 1.95, z - 0.24, z + 0.24, col);
  bx(b, x - 0.006, x + 0.006, y + 0.08, y + 1.88, z + 0.24, z + 0.246, '#3c4240');
  bx(b, x + 0.04, x + 0.07, y + 0.95, y + 1.12, z + 0.24, z + 0.27, '#c9cdcf');
}
function paper(b, x, y, z, w, h, col) {
  bx(b, x - w / 2, x + w / 2, y, y + h, z, z + 0.012, col);
}
function noticeBoard(b, x, y, z, w, h, rand) {
  paper(b, x, y, z, w, h, WOOD);
  bx(b, x - w / 2 + 0.04, x + w / 2 - 0.04, y + 0.04, y + h - 0.04, z + 0.012, z + 0.018, '#1f5a37');
  for (let px = x - w / 2 + 0.2; px < x + w / 2 - 0.14; px += 0.3) for (let py = y + 0.1; py < y + h - 0.3; py += 0.36) if (rand() < 0.75) bx(b, px - 0.1, px + 0.1, py, py + 0.28, z + 0.018, z + 0.024, rand() < 0.8 ? '#ece8da' : '#f0d060');
}

const FILL = {
  master(b, { xa, xb, zi, zo, y, rand }) {
    const xm = (xa + xb) / 2;
    desk(b, xm + 0.6, y, zo - 2.6, 1.7, rand);
    chair(b, xm + 0.6, y, zo - 3.3, Math.PI, '#26445f');
    bx(b, xm + 0.36, xm + 0.84, y + 0.5, y + 1.2, zo - 3.56, zo - 3.5, '#e9e4d4'); // towel over the chair back, as officers have
    for (const d of [-0.1, 0.9]) chair(b, xm + d + 0.2, y, zo - 1.8, 0, '#4b5157');
    // the signal panel: a sloping desk with the track diagram and lamps
    bx(b, xa + 0.3, xa + 2.8, y, y + 0.85, zi + 0.15, zi + 0.75, '#6f7f86');
    bx(b, xa + 0.3, xa + 2.8, y + 0.9, y + 1.75, zi + 0.12, zi + 0.2, '#20262a');
    for (let i = 0; i < 3; i++) bx(b, xa + 0.45, xa + 2.65, y + 1.08 + i * 0.22, y + 1.1 + i * 0.22, zi + 0.2, zi + 0.206, '#cfd6d9');
    for (let i = 0; i < 18; i++) {
      const lx = xa + 0.5 + rand() * 2.1;
      const ly = y + 1.09 + Math.floor(rand() * 3) * 0.22;
      bx(b, lx, lx + 0.045, ly - 0.022, ly + 0.022, zi + 0.2, zi + 0.215, ['#ff3a2a', '#35e06a', '#ffd23a'][Math.floor(rand() * 3)], { mat: 'lamp' });
    }
    almirah(b, xb - 0.7, y, zi + 0.4);
    b.cylinder({ radius: 0.2, length: 0.05, axis: 'z', position: [xm + 0.6, y + 2.5, zi + 0.18], color: '#f2f0e6', segments: 20 });
  },
  waiting(b, { xa, xb, zi, zo, y, rand }) {
    const rows = [zi + 1.0, zi + 2.5, zo - 1.7];
    rows.forEach((z, r) => {
      for (let x = xa + 0.9; x < xb - 1; x += 0.56) {
        if (r === 2 && x < xa + 3.6) continue; // keep the door clear
        bx(b, x - 0.24, x + 0.24, y + 0.42, y + 0.45, z - 0.22, z + 0.22, '#aab1b6', { mat: 'metal' });
        bx(b, x - 0.24, x + 0.24, y + 0.5, y + 0.9, z - 0.26, z - 0.235, '#aab1b6', { mat: 'metal' });
      }
      bx(b, r === 2 ? xa + 3.6 : xa + 0.7, xb - 0.9, y + 0.34, y + 0.4, z - 0.03, z + 0.03, '#4b5358');
      for (let x = xa + 4; x < xb - 1; x += 1.7) bx(b, x - 0.03, x + 0.03, y, y + 0.36, z - 0.2, z + 0.2, '#4b5358');
    });
    bx(b, xb - 2.2, xb - 1, y + 2.1, y + 2.75, zi + 0.12, zi + 0.2, '#101214'); // television
    bx(b, xb - 2.15, xb - 1.05, y + 2.14, y + 2.71, zi + 0.2, zi + 0.205, '#3a78b8', { mat: 'lamp' });
    for (let i = 0; i < 3; i++) bx(b, xa + 1 + i * 1.7, xa + 1.5 + i * 1.7, y, y + 0.34, zi + 1.4, zi + 1.65, ['#2f4a6a', '#8a2f2f', '#4f5f34'][i]); // bags left on the floor
    noticeBoard(b, xa + 1.6, y + 1.3, zi + 0.12, 1.6, 0.95, rand);
  },
  booking(b, { xa, xb, zi, zo, y, rand }) {
    // counters run along the window wall, clerks behind
    bx(b, xa + 3, xb - 0.2, y + 0.78, y + 0.84, zo - 1.3, zo - 0.35, '#7b6a58');
    bx(b, xa + 3, xb - 0.2, y, y + 0.78, zo - 0.45, zo - 0.35, '#8c7a66');
    for (let x = xa + 3.8; x < xb - 0.6; x += 1.6) {
      bx(b, x - 0.24, x + 0.24, y + 0.95, y + 1.28, zo - 0.8, zo - 0.76, '#15181a');
      bx(b, x - 0.5, x - 0.3, y + 0.84, y + 1.02, zo - 0.95, zo - 0.65, '#c9c6ba'); // ticket printer
      chair(b, x, y, zo - 1.75, Math.PI, '#35506a');
    }
    almirah(b, xa + 0.8, y, zi + 0.4, '#6d7a86');
    almirah(b, xa + 1.8, y, zi + 0.4, '#77807d');
    noticeBoard(b, xb - 1.8, y + 1.3, zi + 0.12, 2, 1, rand);
  },
  cloak(b, { xa, xb, zi, zo, y, rand }) {
    bx(b, xa + 2.9, xb - 0.3, y, y + 1, zo - 1.5, zo - 1.05, '#7a5b3a');
    for (const [zr, n] of [[zi + 0.45, 3], [zi + 2.1, 3]]) {
      for (let k = 0; k < n; k++) bx(b, xa + 0.4, xb - 0.4, y + 0.15 + k * 0.72, y + 0.19 + k * 0.72, zr - 0.35, zr + 0.35, STEEL);
      for (let x = xa + 0.4; x <= xb - 0.35; x += (xb - xa - 0.8) / 4) bx(b, x - 0.025, x + 0.025, y, y + 2.2, zr - 0.35, zr + 0.35, '#5b6368');
      for (let k = 0; k < n; k++) for (let x = xa + 0.75; x < xb - 0.8; x += 0.62) {
        if (rand() < 0.25) continue;
        const h = 0.28 + rand() * 0.3;
        bx(b, x - 0.2 - rand() * 0.06, x + 0.22, y + 0.19 + k * 0.72, y + 0.19 + k * 0.72 + h, zr - 0.2, zr + 0.2, ['#23364f', '#7a2b2b', '#3c3f42', '#56613a', '#a57a3c', '#254f4a'][Math.floor(rand() * 6)]);
      }
    }
  },
  food(b, { xa, xb, zi, zo, y, rand }) {
    bx(b, xa + 0.4, xb - 0.4, y, y + 0.95, zi + 1.1, zi + 1.6, '#b9432c');
    bx(b, xa + 0.35, xb - 0.35, y + 0.95, y + 1.0, zi + 1.05, zi + 1.7, '#cfd3d2', { mat: 'metal' });
    for (let k = 0; k < 3; k++) {
      bx(b, xa + 0.5, xb - 0.5, y + 1.2 + k * 0.42, y + 1.23 + k * 0.42, zi + 0.12, zi + 0.4, '#d9d4c6');
      for (let x = xa + 0.7; x < xb - 0.6; x += 0.17) b.cylinder({ radius: 0.05, length: 0.2, axis: 'y', position: [x, y + 1.33 + k * 0.42, zi + 0.26], color: ['#c93a22', '#e0a526', '#2f7d4a', '#dfe6ea', '#7c4a26'][Math.floor(rand() * 5)], segments: 7 });
    }
    b.cylinder({ radius: 0.18, length: 0.5, axis: 'y', position: [xa + 1, y + 1.25, zi + 1.35], color: '#c08a30', segments: 14, mat: 'metal' }); // samovar
    for (const x of [xb - 1.4, xb - 3.2]) {
      bx(b, x - 0.45, x + 0.45, y + 0.72, y + 0.75, zo - 2.2, zo - 1.5, '#d8d2c0');
      bx(b, x - 0.04, x + 0.04, y, y + 0.72, zo - 1.89, zo - 1.81, '#3b3f42');
      chair(b, x - 0.75, y, zo - 1.85, -Math.PI / 2, '#a8321f');
      chair(b, x + 0.75, y, zo - 1.85, Math.PI / 2, '#a8321f');
    }
  },
  police(b, { xa, xb, zi, zo, y, rand }) {
    desk(b, (xa + xb) / 2 + 0.8, y, zo - 2.4, 1.5, rand);
    chair(b, (xa + xb) / 2 + 0.8, y, zo - 3.1, Math.PI, '#5a4a30');
    bx(b, xa + 0.3, xa + 2.3, y + 0.42, y + 0.48, zi + 0.2, zi + 0.6, WOOD);
    for (const x of [xa + 0.4, xa + 2.2]) bx(b, x - 0.04, x + 0.04, y, y + 0.42, zi + 0.25, zi + 0.55, WOOD);
    almirah(b, xb - 0.7, y, zi + 0.4, '#5f6b52');
    for (let i = 0; i < 5; i++) b.cylinder({ radius: 0.02, length: 1.0, axis: 'y', position: [xb - 2.2 + i * 0.13, y + 0.95, zi + 0.18], color: '#b98a4c', segments: 6 }); // lathis in a rack
    noticeBoard(b, xa + 1.3, y + 1.35, zi + 0.12, 1.5, 0.9, rand);
  },
  books(b, { xa, xb, zi, zo, y, rand }) {
    for (const [z0, hgt, n] of [[zi + 0.15, 2.5, 6], [zo - 1.2, 1.05, 2]]) {
      const from = z0 > zi + 1 ? xa + 3 : xa + 0.4;
      bx(b, from, xb - 0.4, y, y + 0.35, z0, z0 + 0.45, WOOD);
      for (let k = 0; k < n; k++) {
        const ys = y + 0.35 + (k * (hgt - 0.35)) / n;
        bx(b, from, xb - 0.4, ys, ys + 0.025, z0, z0 + 0.3, WOOD);
        for (let x = from + 0.1, h = 0.2; x < xb - 0.5; x += 0.052, h = 0.17 + rand() * 0.09) bx(b, x - 0.02 - rand() * 0.005, x + 0.023, ys + 0.025, ys + 0.025 + h, z0 + 0.1 + rand() * 0.08, z0 + 0.22, ['#8e3b30', '#b8954a', '#38567a', '#d9d3c3', '#42664f', '#9a5a38', '#5a4560'][Math.floor(rand() * 7)]);
      }
    }
  },
  aid(b, { xa, xb, zi, zo, y, rand }) {
    bx(b, xb - 2.6, xb - 0.6, y + 0.62, y + 0.72, zi + 0.3, zi + 1, '#e8ecec');
    bx(b, xb - 2.55, xb - 0.65, y + 0.72, y + 0.8, zi + 0.32, zi + 0.98, '#8fc0c9');
    for (const x of [xb - 2.5, xb - 0.7]) for (const z of [zi + 0.35, zi + 0.95]) bx(b, x - 0.02, x + 0.02, y, y + 0.62, z - 0.02, z + 0.02, '#c9cfd0');
    almirah(b, xa + 0.8, y, zi + 0.4, '#dfe4e2');
    bx(b, xa + 0.72, xa + 0.88, y + 1.3, y + 1.7, zi + 0.65, zi + 0.66, '#c81e1e');
    bx(b, xa + 0.6, xa + 1.0, y + 1.42, y + 1.58, zi + 0.65, zi + 0.66, '#c81e1e');
    desk(b, (xa + xb) / 2 + 0.3, y, zo - 2.3, 1.4, rand);
    chair(b, (xa + xb) / 2 + 0.3, y, zo - 3, Math.PI, '#3d6a75');
  },
};
const PAINT = { master: ['#dcd6c0', '#6f8a86'], waiting: ['#e6dcc2', '#a0764e'], booking: ['#dfe0d2', '#7d8b95'], cloak: ['#d9d2bd', '#8a7a60'], food: ['#eee0bd', '#a5482f'], police: ['#dad8c8', '#64765a'], books: ['#e6dec8', '#7c5a3c'], aid: ['#e9efec', '#7fb0b2'] };
/** Order of the rooms along platform 1. */
const ORDER = ['waiting', 'master', 'booking', 'food', 'books', 'cloak', 'police', 'aid'];

/**
 * The hollow ground floor from x0 to x1 facing the platform at zF (out = +z), `depth` deep, floor at y, ceiling H above it.
 * look: { wall, trim, door, arch: null|'round'|'pointed', dado }. Adds name signs (atlas keys rm_*) over the doors.
 */
export function platformRange(ctx, { x0, x1, zF, y, H = 4.2, depth = 6, look, from = 0, unit = 9 }) {
  const { b, sign, lights } = ctx;
  const n = Math.max(1, Math.round((x1 - x0) / unit));
  const w = (x1 - x0) / n;
  const zi = zF - depth;
  const zo = zF - 0.35;
  const { wall, trim, door = '#4b6b52', arch = null } = look;
  bx(b, x0, x1, 0, y + 0.004, zi, zF, '#b6aa95', { mat: 'platform' }); // room floors
  for (let x = x0; x < x1; x += 0.8) bx(b, x, x + 0.012, y + 0.004, y + 0.0055, zi, zo, '#7d7362');
  for (let z = zi; z < zo; z += 0.8) bx(b, x0, x1, y + 0.004, y + 0.0055, z, z + 0.012, '#7d7362');
  bx(b, x0, x1, y + H - 0.12, y + H, zi, zF, '#e8e4d8'); // ceiling
  const holes = [];
  const after = [];
  for (let i = 0; i < n; i++) {
    const xa = x0 + i * w;
    const xb = xa + w;
    const kind = ORDER[(i + from) % ORDER.length];
    const rand = seededRandom(Math.round(Math.abs(xa * 13)) + i * 71 + 7);
    const [hi, lo] = PAINT[kind];
    // inside faces of the room: back and side walls, two-tone
    for (const [xs, xe, zs, ze] of [[xa, xb, zi, zi + 0.1], [xa, xa + 0.1, zi, zo], [xb - 0.1, xb, zi, zo]]) {
      bx(b, xs, xe, y, y + 1.25, zs, ze, lo);
      bx(b, xs, xe, y + 1.25, y + H, zs, ze, hi);
      bx(b, xs - 0.006, xe + 0.006, y + 1.23, y + 1.28, zs - 0.006, ze + 0.006, '#4a3a2c');
    }
    FILL[kind](b, { xa, xb, zi, zo, y, rand });
    // ceiling fan and tube lights
    for (const fx of [xa + w * 0.32, xa + w * 0.72]) {
      const fz = (zi + zo) / 2;
      bx(b, fx - 0.015, fx + 0.015, y + H - 0.7, y + H - 0.1, fz - 0.015, fz + 0.015, '#50555a');
      b.cylinder({ radius: 0.1, length: 0.12, axis: 'y', position: [fx, y + H - 0.74, fz], color: '#d8cfb8', segments: 10 });
      for (let k = 0; k < 3; k++) {
        const a = (k * Math.PI * 2) / 3 + fx;
        b.add(new THREE.BoxGeometry(0.58, 0.012, 0.12), { color: '#d8cfb8', position: [fx + Math.cos(a) * 0.38, y + H - 0.78, fz + Math.sin(a) * 0.38], rotation: [0, -a, 0] });
      }
      bx(b, fx - 0.6, fx + 0.6, y + 2.95, y + 3.0, zi + 0.11, zi + 0.16, '#fffbe8', { mat: 'lamp' });
      lights.tubes.push({ x: fx, y: y + 2.9, z: zi + 0.7 });
    }
    // openings: a door, and a wide barred window (the book stall and the refreshment room stand open)
    const dw = 1.5;
    const dh = 2.35;
    const xd = xa + 1.55;
    const open = kind === 'food' || kind === 'books';
    const ww = open ? w - 4 : 3.2;
    const xw = xa + 2.9 + (w - 3.3) / 2;
    const wy = open ? 0.95 : 0.85;
    const wh = open ? 1.55 : 1.5;
    const rise = (q) => (arch === 'round' ? q / 2 : arch ? q * 0.8 : 0);
    const aw = arch ? 1.45 : ww; // arched windows come in pairs
    const wins = arch ? [xw - 0.98, xw + 0.98] : [xw];
    holes.push([xd - dw / 2, xd + dw / 2, y, y + dh + rise(dw) * (arch ? 1 : 0)]);
    for (const x of wins) holes.push([x - aw / 2, x + aw / 2, y + wy, y + wy + wh - (arch ? 0.25 : 0) + rise(aw)]);
    after.push(() => {
      if (arch) {
        archTop(b, xd, y + dh, dw, zo, zF, wall, arch);
        for (const x of wins) archTop(b, x, y + wy + wh - 0.25, aw, zo, zF, wall, arch);
      }
      surround(b, xd, y, dw, dh, zF, 1, trim, arch, 0.16, 0.08);
      for (const x of wins) {
        surround(b, x, y + wy, aw, wh - (arch ? 0.25 : 0), zF, 1, trim, arch, 0.14, 0.08);
        bx(b, x - aw / 2 - 0.2, x + aw / 2 + 0.2, y + wy - 0.1, y + wy, zo, zF + 0.16, trim);
        if (!open) {
          for (let v = x - aw / 2 + 0.12; v < x + aw / 2; v += 0.13) bx(b, v - 0.008, v + 0.008, y + wy, y + wy + wh - 0.1 + (arch ? 0.3 : 0), zF - 0.14, zF - 0.124, '#3e4448');
          for (const k of [0.45, 0.95]) bx(b, x - aw / 2, x + aw / 2, y + wy + k, y + wy + k + 0.03, zF - 0.145, zF - 0.12, '#3e4448');
        }
      }
      // door leaves folded back into the room
      for (const s of [-1, 1]) {
        bx(b, xd + s * (dw / 2) - 0.025, xd + s * (dw / 2) + 0.025, y + 0.02, y + dh - 0.02, zo - 0.72, zo, door);
        for (const k of [0.25, 1.3]) bx(b, xd + s * (dw / 2) - 0.035, xd + s * (dw / 2) + 0.035, y + k, y + k + 0.8, zo - 0.62, zo - 0.1, '#3f5a46');
      }
      bx(b, xd - dw / 2, xd + dw / 2, y, y + 0.02, zo, zF + 0.02, '#8a7f6c'); // worn stone threshold
      // the name of the room: over the door and on a plate standing out from the wall
      const sy = y + dh + rise(dw) + 0.42;
      sign(`rm_${kind}`, { w: 2.0, h: 0.44, pos: [xd, Math.min(sy, y + H - 0.3), zF + 0.1], rotY: 0, double: false });
      bx(b, xd + 1.13, xd + 1.17, y + 2.5, y + 2.56, zF, zF + 1.2, '#3b4045');
      sign(`rm_${kind}`, { w: 1.1, h: 0.242, pos: [xd + 1.15, y + 2.36, zF + 0.62], rotY: Math.PI / 2, double: true, gap: 0.012 });
      // conduit, switch box and a poster or notice board between the openings
      bx(b, xb - 0.32, xb - 0.28, y + 1.4, y + H - 0.2, zF, zF + 0.03, '#d2ccbb');
      bx(b, xb - 0.42, xb - 0.18, y + 1.2, y + 1.5, zF, zF + 0.09, '#b7bcbb');
    });
  }
  wallX(b, x0, x1, y, y + H, zo, zF, holes, wall);
  // dado of glazed tiles along the platform, as stations have against paan stains
  const dado = look.dado ?? '#8c5a43';
  const doors = holes.filter((h) => h[2] === y).map((h) => [h[0] - 0.16, h[1] + 0.16]);
  let x = x0;
  for (const [a, c] of [...doors, [x1, x1]]) {
    if (a > x) {
      bx(b, x, a, y, y + 0.72, zF, zF + 0.02, dado);
      bx(b, x, a, y + 0.72, y + 0.78, zF, zF + 0.035, '#3a2f2a');
      for (let t = x + 0.3; t < a; t += 0.3) bx(b, t - 0.004, t + 0.004, y, y + 0.72, zF + 0.02, zF + 0.022, '#3d2a22');
      for (const t of [0.24, 0.48]) bx(b, x, a, y + t - 0.004, y + t + 0.004, zF + 0.02, zF + 0.022, '#3d2a22');
    }
    x = c;
  }
  for (const f of after) f();
}
