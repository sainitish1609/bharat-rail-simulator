// Realistic look: track parts after real photos and the IRPWM: the prestressed concrete sleeper (2.75 m, raised
// rail seats, lower in the middle, buried to its top edge), the 60 kg rail section (foot, web, head), elastic rail
// clips and loose stones between the sleepers. Used by TrackRoute.jsx; Classic and the standard look keep the old ones.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TRACK } from '../../config/gameConfig.js';
import { seededRandom } from '../geometry.js';

const HALF = TRACK.gauge / 2;
/** Top of the ballast: stones fill the cribs to just under the sleepers' top edge. */
export const REAL_BALLAST_TOP = TRACK.sleeperTop - 0.07;

// [z, half width at the top, top height relative to the rail seat]
const SLEEPER = [
  [-1.375, 0.07, -0.022],
  [-1.1, 0.085, 0],
  [-0.62, 0.085, 0],
  [-0.42, 0.075, -0.034],
  [0.42, 0.075, -0.034],
  [0.62, 0.085, 0],
  [1.1, 0.085, 0],
  [1.375, 0.07, -0.022],
];
/** One sleeper; origin 0.1 m under the rail seat (the old box's centre), x along the track. */
export function makeRealSleeper() {
  const pos = [];
  const quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  const bev = 0.014;
  const ring = ([z, w, y]) => [
    [-0.125, -0.1, z],
    [-w - bev, 0.1 + y - bev, z],
    [-w, 0.1 + y, z],
    [w, 0.1 + y, z],
    [w + bev, 0.1 + y - bev, z],
    [0.125, -0.1, z],
  ];
  const R = SLEEPER.map(ring);
  for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < 5; k++) quad(R[i][k], R[i + 1][k], R[i + 1][k + 1], R[i][k + 1]);
  for (const [r, flip] of [[R[0], false], [R[R.length - 1], true]]) {
    for (let k = 1; k < 5; k++) pos.push(...r[0], ...(flip ? r[k + 1] : r[k]), ...(flip ? r[k] : r[k + 1]));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** The 60 kg rail from foot to head, outer side first (`c` = the rail's centre). */
export const realRailProfile = (c) => {
  const b = TRACK.sleeperTop;
  const half = [
    [0.075, 0],
    [0.075, 0.011],
    [0.02, 0.026],
    [0.0085, 0.042],
    [0.0085, 0.104],
    [0.036, 0.122],
    [0.036, 0.152],
    [0.031, 0.1595],
  ];
  return [...half.map(([x, y]) => [c + x, b + y]), ...half.reverse().map(([x, y]) => [c - x, b + y])];
};

function paint(g, r, gr, b) {
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([r, gr, b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.deleteAttribute('uv');
  return g;
}

/** What you see from close by, one piece per sleeper: four elastic clips in their cast shoulders and ~130 loose stones around it. Origin at the sleeper's. */
export function makeTrackDetail(seed = 5) {
  const rand = seededRandom(seed);
  const parts = [];
  const top = 0.1;
  for (const rail of [HALF, -HALF]) {
    parts.push(paint(new THREE.BoxGeometry(0.15, 0.008, 0.17).toNonIndexed().translate(0, top + 0.001, rail), 0.02, 0.02, 0.022)); // rubber pad
    for (const side of [1, -1]) {
      const z = (d) => rail + side * d;
      parts.push(paint(new THREE.BoxGeometry(0.055, 0.045, 0.035).toNonIndexed().translate(0, top + 0.02, z(0.1)), 0.075, 0.04, 0.025)); // cast-iron shoulder
      // the clip: a bar bent into an "e": down on the rail foot, round the back, through the shoulder
      const c = new THREE.CatmullRomCurve3(
        [[-0.05, 0.03, 0.1], [0.045, 0.03, 0.1], [0.075, 0.045, 0.125], [0.04, 0.062, 0.15], [-0.02, 0.06, 0.14], [-0.055, 0.052, 0.1], [-0.03, 0.036, 0.062], [0.03, 0.032, 0.06]].map(([x, y, d]) => new THREE.Vector3(x, top + y, z(d))),
      );
      parts.push(paint(new THREE.TubeGeometry(c, 14, 0.0095, 5).toNonIndexed(), 0.06, 0.03, 0.018));
    }
  }
  const tones = [[0.15, 0.14, 0.13], [0.21, 0.195, 0.175], [0.1, 0.095, 0.09], [0.2, 0.165, 0.13], [0.26, 0.245, 0.225]];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  for (let i = 0; i < 130; i++) {
    const g = new THREE.IcosahedronGeometry(1, 0);
    const p = g.attributes.position; // crushed stone: the same corner moves the same way in every face
    for (let k = 0; k < p.count; k++) {
      const h = Math.abs(Math.sin(p.getX(k) * 12.9 + p.getY(k) * 78.2 + p.getZ(k) * 37.7 + i * 3.1) * 437.5) % 1;
      p.setXYZ(k, p.getX(k) * (0.75 + h * 0.5), p.getY(k) * (0.7 + h * 0.3), p.getZ(k) * (1.2 - h * 0.45));
    }
    const r = 0.016 + rand() * 0.017;
    const z = (rand() - 0.5) * 3.7;
    const inner = Math.abs(z) < 0.78;
    const end = Math.abs(z) > 1.42;
    const x = end ? (rand() - 0.5) * 0.7 : (0.1 + rand() * 0.25) * (rand() < 0.5 ? -1 : 1);
    m.compose(new THREE.Vector3(x, REAL_BALLAST_TOP - TRACK.sleeperTop + top + r * (rand() * 0.45), z), q.setFromEuler(e.set(rand() * 6.3, rand() * 6.3, rand() * 6.3)), new THREE.Vector3(r * 1.25, r * 0.9, r));
    g.applyMatrix4(m);
    const t = tones[Math.floor(rand() * tones.length)];
    const d = inner ? 0.62 : 0.95; // oil and brake dust between the rails
    parts.push(paint(g, t[0] * d, t[1] * d * (inner ? 0.88 : 1), t[2] * d * (inner ? 0.76 : 1)));
  }
  const out = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)), false);
  out.computeVertexNormals();
  parts.forEach((g) => g.dispose());
  return out;
}
