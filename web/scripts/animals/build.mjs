// Sculpts the animals of species.mjs into skinned meshes: public/assets/models/animals/<name>.bin (original work, no dependencies).
//   node scripts/animals/build.mjs [name…]
// Each body is a distance field; its surface is taken with surface nets on a fine grid (near mesh) and a coarse one (far mesh).
// File: uint32 length of the JSON head, the head (bones, meshes: counts and offsets), then per mesh: position int16×3 (× head.scale),
// normal int8×4, colour uint8×4 (shade, tone, 0, 0), bone index uint8×4, bone weight uint8×4, triangles uint32.
import fs from 'node:fs';
import * as THREE from 'three';
import { SPECIES } from './species.mjs';

export const TONES = ['skin', 'dark', 'white', 'ear', 'eye', 'nose', 'nail', 'ivory', 'horn'];
const OUT = new URL('../../public/assets/models/animals/', import.meta.url);

/** Parts with "*" or mirror: both sides written out, rotations as matrices. */
function spread(parts) {
  const out = [];
  for (const p of parts) {
    const star = p.bone.includes('*');
    for (const s of star || p.mirror ? [1, -1] : [1]) {
      const f = (v) => [v[0], v[1], v[2] * s];
      const q = { ...p, bone: p.bone.replace('*', s > 0 ? 'R' : 'L'), tone: TONES.indexOf(p.tone ?? 'skin') };
      if (p.t === 'c') Object.assign(q, { a: f(p.a), b: f(p.b) });
      else {
        q.p = f(p.p);
        const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(p.rot[1] * s, p.rot[0] * s, p.rot[2], 'YXZ')).invert().elements;
        q.m = [m[0], m[4], m[8], m[1], m[5], m[9], m[2], m[6], m[10]];
      }
      out.push(q);
    }
  }
  return out;
}
function dist(q, x, y, z) {
  if (q.t === 'c') {
    const [ax, ay, az] = q.a, bx = q.b[0] - ax, by = q.b[1] - ay, bz = q.b[2] - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * bx + (y - ay) * by + (z - az) * bz) / (bx * bx + by * by + bz * bz)));
    return Math.hypot(x - ax - bx * t, y - ay - by * t, z - az - bz * t) - (q.ra + (q.rb - q.ra) * t);
  }
  const X = x - q.p[0], Y = y - q.p[1], Z = z - q.p[2], m = q.m, r = q.r;
  const u = (m[0] * X + m[1] * Y + m[2] * Z) / r[0], v = (m[3] * X + m[4] * Y + m[5] * Z) / r[1], w = (m[6] * X + m[7] * Y + m[8] * Z) / r[2];
  const k0 = Math.hypot(u, v, w), k1 = Math.hypot(u / r[0], v / r[1], w / r[2]);
  return k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -Math.min(...r);
}
const reach = (q) => (q.t === 'c' ? [0, 1, 2].map((i) => [Math.min(q.a[i] - q.ra, q.b[i] - q.rb), Math.max(q.a[i] + q.ra, q.b[i] + q.rb)]) : [0, 1, 2].map((i) => [q.p[i] - Math.max(...q.r), q.p[i] + Math.max(...q.r)]));

function field(parts) {
  return (x, y, z) => {
    let d = 1e3;
    for (const q of parts) {
      const e = dist(q, x, y, z);
      if (q.cut) { // a hollow: the socket of an eye, the cup of an ear
        const h = Math.max(q.k - Math.abs(d + e), 0) / q.k;
        d = Math.max(d, -e) + h * h * q.k * 0.25;
        continue;
      }
      const h = Math.max(q.k - Math.abs(d - e), 0) / q.k;
      d = Math.min(d, e) - h * h * q.k * 0.25;
    }
    return Math.max(d, -y); // flat soles
  };
}

function surface(parts, cell) {
  const f = field(parts);
  const box = [0, 1, 2].map((i) => { const r = parts.map((p) => reach(p)[i]); return [Math.min(...r.map((v) => v[0])) - cell * 2.5, Math.max(...r.map((v) => v[1])) + cell * 2.5]; });
  box[1][0] = -cell * 2.5;
  const n = box.map(([a, b]) => Math.ceil((b - a) / cell) + 1);
  const V = new Float32Array(n[0] * n[1] * n[2]);
  const id = (i, j, k) => i + n[0] * (j + n[1] * k);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) V[id(i, j, k)] = f(box[0][0] + i * cell, box[1][0] + j * cell, box[2][0] + k * cell);
  const at = new Int32Array(V.length).fill(-1);
  const pos = [], tri = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    const v = [];
    for (let c = 0; c < 8; c++) v.push(V[id(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]);
    const neg = v.filter((x) => x < 0).length;
    if (!neg || neg === 8) continue;
    let sx = 0, sy = 0, sz = 0, m = 0;
    for (const [a, b] of E) if (v[a] < 0 !== v[b] < 0) {
      const t = v[a] / (v[a] - v[b]);
      sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; m++;
    }
    at[id(i, j, k)] = pos.length / 3;
    pos.push(box[0][0] + (i + sx / m) * cell, box[1][0] + (j + sy / m) * cell, box[2][0] + (k + sz / m) * cell);
  }
  const quad = (a, b, c, d, flip) => (flip ? tri.push(a, c, b, a, d, c) : tri.push(a, b, c, a, c, d));
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const s = V[id(i, j, k)] < 0;
    if (s !== V[id(i + 1, j, k)] < 0) quad(at[id(i, j - 1, k - 1)], at[id(i, j, k - 1)], at[id(i, j, k)], at[id(i, j - 1, k)], !s);
    if (s !== V[id(i, j + 1, k)] < 0) quad(at[id(i - 1, j, k - 1)], at[id(i - 1, j, k)], at[id(i, j, k)], at[id(i, j, k - 1)], !s);
    if (s !== V[id(i, j, k + 1)] < 0) quad(at[id(i - 1, j - 1, k)], at[id(i, j - 1, k)], at[id(i, j, k)], at[id(i - 1, j, k)], !s);
  }
  // vertices onto the true surface, normals from the field
  const nor = [];
  for (let v = 0; v < pos.length; v += 3) {
    const h = cell * 0.35;
    const g = (x, y, z) => [f(x + h, y, z) - f(x - h, y, z), f(x, y + h, z) - f(x, y - h, z), f(x, y, z + h) - f(x, y, z - h)];
    for (let q = 0; q < 2; q++) {
      const d = f(pos[v], pos[v + 1], pos[v + 2]);
      const G = g(pos[v], pos[v + 1], pos[v + 2]), l = Math.hypot(...G) || 1;
      if (Math.abs(d) < cell) for (let i = 0; i < 3; i++) pos[v + i] -= (G[i] / l) * d * 0.8;
    }
    const G = g(pos[v], pos[v + 1], pos[v + 2]), l = Math.hypot(...G) || 1;
    nor.push(G[0] / l, G[1] / l, G[2] / l);
  }
  return { pos, nor, tri, f };
}

