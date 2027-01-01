// Platform furniture of the Realistic look, built from its real parts after photos of Indian stations: cast-iron bench with
// wooden slats, steel twin bins, granite-clad pillar foot, tea stall with its stock. Original shapes, no brands.
// b: the station's ModelBuilder (station frame, metres). Every function notes its footprint in b.floor.blocks, so that the
// people walk round it. All of it is merged into the station mesh: 0 draw calls.
import * as THREE from 'three';

const noted = (b, x0, x1, z0, z1) => b.floor?.blocks.push([x0, x1, z0, z1]);
/** A box that is not noted as an obstacle by itself. */
const part = (b, x0, x1, y0, y1, z0, z1, color, rotation) => b.add(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), { color, position: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], rotation });
const cyl = (b, r, rt, h, p, color, seg = 12, rotation) => b.add(new THREE.CylinderGeometry(rt, r, h, seg), { color, position: p, rotation });
function rod(b, p, q, r, color, seg = 6) {
  const v = new THREE.Vector3(...q).sub(new THREE.Vector3(...p));
  const m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().normalize()));
  m.setPosition((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2);
  b.add(new THREE.CylinderGeometry(r, r, v.length(), seg), { color, matrix: m });
}
const WOOD = ['#8a5a30', '#7d5029', '#946338', '#84552c'];

/** Back-to-back bench, 2.1 m: slats bolted to three cast-iron frames with curved arms. Seat height 0.45 m. */
export function bench(b, x, z, y) {
  const iron = '#3c1b19';
  for (const fx of [-1.0, 0, 1.0]) {
    part(b, x + fx - 0.025, x + fx + 0.025, y + 0.4, y + 0.435, z - 0.34, z + 0.34, iron);
    for (const s of [-1, 1]) {
      rod(b, [x + fx, y, z + s * 0.33], [x + fx, y + 0.42, z + s * 0.26], 0.02, iron, 8);
      rod(b, [x + fx, y + 0.41, z + s * 0.07], [x + fx, y + 0.9, z + s * 0.035], 0.018, iron, 8);
      part(b, x + fx - 0.05, x + fx + 0.05, y, y + 0.012, z + s * 0.33 - 0.05, z + s * 0.33 + 0.05, iron);
      for (const d of [-0.03, 0.03]) cyl(b, 0.009, 0.009, 0.014, [x + fx + d, y + 0.017, z + s * 0.33], '#8b857a', 6);
      if (fx) {
        rod(b, [x + fx, y + 0.42, z + s * 0.31], [x + fx, y + 0.64, z + s * 0.3], 0.016, iron, 8);
        b.add(new THREE.TorusGeometry(0.115, 0.016, 6, 12, Math.PI), { color: iron, position: [x + fx, y + 0.64, z + s * 0.185], rotation: [0, Math.PI / 2, 0], scale: [1, 0.55, 1] });
        part(b, x + fx - 0.028, x + fx + 0.028, y + 0.695, y + 0.715, z + s * 0.19 - 0.1, z + s * 0.19 + 0.1, WOOD[1]);
      }
    }
    rod(b, [x + fx, y + 0.17, z - 0.3], [x + fx, y + 0.17, z + 0.3], 0.012, iron);
  }
  let k = 0;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      part(b, x - 1.05, x + 1.05, y + 0.436, y + 0.46, z + s * (0.115 + i * 0.072) - 0.03, z + s * (0.115 + i * 0.072) + 0.03, WOOD[k++ % 4]);
      for (const fx of [-1.0, 0, 1.0]) cyl(b, 0.007, 0.007, 0.004, [x + fx, y + 0.461, z + s * (0.115 + i * 0.072)], '#9a9488', 6);
    }
    for (let i = 0; i < 3; i++) part(b, x - 1.05, x + 1.05, y + 0.56 + i * 0.115, y + 0.645 + i * 0.115, z + s * (0.073 - i * 0.008) - 0.01, z + s * (0.073 - i * 0.008) + 0.01, WOOD[k++ % 4]);
  }
  noted(b, x - 1.1, x + 1.1, z - 0.35, z + 0.35);
}

