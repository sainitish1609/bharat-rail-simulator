// Landmarks of the network routes, seen from the train (drawn by Landmarks.jsx; placed by network/generateLeg.js planSights).
//   powerplant  a coal power station: tall stacks with vermilion bands, boiler houses, rows of fan cooling towers, conveyors
//               and coal heaps (after descriptions of NTPC Ramagundam: banded stacks, induced-draft cooling towers)
//   rockfort    a fort on one great egg-shaped rock (after Bhongir Fort, about 150 m high, close to its station)
//   tors        hills of piled granite boulders, as all over the Deccan
//   windfarm    wind turbines (the blades turn: BLADES in Landmarks.jsx)
//   sunflowers, cotton, marigold, sugarcane   crops standing in rows
//   hilltemple  a white temple on a hill with lit steps
// Shapes and sizes are the game's own, estimated; sources in docs/ASSET_CREDITS.md. One or two draw calls each.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const fr = (v) => v - Math.floor(v);
const hash3 = (x, y, z) => fr(Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453);
/** Smooth noise −1..1. */
function noise3(x, y, z) {
  const [ix, iy, iz] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [u, v, w] = [x - ix, y - iy, z - iz].map((t) => t * t * (3 - 2 * t));
  const mix = (p, q, t) => p + (q - p) * t;
  const L = (k) => mix(mix(hash3(ix, iy, iz + k), hash3(ix + 1, iy, iz + k), u), mix(hash3(ix, iy + 1, iz + k), hash3(ix + 1, iy + 1, iz + k), u), v);
  return mix(L(0), L(1), w) * 2 - 1;
}

/**
 * A granite rock. Small ones are worn boulders. `hill`: a whole hill of rock as it weathers in the Deccan: an uneven dome whose skin
 * has peeled off in sheets (steps), with joints cut into it and a broken, gentler foot.
 */
function rock(b, x, y, z, sx, sy, sz, color, m, rand, detail = 3, hill = false) {
  let g = new THREE.IcosahedronGeometry(1, hill ? 56 : detail * 2);
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  g = mergeVertices(g, 1e-5); // shared corners: smooth stone, not facets
  const pos = g.attributes.position;
  const o = [rand() * 50, rand() * 50, rand() * 50];
  for (let i = 0; i < pos.count; i++) {
    const [px, py, pz] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const n = (f, k = 0) => noise3(px * f + o[0] + k, py * f + o[1], pz * f + o[2]);
    let r = 1 + n(1.3) * (hill ? 0.17 : 0.2) + n(2.9) * (hill ? 0.1 : 0.1) + n(6.5) * (hill ? 0.045 : 0.04);
    if (hill) {
      const sheet = (py * 1.4 + n(1.8, 9) * 0.55) * 5; // peeled sheets: level steps with sharp lips
      const f = sheet - Math.floor(sheet);
      r += (Math.min(1, f * 5) - f) * 0.032 * (0.5 + 0.5 * n(2.2, 21));
      const joint = Math.abs(n(3.1, 40)); // deep cracks where the rock has split
      r -= 0.05 * Math.max(0, 1 - joint * 14) + 0.02 * Math.max(0, 1 - Math.abs(n(7.5, 60)) * 12);
      r += n(15) * 0.014 + n(34) * 0.006;
      r *= 1 + 0.16 * Math.max(0, 0.34 - Math.abs(py)) * (1 + n(4, 77)); // spreads out at the foot
    } else r += n(12) * 0.02;
    pos.setXYZ(i, px * r, py * r, pz * r);
  }
  g.computeVertexNormals();
  b.add(g, { mat: 'rock', color, position: [x, y, z], scale: [sx, sy, sz], rotation: [0, hill ? 0 : rand() * 6, 0], matrix: m });
}

