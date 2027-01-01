// Road vehicles of the Realistic look, built part by part after photos of Indian roads: a smooth body skin with real wheel
// arches, door and bonnet gaps, lamps, grille, mirrors, wipers, handles, plates and wheels with tyres, rims, nuts and discs.
// Original shapes, no brand or badge; the number plate is made up. Frame and paint mask as roadVehicles.js: +X forward,
// y = 0 on the road, pure white = the vehicle's own colour.
import * as THREE from 'three';
import { ModelBuilder } from '../modelBuilder.js';

const PAINT = '#ffffff';
const GLASS = '#0e1417';
const TRIM = '#1b1d1f';
const GAP = '#0b0b0c';
const CHROME = '#a9adb0';
const HEAD = '#fff4d2';
const TAIL = '#b5120d';

/** Smooth curve through (xs, ys) without overshoot (monotone cubic); xs falling or rising. */
function curve(xs, ys) {
  const n = xs.length;
  const d = [];
  const m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  return (x) => {
    let i = 0;
    while (i < n - 2 && (xs[1] < xs[0] ? x < xs[i + 1] : x > xs[i + 1])) i++;
    const h = xs[i + 1] - xs[i];
    const t = Math.min(1, Math.max(0, (x - xs[i]) / h));
    const [t2, t3] = [t * t, t * t * t];
    return ys[i] * (2 * t3 - 3 * t2 + 1) + h * m[i] * (t3 - 2 * t2 + t) + ys[i + 1] * (3 * t2 - 2 * t3) + h * m[i + 1] * (t3 - t2);
  };
}
const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * Body. sections front → back: [x, sill, belt, roof, half width, half roof width, kind of the stretch behind it]
 * kind: 'w' side window, 'p' pillar, 's' sloping screen, none = bonnet / boot. wheels: [{ x, r }] cut their arches.
 * Returns { at(x) → the half section [[z, y] …], seam(…) } so that gaps and trim follow the same skin.
 */
function skin(b, sections, { wheels = [], lower = PAINT, upper = PAINT, top = upper, glass = true } = {}) {
  const xs = sections.map((s) => s[0]);
  const f = [1, 2, 3, 4, 5].map((k) => curve(xs, sections.map((s) => s[k])));
  const arch = (x) => {
    let y = 0;
    let near = 0;
    for (const w of wheels) {
      const ra = w.r * 1.17;
      const d = Math.abs(x - w.x);
      if (d < ra) y = Math.max(y, w.r + Math.sqrt(Math.max(0, ra * ra - d * d)));
      near = Math.max(near, 1 - ease(ra, ra + 0.13, d));
    }
    return [y, near];
  };
  const at = (x) => {
    const [sill0, belt, roof, w0, wr] = f.map((q) => q(x));
    const [ay, near] = arch(x);
    const sill = Math.min(belt - 0.12, Math.max(sill0, ay));
    const w = w0 + near * 0.012;
    const c = ease(0.03, 0.3, roof - belt);
    const y = (t) => Math.max(sill + 0.004, sill0 + (belt - sill0) * t);
    const mix = (z1, y1, z2, y2) => [z1 + (z2 - z1) * c, y1 + (y2 - y1) * c];
    const up = roof - belt;
    return [
      [w * 0.8, sill + 0.005],
      [w * 0.975, sill],
      [w * 0.995, y(0.22)],
      [w, y(0.5)],
      [w * 0.992, y(0.74)],
      [w * 0.975, y(0.86)],
      [w * 0.95, belt],
      mix(w * 0.925, belt + up * 0.2, w * 0.935, belt + 0.022),
      mix(w * 0.84, belt + up * 0.55, w * 0.935 + (wr - w * 0.935) * 0.45, belt + up * 0.48),
      mix(w * 0.7, belt + up * 0.8, wr, roof - 0.085),
      mix(w * 0.5, belt + up * 0.94, wr * 0.93, roof - 0.03),
      mix(w * 0.25, roof, wr * 0.6, roof),
      [0, roof + 0.012],
    ];
  };
  const H = 13;
  const cut = new Set(xs.map((x) => +x.toFixed(4)));
  for (let x = xs[0]; x > xs.at(-1); x -= 0.09) cut.add(+x.toFixed(4));
  for (const w of wheels) for (let k = 0; k <= 12; k++) cut.add(+(w.x + w.r * 1.17 * Math.cos((k / 12) * Math.PI)).toFixed(4));
  const list = [...cut].filter((x) => x <= xs[0] && x >= xs.at(-1)).sort((p, q) => q - p).filter((x, i, a) => !i || a[i - 1] - x > 0.004 || xs.some((v) => Math.abs(v - x) < 1e-4));
  const n = 2 * H - 1;
  const pos = [];
  for (const x of list) {
    const h = at(x);
    for (const [z, y] of h) pos.push(x, y, z);
    for (let k = H - 2; k >= 0; k--) pos.push(x, h[k][1], -h[k][0]);
  }
  const tris = { lower: [], upper: [], top: [], glass: [], trim: [] };
  for (let i = 0; i < list.length - 1; i++) {
    const mid = (list[i] + list[i + 1]) / 2;
    let s = 0;
    while (s < xs.length - 2 && mid < xs[s + 1]) s++;
    const kind = sections[s][6];
    for (let j = 0; j < n - 1; j++) {
      const k = Math.min(j, n - 2 - j);
      let part = k < 6 ? 'lower' : k < 9 ? 'upper' : 'top';
      if (k === 6 && (kind === 'w' || kind === 'p')) part = 'trim'; // rubber under the windows
      if (glass && kind === 'w' && (k === 7 || k === 8)) part = 'glass';
      if (glass && kind === 's' && k >= 9) part = 'glass';
      if (kind === 'p' && (k === 7 || k === 8)) part = 'trim';
      const [a, c, d, e] = [i * n + j, i * n + j + 1, (i + 1) * n + j, (i + 1) * n + j + 1];
      tris[part].push(a, c, d, c, e, d); // seen from outside
    }
  }
  for (const [r, flip] of [[0, true], [list.length - 1, false]]) for (let j = 1; j < n - 1; j++) tris.lower.push(r * n, r * n + (flip ? j + 1 : j), r * n + (flip ? j : j + 1));
  const whole = new THREE.BufferGeometry();
  whole.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  whole.setIndex(Object.values(tris).flat());
  whole.computeVertexNormals();
  for (const [part, color] of [['lower', lower], ['upper', upper], ['top', top], ['glass', GLASS], ['trim', TRIM]]) {
    if (!tris[part].length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', whole.attributes.position);
    g.setAttribute('normal', whole.attributes.normal);
    g.setIndex(tris[part]);
    b.add(g, { color });
  }
  whole.dispose();
  // floor of the car and the dark wells behind the wheels
  const [front, back] = [xs[0] - 0.15, xs.at(-1) + 0.15];
  const wMin = Math.min(...sections.slice(2, -2).map((s) => s[4]));
  const floor = Math.max(...sections.slice(2, -2).map((s) => s[1])) + 0.03;
  b.box([back, front], [floor, floor + 0.05], [-wMin * 0.84, wMin * 0.84], GAP);
  for (const w of wheels) for (const s of [-1, 1]) b.add(new THREE.CylinderGeometry(w.r * 1.16, w.r * 1.16, 0.3, 20, 1, false, Math.PI / 2, Math.PI), { color: GAP, position: [w.x, w.r, s * (wMin - 0.19)], rotation: [Math.PI / 2, 0, 0], scale: [1, 1, 1] });
  /** A thin dark line on the skin: across (one x, strips k0…k1) on both sides. */
  const seam = (x, k0, k1, wide = 0.008, color = GAP, out = 0.0025) => {
    const h0 = at(x + wide / 2);
    const h1 = at(x - wide / 2);
    for (const s of [-1, 1]) for (let k = k0; k < k1; k++) strip(b, [x + wide / 2, h0[k][1], s * (h0[k][0] + out)], [x - wide / 2, h1[k][1], s * (h1[k][0] + out)], [x + wide / 2, h0[k + 1][1], s * (h0[k + 1][0] + out)], [x - wide / 2, h1[k + 1][1], s * (h1[k + 1][0] + out)], color, s > 0, k >= 9 ? out : 0);
  };
  /** A line along the car at a share t between strip k and k + 1. */
  const along = (x0, x1, k, t, high, color, out = 0.003) => {
    const p = (x, dy) => { const h = at(x); return [x, h[k][1] + (h[k + 1][1] - h[k][1]) * t + dy, h[k][0] + (h[k + 1][0] - h[k][0]) * t + out]; };
    for (let x = x0; x > x1; x -= 0.15) {
      const e = Math.max(x1, x - 0.15);
      const q = [p(x, -high / 2), p(e, -high / 2), p(x, high / 2), p(e, high / 2)];
      for (const s of [-1, 1]) strip(b, ...q.map(([a, c, d]) => [a, c, d * s]), color, s > 0, 0);
    }
  };
  return { at, seam, along };
}
function strip(b, p0, p1, p2, p3, color, right, lift) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([p0, p1, p2, p3].flatMap(([x, y, z]) => [x, y + lift, z]), 3));
  g.setIndex(right ? [0, 2, 1, 2, 3, 1] : [0, 1, 2, 2, 1, 3]);
  g.computeVertexNormals();
  b.add(g, { color });
}