/** Two swing-lid bins in a steel frame: green for wet, blue for dry waste. */
export function twinBins(b, x, z, y) {
  const steel = '#8e9294';
  const profile = [[0, 0.1], [0.165, 0.1], [0.172, 0.12], [0.2, 0.68], [0.212, 0.685], [0.212, 0.71], [0.2, 0.715]].map(([r, h]) => new THREE.Vector2(r, h));
  for (const [dz, col, dark] of [[0, '#24692b', '#1b4f21'], [0.53, '#1b4f92', '#143b6e']]) {
    b.add(new THREE.LatheGeometry(profile, 20), { color: col, position: [x, y, z + dz] });
    b.add(new THREE.SphereGeometry(0.205, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), { color: dark, position: [x, y + 0.71, z + dz], scale: [1, 0.82, 1] }); // hood
    for (const s of [-1, 1]) {
      b.add(new THREE.PlaneGeometry(0.2, 0.11), { color: '#0c0d0d', position: [x + s * 0.186, y + 0.79, z + dz], rotation: [0, (s * Math.PI) / 2, 0] });
      part(b, x + s * 0.183 - 0.006, x + s * 0.183 + 0.006, y + 0.765, y + 0.84, z + dz - 0.095, z + dz + 0.095, col, [0, 0, s * 0.5]); // flap half open
      part(b, x + s * 0.193 - 0.004, x + s * 0.193 + 0.004, y + 0.4, y + 0.56, z + dz - 0.07, z + dz + 0.07, '#dfe0da', [0, 0, -s * 0.05]); // label
      part(b, x + s * 0.198 - 0.004, x + s * 0.198 + 0.004, y + 0.43, y + 0.53, z + dz - 0.03, z + dz + 0.03, dark, [0, 0, -s * 0.05]);
    }
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      rod(b, [x + Math.cos(a) * 0.176, y + 0.14, z + dz + Math.sin(a) * 0.176], [x + Math.cos(a) * 0.2, y + 0.66, z + dz + Math.sin(a) * 0.2], 0.006, dark, 4); // ribs
    }
    b.add(new THREE.TorusGeometry(0.205, 0.011, 6, 20), { color: steel, position: [x, y + 0.5, z + dz], rotation: [Math.PI / 2, 0, 0] });
  }
  for (const dz of [-0.24, 0.265, 0.77]) {
    rod(b, [x, y, z + dz], [x, y + 1.02, z + dz], 0.017, steel, 8);
    part(b, x - 0.13, x + 0.13, y, y + 0.02, z + dz - 0.022, z + dz + 0.022, steel);
  }
  rod(b, [x, y + 1.02, z - 0.24], [x, y + 1.02, z + 0.77], 0.017, steel, 8);
  noted(b, x - 0.24, x + 0.24, z - 0.27, z + 0.8);
}

/** Foot of a roof pillar: granite tiles with open joints, chipped corners in steel angle, a skirting, a socket plate. */
export function pillarFoot(b, x, z, y, seed = 0) {
  const H = 1.25;
  const w = 0.3;
  const stone = ['#5f4238', '#6b4b3f', '#64463b', '#70503f', '#593d34'];
  let k = seed;
  part(b, x - w + 0.012, x + w - 0.012, y, y + H, z - w + 0.012, z + w - 0.012, '#2c2420'); // joints
  for (const face of [0, 1, 2, 3]) for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) {
    const g = new THREE.BoxGeometry(w - 0.01, H / 4 - 0.008, 0.012);
    const a = (face * Math.PI) / 2;
    const u = (c - 0.5) * w;
    b.add(g, { color: stone[(k = (k * 7 + 3) % 31) % 5], position: [x + Math.sin(a) * (w - 0.006) + Math.cos(a) * u, y + (r + 0.5) * (H / 4), z + Math.cos(a) * (w - 0.006) - Math.sin(a) * u], rotation: [0, a, 0] });
  }
  for (const s of [-1, 1]) for (const t of [-1, 1]) part(b, x + s * w - 0.014, x + s * w + 0.014, y, y + H, z + t * w - 0.014, z + t * w + 0.014, '#9a9a94');
  part(b, x - w - 0.02, x + w + 0.02, y, y + 0.1, z - w - 0.02, z + w + 0.02, '#3b2c27');
  part(b, x - w - 0.035, x + w + 0.035, y + H, y + H + 0.045, z - w - 0.035, z + w + 0.035, '#aaa393');
  part(b, x - w - 0.02, x + w + 0.02, y + H + 0.045, y + H + 0.06, z - w - 0.02, z + w + 0.02, '#8f887a');
  const f = seed % 2 ? 1 : -1; // charging point: plate, two sockets, switch, cable pipe
  part(b, x + f * w - 0.02, x + f * w + 0.02, y + 0.82, y + 1.0, z - 0.14, z + 0.14, '#d9d6cb');
  for (const d of [-0.07, 0.05]) for (const [dy, dz] of [[0.03, 0], [-0.012, -0.014], [-0.012, 0.014]]) part(b, x + f * (w + 0.02) - 0.002, x + f * (w + 0.02) + 0.002, y + 0.905 + dy, y + 0.917 + dy, z + d + dz - 0.005, z + d + dz + 0.005, '#1b1b1b');
  rod(b, [x + f * (w + 0.012), y + 1.0, z], [x + f * (w + 0.012), y + H, z], 0.011, '#c9c5b8', 8);
}

