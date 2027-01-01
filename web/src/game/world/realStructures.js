// Tunnels and bridges of the Realistic look: what you see riding THROUGH them, not only from outside.
//   tunnels  rough rock or concrete lining with joints, soot over the tracks and damp streaks, lamps on the wall, white-rimmed
//            refuges, cable brackets, wire hangers, drains, daylight fading in from the mouths, stone portals with wing walls
//   bridges  truss spans of built-up members with gussets, lacing and cross frames over the train, plate girders with
//            stiffeners, railings you see through, refuge platforms, guard rails between the rails, round-nosed stone piers
// Sources (docs/ASSET_CREDITS.md): Konkan Railway's engineering write-up for lamps every 12.5 m on the wall, refuges about every
// 100 m whose lamps stay lit, and fans under the crown. Assumptions of the game: every second wall lamp is lit, which tunnels
// have bare rock, all member sizes. Draw calls: tunnels 4 (+1 for lamps), bridges as before +2.
import * as THREE from 'three';
import { ModelBuilder } from './modelBuilder.js';
import { onEnvironmentChange } from './environment.js';
import { seededRandom } from './geometry.js';
import { TRACK } from '../config/gameConfig.js';

const LAMP_GAP = 12.5;
const REFUGE_GAP = 100;
const RT = TRACK.railTop;
const WIRE = RT + 5.5;
const MESSENGER = WIRE + 1.2;
const clamp01 = (v) => Math.min(1, Math.max(0, v));

const frame = (line, s, p = {}) => {
  line.sample(s, p);
  return new THREE.Matrix4().makeRotationY(-p.heading).setPosition(p.x, p.y, p.z);
};

/** Is s (metres into the tunnel) inside a refuge opening? One every 100 m, 2 m wide, on alternate sides. */
const refugeAt = (d, len, side) => {
  const k = Math.round(d / REFUGE_GAP);
  return k >= 1 && k * REFUGE_GAP < len - 30 && (k % 2 ? 1 : -1) === side && Math.abs(d - k * REFUGE_GAP) < 1;
};

/**
 * One tunnel's lining: a ring of points every metre, pushed out unevenly where the rock is bare. Per vertex: colour
 * (stone, soot, damp, whitewash) and `aLit` = (lamp light, daylight from the mouths, how open to the sky it is).
 */