const ball = (b, x, y, z, sx, sy, sz, color, mat) => b.add(new THREE.SphereGeometry(1, 14, 10), { color, position: [x, y, z], scale: [sx, sy, sz], ...(mat ? { mat } : {}) });
const bx = (b, x0, x1, y0, y1, z0, z1, c, mat) => b.box([x0, x1], [y0, y1], [z0, z1], c, mat ? { mat } : undefined);
const rod = (b, p, q, r, c, seg = 6) => {
  const v = new THREE.Vector3(...q).sub(new THREE.Vector3(...p));
  const m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().normalize()));
  m.setPosition((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2);
  b.add(new THREE.CylinderGeometry(r, r, v.length(), seg), { color: c, matrix: m });
};

/** One wheel: z = its outer face. Tyre with rounded shoulders and grooves, rim, spokes, nuts, brake disc. */
function wheel(b, x, z, r, w, { rim = 0.66, spokes = 5, steel = false } = {}) {
  const s = Math.sign(z);
  const at = (d) => z - s * d;
  const R = r * rim;
  const prof = [[R * 0.98, 0.012], [R * 1.04, 0], [r * 0.9, 0.002], [r * 0.975, 0.016], [r, 0.04], [r, w * 0.3], [r - 0.008, w * 0.3], [r - 0.008, w * 0.34], [r, w * 0.34], [r, w * 0.66], [r - 0.008, w * 0.66], [r - 0.008, w * 0.7], [r, w * 0.7], [r, w - 0.03], [R, w]];
  const tyre = new THREE.LatheGeometry(prof.map(([a, d]) => new THREE.Vector2(a, d)), 28);
  b.add(tyre, { color: '#151515', position: [x, r, z], rotation: [s > 0 ? -Math.PI / 2 : Math.PI / 2, 0, 0] });
  const disc = (rad, d, l, c, seg = 24) => b.add(new THREE.CylinderGeometry(rad, rad, l, seg), { color: c, position: [x, r, at(d)], rotation: [Math.PI / 2, 0, 0] });
  const ring = (rad, tube, d, c) => b.add(new THREE.TorusGeometry(rad, tube, 6, 28), { color: c, position: [x, r, at(d)] });
  if (steel) {
    disc(R * 0.99, 0.05, 0.02, '#b9b4a6');
    ring(R * 0.97, 0.014, 0.012, '#c9c4b6');
    disc(R * 0.5, 0.035, 0.05, '#a8a396', 18);
    disc(R * 0.26, 0.01, 0.07, '#4c4a45', 14);
    for (let k = 0; k < 8; k++) disc2(b, x + Math.cos(k * 0.785) * R * 0.74, r + Math.sin(k * 0.785) * R * 0.74, at(0.038), R * 0.1, '#1a1a1a');
    for (let k = 0; k < 8; k++) disc2(b, x + Math.cos(k * 0.785 + 0.4) * R * 0.38, r + Math.sin(k * 0.785 + 0.4) * R * 0.38, at(0.004), 0.016, '#6d6a62');
    return;
  }
  disc(R * 0.99, 0.11, 0.02, '#101112'); // dark inside of the rim
  disc(R * 0.72, 0.095, 0.012, '#77706a'); // brake disc
  bx(b, x + R * 0.38, x + R * 0.66, r - 0.05, r + 0.07, Math.min(at(0.05), at(0.09)), Math.max(at(0.05), at(0.09)), '#3c3c3e'); // calliper
  ring(R * 0.965, 0.011, 0.01, '#b7babc');
  for (let k = 0; k < spokes; k++) for (const e of [-0.13, 0.13]) {
    const a = (k / spokes) * Math.PI * 2 + 0.3;
    const [c0, s0, c1, s1] = [Math.cos(a), Math.sin(a), Math.cos(a + e), Math.sin(a + e)];
    rod(b, [x + c0 * R * 0.16, r + s0 * R * 0.16, at(0.018)], [x + c1 * R * 0.95, r + s1 * R * 0.95, at(0.016)], R * 0.062, '#a9acae', 5);
  }
  disc(R * 0.2, 0.014, 0.03, '#94979a', 16);
  disc(R * 0.1, -0.002, 0.008, '#2a2b2c', 12);
  for (let k = 0; k < 5; k++) disc2(b, x + Math.cos(k * 1.2566) * R * 0.15, r + Math.sin(k * 1.2566) * R * 0.15, at(-0.002), 0.009, '#3a3b3c');
}
const disc2 = (b, x, y, z, r, c) => b.add(new THREE.CylinderGeometry(r, r, 0.012, 10), { color: c, position: [x, y, z], rotation: [Math.PI / 2, 0, 0] });

// 5 × 7 letters for the plate, a row per number (bits left to right)
const FONT = { B: [30, 17, 17, 30, 17, 17, 30], R: [30, 17, 17, 30, 20, 18, 17], S: [15, 16, 16, 14, 1, 1, 30], I: [14, 4, 4, 4, 4, 4, 14], M: [17, 27, 21, 21, 17, 17, 17], 0: [14, 17, 19, 21, 25, 17, 14], 2: [14, 17, 1, 2, 4, 8, 31], 6: [6, 8, 16, 30, 17, 17, 14], 1: [4, 12, 4, 4, 4, 4, 14], 7: [31, 1, 2, 4, 8, 8, 8] };
/** Number plate facing dir (+1 front) with raised letters. */
function plate(b, x, y, dir, ground = '#e9e8e2', w = 0.5) {
  const h = 0.11;
  bx(b, x - 0.006, x + 0.006, y - h / 2 - 0.008, y + h / 2 + 0.008, -w / 2 - 0.008, w / 2 + 0.008, '#222');
  bx(b, x - 0.009, x + 0.009, y - h / 2, y + h / 2, -w / 2, w / 2, ground);
  const text = 'BR26 SIM 2017';
  const px = (w * 0.94) / (text.length * 6);
  const py = 0.0095;
  [...text].forEach((ch, i) => {
    FONT[ch]?.forEach((row, r) => {
      for (let c = 0; c < 5; c++) {
        if (!(row & (16 >> c))) continue;
        let e = c;
        while (e < 4 && row & (16 >> (e + 1))) e++;
        const z0 = -w * 0.47 + (i * 6 + c) * px;
        const z1 = -w * 0.47 + (i * 6 + e + 1) * px;
        // read from outside: letters run to the viewer's right
        const [a, d] = dir > 0 ? [-z1, -z0] : [z0, z1];
        bx(b, x + (dir > 0 ? 0.009 : -0.0115), x + (dir > 0 ? 0.0115 : -0.009), y + (3 - r) * py - py / 2, y + (4 - r) * py - py / 2, a, d, '#111');
        c = e;
      }
    });
  });
}
function wipers(b, x, y, dx, dy, zs) {
  for (const z of zs) {
    rod(b, [x, y, z], [x - dx, y + dy, z + 0.16], 0.008, GAP);
    rod(b, [x - dx * 0.45, y + dy * 0.45 + 0.012, z - 0.16], [x - dx * 1.25, y + dy * 1.25 + 0.012, z + 0.42], 0.007, GAP);
  }
}

/** Everything fixed to the skin of a car. */
function trim(b, body, o) {
  const { nose, tail, w, belt } = o;
  // front: bumper opening with bars, upper grille, bonnet gap, lamps in dark housings
  bx(b, nose - 0.1, nose + 0.008, o.low, o.low + 0.13, -w * 0.58, w * 0.58, GAP);
  for (let k = 0; k < 4; k++) bx(b, nose - 0.02, nose + 0.014, o.low + 0.015 + k * 0.033, o.low + 0.024 + k * 0.033, -w * 0.57, w * 0.57, '#2b2d2f');
  bx(b, nose - 0.08, nose + 0.006, o.lampY - 0.055, o.lampY + 0.045, -w * 0.45, w * 0.45, GAP);
  for (let k = 0; k < 3; k++) bx(b, nose - 0.02, nose + 0.013, o.lampY - 0.045 + k * 0.034, o.lampY - 0.033 + k * 0.034, -w * 0.44, w * 0.44, CHROME);
  plate(b, nose + 0.018, o.low + 0.2, 1);
  plate(b, tail - 0.02, o.plateY, -1);
  body.seam(o.bonnet, 9, 12, 0.01);
  for (const s of [-1, 1]) {
    ball(b, nose - 0.115, o.lampY + 0.01, s * w * 0.715, 0.125, 0.085, 0.155, '#25282a');
    ball(b, nose - 0.1, o.lampY + 0.012, s * w * 0.69, 0.12, 0.062, 0.085, HEAD, 'lamp');
    ball(b, nose - 0.13, o.lampY + 0.01, s * w * 0.84, 0.1, 0.05, 0.06, '#c8741c'); // indicator
    ball(b, nose - 0.05, o.low + 0.07, s * w * 0.7, 0.05, 0.042, 0.042, '#c9ccca'); // fog lamp
    ball(b, tail + 0.075, o.tailY, s * w * 0.8, 0.09, o.tailH, 0.095, '#4b0c0a');
    ball(b, tail + 0.07, o.tailY + o.tailH * 0.25, s * w * 0.8, 0.092, o.tailH * 0.55, 0.082, TAIL, 'lamp');
    ball(b, tail + 0.072, o.tailY - o.tailH * 0.55, s * w * 0.8, 0.09, o.tailH * 0.25, 0.08, '#c9c4bb'); // reversing lamp
    bx(b, tail - 0.006, tail + 0.03, o.low + 0.1, o.low + 0.13, s * w * 0.66 - 0.08, s * w * 0.66 + 0.08, '#8c1512'); // reflector
    // mirror: arm, housing, glass, indicator
    rod(b, [o.mirrorX, belt + 0.03, s * w * 0.93], [o.mirrorX - 0.01, belt + 0.075, s * (w + 0.06)], 0.018, TRIM);
    ball(b, o.mirrorX, belt + 0.105, s * (w + 0.115), 0.055, 0.068, 0.1, PAINT);
    bx(b, o.mirrorX - 0.056, o.mirrorX - 0.046, belt + 0.058, belt + 0.15, s * (w + 0.115) - 0.078, s * (w + 0.115) + 0.078, '#59646b');
    for (const x of o.handles) {
      const z = body.at(x)[5][0];
      bx(b, x - 0.1, x + 0.1, belt - 0.15, belt - 0.105, s * z - 0.004, s * z + 0.004, '#3a3d40');
      bx(b, x - 0.085, x + 0.085, belt - 0.138, belt - 0.118, s * (z + 0.022) - 0.009, s * (z + 0.022) + 0.009, PAINT);
    }
  }
  for (const x of o.gaps) body.seam(x, 1, 7);
  body.along(o.gaps[0], o.gaps.at(-1), 1, 0.35, 0.045, TRIM, 0.006); // rubbing strip
  body.along(o.gaps[0], o.gaps.at(-1), 1, 0.02, 0.008, GAP); // bottom of the doors
  body.along(nose - 0.4, tail + 0.35, 4, 0.5, 0.006, '#2a2a2a', 0.001); // crease
  body.seam(tail + 0.16, 1, 6, 0.007);
  wipers(b, o.bonnet - 0.03, o.wiperY, 0.34, 0.26, [-0.52, 0.06]);
  rod(b, [o.roofX, o.roofY, 0], [o.roofX - 0.16, o.roofY + 0.2, 0], 0.005, GAP); // aerial
  rod(b, [tail + 0.2, o.low - 0.02, -w * 0.5], [tail - 0.03, o.low - 0.02, -w * 0.5], 0.024, '#4a4642', 10); // exhaust
  bx(b, tail - 0.012, tail + 0.05, o.low - 0.02, o.low + 0.08, -w * 0.78, w * 0.78, TRIM);
  for (const wx of o.wheels) for (const s of [-1, 1]) bx(b, wx - o.r * 1.2 - 0.02, wx - o.r * 1.2, 0.13, o.low + 0.12, s * (w - 0.12) - 0.09, s * (w - 0.12) + 0.09, GAP); // mud flaps
}

