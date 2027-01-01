// Microsoft Rocketbox avatars (MIT) → the game's own small format. Not part of the build; run by hand:
//   node scripts/people/convert.mjs <Rocketbox/Assets/Avatars/Adults> public/assets/models/people     (needs ffmpeg)
// Out: people.bin (all bodies: JSON header + packed vertices) and one <id>.webp per person (body | head | see-through hair).
// The arms are lowered to the sides and the ~80 bones folded into the ten limbs the crowd shader moves (world/models/realPeople.js).
// Skin and hair are toned to an Indian crowd.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import * as THREE from 'three';

globalThis.self = globalThis;
globalThis.window = globalThis;
globalThis.document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, set src(v) {} }) };
const { FBXLoader } = await import('three/addons/loaders/FBXLoader.js');
const [src, out] = process.argv.slice(2);
const CELL = 768;
const HEIGHT = { m: 1.72, f: 1.6 };

// limb codes of people.js: 0 body, 1/2 thigh, 9/10 shin, 3/4 upper arm, 11/12 forearm, 8 head (left / right)
function limbOf(bone) {
  for (let b = bone; b; b = b.parent) {
    const n = b.name.replace(/^Bip01_?/, '');
    const side = n.startsWith('L_') ? 0 : 1;
    if (/_Thigh$/.test(n)) return 1 + side;
    if (/_(Calf|Foot)$/.test(n)) return 9 + side;
    if (/_UpperArm$/.test(n)) return 3 + side;
    if (/_Forearm$/.test(n)) return 11 + side;
    if (n === 'Head') return 8;
    if (n === 'Neck') return -1; // half body, half head
  }
  return 0;
}
const wp = (o) => o.getWorldPosition(new THREE.Vector3());
function aim(bone, child, dir) {
  const now = wp(child).sub(wp(bone)).normalize();
  const turn = new THREE.Quaternion().setFromUnitVectors(now, dir.clone().normalize());
  const world = bone.getWorldQuaternion(new THREE.Quaternion()).premultiply(turn);
  bone.quaternion.copy(bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world));
  bone.updateMatrixWorld(true);
}
const raw = (file) => execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `scale=${CELL}:${CELL}:flags=area,format=rgba`, '-f', 'rawvideo', '-'], { maxBuffer: 1 << 28 });

/** Fair skin → brown, fair hair → near black; clothes stay. `tone` 0…1 = how dark. */
function tint(px, tone, head) {
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i], g = px[i + 1], b = px[i + 2];
    const rg = r / (g + 1), bg = b / (g + 1), lum = (r + g + b) / 3;
    const skin = Math.min(1, Math.max(0, (rg - 1.14) * 10)) * Math.min(1, Math.max(0, (0.97 - bg) * 10)) * Math.min(1, Math.max(0, (lum - 62) / 50));
    const k = [0.86 - 0.26 * tone, 0.76 - 0.3 * tone, 0.66 - 0.32 * tone];
    const hair = head ? (1 - skin) * Math.min(1, Math.max(0, (rg - 1.03) * 12)) : 0;
    for (let c = 0; c < 3; c++) px[i + c] = px[i + c] * (1 + skin * (k[c] - 1)) * (1 - 0.62 * hair);
  }
  return px;
}