function lining(line, tn, bore, seed) {
  const len = tn.to - tn.from;
  const rand = seededRandom(seed * 313 + 17);
  const rock = rand() < 0.6 && len > 200; // short ones are lined throughout
  const walls = [-0.1, 0.5, 1.1, 1.7, 2.3, 3.1, 3.8, bore.wall];
  const ring = [];
  for (const y of walls) ring.push([bore.hw, y, 1, 0]);
  const arc = 18;
  for (let k = 1; k < arc; k++) {
    const a = (k / arc) * Math.PI;
    ring.push([bore.hw * Math.cos(a), bore.wall + (bore.crown - bore.wall) * Math.sin(a), Math.cos(a), Math.sin(a)]);
  }
  for (const y of [...walls].reverse()) ring.push([-bore.hw, y, -1, 0]);
  const N = ring.length;
  const M = Math.round(len) + 1;
  const pos = new Float32Array(M * N * 3);
  const col = new Float32Array(M * N * 3);
  const lit = new Float32Array(M * N * 3);
  // smooth random lumps: a small grid, blended
  const G = 97;
  const grid = Float32Array.from({ length: G * 11 }, () => rand());
  const lump = (u, v) => {
    const a = Math.floor(u);
    const b = Math.floor(v);
    const g = (i, j) => grid[(((i % G) + G) % G) + Math.min(10, Math.max(0, j)) * G];
    const [fu, fv] = [u - a, v - b];
    return (g(a, b) * (1 - fu) + g(a + 1, b) * fu) * (1 - fv) + (g(a, b + 1) * (1 - fu) + g(a + 1, b + 1) * fu) * fv;
  };
  const damp = Array.from({ length: Math.ceil(len / 26) }, () => ({ at: rand() * len, w: 0.8 + rand() * 2.4, j: Math.floor(rand() * N), k: 0.35 + rand() * 0.5 }));
  const p = {};
  const c = new THREE.Color();
  const tracks = bore.c < -1 ? [0, -5.3] : [0];
  for (let i = 0; i < M; i++) {
    const d = Math.min(len, i);
    line.sample(tn.from + d, p);
    const bare = rock ? clamp01((Math.min(d, len - d) - 42) / 3) : 0; // stone-lined near the mouths, rock further in
    const open = Math.exp(-Math.min(d, len - d) / 16);
    const joint = !bare && i % 6 === 0 ? 0.72 : 1;
    for (let j = 0; j < N; j++) {
      const [dx, y, nx, ny] = ring[j];
      const q = lump(d * 0.55, (j / N) * 10);
      const fine = lump(d * 1.7 + 31, (j / N) * 10);
      const out = bare * (0.05 + q * 0.5 + fine * 0.22) * (y < 0 ? 0 : 1);
      const lat = bore.c + dx + nx * out;
      const yy = y + ny * out;
      const o = (i * N + j) * 3;
      pos[o] = p.x + p.lx * lat;
      pos[o + 1] = p.y + yy;
      pos[o + 2] = p.z + p.lz * lat;
      c.set(bare > 0.5 ? '#8b8072' : '#a39b8c').multiplyScalar((0.78 + q * 0.3 + fine * 0.14) * joint);
      const soot = ny > 0.25 ? Math.max(...tracks.map((t) => Math.exp(-(((lat - t) / 1.9) ** 2)))) : 0;
      c.multiplyScalar(1 - 0.5 * soot);
      for (const w of damp) {
        const k = w.k * Math.exp(-(((d - w.at) / w.w) ** 2)) * (ny < 0.6 ? 1 : 0.4) * (Math.abs(j - w.j) < 9 ? 1 : 0.15);
        if (k > 0.02) { c.r *= 1 - 0.55 * k; c.g *= 1 - 0.42 * k; c.b *= 1 - 0.45 * k; }
      }
      if (y > 0.4 && y < 1.2 && !bare) c.lerp(WHITEWASH, 0.55); // whitewashed foot
      c.toArray(col, o);
      // lamps: on the wall at 3.4 m, both sides in turn, every second one lit
      let L = 0;
      for (let k = Math.floor(d / 25) - 1; k <= Math.floor(d / 25) + 2; k++) {
        const ld = k * 25 + LAMP_GAP;
        if (ld < 0 || ld > len) continue;
        const side = k % 2 ? 1 : -1;
        const r2 = (d - ld) ** 2 + (lat - bore.c - side * (bore.hw - 0.3)) ** 2 + (yy - 3.4) ** 2;
        L += 3.2 / (1.6 + r2);
      }
      lit[o] = Math.min(1.6, L);
      lit[o + 1] = open * (0.35 + 0.65 * clamp01(1 - yy / bore.crown));
      lit[o + 2] = open;
    }
  }
  const idx = [];
  const wallTop = 4; // ring steps below 2.3 m: refuge openings
  for (let i = 0; i < M - 1; i++) for (let j = 0; j < N - 1; j++) {
    const side = j < wallTop ? 1 : j >= N - 1 - wallTop ? -1 : 0;
    if (side && refugeAt(i + 0.5, len, side)) continue;
    const a = i * N + j;
    idx.push(a, a + N, a + 1, a + 1, a + N, a + N + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aLit', new THREE.BufferAttribute(lit, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const WHITEWASH = new THREE.Color('#d6d1c2');

/** Paints a name plate per tunnel on one canvas. */
function platesTexture(tunnels) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = Math.max(128, 128 * tunnels.length);
  const g = c.getContext('2d');
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  tunnels.forEach((t, i) => {
    g.fillStyle = '#e9e4d4';
    g.fillRect(0, i * 128, 1024, 128);
    g.strokeStyle = g.fillStyle = '#1b1b19';
    g.lineWidth = 6;
    g.strokeRect(10, i * 128 + 10, 1004, 108);
    g.font = 'bold 58px Helvetica, Arial, sans-serif';
    g.fillText(`${(t.name ?? `Tunnel ${i + 1}`).toUpperCase()}  ·  ${Math.round(t.to - t.from)} m`, 512, i * 128 + 68, 960);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Everything of every tunnel: { lining: [geometry per tunnel], parts, lamps, plates, platesMap }. */
export function buildRealTunnels(line, tunnels, bore, groundY) {
  const linings = [];
  const parts = new ModelBuilder();
  const lamps = new ModelBuilder();
  const plates = [];
  const tracks = bore.c < -1 ? [0, -5.3] : [0];
  tunnels.forEach((tn, n) => {
    const len = tn.to - tn.from;
    const g = lining(line, tn, bore, n + Math.round(tn.from));
    linings.push(g);
    const wz = (side) => -(bore.c + side * bore.hw); // z of a side wall in a local frame
    for (let d = 2; d < len; d += 4) { // cable trays on the left wall, drain edge on both
      const m = frame(line, tn.from + d);
      const w = wz(1);
      for (const y of [2.5, 2.72, 2.94]) parts.box([-2.02, 2.02], [y, y + 0.045], [w + 0.1, w + 0.15], '#1c1c1c', { matrix: m });
      parts.box([-0.03, 0.03], [2.4, 3.05], [w, w + 0.16], '#7b6f62', { matrix: m });
      for (const s of [-1, 1]) parts.box([-2.02, 2.02], [-0.05, 0.28], [wz(s) + s * 0.55 - 0.06, wz(s) + s * 0.55 + 0.06], '#9a958a', { matrix: m });
    }
    for (let k = 0; k * LAMP_GAP + LAMP_GAP < len; k++) {
      const m = frame(line, tn.from + k * LAMP_GAP + LAMP_GAP);
      const on = k % 2 === 0;
      const side = (k >> 1) % 2 ? 1 : -1;
      const w = wz(side);
      parts.box([-0.34, 0.34], [3.3, 3.46], [w + side * 0.02, w + side * 0.2], '#8f959a', { matrix: m });
      if (on) lamps.box([-0.3, 0.3], [3.26, 3.32], [w + side * 0.05, w + side * 0.19], '#ffe3b0', { matrix: m });
    }
    for (let k = 1; k * REFUGE_GAP < len - 30; k++) {
      const side = k % 2 ? 1 : -1;
      const m = frame(line, tn.from + k * REFUGE_GAP);
      const w = wz(side);
      const o = -side; // away from the track
      const B = (x0, x1, y0, y1, a, c, col) => parts.box([x0, x1], [y0, y1], [Math.min(w + o * a, w + o * c), Math.max(w + o * a, w + o * c)], col, { matrix: m });
      B(-1, 1, 0, 2.3, 1.5, 1.7, '#b9b3a4');
      for (const x of [-1.1, 1]) B(x, x + 0.1, 0, 2.3, 0, 1.6, '#aaa496');
      B(-1.1, 1.1, 2.3, 2.4, 0, 1.6, '#aaa496');
      B(-1, 1, -0.05, 0.1, 0, 1.6, '#77726a');
      for (const x of [-1.22, 1]) B(x, x + 0.22, 0, 2.52, -0.05, 0.02, '#eeeade'); // white rim
      B(-1.22, 1.22, 2.3, 2.52, -0.05, 0.02, '#eeeade');
      lamps.box([-0.35, 0.35], [2.2, 2.26], [Math.min(w + o * 0.5, w + o * 0.7), Math.max(w + o * 0.5, w + o * 0.7)], '#fff1cf', { matrix: m });
      B(1.5, 1.95, 1.5, 1.95, -0.05, -0.02, '#f2c230');
    }
    for (let d = 15; d < len; d += 30) { // wire hangers from the crown: pipe, two insulators, drop arm
      const m = frame(line, tn.from + d);
      for (const t of tracks) {
        const top = bore.wall + (bore.crown - bore.wall) * Math.sqrt(Math.max(0, 1 - ((t - bore.c) / bore.hw) ** 2)) + 0.1;
        parts.box([-0.04, 0.04], [MESSENGER + 0.35, top], [-t - 0.04, -t + 0.04], '#8f979b', { matrix: m });
        for (const y of [MESSENGER + 0.05, MESSENGER + 0.17, MESSENGER + 0.29]) parts.cylinder({ radius: 0.085, length: 0.07, axis: 'y', position: [0, y, -t], color: '#5b2e22', segments: 10, matrix: m });
        parts.box([-0.02, 0.02], [WIRE, MESSENGER], [-t - 0.015, -t + 0.015], '#8f979b', { matrix: m });
      }
    }
    if (len > 650) for (let d = 120; d < len - 60; d += 260) { // fans under the crown
      const m = frame(line, tn.from + d);
      const y = bore.crown - 0.75;
      for (const o of bore.c < -1 ? [0] : []) parts.cylinder({ radius: 0.5, length: 3.2, axis: 'x', position: [0, y, -bore.c + o], color: '#a8adb0', segments: 18, matrix: m });
    }
    // ---- portals
    for (const [s, dir] of [[tn.from, -1], [tn.to, 1]]) {
      const m = frame(line, s);
      const y0 = m.elements[13];
      const X = (a, b) => (dir < 0 ? [-b, -a] : [a, b]); // metres out from the mouth
      const rand = seededRandom(Math.round(s) + 3);
      const stone = () => ['#a3937c', '#98886f', '#ab9c85', '#8d7f69', '#a08c70'][Math.floor(rand() * 5)];
      const half = bore.hw + 3.4;
      const top = (la) => Math.max(bore.crown + 2.1, groundY(s - dir * 3, la) - y0 + 1.1);
      // courses of dressed stone round the opening
      const H = Math.ceil((bore.crown + 2.1) / 0.55);
      for (let r = 0; r < H; r++) {
        const ya = r * 0.55 - 0.2;
        const ym = ya + 0.27;
        const u = ym <= bore.wall ? bore.hw : ym < bore.crown ? bore.hw * Math.sqrt(1 - ((ym - bore.wall) / (bore.crown - bore.wall)) ** 2) : 0;
        for (const side of u > 0 ? [-1, 1] : [0]) {
          const [la, lb] = side ? [u + 0.05, half] : [-half, half];
          for (let q = la - (r % 2) * 0.55; q < lb; q += 1.1) {
            const a = Math.max(la, q);
            const b = Math.min(lb, q + 1.085);
            if (b - a < 0.08) continue;
            const lats = side < 0 ? [bore.c - b, bore.c - a] : [bore.c + a, bore.c + b];
            parts.box(X(0, 1.25 + rand() * 0.04), [ya, ya + 0.535], [-lats[1], -lats[0]], stone(), { matrix: m });
          }
        }
      }
      for (let k = 0; k < 16; k++) { // hillside wall above
        const la = bore.c - half + (k * half * 2) / 16;
        const lb = la + (half * 2) / 16;
        const t = top((la + lb) / 2);
        if (t > bore.crown + 2.2) parts.box(X(0, 1.1), [bore.crown + 2, t], [-lb, -la], stone(), { matrix: m });
      }
      const V = 21; // the arch ring: wedge stones standing proud, keystone larger
      for (let k = 0; k < V; k++) {
        const a = ((k + 0.5) / V) * Math.PI;
        const key = k === (V - 1) / 2;
        const rr = key ? 0.62 : 0.45;
        const cx = Math.cos(a) * (bore.hw + rr);
        const cy = bore.wall + Math.sin(a) * (bore.crown - bore.wall + rr);
        const g0 = new THREE.BoxGeometry(1.6, rr * 2, (Math.PI * (bore.hw + bore.crown - bore.wall)) / 2 / V + 0.12);
        parts.add(g0, { color: key ? '#d8ccb2' : k % 2 ? '#c2b499' : '#b6a78b', position: [dir * 0.82, cy, -(bore.c + cx)], rotation: [-(Math.PI / 2 - a), 0, 0], matrix: m });
      }
      for (const side of [-1, 1]) { // pilasters and stepped wing walls holding back the cutting
        const lat = bore.c + side * (bore.hw + 1.9);
        parts.box(X(0, 1.75), [-0.2, bore.crown + 2.3], [-lat - 0.6, -lat + 0.6], '#b3a68f', { matrix: m });
        parts.box(X(-0.1, 1.95), [bore.crown + 2.3, bore.crown + 2.75], [-lat - 0.8, -lat + 0.8], '#cfc3ab', { matrix: m });
        for (let k = 0; k < 7; k++) {
          const wl = bore.c + side * (half + 0.4 + k * 0.5);
          const ht = (bore.crown + 1) * (1 - k / 8.5);
          parts.box(X(1.2 + k * 2, 3.22 + k * 2), [-0.4, ht], [-wl - 0.4, -wl + 0.4], stone(), { matrix: m });
          parts.box(X(1.2 + k * 2, 3.22 + k * 2), [ht, ht + 0.16], [-wl - 0.5, -wl + 0.5], '#cfc3ab', { matrix: m });
        }
      }
      parts.box(X(-0.05, 1.65), [bore.crown + 1.75, bore.crown + 2.1], [-(bore.c + half), -(bore.c - half)], '#cfc3ab', { matrix: m });
      const pg = new THREE.PlaneGeometry(4.4, 0.55);
      const uv = pg.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (n + 1 - uv.getY(i)) / tunnels.length);
      pg.rotateY(dir * (Math.PI / 2)).translate(dir * 1.5, bore.crown + 1.42, -bore.c).applyMatrix4(m);
      parts.box(X(1.2, 1.47), [bore.crown + 1.1, bore.crown + 1.74], [-bore.c - 2.3, -bore.c + 2.3], '#55504a', { matrix: m });
      plates.push(pg);
    }
  });
  return { linings, parts: parts.groups.size ? parts.build() : null, lamps: lamps.groups.size ? lamps.build() : null, plates, platesMap: tunnels.length ? platesTexture(tunnels) : null };
}

const day = { value: 1 };
const mouthSky = { value: new THREE.Color('#cfe0f2') };
onEnvironmentChange((env) => {
  day.value = Math.max(0.03, 1 - env.night);
});
/** Lets the lining glow with its own lamps and the daylight of the mouths, and shuts the sky and sun out further in. */
export function litLining(material) {
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey.call(material);
  material.onBeforeCompile = (sh, r) => {
    before.call(material, sh, r);
    sh.uniforms.uMouthDay = day;
    sh.uniforms.uMouthSky = mouthSky;
    sh.vertexShader = `attribute vec3 aLit;\nvarying vec3 vLit;\n${sh.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLit = aLit;');
    sh.fragmentShader = `varying vec3 vLit;\nuniform float uMouthDay;\nuniform vec3 uMouthSky;\n${sh.fragmentShader}`
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n directLight.color *= vLit.z * vLit.z;'))
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.indirectDiffuse *= vLit.z;\n reflectedLight.indirectSpecular *= vLit.z;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * (vec3(1.0, 0.72, 0.4) * vLit.x * 2.6 + vec3(0.035, 0.03, 0.024) + uMouthSky * vLit.y * uMouthDay * 0.45);');
  };
  material.customProgramCacheKey = () => `${key}|tunnel-lit`;
  return material;
}

// ---------------------------------------------------------------- bridges
/** A built-up member from a to b: two channels joined by lacing bars, as on riveted spans. */
function laced(b, A, B, w, d, col, lace = true) {
  const v = new THREE.Vector3(...B).sub(new THREE.Vector3(...A));
  const L = v.length();
  const mid = new THREE.Vector3(...A).add(new THREE.Vector3(...B)).multiplyScalar(0.5);
  const ang = Math.atan2(v.y, v.x);
  const put = (geo, x, y, z, rz = 0) => {
    geo.rotateZ(rz).translate(x, y, z).rotateZ(ang).translate(mid.x, mid.y, mid.z);
    b.add(geo, { color: col });
  };
  for (const s of [-1, 1]) put(new THREE.BoxGeometry(L, 0.09, d), 0, s * (w / 2 - 0.045), 0);
  if (!lace) { put(new THREE.BoxGeometry(L, w - 0.1, 0.05), 0, 0, 0); return; }
  const n = Math.max(2, Math.round(L / (w * 1.25)));
  for (const z of [-d / 2 + 0.015, d / 2 - 0.015]) for (let i = 0; i < n; i++) {
    put(new THREE.BoxGeometry(Math.hypot(L / n, w - 0.1), 0.06, 0.02), -L / 2 + (L * (i + 0.5)) / n, 0, z, (i % 2 ? 1 : -1) * Math.atan2(w - 0.1, L / n));
  }
}

/** One through-truss span (as in the classic one, but tall enough for the wires and with its real parts). */
export function buildRealTruss(lo, hi, length, height = 9.4) {
  const b = new ModelBuilder();
  const S = '#a9b0b2'; // aluminium paint
  const S2 = '#98a0a3';
  const zs = [-(hi + 0.55), -(lo - 0.55)];
  const n = Math.max(4, 2 * Math.round(length / 15));
  const dx = length / n;
  const x0 = -length / 2;
  const at = (k) => x0 + k * dx;
  for (const z of zs) {
    b.box([x0, -x0], [-0.5, 0.15], [z - 0.3, z - 0.22], S);
    b.box([x0, -x0], [-0.5, 0.15], [z + 0.22, z + 0.3], S);
    b.box([x0, -x0], [0.13, 0.17], [z - 0.32, z + 0.32], S2);
    b.box([at(1), at(n - 1)], [height - 0.3, height + 0.3], [z - 0.3, z + 0.3], S);
    b.box([at(1) - 0.2, at(n - 1) + 0.2], [height + 0.3, height + 0.35], [z - 0.38, z + 0.38], S2);
    for (let k = 1; k < n; k++) laced(b, [at(k), 0.1, z], [at(k), height - 0.3, z], 0.42, 0.34, S);
    laced(b, [at(0), 0, z], [at(1), height, z], 0.62, 0.5, S, false);
    laced(b, [at(n), 0, z], [at(n - 1), height, z], 0.62, 0.5, S, false);
    for (let k = 1; k < n - 1; k++) {
      const up = k % 2 === 1;
      laced(b, [at(k), up ? height : 0, z], [at(k + 1), up ? 0 : height, z], 0.46, 0.36, S);
    }
    for (let k = 0; k <= n; k++) for (const y of k === 0 || k === n ? [0] : [0, height]) { // gussets with rows of rivets
      for (const q of [-0.33, 0.33]) {
        b.box([at(k) - 0.75, at(k) + 0.75], [y - 0.42, y + 0.5], [z + q - 0.012, z + q + 0.012], S2);
        for (let r = 0; r < 12; r++) b.box([at(k) - 0.66 + (r % 6) * 0.26, at(k) - 0.62 + (r % 6) * 0.26], [y + (r < 6 ? 0.34 : -0.34), y + (r < 6 ? 0.38 : -0.3)], [z + q - 0.03, z + q + 0.03], S);
      }
    }
  }
  const w = zs[1] - zs[0];
  for (let k = 0; k <= n; k++) {
    b.box([at(k) - 0.16, at(k) + 0.16], [-0.9, -0.1], zs, S2); // cross girders under the track
    if (k === 0 || k === n) continue;
    for (const y of [height - 0.1, height - 1.25]) b.box([at(k) - 0.11, at(k) + 0.11], [y - 0.12, y + 0.12], zs, S); // frames over the train
    const m = Math.max(4, Math.round(w / 1.4));
    for (let i = 0; i < m; i++) b.beam([at(k), height - (i % 2 ? 0.1 : 1.25), zs[0] + (w * i) / m], [at(k), height - (i % 2 ? 1.25 : 0.1), zs[0] + (w * (i + 1)) / m], 0.09, 0.09, S);
    for (const s of [0, 1]) b.beam([at(k), height - 2.9, zs[s]], [at(k), height - 1.25, zs[s] + (s ? -1.6 : 1.6)], 0.15, 0.15, S); // knee braces
    if (k < n - 1) for (const s of [0, 1]) b.beam([at(k), height + 0.1, zs[s]], [at(k + 1), height + 0.1, zs[1 - s]], 0.13, 0.13, S2); // wind bracing
  }
  return b.build().body;
}

/** Plate girders under the deck, railings, refuge platforms and guard rails for one bridge (route s from…to). */
export function bridgeFittings(line, b, lo, hi, D, tracks) {
  const m = new ModelBuilder();
  const steel = '#9aa2a5';
  const rail = b.type === 'viaduct' ? '#d8d3c6' : '#c9ced0';
  const span = (b.to - b.from) / Math.max(1, Math.round((b.to - b.from) / b.span));
  const edge = [hi + 0.55, lo - 0.55];
  const STEP = 2;
  const truss = b.type === 'truss';
  for (let s = b.from + STEP / 2; s < b.to; s += STEP) {
    const M = { matrix: frame(line, s) };
    const h = STEP / 2 + 0.01;
    const k = Math.round((s - b.from) / STEP);
    for (const e of edge) {
      const o = Math.sign(e - (lo + hi) / 2);
      const z = -(e + (truss ? o * 0.55 : 0));
      if (!truss) {
        m.box([-0.035, 0.035], [0, 1.15], [z - 0.035, z + 0.035], rail, M);
        for (const y of [0.4, 0.76, 1.12]) m.box([-h, h], [y - 0.022, y + 0.022], [z - 0.022, z + 0.022], rail, M);
      }
      m.box([-h, h], [0.02, 0.06], [z + o * 0.02, z + o * 0.85], k % 2 ? '#8b9091' : '#7f8586', M); // chequered walkway
      if (b.type === 'girder') {
        const gz = -(e - o * 0.9);
        m.box([-h, h], [-D + 0.1, -0.25], [gz - 0.03, gz + 0.03], steel, M);
        for (const y of [-D + 0.05, -0.28]) m.box([-h, h], [y, y + 0.07], [gz - 0.26, gz + 0.26], steel, M);
        m.box([-0.03, 0.03], [-D + 0.1, -0.25], [gz - 0.2, gz + 0.2], '#8c9497', M);
      }
      if (k % 25 === 12) { // trolley refuge, standing out from the walkway
        const q = z - o * 0.0;
        const [a, c] = [q - o * 1.6, q];
        m.box([-1.3, 1.3], [-0.12, 0.05], [Math.min(a, c), Math.max(a, c)], '#7f8586', M);
        for (const x of [-1.3, 0, 1.3]) m.box([x - 0.03, x + 0.03], [0, 1.15], [a - 0.03, a + 0.03], rail, M);
        for (const y of [0.6, 1.12]) m.box([-1.3, 1.3], [y - 0.02, y + 0.02], [a - 0.02, a + 0.02], rail, M);
        m.beam([-1.2, -0.1, a], [-1.2, -1.3, c], 0.08, 0.08, steel, M);
        m.beam([1.2, -0.1, a], [1.2, -1.3, c], 0.08, 0.08, steel, M);
      }
    }
    for (const t of tracks) for (const g of [-0.57, 0.57]) m.box([-h, h], [RT - 0.13, RT - 0.01], [-t + g - 0.03, -t + g + 0.03], '#5b3f31', M); // guard rails
  }
  void span;
  return m.build().body;
}

/** Unit pier (1 × 1 × 1, centred): rounded ends, stone courses as grooves, a cap on top. Scaled per pier by instancing. */
export function pierGeometry() {
  const b = new ModelBuilder();
  const shape = (k) => {
    const pts = [];
    for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + (i / 10) * Math.PI; pts.push([Math.sin(a) * 0.5 * k, 0.32 * k + Math.cos(a) * 0.18 * k]); }
    for (let i = 0; i <= 10; i++) { const a = Math.PI / 2 + (i / 10) * Math.PI; pts.push([Math.sin(a) * 0.5 * k, -0.32 * k + Math.cos(a) * 0.18 * k]); }
    return new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  };
  const slab = (y0, y1, k, col) => {
    const g = new THREE.ExtrudeGeometry(shape(k), { depth: y1 - y0, bevelEnabled: false });
    g.rotateX(-Math.PI / 2).translate(0, y0, 0);
    b.add(g, { color: col });
  };
  const N = 14;
  for (let i = 0; i < N; i++) {
    const y = -0.5 + (i * 0.95) / N;
    slab(y, y + 0.95 / N - 0.006, 1.08 - 0.08 * (i / N), i % 2 ? '#b9b0a0' : '#c2b9a9');
    slab(y + 0.95 / N - 0.006, y + 0.95 / N, 1.04 - 0.08 * (i / N), '#8d8578');
  }
  slab(0.45, 0.5, 1.14, '#cfc7b8');
  return b.build().body;
}