export function realHatchback() {
  const b = new ModelBuilder();
  const wheels = [{ x: 1.2, r: 0.29 }, { x: -1.2, r: 0.29 }];
  const body = skin(b, [
    [1.9, 0.36, 0.62, 0.64, 0.52, 0.36], [1.88, 0.27, 0.69, 0.71, 0.63, 0.42], [1.8, 0.22, 0.745, 0.775, 0.735, 0.5], [1.62, 0.2, 0.8, 0.845, 0.8, 0.55], [1.25, 0.2, 0.865, 0.915, 0.832, 0.58], [0.92, 0.19, 0.91, 0.965, 0.838, 0.6, 's'],
    [0.28, 0.19, 0.93, 1.4, 0.84, 0.615, 'w'], [-0.28, 0.19, 0.94, 1.475, 0.842, 0.62, 'p'], [-0.38, 0.19, 0.942, 1.478, 0.842, 0.62, 'w'], [-1.08, 0.2, 0.965, 1.455, 0.835, 0.605, 'p'],
    [-1.3, 0.21, 0.98, 1.415, 0.825, 0.59, 's'], [-1.68, 0.24, 0.985, 1.06, 0.79, 0.55], [-1.8, 0.27, 0.93, 0.96, 0.755, 0.52], [-1.87, 0.34, 0.84, 0.86, 0.66, 0.46],
  ], { wheels });
  trim(b, body, { nose: 1.9, tail: -1.87, w: 0.838, belt: 0.935, low: 0.27, lampY: 0.655, plateY: 0.66, tailY: 0.83, tailH: 0.13, bonnet: 0.97, mirrorX: 0.66, wiperY: 0.97, handles: [-0.18, -0.98], gaps: [0.78, -0.33, -1.1], roofX: -0.9, roofY: 1.47, wheels: [1.2, -1.2], r: 0.29 });
  bx(b, -1.42, -1.28, 1.435, 1.46, -0.5, 0.5, PAINT); // small spoiler
  bx(b, -1.43, -1.41, 1.44, 1.455, -0.12, 0.12, '#8c1512');
  for (const w of wheels) for (const s of [-1, 1]) wheel(b, w.x, s * 0.822, w.r, 0.18);
  return b.build();
}

export function realSuv() {
  const b = new ModelBuilder();
  const wheels = [{ x: 1.36, r: 0.37 }, { x: -1.36, r: 0.37 }];
  const body = skin(b, [
    [2.2, 0.5, 0.88, 0.9, 0.64, 0.45], [2.18, 0.4, 0.97, 0.99, 0.74, 0.52], [2.1, 0.35, 1.03, 1.06, 0.83, 0.58], [1.88, 0.33, 1.075, 1.12, 0.89, 0.63], [1.45, 0.33, 1.115, 1.165, 0.912, 0.67], [1.06, 0.32, 1.145, 1.2, 0.915, 0.69, 's'],
    [0.52, 0.32, 1.165, 1.68, 0.918, 0.705, 'w'], [-0.18, 0.32, 1.175, 1.775, 0.92, 0.715, 'p'], [-0.29, 0.32, 1.177, 1.78, 0.92, 0.715, 'w'], [-1.06, 0.33, 1.19, 1.775, 0.918, 0.71, 'p'], [-1.16, 0.33, 1.192, 1.772, 0.918, 0.71, 'w'], [-1.72, 0.34, 1.2, 1.74, 0.905, 0.695, 'p'],
    [-1.84, 0.35, 1.205, 1.71, 0.9, 0.685, 's'], [-2.06, 0.37, 1.2, 1.27, 0.875, 0.65], [-2.14, 0.4, 1.1, 1.13, 0.84, 0.61], [-2.19, 0.48, 0.98, 1.0, 0.75, 0.54],
  ], { wheels });
  trim(b, body, { nose: 2.2, tail: -2.19, w: 0.915, belt: 1.17, low: 0.42, lampY: 0.93, plateY: 0.84, tailY: 1.03, tailH: 0.19, bonnet: 1.12, mirrorX: 0.86, wiperY: 1.205, handles: [-0.06, -0.94], gaps: [0.96, -0.235, -1.1], roofX: -1.3, roofY: 1.78, wheels: [1.36, -1.36], r: 0.37 });
  for (const s of [-1, 1]) {
    rod(b, [0.35, 1.84, s * 0.64], [-1.65, 1.84, s * 0.64], 0.018, CHROME, 8); // roof rails on feet
    for (const x of [0.33, -0.65, -1.63]) bx(b, x - 0.04, x + 0.04, 1.73, 1.84, s * 0.64 - 0.018, s * 0.64 + 0.018, TRIM);
    bx(b, -0.85, 0.85, 0.34, 0.38, s * 0.96 - 0.07, s * 0.96 + 0.07, '#3b3d3f'); // foot board
  }
  for (const w of wheels) for (const s of [-1, 1]) wheel(b, w.x, s * 0.9, w.r, 0.23, { spokes: 6 });
  return b.build();
}

