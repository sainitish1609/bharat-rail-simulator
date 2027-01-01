// Station buildings of the Realistic look: clean, finished and furnished inside. Shapes after photos (docs/ASSET_CREDITS.md):
//   ramagundam    the rebuilt station: wood-clad porch on piers, pale panel wings with pierced screens, gold letters, garden,
//                 vaulted walkway, white Kakatiya-style gateway (the owner's photos)
//   nagpur        sandstone front: arcade below, paired windows above, stepped gable with clock, steam engine on a plinth
//   secunderabad  the well-known fort-like front (pulled down in 2025, its replacement is still being built), freshly painted
//   city          every other big station, in the colours of its state; wayside = the small ones
// Every building has a hall you can walk through and furnished rooms along platform 1 (stationRooms.js). Everything merges
// into the station's meshes. Original geometry; sizes are estimates from photos.
import * as THREE from 'three';
import { TRACK } from '../config/gameConfig.js';
import { bx, platformRange, windowUnit, wallX, archTop, surround } from './stationRooms.js';
import { cultureFor } from './stationCulture.js';
import { park, roofClutter } from './stationLook.js';
import { seededRandom } from './geometry.js';

const PT = TRACK.railTop + 0.76; // = PLATFORM_TOP; worked out here because stationBuild.js imports this file
export const ROOM_H = 4.3;
const G = PT + ROOM_H; // top of the ground storey
const DEPTH = 6.2;