const PACKS = ['#c4251d', '#e0a51b', '#1f6b3a', '#2753a0', '#d9642a', '#8c2f86', '#e6e1d0', '#b3541e'];
/** Tea and snack stall, 4.4 × 2.4 m: tiled counter, glass cases with stock, stove and kettles, hanging packets, menu board. */
export function teaStall(b, x, z, y, rand) {
  const [hx, hz] = [2.2, 1.2];
  // tiled counter all round, steel top with a rolled edge, plinth
  const col = (i, j) => ((i + j) % 2 ? '#c9c6ba' : '#234a78');
  for (const s of [-1, 1]) {
    for (let i = 0; i < 14; i++) for (let j = 0; j < 3; j++) part(b, x - hx + i * (4.4 / 14) + 0.004, x - hx + (i + 1) * (4.4 / 14) - 0.004, y + 0.1 + j * 0.31, y + 0.406 + j * 0.31, z + s * hz - 0.015, z + s * hz + 0.015, j === 1 ? '#d2cfc3' : col(i, j));
    for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) part(b, x + s * hx - 0.015, x + s * hx + 0.015, y + 0.1 + j * 0.31, y + 0.406 + j * 0.31, z - hz + i * 0.3 + 0.004, z - hz + (i + 1) * 0.3 - 0.004, j === 1 ? '#d2cfc3' : col(i, j));
    part(b, x - hx - 0.06, x + hx + 0.06, y + 1.03, y + 1.07, z + s * (hz - 0.2) - 0.26, z + s * (hz - 0.2) + 0.26, '#a9aeb1');
    part(b, x + s * (hx - 0.2) - 0.26, x + s * (hx - 0.2) + 0.26, y + 1.03, y + 1.07, z - hz, z + hz, '#a9aeb1');
    rod(b, [x - hx - 0.06, y + 1.05, z + s * (hz + 0.06)], [x + hx + 0.06, y + 1.05, z + s * (hz + 0.06)], 0.022, '#b9bdbf', 8);
  }
  part(b, x - hx + 0.02, x + hx - 0.02, y, y + 1.03, z - hz + 0.02, z + hz - 0.02, '#2f2f2e');
  // posts, roof with fascia and lamps
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) rod(b, [x + sx * (hx - 0.05), y + 1.05, z + sz * (hz - 0.05)], [x + sx * (hx - 0.05), y + 2.4, z + sz * (hz - 0.05)], 0.03, '#4a4d50', 10);
  part(b, x - 2.45, x + 2.45, y + 2.4, y + 2.46, z - 1.4, z + 1.4, '#9b9d98');
  for (const s of [-1, 1]) {
    part(b, x - 2.47, x + 2.47, y + 2.2, y + 2.5, z + s * 1.41 - 0.02, z + s * 1.41 + 0.02, '#d99a1e');
    part(b, x - 2.47, x + 2.47, y + 2.2, y + 2.225, z + s * 1.41 - 0.025, z + s * 1.41 + 0.025, '#8c1f1a');
    part(b, x + s * 2.46 - 0.02, x + s * 2.46 + 0.02, y + 2.2, y + 2.5, z - 1.4, z + 1.4, '#d99a1e');
    b.box([x - 1.1, x + 1.1], [y + 2.14, y + 2.17], [z + s * 0.9 - 0.02, z + s * 0.9 + 0.02], '#f4f4ea', { mat: 'lamp' });
  }
  // glass cases at two corners: frame, shelves, rows of packets and sweets
  for (const [cx, s] of [[x + 1.25, 1], [x - 1.2, -1], [x + 1.25, -1]]) {
    const cz = z + s * 0.93;
    for (const dx of [-0.75, 0.75]) for (const dz of [-0.2, 0.2]) part(b, cx + dx - 0.012, cx + dx + 0.012, y + 1.07, y + 1.72, cz + dz - 0.012, cz + dz + 0.012, '#c2c5c6');
    for (const h of [1.07, 1.28, 1.49, 1.7]) part(b, cx - 0.76, cx + 0.76, y + h, y + h + 0.012, cz - 0.21, cz + 0.21, h > 1.6 ? '#b7bcbd' : '#8fa0a2');
    for (const h of [1.085, 1.295, 1.505]) for (let i = 0; i < 11; i++) {
      const c = PACKS[Math.floor(rand() * PACKS.length)];
      const px = cx - 0.68 + i * 0.135;
      if (rand() < 0.3) for (let q = 0; q < 3; q++) b.add(new THREE.SphereGeometry(0.032, 7, 5), { color: rand() < 0.5 ? '#c98a3a' : '#8a4a1e', position: [px + (q % 2) * 0.05, y + h + 0.03 + (q > 1 ? 0.045 : 0), cz + 0.1 * s + (q - 1) * 0.03] });
      else part(b, px - 0.045, px + 0.045, y + h, y + h + 0.1 + rand() * 0.05, cz + 0.05 * s - 0.05, cz + 0.05 * s + 0.05, c, [0, (rand() - 0.5) * 0.3, 0]);
    }
  }
  // stove with two burners, big kettle, milk pan, tray of glasses, sugar tins
  const sx = x - 0.85;
  const sz = z + 0.86;
  part(b, sx - 0.42, sx + 0.42, y + 1.07, y + 1.19, sz - 0.2, sz + 0.2, '#6f7274');
  for (const d of [-0.2, 0.22]) {
    b.add(new THREE.TorusGeometry(0.1, 0.01, 5, 14), { color: '#1c1c1c', position: [sx + d, y + 1.205, sz], rotation: [Math.PI / 2, 0, 0] });
    cyl(b, 0.045, 0.045, 0.03, [sx + d, y + 1.19, sz], '#b08a3c', 12);
    cyl(b, 0.016, 0.016, 0.03, [sx + d, y + 1.13, sz + 0.21], '#1a1a1a', 8, [Math.PI / 2, 0, 0]);
  }
  b.add(new THREE.LatheGeometry([[0, 0], [0.13, 0], [0.16, 0.05], [0.15, 0.16], [0.08, 0.23], [0.05, 0.24], [0, 0.26]].map(([r, h]) => new THREE.Vector2(r, h)), 20), { color: '#9b9a93', position: [sx - 0.2, y + 1.215, sz] });
  rod(b, [sx - 0.06, y + 1.32, sz], [sx + 0.07, y + 1.44, sz], 0.016, '#8f8e88', 8);
  b.add(new THREE.TorusGeometry(0.13, 0.009, 5, 14, Math.PI), { color: '#2b2b2b', position: [sx - 0.2, y + 1.42, sz] });
  b.add(new THREE.LatheGeometry([[0, 0], [0.12, 0], [0.14, 0.12], [0.15, 0.125], [0.13, 0.12], [0.12, 0.1], [0, 0.1]].map(([r, h]) => new THREE.Vector2(r, h)), 20), { color: '#a7a6a0', position: [sx + 0.22, y + 1.215, sz] });
  rod(b, [sx + 0.36, y + 1.32, sz], [sx + 0.6, y + 1.36, sz + 0.03], 0.011, '#2a2a2a', 8);
  for (let i = 0; i < 12; i++) {
    const p = [x - 0.18 + (i % 4) * 0.08, y + 1.115, z + 0.8 + Math.floor(i / 4) * 0.08];
    cyl(b, 0.022, 0.03, 0.085, p, '#a9b8b6', 10);
    if (i % 3) cyl(b, 0.02, 0.026, 0.055, [p[0], p[1] + 0.003, p[2]], '#8a5429', 10);
  }
  for (let i = 0; i < 4; i++) {
    cyl(b, 0.055, 0.055, 0.17, [x + 0.3 - i * 0.14, y + 1.155, z - 0.92], ['#a33a2c', '#c9a33a', '#3c6a8a', '#8f9294'][i], 14);
    cyl(b, 0.058, 0.058, 0.02, [x + 0.3 - i * 0.14, y + 1.25, z - 0.92], '#77797a', 14);
  }
  // water bottles on the back shelf, strings of small packets from the roof, gas cylinder, menu board, calendar
  part(b, x - 1.9, x + 1.9, y + 1.5, y + 1.52, z - 0.16, z + 0.16, '#7c6a4c');
  for (const s of [-1, 1]) rod(b, [x + s * 1.9, y + 1.05, z], [x + s * 1.9, y + 2.4, z], 0.018, '#55585a', 8);
  for (let i = 0; i < 26; i++) {
    const p = [x - 1.8 + i * 0.144, y + 1.52, z + (i % 2 ? 0.06 : -0.06)];
    cyl(b, 0.036, 0.036, 0.2, [p[0], p[1] + 0.1, p[2]], i % 5 === 2 ? '#5b2412' : i % 5 === 4 ? '#c9661a' : '#9fb9c2', 10);
    cyl(b, 0.034, 0.014, 0.06, [p[0], p[1] + 0.23, p[2]], '#9fb9c2', 10);
    cyl(b, 0.016, 0.016, 0.025, [p[0], p[1] + 0.27, p[2]], '#2b63a8', 8);
    part(b, p[0] - 0.037, p[0] + 0.037, p[1] + 0.07, p[1] + 0.14, p[2] - 0.037, p[2] + 0.037, PACKS[i % 4]);
  }
  for (const s of [-1, 1]) for (let i = 0; i < 12; i++) {
    const px = x - 2.1 + i * 0.38;
    const c = PACKS[(i * 3 + (s > 0 ? 1 : 0)) % PACKS.length];
    const n = 4 + Math.floor(rand() * 4);
    for (let k = 0; k < n; k++) part(b, px - 0.05, px + 0.05, y + 2.13 - k * 0.088, y + 2.205 - k * 0.088, z + s * 1.33 - 0.01, z + s * 1.33 + 0.01, c, [(rand() - 0.5) * 0.25, (rand() - 0.5) * 0.4, 0]);
  }
  cyl(b, 0.15, 0.15, 0.42, [x - hx - 0.3, y + 0.25, z + 0.3], '#a8261e', 18);
  b.add(new THREE.SphereGeometry(0.15, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), { color: '#a8261e', position: [x - hx - 0.3, y + 0.46, z + 0.3], scale: [1, 0.5, 1] });
  b.add(new THREE.TorusGeometry(0.09, 0.012, 6, 14), { color: '#8c1f19', position: [x - hx - 0.3, y + 0.6, z + 0.3], rotation: [Math.PI / 2, 0, 0] });
  rod(b, [x - hx - 0.3, y + 0.53, z + 0.3], [x - hx, y + 0.8, z + 0.5], 0.012, '#d2641e', 6);
  for (const s of [-1, 1]) {
    part(b, x - 0.55, x + 0.35, y + 1.66, y + 2.12, z + s * 1.16 - 0.012, z + s * 1.16 + 0.012, '#14332a');
    for (let r = 0; r < 6; r++) {
      part(b, x - 0.5, x - 0.18 + rand() * 0.14, y + 2.04 - r * 0.066, y + 2.065 - r * 0.066, z + s * 1.176 - 0.002, z + s * 1.176 + 0.002, '#e4e2d4');
      part(b, x + 0.17, x + 0.3, y + 2.04 - r * 0.066, y + 2.065 - r * 0.066, z + s * 1.176 - 0.002, z + s * 1.176 + 0.002, '#e8c24a');
    }
  }
  noted(b, x - hx - 0.47, x + hx + 0.1, z - hz - 0.1, z + hz + 0.1);
}