export function realBus() {
  const b = new ModelBuilder();
  const wheels = [{ x: 2.9, r: 0.5 }, { x: -2.75, r: 0.5 }];
  const S = [[5.3, 0.6, 1.42, 1.45, 1.08, 0.9], [5.27, 0.5, 1.58, 1.62, 1.19, 1.0], [5.2, 0.42, 1.68, 1.74, 1.24, 1.05, 's'], [4.98, 0.38, 1.74, 2.96, 1.265, 1.15, 'p']];
  for (let x = 4.78; x > -4.7; x -= 1.45) S.push([x, 0.38, 1.76, 3.08, 1.275, 1.18, 'w'], [x - 1.34, 0.38, 1.76, 3.08, 1.275, 1.18, 'p']);
  S.push([-5.06, 0.4, 1.74, 2.98, 1.265, 1.15, 's'], [-5.2, 0.44, 1.7, 1.78, 1.23, 1.05], [-5.28, 0.55, 1.5, 1.53, 1.1, 0.95]);
  const body = skin(b, S, { wheels, upper: '#ddd5c0', top: '#cfc7b3' });
  body.along(5.0, -5.0, 3, 0.3, 0.09, '#ddd5c0', 0.004);
  body.along(5.0, -5.0, 3, 0.62, 0.025, '#3a3a38', 0.005);
  body.along(5.0, -5.0, 1, 0.3, 0.05, '#77756c', 0.014); // rub rail
  for (let x = 4.2; x > -4.9; x -= 1.45) body.seam(x, 1, 6, 0.01, '#4a4a46', 0.002); // panel joints
  for (const s of [-1, 1]) {
    for (let w0 = 4.7; w0 > -4.6; w0 -= 1.45) {
      for (let k = 0; k < 3; k++) rod(b, [w0, 1.88 + k * 0.13, s * 1.262], [w0 - 1.26, 1.88 + k * 0.13, s * 1.262], 0.009, '#8b8f90', 5); // window bars
      bx(b, w0 - 0.66, w0 - 0.62, 1.8, 2.9, s * 1.25 - 0.012, s * 1.25 + 0.012, '#8f9294'); // sliding sash
    }
    ball(b, 5.22, 0.96, s * 0.86, 0.1, 0.15, 0.2, '#26282a');
    ball(b, 5.25, 0.97, s * 0.82, 0.1, 0.1, 0.1, HEAD, 'lamp');
    ball(b, 5.2, 0.97, s * 1.02, 0.09, 0.07, 0.07, '#c8741c');
    for (const [y, c, m] of [[1.28, TAIL, 'lamp'], [1.1, '#c8741c'], [0.94, '#c9c4bb']]) ball(b, -5.25, y, s * 0.98, 0.05, 0.075, 0.075, c, m);
    rod(b, [5.1, 2.72, s * 1.15], [5.42, 2.62, s * 1.42], 0.016, TRIM);
    rod(b, [5.42, 2.62, s * 1.42], [5.42, 2.4, s * 1.42], 0.016, TRIM);
    bx(b, 5.39, 5.45, 2.02, 2.42, s * 1.42 - 0.1, s * 1.42 + 0.1, TRIM);
    bx(b, 5.38, 5.39, 2.05, 2.39, s * 1.42 - 0.08, s * 1.42 + 0.08, '#59646b');
    for (const w of wheels) bx(b, w.x - 0.66, w.x - 0.63, 0.2, 0.6, s * 1.1 - 0.16, s * 1.1 + 0.16, GAP);
  }
  // front: destination board, grille, bumper, wipers, plate
  bx(b, 5.0, 5.06, 2.66, 2.94, -0.95, 0.95, GAP);
  bx(b, 5.06, 5.07, 2.7, 2.9, -0.88, 0.88, '#e0b21c');
  for (let k = 0; k < 9; k++) bx(b, 5.07, 5.074, 2.75, 2.85, -0.72 + k * 0.17, -0.62 + k * 0.17, '#1c1c1c');
  for (let k = 0; k < 6; k++) bx(b, 5.28, 5.31, 0.86 + k * 0.06, 0.885 + k * 0.06, -0.55, 0.55, CHROME);
  bx(b, 5.18, 5.38, 0.42, 0.7, -1.2, 1.2, '#2a2b2c');
  plate(b, 5.395, 0.56, 1, '#e8c62a');
  plate(b, -5.31, 0.72, -1, '#e8c62a');
  wipers(b, 5.28, 1.72, 0.1, 0.5, [-0.8, 0.1]);
  bx(b, -5.36, -5.2, 0.42, 0.62, -1.18, 1.18, '#2a2b2c');
  for (let k = 0; k < 8; k++) bx(b, -5.3, -5.285, 0.8 + k * 0.045, 0.82 + k * 0.045, -0.7, 0.7, TRIM); // engine louvres
  // door on the left, two leaves with glass, grab rail, steps
  bx(b, 3.5, 4.55, 0.42, 2.78, -1.3, -1.272, '#3a3f43');
  for (const x of [3.56, 4.06]) bx(b, x, x + 0.43, 1.1, 2.6, -1.308, -1.298, GLASS);
  rod(b, [3.46, 1.0, -1.34], [3.46, 2.3, -1.34], 0.016, '#d8a51c');
  bx(b, 3.55, 4.5, 0.34, 0.4, -1.36, -1.2, '#55585a');
  // luggage rack and ladder
  for (const s of [-1, 1]) for (const y of [3.2, 3.34]) rod(b, [3.4, y, s * 0.95], [-4.3, y, s * 0.95], 0.015, '#8b8678', 5);
  for (let x = 3.4; x >= -4.3; x -= 0.77) {
    rod(b, [x, 3.34, -0.95], [x, 3.08, -0.95], 0.013, '#8b8678', 5);
    rod(b, [x, 3.34, 0.95], [x, 3.08, 0.95], 0.013, '#8b8678', 5);
    bx(b, x - 0.03, x + 0.03, 3.12, 3.15, -0.95, 0.95, '#8b8678');
  }
  for (const z of [0.5, 0.85]) rod(b, [-5.36, 0.7, z], [-5.2, 3.3, z], 0.015, '#8b8678', 5);
  for (let k = 0; k < 9; k++) rod(b, [-5.35 + k * 0.017, 0.85 + k * 0.28, 0.5], [-5.35 + k * 0.017, 0.85 + k * 0.28, 0.85], 0.012, '#8b8678', 5);
  for (const w of wheels) for (const s of [-1, 1]) wheel(b, w.x, s * 1.24, w.r, 0.28, { rim: 0.56, steel: true });
  return b.build();
}

export function realAuto() {
  const b = new ModelBuilder();
  const green = '#1b6a31';
  const yellow = '#d9a91b';
  const wheels = [{ x: -0.74, r: 0.22 }];
  // nose and cowl
  const cowl = skin(b, [[1.36, 0.46, 0.78, 0.8, 0.14, 0.1], [1.3, 0.38, 0.9, 0.93, 0.27, 0.18], [1.14, 0.34, 0.99, 1.02, 0.42, 0.28], [0.94, 0.32, 1.03, 1.07, 0.54, 0.38], [0.8, 0.31, 1.03, 1.07, 0.6, 0.43]], { lower: green, upper: green, glass: false });
  // tub behind, open sides above
  const tub = skin(b, [[0.1, 0.3, 0.72, 0.74, 0.64, 0.5], [-0.05, 0.28, 0.76, 0.79, 0.655, 0.5], [-0.5, 0.28, 0.8, 0.83, 0.66, 0.52], [-1.0, 0.28, 0.86, 0.89, 0.655, 0.52], [-1.18, 0.32, 0.84, 0.87, 0.61, 0.48], [-1.26, 0.4, 0.78, 0.8, 0.52, 0.42]], { wheels, lower: green, upper: green, glass: false });
  tub.along(-0.1, -1.15, 3, 0.5, 0.035, yellow, 0.004);
  cowl.along(1.2, 0.82, 3, 0.5, 0.035, yellow, 0.004);
  bx(b, -1.1, 0.85, 0.3, 0.34, -0.55, 0.55, '#2c2c2c'); // floor
  // canvas hood on its tube frame
  const hood = new THREE.CylinderGeometry(0.64, 0.64, 1.62, 18, 1, true, 0, Math.PI);
  b.add(hood, { color: yellow, position: [-0.28, 1.56, 0], rotation: [0, 0, Math.PI / 2], scale: [0.36, 1, 1] });
  b.add(new THREE.CylinderGeometry(0.625, 0.625, 1.6, 18, 1, true, 0, Math.PI), { color: '#3a3424', position: [-0.28, 1.55, 0], rotation: [0, 0, Math.PI / 2], scale: [-0.34, 1, 1] });
  for (const s of [-1, 1]) bx(b, -1.09, 0.5, 1.42, 1.57, s * 0.64 - 0.006, s * 0.64 + 0.006, yellow); // side flaps
  bx(b, -1.1, -1.08, 0.86, 1.6, -0.6, 0.6, yellow);
  bx(b, -1.107, -1.1, 1.16, 1.4, -0.24, 0.24, '#6d7a78'); // rear window of clear plastic
  for (const x of [0.5, -0.3, -1.05]) b.add(new THREE.TorusGeometry(0.645, 0.008, 5, 16, Math.PI), { color: '#6b5310', position: [x, 1.56, 0], rotation: [0, Math.PI / 2, 0], scale: [1, 0.37, 1] });
  for (const s of [-1, 1]) {
    rod(b, [0.84, 1.03, s * 0.56], [0.52, 1.6, s * 0.6], 0.017, '#22252a', 8); // windscreen posts
    rod(b, [0.0, 0.75, s * 0.62], [0.0, 1.58, s * 0.62], 0.014, '#22252a', 8);
    rod(b, [-0.35, 1.02, s * 0.62], [-1.05, 1.02, s * 0.62], 0.014, CHROME, 8);
    rod(b, [0.72, 1.15, s * 0.6], [0.78, 1.28, s * 0.74], 0.008, TRIM);
    ball(b, 0.78, 1.33, s * 0.75, 0.02, 0.06, 0.045, '#2a2c2e');
    ball(b, -1.235, 0.6, s * 0.47, 0.03, 0.06, 0.05, TAIL, 'lamp');
    ball(b, -1.235, 0.73, s * 0.47, 0.03, 0.04, 0.05, '#c8741c');
    ball(b, 1.16, 0.88, s * 0.39, 0.04, 0.035, 0.05, '#c8741c');
  }
  // glass: a framed plane, wiper, seats, handlebar, meter, lamp
  const glass = new THREE.PlaneGeometry(1.1, 0.64);
  b.add(glass, { color: '#3b4a4e', position: [0.67, 1.32, 0], rotation: [0, Math.PI / 2, 0], matrix: new THREE.Matrix4() });
  rod(b, [0.52, 1.6, -0.6], [0.52, 1.6, 0.6], 0.015, '#22252a', 8);
  wipers(b, 0.84, 1.06, 0.14, 0.24, [-0.1]);
  b.box([-0.95, -0.45], [0.55, 0.66], [-0.55, 0.55], '#3a1f1b');
  b.box([-1.06, -0.93], [0.6, 1.12], [-0.55, 0.55], '#3a1f1b');
  b.box([0.06, 0.34], [0.58, 0.66], [-0.28, 0.28], '#1d1d1f');
  b.box([0.0, 0.07], [0.66, 0.94], [-0.26, 0.26], '#1d1d1f');
  rod(b, [0.62, 0.5, 0], [0.55, 1.0, 0], 0.02, '#333', 8);
  rod(b, [0.52, 1.0, -0.3], [0.52, 1.0, 0.3], 0.013, '#333', 8);
  for (const s of [-1, 1]) rod(b, [0.52, 1.0, s * 0.2], [0.52, 1.0, s * 0.34], 0.02, GAP, 8);
  b.box([0.6, 0.72], [1.06, 1.2], [-0.44, -0.3], '#c9c3ac'); // fare meter
  ball(b, 1.34, 0.72, 0, 0.05, 0.095, 0.095, CHROME);
  ball(b, 1.36, 0.72, 0, 0.045, 0.08, 0.08, HEAD, 'lamp');
  plate(b, -1.275, 0.48, -1, '#e8c62a', 0.34);
  plate(b, 1.3, 0.56, 1, '#e8c62a', 0.26);
  // front wheel in its mudguard and fork
  for (const s of [-1, 1]) {
    wheel(b, 1.06, s * 0.06, 0.22, 0.06, { rim: 0.55, steel: true });
    rod(b, [1.06, 0.22, s * 0.085], [0.96, 0.6, s * 0.085], 0.016, '#333', 8);
    wheel(b, -0.74, s * 0.645, 0.22, 0.11, { rim: 0.55, steel: true });
  }
  b.add(new THREE.CylinderGeometry(0.26, 0.26, 0.17, 18, 1, true, Math.PI / 2 + 0.1, Math.PI - 0.3), { color: green, position: [1.06, 0.22, 0], rotation: [Math.PI / 2, 0, 0] });
  return b.build();
}