function mesh(parts, shadeParts, bones, cell, skin) {
  const { pos, nor, tri } = surface(parts, cell);
  const f = field(shadeParts);
  const names = Object.keys(bones);
  const n = pos.length / 3;
  const col = new Uint8Array(n * 4), bi = new Uint8Array(n * 4), bw = new Uint8Array(n * 4);
  const size = Math.max(...parts.map((p) => Math.max(...reach(p).map(([a, b]) => b - a))));
  for (let v = 0; v < n; v++) {
    const [x, y, z] = [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]];
    const [nx, ny, nz] = [nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]];
    // shade in folds and between the legs
    let ao = 1;
    for (const r of [0.03, 0.07, 0.14]) { const d = r * size; ao -= Math.max(0, d - f(x + nx * d, y + ny * d, z + nz * d)) / d * 0.3; }
    col[v * 4] = Math.round(255 * Math.min(1, Math.max(0.15, ao)));
    let near = null, nd = 1e9;
    const w = {};
    for (const p of parts) {
      if (p.cut) continue;
      const d = dist(p, x, y, z);
      if (d < nd) { nd = d; near = p; }
    }
    for (const p of parts) {
      if (p.cut) continue;
      const d = dist(p, x, y, z) - nd;
      const other = (near.bone.endsWith('L') && p.bone.endsWith('R')) || (near.bone.endsWith('R') && p.bone.endsWith('L')); // never to the other leg
      if (!other && d < skin * 3) w[p.bone] = Math.max(w[p.bone] ?? 0, Math.exp(-((d / skin) ** 2) * 2));
    }
    col[v * 4 + 1] = near.tone;
    const top = Object.entries(w).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = top.reduce((s, t) => s + t[1], 0);
    let left = 255;
    top.forEach(([b, x], i) => { const q = i === top.length - 1 ? left : Math.min(left, Math.round((255 * x) / sum)); bi[v * 4 + i] = names.indexOf(b); bw[v * 4 + i] = q; left -= q; });
  }
  return { n, pos, nor, tri, col, bi, bw };
}

if (process.argv[1]?.endsWith('build.mjs')) for (const name of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SPECIES)) {
  const S = SPECIES[name];
  const bones = {};
  for (const [b, [parent, p]] of Object.entries(S.bones)) for (const s of b.includes('*') ? [1, -1] : [1]) bones[b.replace('*', s > 0 ? 'R' : 'L')] = [parent?.replace('*', s > 0 ? 'R' : 'L') ?? null, [p[0], p[1], p[2] * s]];
  const parts = spread(S.parts), extra = spread(S.extra ?? []);
  const meshes = { near: mesh(parts, parts, bones, S.cell, S.skin), far: mesh(parts, parts, bones, S.far, S.skin) };
  if (extra.length) meshes.extra = mesh(extra, [...parts, ...extra], bones, S.cell * 0.55, S.skin);
  const scale = 3.2 / 32767;
  const head = { scale, bones, meshes: {} };
  const blobs = [];
  let off = 0;
  const add = (a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength); const pad = (4 - (b.length % 4)) % 4; blobs.push(b, Buffer.alloc(pad)); const o = off; off += b.length + pad; return o; };
  for (const [k, m] of Object.entries(meshes)) head.meshes[k] = { n: m.n, t: m.tri.length, pos: add(Int16Array.from(m.pos, (x) => Math.round(x / scale))), nor: add(Int8Array.from({ length: m.n * 4 }, (_, i) => (i % 4 === 3 ? 0 : Math.round(127 * m.nor[(i >> 2) * 3 + (i % 4)])))), col: add(m.col), bi: add(m.bi), bw: add(m.bw), tri: add(Uint32Array.from(m.tri)) };
  let json = Buffer.from(JSON.stringify(head));
  json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]);
  const len = Buffer.alloc(4);
  len.writeUInt32LE(json.length);
  fs.mkdirSync(OUT, { recursive: true });
  const data = Buffer.concat([len, json, ...blobs]);
  fs.writeFileSync(new URL(`${name}.bin`, OUT), data);
  console.log(name, Object.entries(meshes).map(([k, m]) => `${k} ${m.tri.length / 3} triangles`).join(', '), `${(data.length / 1e6).toFixed(2)} MB`);
}