/** Stainless-steel water cooler with three taps over a basin, louvres, a filter and its pipe. x = its left end. */
export function waterCooler(b, x, z, y) {
  const steel = '#b4babd';
  const [x0, x1] = [x, x + 0.8];
  const mid = x + 0.4;
  for (const dx of [0.06, 0.74]) for (const dz of [-0.28, 0.28]) cyl(b, 0.02, 0.025, 0.1, [x + dx, y + 0.05, z + dz], '#3a3c3e', 8);
  part(b, x0, x1, y + 0.1, y + 1.38, z - 0.33, z + 0.33, steel);
  part(b, x0 - 0.012, x1 + 0.012, y + 1.38, y + 1.405, z - 0.342, z + 0.342, '#cbd0d2');
  for (const s of [-1, 1]) {
    const f = z + s * 0.33;
    for (let k = 0; k < 9; k++) part(b, mid - 0.28, mid + 0.28, y + 0.16 + k * 0.045, y + 0.172 + k * 0.045, f - 0.006, f + 0.006, '#4c5052'); // louvres
    part(b, mid - 0.34, mid + 0.34, y + 0.8, y + 1.16, f - 0.008, f + 0.004, '#8c9396'); // tap recess
    part(b, mid - 0.37, mid + 0.37, y + 0.66, y + 0.69, f - 0.02 + (s < 0 ? -0.2 : 0), f + 0.02 + (s > 0 ? 0.2 : 0), '#9fa6a9'); // basin
    part(b, mid - 0.37, mid + 0.37, y + 0.66, y + 0.76, f + s * 0.21 - 0.008, f + s * 0.21 + 0.008, '#b9bfc2');
    for (const q of [-0.37, 0.37]) part(b, mid + q - 0.008, mid + q + 0.008, y + 0.66, y + 0.76, Math.min(f, f + s * 0.21), Math.max(f, f + s * 0.21), '#b9bfc2');
    for (const [q, c] of [[-0.22, '#2b63a8'], [0, '#2b63a8'], [0.22, '#a8261e']]) {
      rod(b, [mid + q, y + 1.04, f], [mid + q, y + 1.04, f + s * 0.1], 0.012, '#d3d6d6', 8);
      rod(b, [mid + q, y + 1.045, f + s * 0.095], [mid + q, y + 0.97, f + s * 0.105], 0.01, '#d3d6d6', 8);
      part(b, mid + q - 0.03, mid + q + 0.03, y + 1.06, y + 1.072, f + s * 0.06 - 0.008, f + s * 0.06 + 0.008, c);
    }
    part(b, mid - 0.3, mid + 0.3, y + 1.22, y + 1.33, f - 0.004, f + 0.004, '#1f5a9c');
    part(b, mid - 0.24, mid + 0.05, y + 1.26, y + 1.29, f - 0.006, f + 0.006, '#e9ebea');
  }
  for (const dz of [-0.12, 0.04]) cyl(b, 0.055, 0.055, 0.3, [x1 + 0.07, y + 1.1, z + dz], dz < 0 ? '#e4e6e4' : '#3f78ad', 12); // filters
  rod(b, [x1 + 0.07, y, z + 0.18], [x1 + 0.07, y + 1.25, z + 0.18], 0.012, '#8a8d8e', 8);
  noted(b, x0 - 0.02, x1 + 0.14, z - 0.56, z + 0.56);
}