export function realTruck() {
  const b = new ModelBuilder();
  const wheels = [{ x: 3.05, r: 0.5 }];
  const body = skin(b, [
    [4.26, 0.68, 1.42, 1.45, 1.0, 0.8], [4.23, 0.58, 1.6, 1.64, 1.1, 0.9], [4.16, 0.54, 1.72, 1.78, 1.15, 0.95, 's'], [3.95, 0.52, 1.76, 2.66, 1.17, 1.06, 'p'], [3.8, 0.52, 1.76, 2.76, 1.17, 1.08, 'w'], [2.95, 0.52, 1.76, 2.8, 1.17, 1.08, 'p'],
    [2.12, 0.54, 1.76, 2.8, 1.17, 1.08], [2.05, 0.6, 1.72, 2.72, 1.14, 1.04],
  ], { wheels });
  for (const x of [3.86, 2.86]) body.seam(x, 1, 7, 0.012);
  const wood = ['#84603a', '#6f4f30', '#a8472c'];
  for (const s of [-1, 1]) {
    bx(b, -4.2, 2.1, 0.68, 0.9, s * 0.42 - 0.04, s * 0.42 + 0.04, '#26282a'); // chassis rails
    for (let k = 0; k < 9; k++) bx(b, -4.2, 1.9, 1.06 + k * 0.2, 1.24 + k * 0.2, s * 1.19 - 0.02, s * 1.19 + 0.02, wood[k % 3 === 1 ? 2 : k % 2]);
    for (let x = -4.15; x < 1.9; x += 0.86) {
      bx(b, x - 0.045, x + 0.045, 0.95, 2.95, s * 1.235 - 0.03, s * 1.235 + 0.03, '#4d3722');
      for (const y of [1.15, 1.95, 2.75]) ball(b, x, y, s * 1.268, 0.018, 0.018, 0.01, '#8a8478'); // bolts
      if (x < 1.5) bx(b, x + 0.3, x + 0.56, 1.5, 1.72, s * 1.213 - 0.004, s * 1.213 + 0.004, x % 2 > 0 ? '#d8bd45' : '#2f6a8c'); // painted panels
    }
    bx(b, -1.6, 1.4, 0.52, 0.56, s * 1.16 - 0.02, s * 1.16 + 0.02, '#c9a51c'); // side guard
    bx(b, -1.6, 1.4, 0.72, 0.76, s * 1.16 - 0.02, s * 1.16 + 0.02, '#c9a51c');
    ball(b, 4.2, 1.04, s * 0.84, 0.09, 0.14, 0.14, CHROME);
    ball(b, 4.23, 1.04, s * 0.84, 0.08, 0.115, 0.115, HEAD, 'lamp');
    ball(b, 4.2, 1.3, s * 0.9, 0.05, 0.05, 0.07, '#c8741c');
    for (const [z, c, m] of [[1.0, TAIL, 'lamp'], [0.84, '#c8741c'], [0.7, '#c9c4bb']]) ball(b, -4.26, 0.84, s * z, 0.03, 0.07, 0.07, c, m);
    rod(b, [4.0, 2.55, s * 1.1], [4.16, 2.5, s * 1.36], 0.015, TRIM);
    bx(b, 4.12, 4.17, 2.0, 2.44, s * 1.38 - 0.1, s * 1.38 + 0.1, TRIM);
    bx(b, 4.11, 4.12, 2.03, 2.41, s * 1.38 - 0.08, s * 1.38 + 0.08, '#59646b');
    wheel(b, 3.05, s * 1.13, 0.5, 0.28, { rim: 0.56, steel: true });
    for (const x of [-2.15, -3.25]) {
      wheel(b, x, s * 1.14, 0.5, 0.26, { rim: 0.56, steel: true });
      wheel(b, x, s * 0.85, 0.5, 0.26, { rim: 0.56, steel: true });
    }
    bx(b, -3.92, -3.88, 0.14, 0.72, s * 0.95 - 0.28, s * 0.95 + 0.28, GAP);
    for (let k = 0; k < 6; k++) bx(b, -3.3 + k * 0.03, -2.1 - k * 0.03, 0.62 + k * 0.022, 0.638 + k * 0.022, s * 0.55 - 0.04, s * 0.55 + 0.04, '#3d3a36'); // leaf springs
  }
  for (const x of [-2.15, -3.25]) rod(b, [x, 0.5, -1], [x, 0.5, 1], 0.08, '#2c2b2a', 10);
  bx(b, -4.2, 1.9, 0.95, 1.05, -1.2, 1.2, '#4a3a28');
  for (const x of [-4.2, 1.88]) for (let k = 0; k < 9; k++) bx(b, x - 0.02, x + 0.02, 1.06 + k * 0.2, 1.24 + k * 0.2, -1.18, 1.18, wood[k % 2]);
  bx(b, -4.235, -4.22, 1.42, 1.74, -0.95, 0.95, '#d8bd45');
  for (let k = 0; k < 7; k++) bx(b, -4.24, -4.235, 1.5, 1.66, -0.78 + k * 0.23, -0.62 + k * 0.23, '#8c1512');
  // tarpaulin, sagging between its ropes
  const tarp = new THREE.CylinderGeometry(1.17, 1.17, 5.9, 18, 24, true, 0, Math.PI);
  const p = tarp.attributes.position;
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1 - 0.07 * Math.abs(Math.sin(p.getY(i) * 2.66)) - 0.03 * Math.sin(p.getY(i) * 9 + p.getZ(i) * 5)));
  tarp.computeVertexNormals();
  b.add(tarp, { color: '#3c5a49', position: [-1.16, 2.78, 0], rotation: [0, 0, Math.PI / 2], scale: [0.45, 1, 1] });
  for (let x = -3.7; x < 1.8; x += 1.18) b.add(new THREE.TorusGeometry(1.185, 0.012, 5, 18, Math.PI), { color: '#b7a67c', position: [x, 2.78, 0], rotation: [0, Math.PI / 2, 0], scale: [1, 0.46, 1] });
  // front: bumper, grille, plates, wipers, garland rail, tank and spare
  bx(b, 4.18, 4.38, 0.54, 0.84, -1.18, 1.18, '#c79318');
  for (let k = 0; k < 10; k++) bx(b, 4.38, 4.385, 0.56, 0.82, -1.1 + k * 0.23, -1.0 + k * 0.23, '#1c1c1c');
  for (let k = 0; k < 7; k++) bx(b, 4.24, 4.275, 0.98 + k * 0.055, 1.0 + k * 0.055, -0.6, 0.6, CHROME);
  bx(b, 3.9, 4.12, 2.72, 2.98, -1.0, 1.0, '#b3282a');
  for (let k = 0; k < 8; k++) bx(b, 4.12, 4.125, 2.78, 2.92, -0.84 + k * 0.22, -0.7 + k * 0.22, '#e8c62a');
  plate(b, 4.4, 0.69, 1, '#e8c62a');
  plate(b, -4.26, 0.84, -1, '#e8c62a');
  wipers(b, 4.22, 1.76, 0.1, 0.42, [-0.7, 0.1]);
  b.cylinder({ radius: 0.3, length: 1.1, axis: 'x', position: [1.0, 0.66, 0.84], color: '#8b9094', segments: 18 });
  for (const x of [0.7, 1.3]) b.add(new THREE.TorusGeometry(0.305, 0.012, 5, 20), { color: '#333', position: [x, 0.66, 0.84], rotation: [0, Math.PI / 2, 0] });
  return b.build();
}