function plants(b, m, rand, w, d, groundAt, each) {
  const pos = [];
  const col = [];
  const c = new THREE.Color();
  const tri = (p, q, r, color) => { c.set(color); for (const v of [p, q, r, r, q, p]) { pos.push(...v); col.push(c.r, c.g, c.b); } };
  for (let z = -d / 2; z < d / 2; z += 1.5) for (let x = -w / 2; x < w / 2; x += 0.85) {
    const px = x + (rand() - 0.5) * 0.3;
    const pz = z + (rand() - 0.5) * 0.25;
    each(tri, px, groundAt(px, pz), pz);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const n = new Float32Array(pos.length);
  for (let i = 1; i < n.length; i += 3) n[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.applyMatrix4(m);
  if (!b.groups.has('crop')) b.groups.set('crop', []);
  b.groups.get('crop').push(g);
}
const leafy = (tri, rand, x, y, z, h, green) => {
  for (let k = 0; k < 4; k++) {
    const a = k * 1.57 + rand();
    const r = h * 0.34;
    const t = y + h * (0.35 + k * 0.14);
    tri([x, t - 0.1, z], [x + Math.cos(a) * r - Math.sin(a) * r * 0.35, t + 0.1, z + Math.sin(a) * r + Math.cos(a) * r * 0.35], [x + Math.cos(a) * r + Math.sin(a) * r * 0.35, t + 0.1, z + Math.sin(a) * r - Math.cos(a) * r * 0.35], green);
  }
  tri([x - 0.03, y, z], [x + 0.03, y, z], [x, y + h, z], green);
};

/** Crop fields follow the ground: groundAt(x, z) gives the height in the field's own frame. */
export const CROPS = {
  sunflowers(b, m, rand, at) {
    plants(b, m, rand, 110, 46, at, (tri, x, y, z) => {
      const h = 1.35 + rand() * 0.4;
      leafy(tri, rand, x, y, z, h, rand() < 0.5 ? '#4f7a2c' : '#5d8a34');
      const s = 0.2;
      const q = [x, y + h, z - 0.06];
      for (let k = 0; k < 6; k++) { // the head: petals and a dark middle, towards the line
        const a = (k / 6) * 6.283;
        const c = ((k + 1) / 6) * 6.283;
        tri(q, [x + Math.cos(a) * s, y + h + Math.sin(a) * s, z - 0.03], [x + Math.cos(c) * s, y + h + Math.sin(c) * s, z - 0.03], '#f0b31a');
      }
      tri([x - 0.08, y + h - 0.06, z - 0.09], [x + 0.08, y + h - 0.06, z - 0.09], [x, y + h + 0.09, z - 0.09], '#4a2c14');
    });
  },
  cotton(b, m, rand, at) {
    plants(b, m, rand, 120, 46, at, (tri, x, y, z) => {
      const h = 0.85 + rand() * 0.3;
      leafy(tri, rand, x, y, z, h, rand() < 0.5 ? '#5d6b35' : '#6f6a3c');
      for (let k = 0; k < 4; k++) {
        const a = rand() * 6.28;
        const r = 0.12 + rand() * 0.18;
        const t = y + h * (0.5 + rand() * 0.5);
        const [cx, cz] = [x + Math.cos(a) * r, z + Math.sin(a) * r];
        tri([cx - 0.07, t, cz], [cx + 0.07, t, cz], [cx, t + 0.12, cz], '#f4f1e8');
        tri([cx, t, cz - 0.07], [cx, t, cz + 0.07], [cx, t + 0.12, cz], '#f4f1e8');
      }
    });
  },
  marigold(b, m, rand, at) {
    plants(b, m, rand, 70, 36, at, (tri, x, y, z) => {
      leafy(tri, rand, x, y, z, 0.5, '#3f6e2c');
      const c = Math.floor((z + 99) / 6) % 2 ? '#f08a12' : '#f2c11c';
      for (let k = 0; k < 5; k++) {
        const [cx, cz] = [x + (rand() - 0.5) * 0.5, z + (rand() - 0.5) * 0.5];
        tri([cx - 0.08, y + 0.5, cz - 0.05], [cx + 0.08, y + 0.5, cz - 0.05], [cx, y + 0.56, cz + 0.09], c);
      }
    });
  },
  sugarcane(b, m, rand, at) {
    plants(b, m, rand, 90, 40, at, (tri, x, y, z) => {
      const h = 2.3 + rand() * 0.7;
      tri([x - 0.035, y, z], [x + 0.035, y, z], [x, y + h, z], '#a7a25a');
      for (let k = 0; k < 6; k++) {
        const a = rand() * 6.28;
        const [dx, dz] = [Math.cos(a), Math.sin(a)];
        tri([x - dz * 0.05, y + h * 0.55 + k * 0.15, z + dx * 0.05], [x + dz * 0.05, y + h * 0.55 + k * 0.15, z - dx * 0.05], [x + dx * 0.75, y + h * 0.75 + k * 0.16, z + dz * 0.75], k % 2 ? '#6f9a38' : '#82a848');
      }
    });
  },
};

export const SIGHTS = {
  powerplant(b, m, rand, smoke) {
    const B = (x0, x1, y0, y1, z0, z1, c) => b.box([x0, x1], [y0, y1], [z0, z1], c, { matrix: m });
    for (const [x, h] of [[-190, 205], [-40, 205], [120, 215]]) { // stacks
      for (let i = 0; i < 20; i++) {
        const r = (t) => 9.5 - 4 * t;
        b.cylinder({ radiusTop: r((i + 1) / 20), radiusBottom: r(i / 20), length: h / 20, segments: 20, position: [x, (h / 20) * (i + 0.5), 60], color: i > 9 && i % 2 ? '#c8432b' : '#c9c6be', matrix: m });
      }
      smoke.push([x, h + 2, 60, 7]);
    }
    for (let k = 0; k < 7; k++) { // boiler and turbine houses
      const x = -230 + k * 62;
      const h = k < 3 ? 52 : 68;
      B(x - 16, x + 16, 0, h, 0, 34, k % 2 ? '#8fa3ad' : '#9db0b8');
      for (let y = 8; y < h; y += 8) B(x - 17, x + 17, y, y + 0.7, -1, 35, '#6f7c84');
      for (const q of [-13, -4, 5, 13]) B(x + q - 0.6, x + q + 0.6, 0, h, -1.3, 0, '#77858d');
      B(x - 6, x + 6, h, h + 9, 8, 22, '#aab6bb');
      B(x - 11, x + 11, 0, 24, 36, 52, '#a99f8f');
    }
    B(-262, 172, 0, 27, -34, 0, '#b9c4c8');
    B(-262, 172, 27, 28.5, -35, 1, '#5e7f99');
    for (let x = -256; x < 168; x += 9) B(x, x + 5.5, 8, 21, -34.3, -34, '#4c6273');
    for (const z of [-84, -120]) for (let i = 0; i < 12; i++) { // fan cooling towers in rows
      const x = -250 + i * 17;
      B(x - 8, x + 8, 0, 13, z - 9, z + 9, '#c2beb2');
      for (let y = 1.5; y < 8; y += 1.3) B(x - 8.2, x + 8.2, y, y + 0.5, z - 9.3, z + 9.3, '#8f8c82');
      b.cylinder({ radiusTop: 5.6, radiusBottom: 5, length: 4, segments: 18, position: [x, 15, z], color: '#d9d5ca', matrix: m });
      if (i % 2) smoke.push([x, 18, z, 9]);
    }
    for (const [x, r, h] of [[215, 34, 15], [262, 30, 13], [310, 36, 16]]) b.add(new THREE.ConeGeometry(r, h, 24), { color: '#2b2826', position: [x, h / 2 - 0.5, -60], scale: [1.5, 1, 1], matrix: m });
    b.beam([250, 6, -48], [172, 50, 14], 4, 4, '#b8633a', { matrix: m }); // conveyor
    for (const t of [0.25, 0.55, 0.85]) B(250 - 78 * t - 1, 250 - 78 * t + 1, 0, 6 + 44 * t, -48 + 62 * t - 1, -48 + 62 * t + 1, '#7f8a90');
    for (let x = -280; x < 340; x += 6) B(x, x + 5.9, 0, 2.6, -150, -149.6, '#cfc6b2');
  },
  rockfort(b, m, rand) {
    rock(b, 0, 2, 0, 190, 140, 118, '#b08a72', m, rand, 6, true);
    rock(b, -138, -8, 34, 104, 62, 78, '#b59079', m, rand, 6, true);
    rock(b, 120, -10, -30, 96, 54, 70, '#ab8770', m, rand, 6, true);
    for (let i = 0; i < 120; i++) { // fallen blocks round the foot
      const a = rand() * 6.283;
      const d = 0.96 + rand() * 0.28;
      const s = 1.2 + rand() ** 3 * 11;
      rock(b, Math.cos(a) * 196 * d, s * 0.25, Math.sin(a) * 122 * d, s * (1 + rand() * 0.6), s * (0.7 + rand() * 0.4), s * (1 + rand() * 0.5), ['#a98a74', '#9b8474', '#b5967e'][i % 3], m, rand, 2);
    }
    for (let a = 0; a < 46; a++) { // the wall round the top, with round bastions
      const t0 = (a / 46) * 6.283;
      const t1 = ((a + 1) / 46) * 6.283;
      const P = (t) => [Math.cos(t) * 82, 131 + Math.sin(t * 3) * 3, Math.sin(t) * 46];
      b.beam(P(t0), P(t1), 3, 11, '#8a7361', { matrix: m });
      if (a % 6 === 0) b.cylinder({ radius: 6, length: 16, segments: 12, position: P(t0), color: '#917a67', matrix: m });
    }
    b.box([-26, 26], [138, 154], [-14, 12], '#a58f78', { matrix: m });
    for (const x of [-18, -6, 6, 18]) b.box([x - 3, x + 3], [141, 149], [-14.3, -14], '#3a2f28', { matrix: m });
    b.box([-29, 29], [154, 156], [-16, 14], '#b6a28b', { matrix: m });
  },
  tors(b, m, rand) {
    for (let h = 0; h < 4; h++) {
      const cx = -150 + h * 100 + rand() * 30;
      const cz = rand() * 90;
      const R = 34 + rand() * 30;
      rock(b, cx, -2, cz, R * 1.5, R * 0.8, R * 1.2, '#ab8f79', m, rand, 4, true);
      for (let i = 0; i < 34; i++) { // boulders piled on and around it
        const a = rand() * 6.283;
        const q = rand();
        const s = 3 + rand() * 9 * (1 - q * 0.5);
        rock(b, cx + Math.cos(a) * q * R * 1.5, Math.sqrt(1 - q * q) * R * 0.72 + s * 0.55, cz + Math.sin(a) * q * R * 1.2, s * (1 + rand() * 0.5), s, s * (1 + rand() * 0.4), ['#b0957f', '#a1887a', '#b89c82', '#8f7a6c'][i % 4], m, rand, 2);
      }
    }
  },
  hilltemple(b, m, rand) {
    rock(b, 0, -8, 20, 130, 52, 90, '#a08a6c', m, rand, 5, true);
    const W = '#f4efe2';
    b.box([-20, 20], [40, 50], [-4, 30], W, { matrix: m });
    b.box([-22, 22], [50, 51.5], [-6, 32], '#e0b64a', { matrix: m });
    for (let i = 0; i < 8; i++) b.box([-9 + i * 0.9, 9 - i * 0.9], [51.5 + i * 2.6, 54.1 + i * 2.6], [8 + i * 0.7, 22 - i * 0.7], i % 2 ? '#f0dcae' : W, { matrix: m });
    b.add(new THREE.SphereGeometry(2, 12, 8), { color: '#e0b64a', position: [0, 74, 15], scale: [1, 1.3, 1], matrix: m });
    for (const x of [-15, -9, 9, 15]) b.cylinder({ radius: 0.8, length: 8, segments: 10, position: [x, 44, -5.5], color: '#e6c98a', matrix: m });
    for (let i = 0; i < 40; i++) b.box([-3, 3], [i - 1, i], [-72 + i * 1.7, -69 + i * 1.7], i % 2 ? '#d8cdb6' : '#c9bda4', { matrix: m });
    b.beam([0, 74, 15], [0, 84, 15], 0.25, 0.25, '#8a5a2a', { matrix: m });
    b.box([0, 5], [80.5, 83.5], [14.9, 15.1], '#e5701c', { matrix: m });
  },
  windfarm(b, m, rand, smoke, blades) {
    for (let i = 0; i < 6; i++) {
      const x = -520 + i * 210 + rand() * 60;
      const z = (i % 2) * 190;
      b.cylinder({ radiusTop: 1.2, radiusBottom: 2.3, length: 82, segments: 16, position: [x, 41 - 4, z], color: '#eceeee', matrix: m });
      b.box([x - 1.7, x + 1.7], [76, 80], [z - 3.4, z + 6], '#e3e6e6', { matrix: m });
      const p = new THREE.Vector3(x, 78, z - 4).applyMatrix4(m);
      blades.push({ p, turn: new THREE.Quaternion().setFromRotationMatrix(m), at: rand() * 6.28, rate: 1.15 + rand() * 0.3 });
    }
  },
};

/** Granite: dark streaks where rain runs down, paler bare faces, cracks, weeds on the ledges. */
export function streakRock(material, scale = 1) {
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey.call(material);
  material.onBeforeCompile = (sh, r) => {
    before.call(material, sh, r);
    sh.vertexShader = `varying vec3 vStone;\nvarying vec3 vStoneN;\n${sh.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>\n vStone = position * ${scale.toFixed(1)};\n vStoneN = normal;`);
    sh.fragmentShader = `varying vec3 vStone;
      varying vec3 vStoneN;
      float sHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 4375.85); }
      float sNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(sHash(i), sHash(i + vec2(1, 0)), f.x), mix(sHash(i + vec2(0, 1)), sHash(i + vec2(1, 1)), f.x), f.y); }
      ${sh.fragmentShader}`.replace('#include <color_fragment>', `#include <color_fragment>
      // rain stains follow the fall of the rock, broken up by the noise; paler where a sheet has come off; lichen; weeds on the ledges
      float up = normalize(vStoneN).y;
      vec2 side = vec2(vStone.x * 0.7 + vStone.z * 0.72, vStone.y);
      float warp = sNoise(vStone.xz * 0.06 + vStone.y * 0.05) * 3.0;
      float fine = sNoise(side * 0.9) * 0.5 + sNoise(side * 2.7) * 0.3 + sNoise(side * 7.0) * 0.2;
      float run = sNoise(vec2(side.x * 0.16 + warp * 0.5, side.y * 0.02)) * 0.6 + sNoise(vec2(side.x * 0.6 + warp, side.y * 0.045)) * 0.4;
      float stain = smoothstep(0.5, 0.78, run + (fine - 0.5) * 0.35) * (1.0 - smoothstep(0.75, 0.95, up)) ;
      float bare = smoothstep(0.55, 0.8, sNoise(vec2(side.x * 0.02, side.y * 0.035) + warp * 0.2));
      vec3 stone = diffuseColor.rgb * mix(0.78, 1.16, fine);
      stone = mix(stone, stone * vec3(1.22, 1.02, 0.88), bare * 0.7);
      stone = mix(stone, vec3(dot(stone, vec3(0.33))) * vec3(0.62, 0.6, 0.6), stain * 0.62);
      float crack = abs(sNoise(vec2(side.x * 0.035 + warp * 0.35, side.y * 0.06)) - 0.5);
      stone *= 1.0 - 0.5 * smoothstep(0.006, 0.0, crack) * smoothstep(0.35, 0.6, fine);
      float ledge = smoothstep(0.52, 0.68, sNoise(vStone.xz * 0.05 + 11.0) + (fine - 0.5) * 0.5) * smoothstep(0.55, 0.8, up);
      stone = mix(stone, vec3(0.11, 0.13, 0.045) * (0.6 + fine), ledge * 0.9);
      diffuseColor.rgb = stone;`);
  };
  material.customProgramCacheKey = () => `${key}|stone${scale}`;
  return material;
}

/** Three blades and the nose cone, turning about z. */
export function bladeGeometry(ModelBuilder) {
  const b = new ModelBuilder();
  for (let k = 0; k < 3; k++) {
    const g = new THREE.BoxGeometry(2.4, 37, 0.35, 1, 6, 1);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) { const t = (pos.getY(i) + 18.5) / 37; pos.setX(i, pos.getX(i) * (1 - 0.82 * t) + 0.3); pos.setZ(i, pos.getZ(i) * (1 - 0.7 * t)); }
    g.computeVertexNormals();
    g.translate(0, 19.5, 0).rotateZ((k * Math.PI * 2) / 3);
    b.add(g, { color: '#f3f4f4' });
  }
  b.add(new THREE.ConeGeometry(1.5, 3, 14), { color: '#dfe2e2', rotation: [-Math.PI / 2, 0, 0], position: [0, 0, -1.2] });
  return b.build().body;
}