/** Hand-pulled parcel trolley: plank deck on an iron frame, four spoked wheels, pull bar; loaded with sacks and tied cartons. */
export function parcelTrolley(b, x, z, y, rand, load) {
  const iron = '#3b3f43';
  for (const s of [-1, 1]) {
    part(b, x - 1.25, x + 1.25, y + 0.35, y + 0.41, z + s * 0.52 - 0.025, z + s * 0.52 + 0.025, iron);
    for (const wx of [-0.85, 0.85]) {
      b.add(new THREE.TorusGeometry(0.155, 0.024, 6, 20), { color: '#171717', position: [x + wx, y + 0.18, z + s * 0.58] });
      cyl(b, 0.035, 0.035, 0.07, [x + wx, y + 0.18, z + s * 0.58], iron, 10, [Math.PI / 2, 0, 0]);
      for (let k = 0; k < 3; k++) {
        const a = (k * Math.PI) / 3 + wx;
        rod(b, [x + wx - Math.cos(a) * 0.15, y + 0.18 - Math.sin(a) * 0.15, z + s * 0.58], [x + wx + Math.cos(a) * 0.15, y + 0.18 + Math.sin(a) * 0.15, z + s * 0.58], 0.01, iron, 5);
      }
      for (const d of [-0.1, 0.1]) rod(b, [x + wx, y + 0.18, z + s * 0.5], [x + wx + d, y + 0.36, z + s * 0.5], 0.014, iron, 5);
    }
  }
  for (const wx of [-0.85, 0.85]) rod(b, [x + wx, y + 0.18, z - 0.58], [x + wx, y + 0.18, z + 0.58], 0.018, '#2b2b2b', 8);
  for (let k = 0; k < 8; k++) part(b, x - 1.27, x + 1.27, y + 0.41, y + 0.44, z - 0.58 + k * 0.146, z - 0.445 + k * 0.146, ['#7a6244', '#6b5439', '#84694a'][k % 3]);
  for (const s of [-1, 1]) {
    for (let k = 0; k < 2; k++) rod(b, [x + s * 1.25, y + 0.66 + k * 0.28, z - 0.53], [x + s * 1.25, y + 0.66 + k * 0.28, z + 0.53], 0.017, iron, 8);
    for (const dz of [-0.53, 0, 0.53]) rod(b, [x + s * 1.25, y + 0.42, z + dz], [x + s * 1.25, y + 0.94, z + dz], 0.017, iron, 8);
  }
  rod(b, [x + 1.2, y + 0.3, z], [x + 1.75, y + 0.06, z], 0.017, iron, 8);
  rod(b, [x + 1.75, y + 0.05, z - 0.18], [x + 1.75, y + 0.05, z + 0.18], 0.017, iron, 8);
  noted(b, x - 1.3, x + 1.8, z - 0.65, z + 0.65);
  if (!load) return;
  const n = 4 + Math.floor(rand() * 4);
  for (let k = 0; k < n; k++) {
    const top = k >= 6;
    const at = [x - 0.8 + (k % 3) * 0.78, y + 0.44 + (top ? 0.36 : 0), z + (top ? 0 : k < 3 ? -0.28 : 0.28)];
    parcel(b, at[0], at[1], at[2], rand);
  }
}