// ------------------------------------------------------------------ two- and three-wheelers with their riders
/** A tapered limb with round ends. */
function limb(b, p, q, r0, r1, color, flat = 1) {
  const v = new THREE.Vector3(...q).sub(new THREE.Vector3(...p));
  const L = v.length();
  const prof = [];
  for (let i = 0; i <= 4; i++) prof.push(new THREE.Vector2(Math.max(0.0005, r0 * Math.sin((i / 4) * 1.57)), -r0 * Math.cos((i / 4) * 1.57)));
  for (let i = 0; i <= 4; i++) prof.push(new THREE.Vector2(Math.max(0.0005, r1 * Math.cos((i / 4) * 1.57)), L + r1 * Math.sin((i / 4) * 1.57)));
  const g = new THREE.LatheGeometry(prof, 12);
  g.scale(flat, 1, 1);
  const m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()));
  m.setPosition(...p);
  b.add(g, { color, matrix: m });
}
const SKIN = '#7d4f31';
/** Someone riding: hips at (x, y), hands and feet where the machine has its grips and pegs. */
function rider(b, { x, y, lean = 0.1, hand, foot, knee, shirt = '#5f7d99', trousers = '#2d2f38', helmet = null, sari = false, side = 0 }) {
  const sh = [x + 0.5 * Math.sin(lean), y + 0.5 * Math.cos(lean)];
  const at = (t) => [x + (sh[0] - x) * t, y + (sh[1] - y) * t, side];
  limb(b, at(0.02), at(0.45), 0.135, 0.118, trousers, 0.8);
  limb(b, at(0.16), at(0.8), 0.13, 0.142, shirt, 0.78);
  limb(b, [sh[0], sh[1] - 0.03, side - 0.13], [sh[0], sh[1] - 0.03, side + 0.13], 0.066, 0.066, shirt);
  limb(b, [sh[0], sh[1], side], [sh[0] + 0.02, sh[1] + 0.12, side], 0.052, 0.047, SKIN);
  const head = [sh[0] + 0.035, sh[1] + 0.215, side];
  ball(b, ...head, 0.092, 0.118, 0.077, SKIN);
  limb(b, [head[0] + 0.085, head[1] + 0.012, side], [head[0] + 0.1, head[1] - 0.022, side], 0.009, 0.016, SKIN); // nose
  for (const e of [-1, 1]) {
    ball(b, head[0] + 0.079, head[1] + 0.016, side + e * 0.03, 0.009, 0.008, 0.014, '#1a1412');
    ball(b, head[0] - 0.008, head[1] - 0.005, side + e * 0.079, 0.018, 0.028, 0.01, SKIN);
  }
  if (helmet) {
    b.add(new THREE.SphereGeometry(1, 20, 14, 0, Math.PI * 2, 0, 1.95), { color: helmet, position: [head[0] - 0.01, head[1] + 0.025, side], scale: [0.135, 0.135, 0.122], rotation: [0, 0, 0.2] });
    b.add(new THREE.SphereGeometry(1, 16, 8, -0.95, 1.9, 1.05, 0.75), { color: '#15191c', position: [head[0] - 0.006, head[1] + 0.025, side], scale: [0.14, 0.138, 0.126], rotation: [0, -Math.PI / 2 + Math.PI / 2 + Math.PI, 0] });
  } else {
    b.add(new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, 1.6), { color: '#14100e', position: [head[0] - 0.014, head[1] + 0.022, side], scale: [0.097, 0.108, 0.084], rotation: [0, 0, 0.35] });
    if (sari) ball(b, head[0] - 0.1, head[1] - 0.03, side, 0.045, 0.045, 0.045, '#14100e');
    else limb(b, [head[0] + 0.084, head[1] - 0.035, side - 0.024], [head[0] + 0.084, head[1] - 0.035, side + 0.024], 0.007, 0.007, '#14100e'); // moustache
  }
  for (const e of [-1, 1]) {
    const s0 = [sh[0], sh[1] - 0.035, side + e * 0.165];
    const h = [hand[0], hand[1], side + e * hand[2]];
    const el = [(s0[0] + h[0]) / 2 - 0.05, (s0[1] + h[1]) / 2 - 0.085, side + e * (0.05 + (0.165 + hand[2]) / 2)];
    limb(b, s0, el, 0.053, 0.043, shirt);
    limb(b, el, h, 0.038, 0.027, SKIN);
    limb(b, h, [h[0] + 0.05, h[1] - 0.012, h[2]], 0.033, 0.026, SKIN);
    if (sari) continue;
    const ft = [foot[0] + (foot[3] ?? 0) * e, foot[1] + (foot[4] ?? 0) * e, side + e * foot[2]];
    const k = [knee[0] + (foot[3] ?? 0) * e * 0.5, knee[1] + (foot[4] ?? 0) * e * 0.7, side + e * knee[2]];
    limb(b, [x + 0.02, y + 0.03, side + e * 0.085], k, 0.088, 0.06, trousers);
    limb(b, k, [ft[0] - 0.05, ft[1] + 0.08, ft[2]], 0.058, 0.042, trousers);
    limb(b, [ft[0] - 0.06, ft[1] + 0.03, ft[2]], [ft[0] + 0.11, ft[1] + 0.018, ft[2]], 0.04, 0.03, '#221a15');
  }
}
/** Tyre, rim and crossing spokes of a cycle or motorbike wheel, both sides open. */
function spoked(b, x, r, tube, { spokes = 18, hub = 0.03, z = 0, rim = '#a9acae' } = {}) {
  b.add(new THREE.TorusGeometry(r - tube, tube, 10, 32), { color: '#161616', position: [x, r, z] });
  b.add(new THREE.TorusGeometry(r - tube * 2.05, tube * 0.42, 6, 32), { color: rim, position: [x, r, z] });
  b.add(new THREE.CylinderGeometry(hub, hub, 0.09, 12), { color: '#8b8e90', position: [x, r, z], rotation: [Math.PI / 2, 0, 0] });
  for (let k = 0; k < spokes; k++) {
    const a = (k / spokes) * Math.PI * 2;
    const e = k % 2 ? 0.035 : -0.035;
    rod(b, [x + Math.cos(a + e * 9) * hub, r + Math.sin(a + e * 9) * hub, z + e], [x + Math.cos(a) * (r - tube * 2), r + Math.sin(a) * (r - tube * 2), z], 0.0022, '#b9bcbd', 3);
  }
}
const mud = (b, x, r, w, from, sweep, color) => b.add(new THREE.CylinderGeometry(r, r, w, 20, 1, true, from, sweep), { color, position: [x, r - 0.03, 0], rotation: [Math.PI / 2, 0, 0] });

export function realBike() {
  const b = new ModelBuilder();
  const R = 0.305;
  spoked(b, 0.66, R, 0.045, { spokes: 24, hub: 0.05 });
  spoked(b, -0.62, R, 0.055, { spokes: 24, hub: 0.07 });
  mud(b, 0.66, R + 0.04, 0.12, Math.PI / 2 + 0.25, 1.9, PAINT);
  mud(b, -0.62, R + 0.05, 0.15, Math.PI / 2 + 0.5, 1.8, TRIM);
  for (const s of [-1, 1]) {
    rod(b, [0.66, R, s * 0.08], [0.42, 0.93, s * 0.085], 0.019, CHROME, 8); // fork
    rod(b, [-0.62, R, s * 0.11], [-0.48, 0.7, s * 0.12], 0.012, CHROME, 8); // damper and spring
    for (let k = 0; k < 8; k++) b.add(new THREE.TorusGeometry(0.026, 0.006, 4, 10), { color: '#8a1a16', position: [-0.6 + k * 0.0135, R + 0.08 + k * 0.034, s * 0.115], rotation: [Math.PI / 2, 0.3, 0] });
    rod(b, [-0.62, R, s * 0.09], [-0.1, 0.36, s * 0.08], 0.018, TRIM, 8);
    rod(b, [0.36, 0.88, s * 0.03], [0.22, 0.34, s * 0.09], 0.016, TRIM, 8);
    rod(b, [0.22, 0.34, s * 0.09], [-0.16, 0.33, s * 0.1], 0.016, TRIM, 8);
    rod(b, [0.4, 0.96, s * 0.07], [0.31, 1.03, s * 0.34], 0.011, CHROME, 8);
    limb(b, [0.31, 1.03, s * 0.25], [0.3, 1.03, s * 0.36], 0.017, 0.017, GAP);
    rod(b, [0.35, 1.02, s * 0.2], [0.31, 1.2, s * 0.27], 0.005, GAP, 5);
    ball(b, 0.31, 1.23, s * 0.29, 0.012, 0.036, 0.055, TRIM);
    ball(b, 0.47, 0.88, s * 0.14, 0.025, 0.022, 0.03, '#c8741c');
    ball(b, -0.86, 0.73, s * 0.13, 0.025, 0.022, 0.03, '#c8741c');
    rod(b, [-0.02, 0.3, s * 0.08], [-0.02, 0.3, s * 0.24], 0.014, GAP, 8); // pegs
  }
  // tank, side panels, seat, tail
  b.add(new THREE.SphereGeometry(1, 22, 14), { color: PAINT, position: [0.2, 0.83, 0], scale: [0.28, 0.125, 0.145], rotation: [0, 0, 0.13] });
  b.add(new THREE.CylinderGeometry(0.03, 0.03, 0.012, 14), { color: CHROME, position: [0.24, 0.955, 0], rotation: [0, 0, 0.1] });
  for (const s of [-1, 1]) ball(b, -0.22, 0.63, s * 0.105, 0.17, 0.09, 0.028, PAINT);
  limb(b, [0.0, 0.8, 0], [-0.62, 0.84, 0], 0.085, 0.07, '#17171a', 1);
  ball(b, -0.3, 0.845, 0, 0.36, 0.045, 0.125, '#17171a');
  ball(b, -0.74, 0.79, 0, 0.14, 0.05, 0.08, PAINT);
  ball(b, -0.88, 0.77, 0, 0.022, 0.035, 0.07, TAIL, 'lamp');
  for (const s of [-1, 1]) rod(b, [-0.45, 0.86, s * 0.14], [-0.86, 0.9, s * 0.11], 0.011, CHROME, 8);
  // engine: crankcase, finned barrel, carburettor, exhaust
  b.add(new THREE.CylinderGeometry(0.12, 0.12, 0.2, 18), { color: '#7b7d7d', position: [0.02, 0.4, 0], rotation: [Math.PI / 2, 0, 0] });
  b.add(new THREE.CylinderGeometry(0.085, 0.085, 0.24, 18), { color: '#8d8f8f', position: [-0.07, 0.4, 0], rotation: [Math.PI / 2, 0, 0] });
  for (let k = 0; k < 8; k++) b.add(new THREE.BoxGeometry(0.15, 0.008, 0.15), { color: '#5b5d5e', position: [0.1 + k * 0.008, 0.52 + k * 0.024, 0], rotation: [0, 0, -0.3] });
  limb(b, [0.1, 0.5, 0], [0.16, 0.7, 0], 0.05, 0.05, '#4b4d4e');
  rod(b, [0.2, 0.62, -0.05], [0.27, 0.4, -0.1], 0.017, CHROME, 8);
  rod(b, [0.27, 0.4, -0.1], [-0.15, 0.26, -0.13], 0.017, CHROME, 8);
  limb(b, [-0.15, 0.26, -0.15], [-0.78, 0.35, -0.17], 0.032, 0.045, CHROME);
  bx(b, -0.6, 0.0, 0.3, 0.39, 0.1, 0.13, TRIM); // chain case
  ball(b, 0.49, 0.93, 0, 0.085, 0.09, 0.09, TRIM);
  ball(b, 0.545, 0.93, 0, 0.035, 0.078, 0.078, HEAD, 'lamp');
  ball(b, 0.4, 1.03, 0, 0.045, 0.03, 0.07, TRIM); // meters
  plate(b, 0.72, 0.72, 1, '#e9e8e2', 0.2);
  plate(b, -0.9, 0.6, -1, '#e9e8e2', 0.24);
  rider(b, { x: -0.16, y: 0.96, lean: 0.14, hand: [0.27, 1.06, 0.3], foot: [0.0, 0.33, 0.19], knee: [0.24, 0.8, 0.19], shirt: '#8a4036', helmet: '#20242a' });
  return b.build();
}