// ---------------------------------------------------------------- small parts
/** Boards with slightly different shades: wood cladding (along x) on a wall or soffit. */
function wood(b, x0, x1, y0, y1, z0, z1, seed = 1, base = [0xb0, 0x62, 0x3e]) {
  const rand = seededRandom(seed * 131 + 3);
  const tone = () => {
    const k = 0.9 + rand() * 0.2;
    return `#${base.map((v) => Math.min(255, Math.round(v * k)).toString(16).padStart(2, '0')).join('')}`;
  };
  const flat = Math.abs(y1 - y0) < 0.3;
  const [a0, a1] = flat ? [z0, z1] : [y0, y1];
  const lo = Math.min(a0, a1);
  const hi = Math.max(a0, a1);
  const along = Math.abs(x1 - x0) > 0.5;
  for (let t = lo; t < hi - 0.01; t += 0.6) {
    const e = Math.min(hi, t + (flat ? 0.6 : 0.588));
    if (!along) { bx(b, x0, x1, t, e, z0, z1, tone()); continue; }
    for (let x = x0 - rand() * 2; x < x1 - 0.01; x += 2.4) {
      const xa = Math.max(x0, x);
      const xb = Math.min(x1, x + 2.4);
      if (xb - xa < 0.02) continue;
      if (flat) bx(b, xa, xb, y0, y1, t, e, tone());
      else bx(b, xa, xb, t, e, z0, z1, tone());
    }
  }
}
/** Tall pale panels side by side. */
function panels(b, x0, x1, y0, y1, z0, z1, seed = 1, base = 0xd6) {
  const rand = seededRandom(seed * 57 + 11);
  for (let x = x0; x < x1 - 0.01; x += 0.9) {
    const v = Math.round(base * (0.94 + rand() * 0.1));
    bx(b, x, Math.min(x1, x + 0.888), y0, y1, z0, z1, `rgb(${Math.min(255, v + 3)},${Math.min(255, v + 2)},${v - 6})`);
  }
  for (let y = y0 + 2.4; y < y1 - 0.5; y += 2.4) bx(b, x0, x1, y, y + 0.02, z1 > z0 ? z0 - 0.004 : z1 - 0.004, Math.max(z0, z1) + 0.004, '#8f8d86');
}
const gold = '#c9a24a';
function ball(b, x, y, z, r, col, sy = 1) {
  b.add(new THREE.SphereGeometry(r, 10, 7), { color: col, position: [x, y, z], scale: [1, sy, 1] });
}
/** An areca or date palm: ringed trunk, arching fronds with leaflets. */
function palm(b, x, z, h, seed) {
  const rand = seededRandom(seed * 91 + 7);
  for (let i = 0; i < 6; i++) b.cylinder({ radius: 0.13 - i * 0.008, length: h / 6 - 0.02, axis: 'y', position: [x, (h / 6) * (i + 0.5), z], color: i % 2 ? '#8a7558' : '#7a674d', segments: 8 });
  const n = 11;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rand() * 0.3;
    const L = h * (0.42 + rand() * 0.12) + 0.5;
    const pos = [];
    const at = (t) => [Math.cos(a) * L * t, h + L * (0.75 * t - 1.05 * t * t), Math.sin(a) * L * t];
    for (let k = 1; k <= 10; k++) {
      const p = at(k / 10);
      const q = at((k - 1) / 10);
      const w = L * 0.2 * Math.sin(Math.min(1, 0.25 + k / 11) * Math.PI * 0.86) + 0.05;
      for (const s of [-1, 1]) {
        const sx = -Math.sin(a) * s * w;
        const sz = Math.cos(a) * s * w;
        const tri = [[q[0], q[1], q[2]], [p[0], p[1], p[2]], [p[0] + sx + Math.cos(a) * 0.12, p[1] - w * 0.35, p[2] + sz + Math.sin(a) * 0.12]];
        for (const o of [[0, 1, 2], [2, 1, 0]]) for (const j of o) pos.push(tri[j][0] + x, tri[j][1], tri[j][2] + z);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    b.add(g, { color: ['#5f8a32', '#6f9a3a', '#4f7a2c'][i % 3] });
  }
}
/** A clipped hedge: many small leaves standing up out of a green body. */
function hedge(b, x0, x1, z0, z1, h, seed) {
  const rand = seededRandom(seed * 17 + 5);
  bx(b, x0, x1, 0.1, h * 0.55, z0, z1, '#3d5f28');
  const pos = [];
  const n = Math.min(900, Math.round((x1 - x0) * Math.abs(z1 - z0) * 26));
  for (let i = 0; i < n; i++) {
    const x = x0 + rand() * (x1 - x0);
    const z = z0 + rand() * (z1 - z0);
    const a = rand() * 6.28;
    const l = h * (0.75 + rand() * 0.45);
    const lean = 0.16 + rand() * 0.16;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const P = [[x - s * 0.035, h * 0.3, z + c * 0.035], [x + s * 0.035, h * 0.3, z - c * 0.035], [x + c * lean, l, z + s * lean]];
    for (const o of [[0, 1, 2], [2, 1, 0]]) for (const j of o) pos.push(...P[j]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const nn = new Float32Array(pos.length);
  for (let i = 1; i < nn.length; i += 3) nn[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
  b.add(g, { color: '#6d9440' });
}
function kerb(b, x0, x1, z, d = 0.22) {
  for (let x = x0, i = 0; x < x1 - 0.01; x += 0.9, i++) bx(b, x, Math.min(x1, x + 0.9), 0, 0.3, z - d / 2, z + d / 2, i % 2 ? '#1d1d1b' : '#f2bd16');
}
/** Round-headed garden lamp on a brown pole with a brass collar. */
function gardenLamp(b, lights, x, z, h = 5.4) {
  b.cylinder({ radius: 0.07, length: h, axis: 'y', position: [x, h / 2, z], color: '#3a261d', segments: 10 });
  b.cylinder({ radius: 0.16, length: 0.3, axis: 'y', position: [x, 0.15, z], color: '#e7e3d8', segments: 10 });
  b.cylinder({ radiusTop: 0.1, radiusBottom: 0.13, length: 0.3, axis: 'y', position: [x, h * 0.3, z], color: gold, segments: 10 });
  b.cylinder({ radius: 0.36, length: 0.07, axis: 'y', position: [x, h + 0.03, z], color: '#33231b', segments: 18 });
  b.cylinder({ radius: 0.3, length: 0.03, axis: 'y', position: [x, h - 0.02, z], color: '#fff3d8', segments: 18, mat: 'lamp' });
  lights.posts.push({ x, y: h - 0.1, z });
}
/** White vaulted walkway from z0 to z1 (along z) centred on x. */
function walkway(b, lights, x, z0, z1) {
  const lo = Math.min(z0, z1);
  const hi = Math.max(z0, z1);
  bx(b, x - 2.6, x + 2.6, 0, 0.16, lo, hi, '#8f8a80');
  bx(b, x - 2.4, x + 2.4, 0.16, 0.17, lo, hi, '#9a4337');
  bx(b, x - 1.1, x + 1.1, 0.17, 0.178, lo, hi, '#c9953c');
  for (let z = lo + 0.4; z < hi; z += 0.4) bx(b, x - 2.4, x + 2.4, 0.178, 0.1795, z, z + 0.012, '#6e3329');
  for (let z = lo + 0.6; z <= hi - 0.4; z += 3) {
    for (const s of [-1, 1]) {
      b.cylinder({ radius: 0.085, length: 2.75, axis: 'y', position: [x + s * 2.1, 1.5, z], color: '#eef0f0', segments: 10 });
      b.cylinder({ radiusTop: 0.09, radiusBottom: 0.2, length: 0.28, axis: 'y', position: [x + s * 2.1, 0.3, z], color: '#eef0f0', segments: 10 });
    }
    for (let k = 0; k < 8; k++) {
      const p = (q) => [x - 2.5 + (5 * q) / 8, 2.85 + Math.sin((q / 8) * Math.PI) * 0.72, z];
      b.beam(p(k), p(k + 1), 0.08, 0.1, '#e4e7e7');
    }
    bx(b, x - 0.5, x + 0.5, 3.44, 3.47, z + 1.4, z + 1.5, '#fffbea', { mat: 'lamp' });
  }
  const arc = new THREE.CylinderGeometry(4.7, 4.7, hi - lo, 12, 1, true, -0.58, 1.16);
  arc.rotateX(-Math.PI / 2).rotateZ(Math.PI);
  for (const turn of [0, 1]) {
    const g = new THREE.BufferGeometry();
    const pos = [];
    for (let k = 0; k < 10; k++) {
      const p = (q) => [x - 2.75 + (5.5 * q) / 10, 2.93 + Math.sin((q / 10) * Math.PI) * 0.74 + turn * 0.03];
      const [a, c] = [p(k), p(k + 1)];
      const Q = [[a[0], a[1], lo - 0.3], [c[0], c[1], lo - 0.3], [c[0], c[1], hi + 0.3], [a[0], a[1], hi + 0.3]];
      for (const j of turn ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) pos.push(...Q[j]);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    b.add(g, { color: turn ? '#e9ecec' : '#f3f4f2' });
  }
  arc.dispose();
}
/** The white gateway: paired ribbed pillars, a beam with hanging buds, a row of little arches and a medallion. */
function gateway(b, ctx, x, z, half = 9) {
  const W = '#f1efe8';
  for (const s of [-1, 1]) for (const k of [0, 1.35]) {
    const px = x + s * (half + k);
    bx(b, px - 0.75, px + 0.75, 0, 0.7, z - 0.75, z + 0.75, W);
    bx(b, px - 0.78, px + 0.78, 0, 0.22, z - 0.78, z + 0.78, '#a5322a');
    bx(b, px - 0.46, px + 0.46, 0.7, 7, z - 0.46, z + 0.46, W);
    for (const y of [1.5, 1.75, 2, 3.9, 4.15, 4.4, 5.7, 5.9, 6.1, 6.3, 6.5]) bx(b, px - 0.46 - (y > 5.6 ? 0.06 + (y - 5.6) * 0.2 : 0.1), px + 0.46 + (y > 5.6 ? 0.06 + (y - 5.6) * 0.2 : 0.1), y, y + 0.1, z - 0.6, z + 0.6, W);
    for (let i = 0; i < 5; i++) bx(b, px - 0.5 + i * 0.07, px + 0.5 - i * 0.07, 8.3 + i * 0.28, 8.52 + i * 0.28, z - 0.5 + i * 0.07, z + 0.5 - i * 0.07, W);
    ball(b, px, 9.85, z, 0.16, W, 1.4);
  }
  const e = half + 2.6;
  bx(b, x - e, x + e, 7, 7.25, z - 0.7, z + 0.7, W);
  bx(b, x - e + 0.3, x + e - 0.3, 7.25, 8.1, z - 0.5, z + 0.5, W);
  bx(b, x - e, x + e, 8.1, 8.3, z - 0.68, z + 0.68, W);
  for (let q = x - half + 1.1; q < x + half - 0.8; q += 0.85) b.cylinder({ radiusTop: 0.17, radiusBottom: 0.02, length: 0.42, axis: 'y', position: [q, 6.79, z], color: W, segments: 10 });
  for (let q = x - half + 1.2; q < x + half - 1; q += 0.62) {
    if (Math.abs(q - x) < 0.95) continue;
    bx(b, q - 0.07, q + 0.07, 8.3, 8.72, z - 0.1, z + 0.1, W);
    b.add(new THREE.TorusGeometry(0.2, 0.075, 6, 12), { color: W, position: [q, 8.88, z] });
  }
  bx(b, x - half + 1, x + half - 1, 9.08, 9.18, z - 0.14, z + 0.14, W);
  b.cylinder({ radius: 0.85, length: 0.3, axis: 'z', position: [x, 9.0, z], color: W, segments: 28 });
  b.cylinder({ radius: 0.68, length: 0.34, axis: 'z', position: [x, 9.0, z], color: '#a5322a', segments: 28 });
  b.cylinder({ radius: 0.44, length: 0.38, axis: 'z', position: [x, 9.0, z], color: W, segments: 24 });
  ball(b, x, 10.02, z, 0.16, W, 1.6);
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
    const q = (k) => [x + s * (half + 1.9 + Math.sin((k / 6) * Math.PI) * 0.75), 4.9 + k * 0.35, z];
    b.beam(q(i), q(i + 1), 0.3, 0.24, W); // the curled bracket outside each pair
  }
  for (const [dz, r] of [[-0.53, Math.PI], [0.53, 0]]) ctx.sign('gateName', { w: 9, h: 0.72, pos: [x, 7.68, z + dz], rotY: r, double: false });
}
/** The marigold and mango-leaf garland over a doorway from xa to xb. */
export function garland(b, xa, xb, y, z, col) {
  const n = Math.round((xb - xa) / 0.1);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const sag = 0.16 * Math.abs(Math.sin(t * Math.PI * Math.max(2, Math.round((xb - xa) / 1.6))));
    b.add(new THREE.SphereGeometry(0.05, 6, 4), { color: i % 7 === 3 ? '#b8321d' : col, position: [xa + (xb - xa) * t, y - sag, z] });
    if (i % 5 === 0) b.add(new THREE.ConeGeometry(0.05, 0.22, 4), { color: '#4f7a2c', position: [xa + (xb - xa) * t, y - sag - 0.14, z], rotation: [Math.PI, 0, 0], scale: [1, 1, 0.3] });
  }
  for (const x of [xa, xb]) for (let k = 0; k < 7; k++) b.add(new THREE.SphereGeometry(0.05, 6, 4), { color: k % 3 === 2 ? '#b8321d' : col, position: [x, y - 0.1 - k * 0.11, z] });
}
/** A steam engine on a plinth (green tender engine, as shown outside Nagpur station). */
function steamEngine(b, x, z, y = 1.5) {
  const K = '#15191a';
  const Gn = '#1f5a3c';
  bx(b, x - 9, x + 9, 0, y - 0.25, z - 1.4, z + 1.4, '#8d8476');
  bx(b, x - 9.3, x + 9.3, y - 0.25, y, z - 1.7, z + 1.7, '#4e4a44');
  for (const s of [-1, 1]) bx(b, x - 9, x + 9, y, y + 0.14, z + s * 0.5 - 0.04, z + s * 0.5 + 0.04, '#6b4a38');
  const c = (r, l, px, py, col, seg = 20) => b.cylinder({ radius: r, length: l, axis: 'x', position: [x + px, y + py, z], color: col, segments: seg });
  bx(b, x - 7.4, x + 2.4, y + 0.85, y + 1.05, z - 0.95, z + 0.95, K);
  c(0.78, 5.2, -3.8, 1.95, '#2a3032');
  c(0.84, 1.3, -6.7, 1.95, K);
  c(0.6, 0.1, -7.4, 1.95, '#8e9698');
  for (const q of [-5.6, -4.3, -3, -1.8]) c(0.8, 0.07, q, 1.95, '#b08a3a');
  b.cylinder({ radiusTop: 0.3, radiusBottom: 0.22, length: 0.75, axis: 'y', position: [x - 6.7, y + 3.05, z], color: K, segments: 14 });
  ball(b, x - 4.4, y + 2.78, z, 0.34, '#b08a3a', 0.9);
  ball(b, x - 2.6, y + 2.74, z, 0.28, Gn, 0.9);
  bx(b, x - 1.3, x + 1.0, y + 1.0, y + 3.1, z - 1.15, z + 1.15, Gn);
  bx(b, x - 1.5, x + 1.4, y + 3.1, y + 3.22, z - 1.3, z + 1.3, K);
  for (const s of [-1, 1]) {
    bx(b, x - 0.6, x + 0.3, y + 2.15, y + 2.75, z + s * 1.15, z + s * 1.165, '#11181b');
    bx(b, x - 1.25, x + 0.95, y + 1.1, y + 1.16, z + s * 1.15, z + s * 1.17, '#d9b74c');
    b.cylinder({ radius: 0.3, length: 0.9, axis: 'x', position: [x - 6.4, y + 0.85, z + s * 0.95], color: K, segments: 14 });
    for (const [q, r] of [[-5.2, 0.36], [-3.9, 0.62], [-2.5, 0.62], [-1.1, 0.62], [3, 0.42], [4.3, 0.42], [6.3, 0.42], [7.4, 0.42]]) {
      const wh = new THREE.TorusGeometry(r - 0.05, 0.06, 6, 22);
      b.add(wh, { color: K, position: [x + q, y + 0.14 + r, z + s * 0.72] });
      for (let k = 0; k < 6; k++) b.add(new THREE.BoxGeometry(0.05, (r - 0.05) * 2, 0.05), { color: '#a5322a', position: [x + q, y + 0.14 + r, z + s * 0.72], rotation: [0, 0, (k * Math.PI) / 6] });
      b.cylinder({ radius: 0.1, length: 0.16, axis: 'z', position: [x + q, y + 0.14 + r, z + s * 0.74], color: '#8e9698', segments: 10 });
    }
    b.beam([x - 6, y + 0.75, z + s * 0.9], [x - 2.5, y + 0.62, z + s * 0.9], 0.06, 0.12, '#9aa3a6');
    b.beam([x - 3.9, y + 0.6, z + s * 0.86], [x - 1.1, y + 0.6, z + s * 0.86], 0.06, 0.11, '#b8c0c2');
    bx(b, x - 7.2, x - 1.3, y + 1.35, y + 1.4, z + s * 0.8, z + s * 1.1, K);
  }
  bx(b, x + 1.9, x + 8.2, y + 1.0, y + 2.55, z - 1.15, z + 1.15, Gn);
  bx(b, x + 2, x + 5.5, y + 2.5, y + 2.75, z - 0.95, z + 0.95, '#171717');
  for (const s of [-1, 1]) for (const yy of [1.12, 2.4]) bx(b, x + 2, x + 8.1, y + yy, y + yy + 0.05, z + s * 1.15, z + s * 1.17, '#d9b74c');
  bx(b, x - 7.75, x - 7.5, y + 0.75, y + 1.05, z - 1.15, z + 1.15, '#a5322a');
  for (let q = x - 9.1; q <= x + 9.2; q += 1.5) for (const s of [-1, 1]) b.cylinder({ radius: 0.03, length: 0.8, axis: 'y', position: [q, y + 0.4, z + s * 1.62], color: '#d8d4c6', segments: 6 });
  for (const s of [-1, 1]) bx(b, x - 9.1, x + 9.2, y + 0.76, y + 0.8, z + s * 1.62 - 0.02, z + s * 1.62 + 0.02, '#d8d4c6');
}

/** Broad granite steps from the road up to the hall, with a ramp at one side, handrails and yellow nosings. */
function steps(b, x0, x1, zC) {
  const n = Math.round(PT / 0.15);
  const ramp = x1 - 2;
  for (let i = 0; i < n; i++) {
    const y = PT - (i * PT) / n;
    bx(b, x0, ramp, 0, y, zC - (i + 1) * 0.32, zC - i * 0.32, '#b7b0a4', { mat: 'hall' });
    bx(b, x0, ramp, y, y + 0.004, zC - (i + 1) * 0.32, zC - (i + 1) * 0.32 + 0.05, '#e0b02c');
  }
  const run = n * 0.32;
  b.add(new THREE.BoxGeometry(1.9, 0.12, Math.hypot(run, PT)), { color: '#a39b8d', position: [ramp + 1, PT / 2 - 0.06, zC - run / 2], rotation: [-Math.atan2(PT, run), 0, 0] });
  for (const x of [x0 + 0.1, (x0 + ramp) / 2, ramp, x1]) {
    for (const h of [0.55, 0.9]) b.beam([x, PT + h, zC], [x, h, zC - run], 0.045, 0.045, '#c3c9cc');
    for (const t of [0, 0.5, 1]) bx(b, x - 0.025, x + 0.025, PT * (1 - t) - 0.1, PT * (1 - t) + 0.9, zC - run * t - 0.025, zC - run * t + 0.025, '#c3c9cc');
  }
}

// ---------------------------------------------------------------- the hall through the building
/**
 * The concourse from the city side zC to the platform zP, x0…x1: polished floor with the local medallion, tactile path,
 * coffered ceiling, clad columns, wall pictures, train board, gates, benches, help desk and planters.
 */
export function concourse(ctx, { x0, x1, zP, zC, clad = null, wall = '#ece8de' }) {
  steps(ctx.b, x0 + 0.5, x1 - 0.5, zC);
  const { b, sign, lights, culture } = ctx;
  const w = x1 - x0;
  const xm = (x0 + x1) / 2;
  const H = G - 0.12;
  const post = clad ?? culture.band[0];
  bx(b, x0, x1, 0, PT + 0.004, zC, zP, '#77736c', { mat: 'hall' });
  for (const s of [0, 1]) bx(b, s ? x1 - 0.5 : x0, s ? x1 : x0 + 0.5, PT + 0.004, PT + 0.008, zC, zP, '#3b3734', { mat: 'hall' });
  // tactile path
  for (let z = zC + 0.3; z < zP; z += 0.31) bx(b, xm + w * 0.22, xm + w * 0.22 + 0.3, PT + 0.005, PT + 0.014, z, z + 0.3, '#e3b22a');
  const art = Math.min(w - 2, 4.4, zP - zC - 2);
  sign('floorArt', { w: art, h: art, pos: [xm, PT + 0.0095, (zP + zC) / 2], flat: true });
  // ceiling: white coffers with round downlights
  bx(b, x0, x1, H - 0.02, H + 0.12, zC, zP, '#f1efe9');
  for (let x = x0; x <= x1 + 0.01; x += w / Math.round(w / 1.8)) bx(b, x - 0.05, x + 0.05, H - 0.24, H, zC, zP, '#e2dfd6');
  const nz = Math.max(2, Math.round((zP - zC) / 1.8));
  for (let i = 0; i <= nz; i++) bx(b, x0, x1, H - 0.24, H, zC + ((zP - zC) * i) / nz - 0.05, zC + ((zP - zC) * i) / nz + 0.05, '#e2dfd6');
  for (let x = x0 + 1.8; x < x1 - 1; x += 3.6) for (let z = zC + 1.8; z < zP - 1; z += 3.6) {
    b.cylinder({ radius: 0.13, length: 0.03, axis: 'y', position: [x, H - 0.04, z], color: '#fff6e0', segments: 14, mat: 'lamp' });
    lights.tubes.push({ x, y: H - 0.1, z });
  }
  // side walls: stone below, pictures of the region above
  for (const [xa, xb, r] of [[x0, x0 + 0.25, Math.PI / 2], [x1 - 0.25, x1, -Math.PI / 2]]) {
    bx(b, xa, xb, PT, PT + 1.05, zC, zP, '#8f877b');
    bx(b, xa, xb, PT + 1.05, H, zC, zP, wall);
    bx(b, xa - 0.01, xb + 0.01, PT + 1.05, PT + 1.1, zC, zP, gold);
    const len = Math.min(6.4, zP - zC - 1.2);
    sign(r > 0 ? 'mural0' : 'mural1', { w: len, h: len * 0.375, pos: [r > 0 ? xb + 0.03 : xa - 0.03, PT + 2.45, (zP + zC) / 2], rotY: r, double: false });
  }
  // columns at both mouths of the hall
  const bays = Math.max(1, Math.round(w / 6));
  for (let i = 0; i <= bays; i++) {
    const x = x0 + (w * i) / bays;
    for (const z of [zC + 0.35, zP - 0.35]) {
      if (clad) wood(b, x - 0.4, x + 0.4, PT, H, z - 0.35, z + 0.35, i + Math.abs(z), [0xb0, 0x62, 0x3e]);
      else bx(b, x - 0.35, x + 0.35, PT, H, z - 0.3, z + 0.3, post);
      bx(b, x - 0.46, x + 0.46, PT, PT + 0.3, z - 0.41, z + 0.41, '#2f2b29');
      bx(b, x - 0.42, x + 0.42, H - 0.5, H - 0.42, z - 0.37, z + 0.37, gold);
    }
  }
  // beam over the platform mouth: welcome picture, garland, train board
  bx(b, x0, x1, H - 0.95, H, zP - 0.55, zP - 0.15, clad ? '#9c5636' : post);
  if (w > 9) sign('mural2', { w: 6.2, h: 2.325 * 0.36, pos: [xm, H - 0.5, zP - 0.57], rotY: Math.PI, double: false });
  sign('welcome', { w: Math.min(5.2, w - 2), h: Math.min(5.2, w - 2) * 0.16, pos: [xm, H - 0.5, zC - (clad ? 0.5 : 0.04)], rotY: Math.PI, double: false });
  bx(b, x0, x1, H - 0.95, H, zC, zC + 0.4, clad ? '#9c5636' : post);
  garland(b, x0 + 0.6, x1 - 0.6, H - 0.98, zC - 0.05, culture.flowers);
  garland(b, x0 + 0.6, x1 - 0.6, H - 0.98, zP - 0.12, culture.flowers);
  // ticket gates in brushed steel, railings, benches, a help desk with plants
  for (let i = 0; i < 4; i++) {
    const x = xm - w * 0.3 + i * 0.95;
    bx(b, x - 0.1, x + 0.1, PT, PT + 1.0, zC + 1.4, zC + 2.7, '#bcc3c6', { mat: 'metal' });
    bx(b, x - 0.09, x + 0.09, PT + 1.0, PT + 1.03, zC + 1.4, zC + 2.7, '#1b1f22');
    if (i < 3) bx(b, x + 0.12, x + 0.83, PT + 0.45, PT + 0.85, zC + 2.0, zC + 2.02, '#c8502a');
    bx(b, x - 0.05, x + 0.05, PT + 1.03, PT + 1.05, zC + 1.5, zC + 1.6, '#4be07a', { mat: 'lamp' });
  }
  for (const s of [-1, 1]) {
    const x = s < 0 ? x0 + 0.75 : x1 - 0.75;
    for (let z = zC + 1.6; z < zP - 1.6; z += 0.58) {
      bx(b, x - 0.22, x + 0.22, PT + 0.42, PT + 0.45, z - 0.25, z + 0.25, '#b9c0c4', { mat: 'metal' });
      bx(b, x + s * 0.22, x + s * 0.25, PT + 0.5, PT + 0.9, z - 0.25, z + 0.25, '#b9c0c4', { mat: 'metal' });
    }
    bx(b, x - 0.03, x + 0.03, PT + 0.34, PT + 0.42, zC + 1.4, zP - 1.7, '#4a5156');
    for (const z of [zC + 1.1, zP - 1.1]) {
      bx(b, x - 0.28, x + 0.28, PT, PT + 0.5, z - 0.28, z + 0.28, '#f0ede4');
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * Math.PI * 2;
        b.beam([x, PT + 0.48, z], [x + Math.cos(a) * 0.34, PT + 1.15 + (k % 3) * 0.16, z + Math.sin(a) * 0.34], 0.09, 0.02, k % 2 ? '#4f8a3a' : '#3b7030');
      }
    }
  }
  sign('totem', { w: 1.0, h: 2.35, pos: [xm + w * 0.34, PT + 1.25, zC + 0.9], rotY: Math.PI, double: true, gap: 0.06 });
  bx(b, xm + w * 0.34 - 0.52, xm + w * 0.34 + 0.52, PT, PT + 2.45, zC + 0.85, zC + 0.95, '#23272b');
  b.floor?.blocks.push([x0, x1, zC, zP - 1]);
}

/** Ground storey behind platform 1: rooms on both sides of the hall, the back of the building, and paving to the platform. */
export function interior(ctx, { x0, x1, zP, zC, hall, look, clad = null }) {
  const { b, zBack } = ctx;
  const [h0, h1] = hall;
  if (h0 > x0 + 4) platformRange(ctx, { x0, x1: h0, zF: zP, y: PT, H: ROOM_H, depth: DEPTH, look, from: 0 });
  if (h1 < x1 - 4) platformRange(ctx, { x0: h1, x1, zF: zP, y: PT, H: ROOM_H, depth: DEPTH, look, from: 3 });
  concourse(ctx, { x0: h0, x1: h1, zP, zC, clad });
  for (const [a, c] of [[x0, h0], [h1, x1]]) if (c - a > 0.2) bx(b, a, c, 0, G, zC, zP - DEPTH, look.wall);
  if (zBack > zP) bx(b, x0, x1, 0, PT, zP, zBack + 0.02, '#c4bdb0', { mat: 'platform' });
}

/** Upper storeys as a solid block with real windows on both long sides. `rows`: [{ y, h, w, step, arch, style }] */
function storeys(b, { x0, x1, y0 = G, y1, zP, zC, wall, trim, rows, frame, skip = [] }) {
  bx(b, x0, x1, y0, y1, zC, zP, wall);
  for (const [z, out] of [[zP, 1], [zC, -1]]) for (const r of rows) {
    const n = Math.max(1, Math.floor((x1 - x0 - 1.5) / r.step));
    const s = (x1 - x0) / n;
    for (let i = 0; i < n; i++) {
      const x = x0 + (i + 0.5) * s;
      if (skip.some(([a, c, side]) => x > a && x < c && (!side || side === out))) continue;
      const seed = Math.abs(Math.sin(x * 12.9 + r.y * 7.7 + out * 3)) % 1;
      windowUnit(b, x, r.y, r.w, r.h, z, out, { arch: r.arch, style: r.style ?? 'casement', shade: !!r.shade && !r.arch, trim, frame, seed, kind: seed < 0.6 ? 0 : seed < 0.85 ? 2 : 3 });
    }
  }
}
function battlements(b, x0, x1, y, z, col, { w = 0.9, gap = 0.7, h = 0.8, d = 0.35 } = {}) {
  bx(b, x0, x1, y, y + 0.45, z - d / 2, z + d / 2, col);
  for (let x = x0; x < x1 - w * 0.6; x += w + gap) {
    bx(b, x, x + w, y + 0.45, y + 0.45 + h * 0.6, z - d / 2, z + d / 2, col);
    b.prism([[x, y + 0.45 + h * 0.6], [x + w, y + 0.45 + h * 0.6], [x + w / 2, y + 0.45 + h]], z - d / 2, z + d / 2, col);
  }
}

// ---------------------------------------------------------------- forecourt and garden
/** Everything in front of the building on the city side: road, drop-off, garden beds, walkway, lamps, parked cars, autos. */
function forecourt(ctx, zC, { half = 62, depth = 46, porch = 0, walk = true, gate = true } = {}) {
  const { b, lights } = ctx;
  b.front = true;
  const rand = seededRandom(Math.round(half * 31 + depth));
  const z0 = zC - depth;
  bx(b, -half, half, 0, 0.05, z0, zC, '#4f4f4d', { mat: 'asphalt' });
  const near = zC - porch - 3.2; // pavement along the front
  bx(b, -half, half, 0, 0.14, zC - 1.8, zC, '#c9a98a');
  // two garden beds either side of the walk
  const g1 = near - 7.5;
  const g0 = g1 - 9;
  for (const s of [-1, 1]) {
    const xa = s < 0 ? -half + 6 : 5.5;
    const xb = s < 0 ? -5.5 : half - 6;
    bx(b, xa, xb, 0, 0.16, g0, g1, '#6e9a45', { mat: 'asphalt' });
    bx(b, xa, xb, 0, 0.165, g0 + 3.6, g0 + 5, '#c98a62');
    kerb(b, xa, xb, g0);
    kerb(b, xa, xb, g1);
    hedge(b, xa + 0.3, xb - 0.3, g0 + 0.3, g0 + 1.2, 0.72, s + 3);
    hedge(b, xa + 0.3, xb - 0.3, g1 - 0.9, g1 - 0.25, 0.5, s + 7);
    for (let x = xa + 4, i = 0; x < xb - 2; x += 8.5, i++) {
      palm(b, x, g0 + 2.6, 3.2 + rand() * 1.5, i * 3 + s + 10);
      gardenLamp(b, lights, x + 4.2, g0 + 6.3, 4.6);
      for (let k = 0; k < 5; k++) ball(b, x - 1 + k * 0.55, 0.34, g0 + 6.9 + (k % 2) * 0.3, 0.22, ['#d8452f', '#f0a21c', '#f3efe2', '#d84f86'][(i + k) % 4], 0.85); // flower clumps
    }
  }
  if (walk) walkway(b, lights, 0, g0 - 1.5, near + 1.5);
  // zebra crossing and lane dashes
  for (let x = -2.4; x < 2.5; x += 0.9) bx(b, x, x + 0.45, 0.05, 0.062, near + 1.6, near + 3, '#eceae0');
  for (let x = -half + 2; x < half - 2; x += 5) bx(b, x, x + 2.4, 0.05, 0.062, g0 - 5.1, g0 - 4.95, '#eceae0');
  const seen = ctx.seen;
  const paints = ['#eceae6', '#eceae6', '#b9bdc0', '#77797c', '#8e1f22', '#1e3c66', '#23262a'];
  const any = (l) => l[Math.floor(rand() * l.length)];
  for (let x = -half + 7; x < half - 6; x += 3) if (Math.abs(x) > 12 && rand() < 0.72) park(b, rand() < 0.3 ? 'suv' : 'car', x, g0 - 10.5, Math.PI / 2 + (rand() - 0.5) * 0.06, any(paints), seen);
  for (let i = 0; i < 9; i++) park(b, 'auto', -half + 9 + i * 3.5, near - 2.2, 0, '#ffffff', seen);
  for (let i = 0; i < 18; i++) park(b, any(['bike', 'scooter']), half - 24 + i * 1.0, near - 1.7, Math.PI / 2 + (rand() - 0.5) * 0.15, any(paints), seen);
  for (const s of [-1, 1]) gardenLamp(b, lights, s * 3.9, g0 - 2, 6.2);
  // boundary: low wall with railings, and the gateway
  for (const [a, c] of [[-half, gate ? -12 : -6], [gate ? 12 : 6, half]]) {
    bx(b, a, c, 0, 0.7, z0 - 0.15, z0 + 0.15, '#d9cdb6');
    for (let x = a + 0.2; x < c; x += 0.34) bx(b, x - 0.013, x + 0.013, 0.7, 1.75, z0 - 0.013, z0 + 0.013, '#2d3b34');
    bx(b, a, c, 1.55, 1.6, z0 - 0.02, z0 + 0.02, '#2d3b34');
    for (let x = a; x <= c + 0.1; x += (c - a) / Math.round((c - a) / 6)) bx(b, x - 0.25, x + 0.25, 0, 2, z0 - 0.25, z0 + 0.25, '#b9765a');
  }
  b.front = false;
  if (gate) gateway(b, ctx, 0, z0 - 0.1);
}

// ---------------------------------------------------------------- the stations
/** Squares pierced with a lattice, as on the screens of Ramagundam. */
function screens(ctx, list, key, rotY) {
  for (const [x, y, z, w, h] of list) ctx.sign(key, { w, h, pos: [x, y, z], rotY, double: false });
}

export function ramagundam(ctx) {
  const { b, zBack, lights, sign } = ctx;
  const zP = zBack - 0.05;
  const zC = zP - 15;
  const look = { wall: '#edeae2', trim: '#d8d2c4', door: '#6b3a24', dado: '#7d4a33' };
  const [W0, W1] = [-62, 62];
  interior(ctx, { x0: W0, x1: W1, zP, zC, hall: [-9, 9], look, clad: true });
  // white wings at the ends: battlements between brown piers, arched windows with pediments
  for (const s of [-1, 1]) {
    const [a, c] = s < 0 ? [-62, -37] : [37, 62];
    storeys(b, { x0: a, x1: c, y1: 8.6, zP, zC, wall: '#f3f0e8', trim: '#b98a5e', frame: '#5a3323', rows: [] });
    battlements(b, a, c, 8.6, zC + 0.2, '#f3f0e8');
    battlements(b, a, c, 8.6, zP - 0.2, '#f3f0e8');
    for (let i = 0; i <= 4; i++) {
      const x = a + ((c - a) * i) / 4;
      wood(b, x - 0.7, x + 0.7, 0, 10, zC - 0.5, zC + 0.1, i + 3 * s + 20);
      if (i < 4) {
        const xm = x + (c - a) / 8;
        windowUnit(b, xm, PT + 0.9, 1.5, 1.9, zC, -1, { trim: '#b98a5e', frame: '#5a3323', seed: (i * 0.23 + 0.1) % 1 });
        b.prism([[xm - 1.15, PT + 3.1], [xm + 1.15, PT + 3.1], [xm, PT + 3.75]], zC - 0.28, zC, '#b98a5e');
        windowUnit(b, xm, 5.9, 1.4, 1.5, zC, -1, { trim: '#b98a5e', frame: '#5a3323', seed: (i * 0.37 + 0.3) % 1, kind: 2 });
        windowUnit(b, xm, 5.9, 1.4, 1.5, zP, 1, { trim: '#b98a5e', frame: '#5a3323', seed: (i * 0.17 + 0.5) % 1 });
      }
    }
  }
  // pale panel blocks, stepping up towards the middle, with pierced screens
  const jaali = [];
  const rand = seededRandom(4242);
  for (const s of [-1, 1]) for (const [a, c, h] of [[25, 37, 9.4], [9, 25, 13.2]]) {
    const [xa, xb] = s < 0 ? [-c, -a] : [a, c];
    bx(b, xa, xb, G, h, zC, zP, '#dedbd1');
    panels(b, xa, xb, 0.7, h + 0.5, zC - 0.55, zC - 0.35, xa + 90);
    panels(b, xa, xb, G, h + 0.3, zP, zP + 0.12, xa + 40);
    bx(b, xa, xb, 0, 0.7, zC - 0.5, zC - 0.3, '#4f9ac9'); // the painted blue foot with grass and flowers
    for (let x = xa + 0.4; x < xb; x += 0.5) b.add(new THREE.ConeGeometry(0.06, 0.35 + rand() * 0.2, 4), { color: '#4f9a3c', position: [x, 0.2, zC - 0.53], scale: [1, 1, 0.3] });
    for (let x = xa + 1.5; x < xb - 1; x += 1.9) for (let y = 2.1; y < h - 0.6; y += 2.1) if (rand() < 0.42) jaali.push([x, y, zC - 0.57, 1.7, 1.85]);
  }
  screens(ctx, jaali, 'jaaliW', Math.PI);
  // header boards with gold letters
  for (const [x, key] of [[17.5, 'name_en'], [-17.5, 'name_ur']]) {
    wood(b, x - 5.2, x + 5.2, 13.7, 15.2, zC - 0.75, zC - 0.45, x + 60);
    sign(key, { w: 7.6, h: 1.3, pos: [x, 14.45, zC - 0.78], rotY: Math.PI, double: false });
  }
  // the porch: a wood-clad box on brown piers
  const zo = zC - 17;
  const X = 13.5;
  const y0 = 8.1;
  const y1 = 15.6;
  wood(b, -X, X, y0, y1, zo, zo + 0.3, 5);
  for (const s of [-1, 1]) {
    for (let y = y0; y < y1 - 0.5; y += 0.6) for (let z = zo + 0.3; z < zC - 0.5; z += 2.4) bx(b, s * X - 0.15, s * X + 0.15, y, y + 0.588, z, Math.min(zC - 0.5, z + 2.39), ['#b0623e', '#a65a38', '#bb6c46', '#9e5534'][Math.floor(rand() * 4)]);
  }
  bx(b, -X, X, y1 - 0.3, y1, zo + 0.3, zC, '#bab5aa'); // roof
  wood(b, -X + 0.15, X - 0.15, y0, y0 + 0.12, zo + 0.3, zC - 0.3, 9, [0xb8, 0x6a, 0x42]); // ceiling boards
  for (let x = -11; x <= 11; x += 4.4) for (let z = zo + 2.2; z < zC - 1; z += 3.4) {
    b.cylinder({ radius: 0.14, length: 0.03, axis: 'y', position: [x, y0 - 0.01, z], color: '#fff4da', segments: 14, mat: 'lamp' });
    lights.tubes.push({ x, y: y0 - 0.1, z });
  }
  wood(b, -X, X, 5.0, 5.98, zC - 0.45, zC - 0.3, 14);
  bx(b, -X, X, 5.98, y0, zC - 0.32, zC - 0.3, '#9c5636');
  for (const x of [-X + 1, X - 1]) for (const z of [zo + 1.1, zC - 1.4]) {
    wood(b, x - 0.95, x + 0.95, 0.9, y0, z - 0.95, z + 0.95, x + z + 40);
    bx(b, x - 1.15, x + 1.15, 0, 0.9, z - 1.15, z + 1.15, '#5c3022');
    bx(b, x - 1.2, x + 1.2, 0.9, 1.0, z - 1.2, z + 1.2, '#3a2018');
  }
  wood(b, -X - 0.15, X + 0.15, y1, y1 + 2.5, zo - 0.25, zo + 0.1, 30); // the name board, a step proud
  bx(b, -X - 0.15, X + 0.15, y1 - 0.14, y1, zo - 0.16, zo, '#d9d4c8');
  sign('name_rg', { w: 11, h: 1.94, pos: [6.6, y1 + 1.25, zo - 0.28], rotY: Math.PI, double: false });
  sign('name_hi', { w: 11, h: 1.94, pos: [-6.6, y1 + 1.25, zo - 0.28], rotY: Math.PI, double: false });
  const br = [];
  const wh = [];
  for (let x = -12; x <= 12.1; x += 2) for (const y of [9.2, 11, 12.8, 14.6]) if (rand() < 0.34) (y > 14 ? wh : br).push([x, y, zo - 0.02, 1.7, 1.5]);
  screens(ctx, br, 'jaaliB', Math.PI);
  screens(ctx, wh, 'jaaliW', Math.PI);
  for (const s of [-1, 1]) for (let z = zo + 2; z < zC - 2; z += 2.3) for (const y of [9.3, 11.4, 13.6]) if (rand() < 0.35) sign('jaaliB', { w: 1.6, h: 1.5, pos: [s * (X + 0.17), y, z], rotY: (s * Math.PI) / 2, double: false });
  // cranes flying over the town at dusk, above the way in
  for (const s of [-1, 1]) sign('cranes', { w: 7, h: 2.02, pos: [s * 4, 7.03, zC - 0.36], rotY: Math.PI, double: false });
  forecourt(ctx, zC, { half: 66, depth: 62, porch: 17 });
  roofClutter(b, -24, -10, 13.3, zC + 1, zP - 1, 7);
  roofClutter(b, 10, 24, 13.3, zC + 1, zP - 1, 8);
  return { board: null };
}

export function nagpur(ctx) {
  const { b, zBack, sign } = ctx;
  const zP = zBack - 0.05;
  const zC = zP - 17;
  const S = '#cfa872';
  const S2 = '#e0bf8c';
  const look = { wall: '#dcbb89', trim: '#efd9b0', door: '#3f5f4a', arch: 'round', dado: '#9a6a42' };
  interior(ctx, { x0: -68, x1: 68, zP, zC, hall: [-8, 8], look });
  const rows = [{ y: 6.4, h: 2.5, w: 1.35, step: 2.15, style: 'sash' }];
  storeys(b, { x0: -68, x1: 68, y1: 10.6, zP, zC, wall: S, trim: S2, frame: '#3a2c20', rows, skip: [[-11.5, 11.5]] });
  // arcade along the front: round arches with real rooms behind
  for (const [x0, x1] of [[-68, -11], [11, 68]]) {
    const n = Math.round((x1 - x0) / 4.3);
    const s = (x1 - x0) / n;
    const holes = [];
    for (let i = 0; i < n; i++) { const x = x0 + (i + 0.5) * s; holes.push([x - 1.25, x + 1.25, 0, 4.25]); }
    wallX(b, x0, x1, 0, G, zC - 3, zC - 2.4, holes, S);
    for (const h of holes) {
      const x = (h[0] + h[1]) / 2;
      archTop(b, x, 3.0, 2.5, zC - 3, zC - 2.4, S);
      surround(b, x, 0.9, 2.5, 2.1, zC - 3, -1, S2, 'round', 0.26, 0.12);
      bx(b, h[1] + 0.35, h[1] + s - 2.85, 0, G, zC - 3.25, zC - 3, S2); // buttress between arches
      windowUnit(b, x, 1.3, 1.5, 1.7, zC, -1, { trim: S2, frame: '#3a2c20', arch: 'round', seed: Math.abs(Math.sin(x * 3.1)) });
    }
    bx(b, x0, x1, 0, 0.5, zC - 3, zC, '#a98a60');
    bx(b, x0, x1, G - 0.15, G, zC - 3, zC, '#efe3c8');
    bx(b, x0, x1, G, G + 0.95, zC - 3.15, zC - 2.85, S2); // parapet of the terrace
    for (let x = x0 + 0.5; x < x1; x += 0.7) bx(b, x - 0.1, x + 0.1, G + 0.15, G + 0.8, zC - 3.2, zC - 2.8, S);
  }
  for (const z of [zC - 0.35, zP + 0.05]) { bx(b, -68.5, 68.5, 9.9, 10.15, z, z + 0.3, S2); bx(b, -68.8, 68.8, 10.6, 11.1, z - 0.2, z + 0.5, S2); }
  for (let x = -67; x < 67; x += 1.1) bx(b, x, x + 0.45, 10.25, 10.55, zC - 0.3, zC, S2); // dentils
  for (const z of [zC + 0.1, zP - 0.4]) bx(b, -68.3, 68.3, 11.1, 11.9, z, z + 0.3, S);
  for (const s of [-1, 1]) for (const x of [20, 44, 66]) { bx(b, s * x - 1, s * x + 1, 0, 12.3, zC - 0.45, zC, S2); bx(b, s * x - 1.2, s * x + 1.2, 12.3, 12.6, zC - 0.6, zC + 0.4, S2); }
  // the middle: projecting block, paired columns, tall windows, stepped gable with curved shoulders, clock, name
  const zM = zC - 4.2;
  bx(b, -11, 11, G + 0.6, 12.4, zM, zC + 3, S);
  for (const s of [-1, 1]) bx(b, s * 11, s * 7.2, 0, G + 0.6, zM, zC, S);
  for (const x of [-6.2, -5.2, -2.1, -1.1, 1.1, 2.1, 5.2, 6.2]) {
    b.cylinder({ radiusTop: 0.3, radiusBottom: 0.36, length: 4.1, axis: 'y', position: [x, 2.9, zM + 0.6], color: '#b9683f', segments: 16 });
    bx(b, x - 0.48, x + 0.48, 0, 0.9, zM + 0.12, zM + 1.08, S2);
    bx(b, x - 0.46, x + 0.46, 4.9, 5.25, zM + 0.14, zM + 1.06, S2);
  }
  bx(b, -7.4, 7.4, 5.25, G + 0.6, zM, zM + 1.2, S2);
  for (const x of [-7.4, 0, 7.4]) windowUnit(b, x, 7.0, 3.4, 2.9, zM, -1, { trim: S2, frame: '#3a2c20', seed: 0.3 + x * 0.03, kind: 1, roomW: 6, style: 'sash' });
  bx(b, -11.5, 11.5, 11.2, 11.5, zM - 0.25, zM + 0.1, S2);
  bx(b, -11.7, 11.7, 12.4, 12.9, zM - 0.4, zC + 3.3, S2);
  const gab = [[-10, 12.9], [10, 12.9], [10, 14.6], [8.6, 15], [7.6, 16.2], [7.4, 17], [4.4, 17.2], [3.8, 18.2], [3.6, 18.9], [-3.6, 18.9], [-3.8, 18.2], [-4.4, 17.2], [-7.4, 17], [-7.6, 16.2], [-8.6, 15], [-10, 14.6]];
  b.prism(gab, zM, zM + 1.3, S);
  for (let i = 2; i < gab.length; i++) { const [p, q] = [gab[i], gab[(i + 1) % gab.length]]; if (i < gab.length - 1) b.beam([p[0], p[1], zM + 0.6], [q[0], q[1], zM + 0.6], 1.6, 0.25, S2); }
  b.cylinder({ radius: 1.45, length: 0.3, axis: 'z', position: [0, 15.5, zM - 0.05], color: S2, segments: 28 });
  sign('clock', { w: 2.3, pos: [0, 15.5, zM - 0.22], rotY: Math.PI, double: false, disc: true });
  bx(b, -3.8, 3.8, 18.7, 22.6, zM + 0.5, zM + 0.58, '#b8bcbf');
  sign('name_hi', { w: 7.2, h: 1.25, pos: [0, 21.9, zM + 0.46], rotY: Math.PI, double: false });
  sign('name_en', { w: 7.2, h: 1.25, pos: [0, 20.5, zM + 0.46], rotY: Math.PI, double: false });
  for (const x of [-7.6, 7.6]) bx(b, x - 0.2, x + 0.2, 12.9, 13.2, zM - 0.7, zM - 0.3, '#ffe2a8', { mat: 'lamp' });
  roofClutter(b, -66, -13, 11.1, zC + 1, zP - 1, 11);
  roofClutter(b, 13, 66, 11.1, zC + 1, zP - 1, 12);
  forecourt(ctx, zC - 4, { half: 70, depth: 56, porch: 2, gate: false });
  steamEngine(b, -30, zC - 4 - 27);
  return { board: null };
}

export function secunderabad(ctx) {
  const { b, zBack, sign } = ctx;
  const zP = zBack - 0.05;
  const zC = zP - 17;
  const W = '#eff0f0';
  const B = '#8ea6dd';
  const Y = '#e5b637';
  const look = { wall: '#f0f0ec', trim: B, door: '#3f5a8a', dado: '#6f8bc8', arch: 'round' };
  interior(ctx, { x0: -76, x1: 76, zP, zC, hall: [-8, 8], look });
  const rows = [{ y: 6.1, h: 1.25, w: 1.5, step: 2.9, style: 'grille' }, { y: 8.7, h: 1.6, w: 1.5, step: 2.9 }];
  storeys(b, { x0: -76, x1: 76, y1: 11.4, zP, zC, wall: W, trim: B, frame: '#4d5f86', rows, skip: [[-10, 10, -1], [-46, -28, -1], [28, 46, -1]] });
  // blue piers between the windows and a blue foot with arches
  for (let x = -74.5; x <= 75; x += 2.9) if (![[-10.5, 10.5], [-46.5, -27.5], [27.5, 46.5]].some(([p, q]) => x > p && x < q)) { bx(b, x - 0.32, x + 0.32, 4.8, 12.2, zC - 0.28, zC, B); bx(b, x - 0.32, x + 0.32, G, 12.2, zP, zP + 0.2, B); }
  bx(b, -76, 76, 4.5, 5.3, zC - 0.5, zC, B);
  for (const [x0, x1] of [[-76, -46], [-28, -10], [10, 28], [46, 76]]) {
    const n = Math.round((x1 - x0) / 3.6);
    for (let i = 0; i < n; i++) {
      const x = x0 + ((x1 - x0) * (i + 0.5)) / n;
      windowUnit(b, x, 1.0, 1.9, 1.7, zC, -1, { trim: B, frame: '#4d5f86', arch: 'round', seed: Math.abs(Math.sin(x * 5)), kind: i % 3 ? 0 : 1 });
    }
  }
  battlements(b, -76, 76, 11.4, zC + 0.18, W, { w: 1.3, gap: 0.5, h: 1 });
  battlements(b, -76, 76, 11.4, zP - 0.18, W, { w: 1.3, gap: 0.5, h: 1 });
  // the three tower blocks: white with tall blue ribs, a name board on each
  for (const [x, w, h, key] of [[37, 9, 17.5, 'name_rg'], [0, 10, 18.5, 'name_en'], [-37, 9, 17.5, 'name_hi']]) {
    const zT = zC - 4;
    if (x) bx(b, x - w, x + w, 0, h, zT, zC + 7, W);
    else { bx(b, x - w, x + w, 6.2, h, zT, zC + 7, W); for (const s of [-1, 1]) bx(b, s * w, s * 6.4, 0, 6.2, zT, zC, B); }
    for (const q of [-w, -w * 0.62, -w * 0.3, w * 0.3, w * 0.62, w]) {
      const edge = Math.abs(q) === w;
      bx(b, x + q - (edge ? 0.9 : 0.35), x + q + (edge ? 0.9 : 0.35), x ? 0 : 6.2, h + (edge ? 0.5 : 0.25), zT - (edge ? 0.55 : 0.4), zT + (edge ? 1.5 : 0), edge ? B : W);
    }
    for (const q of [-w * 0.46, w * 0.46]) for (const y of [7.6, 11.6]) windowUnit(b, x + q, y, 1.25, 2.1, zT, -1, { trim: W, frame: '#4d5f86', seed: Math.abs(Math.sin(x + q + y)), kind: 2 });
    for (const s of [-1, 1]) for (let z = zT + 2; z < zC + 6; z += 2.6) bx(b, x + s * (w + 0.1) - 0.15, x + s * (w + 0.1) + 0.15, 12, h, z, z + 0.7, B);
    bx(b, x - w * 0.3, x + w * 0.3, 7.0, 7.9, zT - 1.3, zT, Y); // yellow balcony
    for (let q = -w * 0.3; q <= w * 0.3; q += 0.5) bx(b, x + q - 0.06, x + q + 0.06, 7.1, 7.75, zT - 1.34, zT - 1.3, '#b98a1e');
    b.cylinder({ radius: 1.15, length: 0.25, axis: 'z', position: [x, 11.4, zT - 0.1], color: Y, segments: 26 });
    if (x === 0) sign('clock', { w: 1.95, pos: [x, 11.4, zT - 0.25], rotY: Math.PI, double: false, disc: true });
    else b.cylinder({ radius: 0.8, length: 0.3, axis: 'z', position: [x, 11.4, zT - 0.12], color: '#f4efdf', segments: 22 });
    for (const q of [-w + 1.5, 0, w - 1.5]) bx(b, x + q - 0.06, x + q + 0.06, h, h + 2.3, zT + 0.5, zT + 0.62, '#59616a');
    bx(b, x - w + 0.4, x + w - 0.4, h + 0.55, h + 2.5, zT + 0.34, zT + 0.48, '#141f45');
    sign(key, { w: w * 2 - 3.5, h: (w * 2 - 3.5) * 0.1765 > 1.8 ? 1.8 : (w * 2 - 3.5) * 0.1765, pos: [x, h + 1.52, zT + 0.31], rotY: Math.PI, double: false });
    if (x) { // ground floor arches of the side towers
      for (const q of [-4.6, 0, 4.6]) windowUnit(b, x + q, 1, 2.3, 2.2, zT, -1, { trim: B, frame: '#4d5f86', arch: 'round', kind: 1, seed: 0.4 + q * 0.05 });
      bx(b, x - w, x + w, 4.6, 5.3, zT - 0.3, zT, B);
    } else {
      const holes = [[-6.4, 6.4, 0, 6.2]];
      archTop(b, 0, 3.9, 4.6, zT, zT + 0.8, B, 'pointed');
      for (const s of [-1, 1]) { bx(b, s * 2.3, s * 6.4, 0, 6.2, zT, zT + 0.8, B); windowUnit(b, s * 4.4, 1.2, 1.7, 2.2, zT, -1, { trim: W, arch: 'pointed', frame: '#4d5f86', seed: 0.7 }); }
      bx(b, -2.3, 2.3, 7.58 - 1.4, 7, zT, zT + 0.8, B);
      void holes;
    }
  }
  roofClutter(b, -75, -48, 11.4, zC + 1, zP - 1, 21);
  roofClutter(b, 48, 75, 11.4, zC + 1, zP - 1, 22);
  forecourt(ctx, zC - 4, { half: 78, depth: 58, porch: 1, gate: false });
  // the arched steel gate with a globe
  const zg = zC - 61.5;
  for (const s of [-1, 1]) { bx(b, s * 10 - 0.9, s * 10 + 0.9, 0, 6.4, zg - 0.9, zg + 0.9, '#3f5fa8'); for (const y of [1.6, 3.2, 4.8]) bx(b, s * 10 - 0.95, s * 10 + 0.95, y, y + 0.3, zg - 0.95, zg + 0.95, W); }
  const arc = (t, up) => [-10 + 20 * t, 6.2 + up + Math.sin(t * Math.PI) * 2.2, zg];
  for (let i = 0; i < 16; i++) { for (const u of [0, 1]) b.beam(arc(i / 16, u), arc((i + 1) / 16, u), 0.14, 0.14, '#c9d2da'); b.beam(arc(i / 16, i % 2), arc((i + 1) / 16, 1 - (i % 2)), 0.07, 0.07, '#c9d2da'); }
  ball(b, 0, 7.2, zg, 0.95, '#3f7fc4');
  for (const r of [0, 0.6, 1.2]) b.add(new THREE.TorusGeometry(0.97, 0.03, 5, 24), { color: '#eef2f4', position: [0, 7.2, zg], rotation: [0, r * 1.7, 0] });
  return { board: null };
}

/** Any other big station: two clean storeys in the state's colours, a taller middle, arches and little domes. */
export function city(ctx) {
  const { b, zBack, style, station, sign } = ctx;
  const zP = zBack - 0.05;
  const zC = zP - 15;
  const T = style.trim;
  const pale = new THREE.Color(style.building).lerp(new THREE.Color('#f2e8d4'), 0.42);
  const wall = `#${pale.getHexString()}`;
  const look = { wall: `#${pale.clone().lerp(new THREE.Color('#f6f0e2'), 0.5).getHexString()}`, trim: T, door: '#4a5a4c', arch: 'round', dado: style.building };
  interior(ctx, { x0: -60, x1: 60, zP, zC, hall: [-8, 8], look });
  storeys(b, { x0: -60, x1: 60, y1: 10.2, zP, zC, wall, trim: T, frame: '#4a3524', rows: [{ y: 6.3, h: 1.9, w: 1.4, step: 3.1, arch: 'round' }], skip: [[-16, 16, -1]] });
  for (const s of [-1, 1]) for (let x = 17.8; x < 59; x += 4) windowUnit(b, s * x, 1.1, 1.8, 1.9, zC, -1, { trim: T, arch: 'round', seed: Math.abs(Math.sin(x * s * 2.3)), kind: 0 });
  for (const z of [zC - 0.2, zP]) { bx(b, -60.3, 60.3, G - 0.1, G + 0.25, z, z + 0.22, T); bx(b, -60.6, 60.6, 10.2, 10.7, z - 0.25, z + 0.5, T); }
  for (const z of [zC + 0.1, zP - 0.4]) bx(b, -60, 60, 10.7, 11.5, z, z + 0.25, wall);
  for (let x = -60; x <= 60; x += 7.5) if (Math.abs(x) > 15) { bx(b, x - 0.35, x + 0.35, 0, 11.9, zC - 0.3, zC, T); ball(b, x, 12, zC - 0.1, 0.3, T, 1.2); }
  const zM = zC - 3.5;
  bx(b, -15, 15, G + 0.4, 15, zM, zC + 5, wall);
  for (const s of [-1, 1]) bx(b, s * 15, s * 8, 0, G + 0.4, zM, zC, wall);
  for (const x of [-7.6, -2.6, 2.6, 7.6]) { bx(b, x - 0.5, x + 0.5, 0, G + 0.4, zM - 0.05, zM + 0.95, T); }
  for (const x of [-5.1, 0, 5.1]) archTop(b, x, 3.2, 4.2, zM, zM + 0.8, wall);
  for (const x of [-10.5, -5.2, 0, 5.2, 10.5]) windowUnit(b, x, 7.4, 2.6, 3.0, zM, -1, { trim: T, arch: 'round', kind: 1, seed: 0.35 + x * 0.02, roomW: 5 });
  bx(b, -15.4, 15.4, 15, 15.6, zM - 0.4, zC + 5.3, T);
  for (const x of [-13, 13]) {
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) bx(b, x + dx * 1.1 - 0.13, x + dx * 1.1 + 0.13, 15.6, 17.6, zM + 2 + dz * 1.1 - 0.13, zM + 2 + dz * 1.1 + 0.13, T);
    bx(b, x - 1.7, x + 1.7, 17.6, 17.8, zM + 0.3, zM + 3.7, T);
    b.add(new THREE.SphereGeometry(1.4, 16, 9, 0, Math.PI * 2, 0, Math.PI / 2), { color: style.dome, position: [x, 17.8, zM + 2] });
    b.cylinder({ radius: 0.07, length: 1, axis: 'y', position: [x, 19.6, zM + 2], color: gold, segments: 8 });
  }
  bx(b, -10.2, 10.2, 15.7, 17.9, zM + 0.3, zM + 0.42, '#16306e');
  sign('bigName', { w: 19.6, h: 1.92, pos: [0, 16.8, zM + 0.27], rotY: Math.PI, double: false });
  sign('clock', { w: 1.7, pos: [0, 12.6, zM - 0.06], rotY: Math.PI, double: false, disc: true });
  roofClutter(b, -59, -17, 10.7, zC + 1, zP - 1, (station.id?.length ?? 4) * 7);
  roofClutter(b, 17, 59, 10.7, zC + 1, zP - 1, (station.id?.length ?? 4) * 5);
  forecourt(ctx, zC - 3.5, { half: 50, depth: 30, porch: 1, gate: false, walk: false });
  return { board: null };
}

/** The small station: rooms, a short hall, a tiled veranda roof and a name board. */
export function wayside(ctx) {
  const { b, zBack, style, sign, lights } = ctx;
  const zP = zBack - 0.05;
  const zC = zP - 9.5;
  const T = style.trim;
  const wall = `#${new THREE.Color(style.building).lerp(new THREE.Color('#f6eddb'), 0.6).getHexString()}`;
  interior(ctx, { x0: -22, x1: 22, zP, zC, hall: [-4, 4], look: { wall, trim: T, door: '#4a5a4c', dado: style.building } });
  for (const s of [-1, 1]) for (let x = 6.4; x < 21; x += 4.2) windowUnit(b, s * x, 1.5, 1.7, 1.5, zC, -1, { trim: T, shade: true, style: 'grille', seed: Math.abs(Math.sin(x * s)), kind: 0 });
  bx(b, -22.4, 22.4, G, G + 0.3, zC - 0.3, zP + 0.1, T);
  battlements(b, -22, 22, G + 0.3, zC, wall, { w: 1.2, gap: 0.6, h: 0.7 });
  bx(b, -5.5, 5.5, G + 0.3, G + 2.6, zC - 0.1, zC + 0.3, wall);
  bx(b, -5.7, 5.7, G + 2.6, G + 2.8, zC - 0.2, zC + 0.4, T);
  sign('bigName', { w: 9.6, h: 0.94, pos: [0, G + 1.5, zC - 0.13], rotY: Math.PI, double: false });
  bx(b, -5, 5, G - 0.5, G - 0.2, zC - 3.4, zC, T);
  for (const s of [-1, 1]) for (const z of [zC - 3.1]) { b.cylinder({ radius: 0.2, length: G - 0.5, axis: 'y', position: [s * 4.5, (G - 0.5) / 2, z], color: T, segments: 14 }); }
  for (const s of [-1, 1]) lights.posts.push({ x: s * 3, y: G - 0.7, z: zC - 2, small: true });
  bx(b, -24, 24, 0, 0.05, zC - 14, zC, '#565551', { mat: 'asphalt' });
  kerb(b, -23, -5, zC - 2.4);
  kerb(b, 5, 23, zC - 2.4);
  hedge(b, -22.5, -5.5, zC - 2.1, zC - 1.2, 0.6, 3);
  hedge(b, 5.5, 22.5, zC - 2.1, zC - 1.2, 0.6, 4);
  for (const x of [-19, -12, 12, 19]) palm(b, x, zC - 1.6, 3.4 + Math.abs(x) * 0.04, x + 50);
  const rand = seededRandom(77);
  for (let i = 0; i < 4; i++) park(b, 'auto', 8 + i * 3.4, zC - 5.4, 0, '#ffffff', ctx.seen);
  for (let i = 0; i < 9; i++) park(b, rand() < 0.5 ? 'bike' : 'scooter', -20 + i, zC - 4.3, Math.PI / 2, ['#8e1f22', '#1e3c66', '#23262a'][i % 3], ctx.seen);
  return { board: null };
}

/** For the older signature buildings: hollow the ground storey of the main block they drew (stationBuildings.js sets b.mass). */
/** The same neat forecourt and garden for the signature buildings that have none of their own, set beyond their deepest part. */
export function gardenFront(ctx, half = 62) {
  let z = ctx.zBack;
  for (const list of ctx.b.groups.values()) for (const g of list) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i += 3) if (Math.abs(p.getX(i)) < half && p.getZ(i) < z) z = p.getZ(i);
  }
  // entrance porch with the station's name, over the drop-off
  const { b, sign } = ctx;
  const zp = z - 4.2;
  for (const x of [-10.4, -3.6, 3.6, 10.4]) { bx(b, x - 0.3, x + 0.3, 0, 4.6, zp + 0.3, zp + 0.9, '#efe7d6'); bx(b, x - 0.42, x + 0.42, 0, 0.9, zp + 0.18, zp + 1.02, '#8a4b34'); }
  bx(b, -11.4, 11.4, 4.6, 5.0, zp, z + 1, '#f2ecde');
  bx(b, -11.5, 11.5, 4.95, 5.12, zp - 0.1, z + 1, '#b9765a');
  bx(b, -10.2, 10.2, 5.1, 7.3, zp + 0.35, zp + 0.47, '#16306e');
  sign('bigName', { w: 19.6, h: 1.92, pos: [0, 6.2, zp + 0.32], rotY: Math.PI, double: false });
  for (const x of [-7, 0, 7]) bx(b, x - 1.2, x + 1.2, 4.55, 4.6, zp + 1.6, zp + 1.8, '#fff6dc', { mat: 'lamp' });
  forecourt(ctx, z - 0.3, { half, depth: 42, porch: 5, gate: false, walk: false });
  ctx.b.frontDepth = -(z - 0.3) + 42; // m from the line, for the smoke test
}

export function fitOut(ctx, mass) {
  const look = { wall: mass.inner ?? '#efe6d2', trim: mass.trim ?? '#efe4cc', door: '#4a3a2c', arch: mass.arch ?? 'round', dado: mass.dado ?? '#7c4a38' };
  interior(ctx, { x0: mass.x0, x1: mass.x1, zP: mass.zF, zC: mass.zB, hall: [-mass.hall, mass.hall], look });
}

export function frontContext(ctx) {
  ctx.culture = cultureFor(ctx.station);
  ctx.seen = new Map();
  return ctx;
}
export const REAL_FRONTS = { ramagundam, nagpur, secunderabad };