/** One parcel: a stuffed gunny sack with a sewn mouth and a mark, or a taped and roped carton. */
export function parcel(b, x, y, z, rand) {
  const yaw = (rand() - 0.5) * 0.3;
  if (rand() < 0.55) {
    const c = ['#a8946a', '#9a865c', '#b3a178', '#c9c4b4'][Math.floor(rand() * 4)];
    const g = new THREE.SphereGeometry(1, 16, 10);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      // pillow: squarish, flat below, creased towards the sewn ends
      const q = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.sign(v) * Math.abs(v) ** 0.62);
      const crease = 1 + 0.035 * Math.sin(q[2] * 11 + q[0] * 5) * Math.abs(q[0]);
      p.setXYZ(i, q[0] * 0.37, Math.max(q[1], -0.86) * 0.17 * crease * (1 - 0.3 * q[0] ** 4), q[2] * 0.25 * crease);
    }
    g.computeVertexNormals();
    b.add(g, { color: c, position: [x, y + 0.146, z], rotation: [0, yaw, 0] });
    for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(0.05, 0.02, 0.36), { color: '#6f6244', position: [x + s * 0.375 * Math.cos(yaw), y + 0.15, z - s * 0.375 * Math.sin(yaw)], rotation: [0, yaw, 0] });
    b.add(new THREE.BoxGeometry(0.2, 0.004, 0.1), { color: '#2a3c66', position: [x, y + 0.302, z], rotation: [0, yaw, 0] });
    return;
  }
  const [w, h, d] = [0.6 + rand() * 0.1, 0.3 + rand() * 0.12, 0.42 + rand() * 0.08];
  b.add(new THREE.BoxGeometry(w, h, d), { color: ['#9c7444', '#a67e4d', '#8f6a3f'][Math.floor(rand() * 3)], position: [x, y + h / 2, z], rotation: [0, yaw, 0] });
  b.add(new THREE.BoxGeometry(w + 0.006, h + 0.006, 0.06), { color: '#b99a62', position: [x, y + h / 2, z], rotation: [0, yaw, 0] }); // tape
  for (const q of [-0.18, 0.18]) b.add(new THREE.BoxGeometry(0.014, h + 0.016, d + 0.016), { color: '#d8cfb4', position: [x + q * Math.cos(yaw), y + h / 2, z - q * Math.sin(yaw)], rotation: [0, yaw, 0] }); // rope
  b.add(new THREE.BoxGeometry(0.16, 0.004, 0.11), { color: '#e3e0d4', position: [x - 0.05, y + h + 0.004, z + 0.1], rotation: [0, yaw, 0] }); // label
}