export function realScooter() {
  const b = new ModelBuilder();
  const r = 0.225;
  for (const x of [0.6, -0.58]) for (const s of [-1, 1]) wheel(b, x, s * 0.045, r, 0.045, { rim: 0.62, spokes: 5 });
  mud(b, 0.6, r + 0.05, 0.13, Math.PI / 2 + 0.1, 2.3, PAINT);
  for (const s of [-1, 1]) rod(b, [0.6, r, s * 0.07], [0.5, 0.5, s * 0.05], 0.018, TRIM, 8);
  // leg shield, floor, rear body, seat
  b.add(new THREE.SphereGeometry(1, 20, 14), { color: PAINT, position: [0.4, 0.6, 0], scale: [0.075, 0.36, 0.2], rotation: [0, 0, 0.28] });
  b.add(new THREE.SphereGeometry(1, 20, 12), { color: '#232527', position: [0.37, 0.6, 0], scale: [0.065, 0.33, 0.185], rotation: [0, 0, 0.28] });
  bx(b, -0.16, 0.45, 0.24, 0.3, -0.17, 0.17, '#26282a');
  for (const s of [-1, 1]) {
    bx(b, -0.18, 0.44, 0.22, 0.31, s * 0.175 - 0.012, s * 0.175 + 0.012, PAINT);
    ball(b, -0.48, 0.56, s * 0.1, 0.38, 0.17, 0.1, PAINT);
    ball(b, 0.44, 0.72, s * 0.15, 0.02, 0.03, 0.045, '#c8741c');
    rod(b, [0.36, 0.98, s * 0.05], [0.28, 1.02, s * 0.33], 0.012, TRIM, 8);
    limb(b, [0.28, 1.02, s * 0.24], [0.275, 1.02, s * 0.35], 0.018, 0.018, GAP);
    rod(b, [0.32, 1.02, s * 0.2], [0.29, 1.2, s * 0.27], 0.005, GAP, 5);
    ball(b, 0.29, 1.23, s * 0.29, 0.012, 0.045, 0.045, TRIM);
  }
  ball(b, -0.16, 0.5, 0, 0.1, 0.2, 0.13, '#232527');
  ball(b, -0.38, 0.76, 0, 0.4, 0.06, 0.13, '#1b1a1c');
  ball(b, -0.86, 0.62, 0, 0.03, 0.05, 0.1, TAIL, 'lamp');
  rod(b, [-0.74, 0.83, -0.13], [-0.86, 0.83, 0.0], 0.013, CHROME, 8);
  rod(b, [-0.74, 0.83, 0.13], [-0.86, 0.83, 0.0], 0.013, CHROME, 8);
  limb(b, [-0.2, 0.3, 0.13], [-0.7, 0.33, 0.15], 0.03, 0.05, '#6d6f70');
  ball(b, 0.37, 0.99, 0, 0.1, 0.09, 0.13, PAINT);
  ball(b, 0.455, 1.0, 0, 0.03, 0.055, 0.08, HEAD, 'lamp');
  plate(b, 0.5, 0.42, 1, '#e9e8e2', 0.18);
  plate(b, -0.89, 0.48, -1, '#e9e8e2', 0.22);
  rider(b, { x: -0.3, y: 0.89, lean: 0.06, hand: [0.24, 1.05, 0.29], foot: [0.2, 0.31, 0.11], knee: [0.15, 0.78, 0.13], shirt: '#c7b98f', helmet: '#7c1f1d' });
  return b.build();
}

/** The frame of a roadster cycle: front wheel at xf, rear at xr. */
function cycleFrame(b, xf, xr, paint = '#1c2420') {
  const R = 0.335;
  spoked(b, xf, R, 0.019, { spokes: 24 });
  const bb = [xr + 0.45, 0.29, 0];
  const seat = [bb[0] - 0.16, 0.86, 0];
  const headT = [xf - 0.24, 0.9, 0];
  const headB = [xf - 0.19, 0.72, 0];
  for (const [p, q] of [[bb, seat], [seat, headT], [bb, headB], [headT, headB]]) rod(b, p, q, 0.016, paint, 8);
  for (const s of [-1, 1]) {
    rod(b, [xr, R, s * 0.055], bb, 0.009, paint, 6);
    rod(b, [xr, R, s * 0.055], [seat[0], seat[1] - 0.06, 0], 0.008, paint, 6);
    rod(b, [xf, R, s * 0.05], [headB[0], headB[1], s * 0.03], 0.011, paint, 6);
    rod(b, [headT[0], 1.02, 0], [headT[0] + 0.03, 1.05, s * 0.2], 0.01, CHROME, 8);
    rod(b, [headT[0] + 0.03, 1.05, s * 0.2], [headT[0] - 0.14, 1.02, s * 0.27], 0.01, CHROME, 8);
    limb(b, [headT[0] - 0.05, 1.04, s * 0.24], [headT[0] - 0.15, 1.02, s * 0.27], 0.016, 0.016, GAP);
    rod(b, [bb[0], bb[1], s * 0.06], [bb[0] + s * 0.12, bb[1] - s * 0.12, s * 0.07], 0.009, CHROME, 6);
    bx(b, bb[0] + s * 0.12 - 0.045, bb[0] + s * 0.12 + 0.045, bb[1] - s * 0.12 - 0.01, bb[1] - s * 0.12 + 0.01, Math.min(s * 0.08, s * 0.16), Math.max(s * 0.08, s * 0.16), GAP);
  }
  rod(b, headT, [headT[0], 1.03, 0], 0.011, CHROME, 8);
  rod(b, seat, [seat[0] - 0.02, 0.93, 0], 0.012, CHROME, 8);
  ball(b, seat[0] - 0.03, 0.955, 0, 0.13, 0.032, 0.085, '#3a2416');
  b.add(new THREE.TorusGeometry(0.085, 0.007, 5, 22), { color: CHROME, position: [bb[0], bb[1], 0.05] });
  rod(b, [bb[0], bb[1] + 0.085, 0.05], [xr, R + 0.035, 0.05], 0.005, '#3b3733', 4);
  rod(b, [bb[0], bb[1] - 0.085, 0.05], [xr, R - 0.035, 0.05], 0.005, '#3b3733', 4);
  b.add(new THREE.CylinderGeometry(R + 0.03, R + 0.03, 0.05, 24, 1, true, Math.PI / 2 + 0.1, 2), { color: paint, position: [xf, R, 0], rotation: [Math.PI / 2, 0, 0] });
  ball(b, headT[0] + 0.05, 0.93, 0, 0.035, 0.035, 0.035, CHROME); // bell / lamp
  return { bb, seat };
}
export function realBicycle() {
  const b = new ModelBuilder();
  const { bb, seat } = cycleFrame(b, 0.56, -0.54);
  spoked(b, -0.54, 0.335, 0.019, { spokes: 28 });
  b.add(new THREE.CylinderGeometry(0.365, 0.365, 0.05, 24, 1, true, Math.PI / 2 + 0.5, 2.2), { color: '#1c2420', position: [-0.54, 0.335, 0], rotation: [Math.PI / 2, 0, 0] });
  for (const z of [-0.07, 0, 0.07]) rod(b, [-0.35, 0.76, z], [-0.82, 0.76, z], 0.006, '#6b6f70', 5); // carrier
  for (const s of [-1, 1]) rod(b, [-0.54, 0.335, s * 0.06], [-0.72, 0.76, s * 0.07], 0.006, '#6b6f70', 5);
  limb(b, [-0.5, 0.83, 0], [-0.76, 0.83, 0], 0.075, 0.075, '#8b7c58'); // a sack on the carrier
  bx(b, -0.9, -0.885, 0.56, 0.6, -0.025, 0.025, '#8c1512');
  rider(b, { x: seat[0] - 0.03, y: 1.07, lean: 0.24, hand: [0.2, 1.05, 0.26], foot: [bb[0] - 0.02, bb[1] + 0.01, 0.12, 0.12, -0.12], knee: [bb[0] + 0.2, 0.84, 0.11], shirt: PAINT, trousers: '#4a4438' });
  return b.build();
}
export function realRickshaw() {
  const b = new ModelBuilder();
  const { bb, seat } = cycleFrame(b, 1.05, -0.02, '#243a63');
  for (const s of [-1, 1]) {
    spoked(b, -0.62, 0.335, 0.021, { spokes: 24, z: s * 0.47 });
    b.add(new THREE.CylinderGeometry(0.37, 0.37, 0.07, 24, 1, true, Math.PI / 2 + 0.4, 2.3), { color: PAINT, position: [-0.62, 0.335, s * 0.47], rotation: [Math.PI / 2, 0, 0] });
    rod(b, [-0.2, 0.42, s * 0.34], [-1.0, 0.42, s * 0.34], 0.018, TRIM, 8);
    rod(b, [-0.02, 0.335, s * 0.05], [-0.3, 0.42, s * 0.34], 0.014, TRIM, 8);
    for (const a of [0.1, 0.75, 1.45]) rod(b, [-0.72, 0.95, s * 0.43], [-0.72 + Math.cos(a) * 0.62, 0.95 + Math.sin(a) * 0.72, s * 0.43], 0.01, '#8b8678', 6); // hood bows
    bx(b, -0.95, -0.35, 0.66, 0.92, s * 0.41 - 0.012, s * 0.41 + 0.012, PAINT);
    bx(b, -0.9, -0.42, 0.72, 0.86, s * 0.424 - 0.003, s * 0.424 + 0.003, '#d8bd45');
    ball(b, -1.06, 0.5, s * 0.3, 0.015, 0.03, 0.03, '#8c1512');
  }
  rod(b, [-0.62, 0.335, -0.5], [-0.62, 0.335, 0.5], 0.016, '#3b3733', 8);
  bx(b, -0.3, 0.02, 0.4, 0.43, -0.36, 0.36, '#5b4630'); // foot board
  bx(b, -0.96, -0.36, 0.44, 0.68, -0.4, 0.4, PAINT);
  ball(b, -0.64, 0.7, 0, 0.34, 0.07, 0.4, '#7a1f22');
  b.add(new THREE.SphereGeometry(1, 16, 10), { color: '#7a1f22', position: [-0.95, 0.98, 0], scale: [0.07, 0.25, 0.4] });
  b.add(new THREE.SphereGeometry(1, 20, 8, Math.PI, Math.PI, 0.35, 1.25), { color: '#2b3f2f', position: [-0.72, 0.98, 0], scale: [0.66, 0.74, 0.46], rotation: [0, -Math.PI / 2 + Math.PI / 2, 0] });
  b.add(new THREE.CylinderGeometry(0.7, 0.7, 0.88, 14, 1, true, 0, 1.75), { color: PAINT, position: [-0.72, 0.97, 0], rotation: [Math.PI / 2, 0, 0] });
  rider(b, { x: seat[0] - 0.03, y: 1.07, lean: 0.22, hand: [0.68, 1.05, 0.26], foot: [bb[0] - 0.02, bb[1] + 0.01, 0.12, 0.12, -0.12], knee: [bb[0] + 0.2, 0.84, 0.11], shirt: '#8d8a78', trousers: '#5d6a7a' });
  rider(b, { x: -0.72, y: 0.84, lean: -0.12, hand: [-0.45, 0.92, 0.12], foot: [-0.12, 0.44, 0.1], knee: [-0.28, 0.9, 0.11], shirt: '#a9553f', trousers: '#37404f' });
  return b.build();
}