const people = [];
const chunks = [];
let at = 0;
const push = (arr) => {
  const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
  const pad = Buffer.alloc((4 - (b.length % 4)) % 4);
  const o = at;
  chunks.push(b, pad);
  at += b.length + pad.length;
  return o;
};
fs.readdirSync(src).forEach((dir, di) => {
  const file = path.join(src, dir, 'Export', `${dir}.fbx`);
  const bytes = fs.readFileSync(file);
  const scene = new FBXLoader().parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
  scene.updateMatrixWorld(true);
  let mesh = null;
  const bones = {};
  scene.traverse((o) => {
    if (o.isSkinnedMesh && (!mesh || o.geometry.attributes.position.count > mesh.geometry.attributes.position.count)) mesh = o;
    if (o.isBone) bones[o.name.replace(/^Bip01_?/, '')] = o;
  });
  for (const s of ['L', 'R']) {
    const x = s === 'L' ? 1 : -1;
    aim(bones[`${s}_UpperArm`], bones[`${s}_Forearm`], new THREE.Vector3(0.13 * x, -1, -0.02));
    aim(bones[`${s}_Forearm`], bones[`${s}_Hand`], new THREE.Vector3(0.05 * x, -1, 0.06));
  }
  scene.updateMatrixWorld(true);
  mesh.skeleton.update();
  const g = mesh.geometry;
  const n = g.attributes.position.count;
  const limb = mesh.skeleton.bones.map(limbOf);
  const mats = [].concat(mesh.material).map((m) => (/opacity/i.test(m.name) ? 2 : /head/i.test(m.name) ? 1 : 0));
  const cell = new Uint8Array(n);
  for (const gr of g.groups) cell.fill(mats[gr.materialIndex], gr.start, gr.start + gr.count);
  const P = new THREE.Vector3(), N = new THREE.Vector3(), Q = new THREE.Vector3();
  const sex = /^Female/.test(dir) ? 'f' : 'm';
  const box = new THREE.Box3();
  const pos = [], nor = [];
  for (let i = 0; i < n; i++) {
    P.fromBufferAttribute(g.attributes.position, i);
    N.fromBufferAttribute(g.attributes.normal, i);
    Q.copy(P).addScaledVector(N, 1);
    mesh.applyBoneTransform(i, P);
    mesh.applyBoneTransform(i, Q);
    P.applyMatrix4(mesh.matrixWorld);
    Q.applyMatrix4(mesh.matrixWorld).sub(P).normalize();
    pos.push(P.z, P.y, -P.x); // facing +Z → facing +X
    nor.push(Q.z, Q.y, -Q.x);
    box.expandByPoint(P);
  }
  const k = HEIGHT[sex] / (box.max.y - box.min.y);
  const y0 = box.min.y;
  const J = (name) => { const v = wp(bones[name]); return [+(v.z * k).toFixed(4), +((v.y - y0) * k).toFixed(4), +(Math.abs(v.x) * k).toFixed(4)]; };
  // weld and pack
  const seen = new Map();
  const index = [], vp = [], vn = [], vt = [], vl = [], vw = [];
  const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, uv = g.attributes.uv;
  for (let i = 0; i < n; i++) {
    const w = new Map();
    const add = (l, x) => w.set(l, (w.get(l) ?? 0) + x);
    for (let c = 0; c < 4; c++) {
      const x = sw.getComponent(i, c);
      if (x <= 0) continue;
      const l = limb[si.getComponent(i, c)];
      if (l < 0) { add(0, x / 2); add(8, x / 2); } else add(l, x);
    }
    const top = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = top.reduce((a, t) => a + t[1], 0) || 1;
    const ws = top.map((t) => Math.round((t[1] / sum) * 255));
    while (top.length < 4) { top.push([0, 0]); ws.push(0); }
    ws[0] += 255 - ws.reduce((a, b) => a + b, 0);
    const wrap = (x) => Math.min(0.999, Math.max(0.001, x > 1 || x < 0 ? x - Math.floor(x) : x));
    const row = [
      ...[pos[i * 3] * k, (pos[i * 3 + 1] - y0) * k, pos[i * 3 + 2] * k].map((v) => Math.round(v * 16000)),
      ...[0, 1, 2].map((c) => Math.round(nor[i * 3 + c] * 127)),
      Math.round(((cell[i] + wrap(uv.getX(i))) / 3) * 65535), Math.round(wrap(uv.getY(i)) * 65535),
      ...top.map((t) => t[0]), ...ws,
    ];
    const key = row.join();
    let id = seen.get(key);
    if (id === undefined) {
      seen.set(key, (id = vp.length / 4));
      vp.push(row[0], row[1], row[2], 0);
      vn.push(row[3], row[4], row[5], 0);
      vt.push(row[6], row[7]);
      vl.push(...row.slice(8, 12));
      vw.push(...row.slice(12, 16));
    }
    index.push(id);
  }
  const id = dir.toLowerCase().replace(/(fe)?male_adult_/, (m) => (m[0] === 'f' ? 'f' : 'm'));
  const rec = { id, sex, verts: vp.length / 4, tris: index.length / 3, hip: J('L_Thigh'), knee: J('L_Calf'), shoulder: J('L_UpperArm'), elbow: J('L_Forearm'), neck: J('Neck') };
  Object.assign(rec, { position: push(Int16Array.from(vp)), normal: push(Int8Array.from(vn)), uv: push(Uint16Array.from(vt)), limb: push(Uint8Array.from(vl)), weight: push(Uint8Array.from(vw)), index: push(Uint16Array.from(index)) });
  people.push(rec);
  // the three pictures side by side
  const tdir = path.join(src, dir, 'Textures');
  const pick = (w) => fs.readdirSync(tdir).find((f) => f.endsWith(`_${w}_color.tga`));
  const tone = id === 'm15' ? 0 : [0.25, 0.7, 0.45, 0.9, 0.55, 0.8][di % 6];
  const sheet = Buffer.alloc(CELL * 3 * CELL * 4);
  ['body', 'head', 'opacity'].forEach((w, c) => {
    const f = pick(w);
    if (!f) return;
    const px = raw(path.join(tdir, f));
    if (id !== 'm15') tint(px, tone, w !== 'body');
    for (let y = 0; y < CELL; y++) px.copy(sheet, (y * CELL * 3 + c * CELL) * 4, y * CELL * 4, (y + 1) * CELL * 4);
  });
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${CELL * 3}x${CELL}`, '-i', '-', '-c:v', 'libwebp', '-quality', '84', path.join(out, `${id}.webp`)], { input: sheet });
  console.log(id, rec.verts, rec.tris, 'hip', rec.hip, 'shoulder', rec.shoulder, 'elbow', rec.elbow, 'neck', rec.neck);
});
const head = Buffer.from(JSON.stringify({ unit: 1 / 16000, people }));
const pad = Buffer.alloc((4 - (head.length % 4)) % 4, 32);
const len = Buffer.alloc(4);
len.writeUInt32LE(head.length + pad.length);
fs.writeFileSync(path.join(out, 'people.bin'), Buffer.concat([len, head, pad, ...chunks]));