/** Drinking-water stand, 3.2 × 1.6 m: tiled trough, a long steel basin each side, four brass taps a side on a pipe, tank and board. */
export function waterTaps(b, x, z, y) {
  const [hx, hz] = [1.6, 0.8];
  part(b, x - hx + 0.02, x + hx - 0.02, y, y + 0.72, z - hz + 0.02, z + hz - 0.02, '#77756d');
  for (const s of [-1, 1]) {
    for (let j = 0; j < 4; j++) {
      for (let i = 0; i < 16; i++) part(b, x - hx + i * 0.2 + 0.003, x - hx + (i + 1) * 0.2 - 0.003, y + 0.06 + j * 0.17, y + 0.224 + j * 0.17, z + s * hz - 0.012, z + s * hz + 0.012, j === 3 ? '#2a5f97' : (i * 5 + j * 3) % 7 === 2 ? '#c3c3ba' : '#d6d6ce');
      for (let i = 0; i < 8; i++) part(b, x + s * hx - 0.012, x + s * hx + 0.012, y + 0.06 + j * 0.17, y + 0.224 + j * 0.17, z - hz + i * 0.2 + 0.003, z - hz + (i + 1) * 0.2 - 0.003, j === 3 ? '#2a5f97' : '#d2d2ca');
    }
    // basin: floor, rim, waste
    part(b, x - hx, x + hx, y + 0.72, y + 0.735, z + s * 0.45 - 0.33, z + s * 0.45 + 0.33, '#8f979a');
    part(b, x - hx - 0.03, x + hx + 0.03, y + 0.72, y + 0.84, z + s * hz - 0.03, z + s * hz + 0.03, '#b6bcbe');
    for (const e of [-1, 1]) part(b, x + e * hx - 0.03, x + e * hx + 0.03, y + 0.72, y + 0.84, z + s * 0.45 - 0.35, z + s * 0.45 + 0.35, '#b6bcbe');
    for (const e of [-0.8, 0.8]) cyl(b, 0.035, 0.035, 0.006, [x + e, y + 0.739, z + s * 0.5], '#2e3133', 12);
    for (const tx of [-1.15, -0.4, 0.4, 1.15]) {
      rod(b, [x + tx, y + 1.12, z + s * 0.1], [x + tx, y + 1.12, z + s * 0.24], 0.014, '#a98a3e', 8);
      rod(b, [x + tx, y + 1.13, z + s * 0.235], [x + tx, y + 1.045, z + s * 0.25], 0.012, '#a98a3e', 8);
      rod(b, [x + tx, y + 1.12, z + s * 0.17], [x + tx, y + 1.17, z + s * 0.17], 0.009, '#a98a3e', 6);
      part(b, x + tx - 0.032, x + tx + 0.032, y + 1.168, y + 1.18, z + s * 0.17 - 0.008, z + s * 0.17 + 0.008, '#8c7233');
    }
    rod(b, [x - 1.5, y + 1.0, z + s * 0.1], [x + 1.5, y + 1.0, z + s * 0.1], 0.018, '#8d9395', 8);
    part(b, x - 1.1, x + 1.1, y + 1.98, y + 2.36, z + s * 0.14 - 0.01, z + s * 0.14 + 0.01, '#1d568f');
    part(b, x - 1.06, x + 1.06, y + 2.01, y + 2.33, z + s * 0.152 - 0.002, z + s * 0.152 + 0.002, '#dfe5e8');
    part(b, x - 1.03, x + 1.03, y + 2.04, y + 2.3, z + s * 0.156 - 0.002, z + s * 0.156 + 0.002, '#1d568f');
    b.add(new THREE.SphereGeometry(0.07, 14, 10), { color: '#e6ecee', position: [x - 0.8, y + 2.14, z + s * 0.16], scale: [1, 1.05, 0.06] }); // drop
    b.add(new THREE.ConeGeometry(0.06, 0.12, 14), { color: '#e6ecee', position: [x - 0.8, y + 2.235, z + s * 0.16], scale: [1, 1, 0.06] });
    for (let k = 0; k < 2; k++) part(b, x - 0.55, x + 0.9 - k * 0.4, y + 2.2 - k * 0.09, y + 2.235 - k * 0.09, z + s * 0.16 - 0.002, z + s * 0.16 + 0.002, '#e6ecee');
  }
  part(b, x - hx, x + hx, y + 0.72, y + 1.18, z - 0.1, z + 0.1, '#cdccc4'); // back wall between the basins
  part(b, x - hx - 0.02, x + hx + 0.02, y + 1.18, y + 1.21, z - 0.12, z + 0.12, '#9a978d');
  for (const e of [-1.45, 1.45]) rod(b, [x + e, y + 1.2, z], [x + e, y + 2.55, z], 0.026, '#4c5053', 10);
  part(b, x - 1.5, x + 1.5, y + 1.94, y + 1.97, z - 0.16, z + 0.16, '#4c5053');
  part(b, x - 1.9, x + 1.9, y + 2.55, y + 2.585, z - 1.0, z + 1.0, '#8d9896'); // small roof
  rod(b, [x + 1.3, y + 1.2, z], [x + 1.3, y + 1.94, z], 0.018, '#8d9395', 8);
  b.floor?.taps?.push({ x: x + 0.4, z: z + 0.25 });
  noted(b, x - hx - 0.05, x + hx + 0.05, z - hz - 0.05, z + hz + 0.05);
}