export function realTractor() {
  const b = new ModelBuilder();
  const lug = (x, r, w, z, n) => {
    for (const s of [-1, 1]) {
      wheel(b, x, s * (z + w / 2), r, w, { rim: 0.56, steel: true });
      for (let k = 0; k < n; k++) for (const e of [-1, 1]) {
        const a = ((k + (e > 0 ? 0.5 : 0)) / n) * Math.PI * 2;
        b.add(new THREE.BoxGeometry(0.045, 0.03, w * 0.55), { color: '#131313', matrix: new THREE.Matrix4().makeTranslation(x + Math.cos(a) * r, r + Math.sin(a) * r, s * z + e * w * 0.22).multiply(new THREE.Matrix4().makeRotationZ(a - Math.PI / 2)).multiply(new THREE.Matrix4().makeRotationY(e * 0.6)) });
      }
    }
  };
  lug(1.0, 0.66, 0.34, 0.62, 18);
  lug(2.78, 0.36, 0.2, 0.55, 14);
  // bonnet with grille and lamps, engine, gearbox
  const hood = skin(b, [[3.02, 0.72, 1.0, 1.02, 0.2, 0.16], [2.98, 0.68, 1.1, 1.14, 0.25, 0.2], [2.8, 0.68, 1.16, 1.24, 0.27, 0.21], [2.2, 0.68, 1.2, 1.29, 0.28, 0.22], [1.72, 0.68, 1.22, 1.31, 0.29, 0.23], [1.7, 0.7, 1.2, 1.29, 0.27, 0.21]], { glass: false });
  hood.along(2.9, 1.8, 3, 0.4, 0.05, '#e6e2d6', 0.004);
  for (let k = 0; k < 8; k++) bx(b, 3.0, 3.035, 0.74 + k * 0.035, 0.755 + k * 0.035, -0.16, 0.16, TRIM);
  for (const s of [-1, 1]) {
    ball(b, 2.98, 1.05, s * 0.2, 0.04, 0.06, 0.06, HEAD, 'lamp');
    for (let k = 0; k < 6; k++) bx(b, 1.95 + k * 0.1, 2.0 + k * 0.1, 0.8, 0.98, s * 0.285 - 0.006, s * 0.285 + 0.006, TRIM);
    // mudguard over the big wheel
    b.add(new THREE.CylinderGeometry(0.78, 0.78, 0.4, 22, 1, true, Math.PI / 2 + 0.35, 2.0), { color: PAINT, position: [1.0, 0.66, s * 0.62], rotation: [Math.PI / 2, 0, 0] });
    ball(b, 0.35, 1.14, s * 0.7, 0.025, 0.05, 0.05, TAIL, 'lamp');
  }
  bx(b, 1.2, 2.95, 0.46, 0.72, -0.17, 0.17, '#3c3f41');
  rod(b, [2.78, 0.42, -0.55], [2.78, 0.42, 0.55], 0.05, '#3c3f41', 8);
  rod(b, [1.0, 0.66, -0.7], [1.0, 0.66, 0.7], 0.11, '#3c3f41', 12);
  bx(b, 0.75, 1.3, 0.55, 0.9, -0.2, 0.2, '#3c3f41');
  rod(b, [2.3, 1.25, 0.16], [2.3, 1.85, 0.16], 0.028, '#2a2a2a', 10);
  rod(b, [1.66, 1.25, 0], [1.45, 1.42, 0], 0.018, TRIM, 8);
  b.add(new THREE.TorusGeometry(0.19, 0.014, 6, 24), { color: GAP, position: [1.44, 1.43, 0], rotation: [0, Math.PI / 2, 0] });
  ball(b, 0.98, 1.0, 0, 0.2, 0.045, 0.22, '#1d1d1f');
  ball(b, 0.8, 1.17, 0, 0.04, 0.16, 0.2, '#1d1d1f');
  rider(b, { x: 0.96, y: 1.1, lean: 0.06, hand: [1.4, 1.46, 0.16], foot: [1.5, 0.74, 0.22], knee: [1.4, 1.14, 0.18], shirt: '#cfc8b4', trousers: '#b9b19a' });
  // trolley with a load of sugarcane
  rod(b, [0.5, 0.55, 0], [-0.35, 0.62, 0], 0.04, TRIM, 8);
  for (const s of [-1, 1]) {
    wheel(b, -2.2, s * 0.86, 0.42, 0.24, { rim: 0.58, steel: true });
    for (let k = 0; k < 4; k++) bx(b, -3.35, -0.4, 0.86 + k * 0.17, 1.02 + k * 0.17, s * 0.92 - 0.015, s * 0.92 + 0.015, k % 2 ? '#2f5f8a' : '#8a3322');
    for (let x = -3.3; x < -0.3; x += 0.72) bx(b, x - 0.03, x + 0.03, 0.8, 1.56, s * 0.95 - 0.02, s * 0.95 + 0.02, TRIM);
  }
  bx(b, -3.37, -0.38, 0.78, 0.86, -0.93, 0.93, '#3b3430');
  for (const x of [-3.36, -0.39]) for (let k = 0; k < 4; k++) bx(b, x - 0.015, x + 0.015, 0.86 + k * 0.17, 1.02 + k * 0.17, -0.9, 0.9, k % 2 ? '#2f5f8a' : '#8a3322');
  rod(b, [-2.2, 0.42, -0.8], [-2.2, 0.42, 0.8], 0.05, TRIM, 8);
  let q = 7;
  const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 110; k++) {
    const z = (rnd() - 0.5) * 1.7;
    const y = 0.95 + rnd() * (1.05 - 0.45 * Math.abs(z));
    const x = -3.7 + rnd() * 0.3;
    rod(b, [x, y, z], [x + 3.1, y + (rnd() - 0.5) * 0.14, z + (rnd() - 0.5) * 0.18], 0.017, ['#8a8a3c', '#7a6b35', '#9a9148', '#6c7a36'][k % 4], 5);
  }
  return b.build();
}

export const REAL_VEHICLES = { car: realHatchback, suv: realSuv, bus: realBus, auto: realAuto, truck: realTruck, bike: realBike, scooter: realScooter, bicycle: realBicycle, rickshaw: realRickshaw, tractor: realTractor };
