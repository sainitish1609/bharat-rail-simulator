// Realistic look: tree cover away from the line. Dense forest on the ghat slopes, groves and palms on the coast, tree lines
// along the fields on the plains, so hills and horizon are never bare. Each tree is three crossed pictures painted on a
// canvas (original artwork). On farmland they stand on the banks between the painted fields (farmland.js), with thickets on the fallow
// land and round the foot of every hill; the modelled trees of richScenery.js still stand beside the track. Chunked and culled:
// 1 draw call per 500 m cell in view.
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { ROUTE } from '../../config/gameConfig.js';
import { route } from '../../state/gameStore.js';
import { inStationYard, onBridgeOrPortal } from '../../world/placement.js';
import { onRoad } from '../../world/roadLayout.js';
import { terrain } from '../../world/terrain.js';
import { folded, onTrack } from '../../world/trackClear.js';
import { seededRandom } from '../../world/geometry.js';
import { grassCover } from '../../world/grassCover.js';
import { CROP, FARM_FROM, farmingOf, fieldAt } from '../../world/farmland.js';
import { litMaterial } from '../../world/litMaterial.js';
import ChunkedInstances from '../../world/ChunkedInstances.jsx';

/**
 * Trees per 1000 m² tried, nearest distance to the line, and of the trees the share of coconut and palmyra palms; `wild`: how much of
 * the land away from the field banks is wooded (0..1); colours multiply the pictures.
 */
const COVER = {
  ghats: { n: 7, from: 30, coconut: 0.02, palmyra: 0, wild: 0.85, cols: ['#a9bd7c', '#98b070', '#b9c684', '#8aa264', '#aeb672'] },
  konkan: { n: 5, from: 30, coconut: 0.38, palmyra: 0, wild: 0.6, cols: ['#a9c078', '#9ab46e', '#b8ca84', '#8fa864'] },
  bengal: { n: 4.5, from: 40, coconut: 0.3, palmyra: 0.08, wild: 0.16, cols: ['#a6bd76', '#98b06c', '#b4c480'] },
  coastal: { n: 3.5, from: 36, coconut: 0.45, palmyra: 0.25, wild: 0.14, cols: ['#acbc80', '#9eb074', '#b8c088'] },
  plains: { n: 5, from: 30, coconut: 0.01, palmyra: 0.03, wild: 0.22, cols: ['#a8b47a', '#9aaa70', '#b6bb84', '#8e9e64', '#b9b27a'] },
};
const PALMYRA = { plateau: 0.13, delta: 0.2, odisha: 0.14, coastal: 0.22, bengal: 0.07 }; // the tree of the Telangana and Andhra fields
const COCONUT = { plateau: 0.01, scrub: 0, forest: 0, ravines: 0, blacksoil: 0, delta: 0.25, odisha: 0.25 };
const WILD = { forest: 0.55, scrub: 0.3, ravines: 0.4, blacksoil: 0.1, delta: 0.08 };
const MAX = 260000;
const PICS = 5; // spreading tree, coconut, palmyra, bush, tall tree

/** Five plants in one picture, painted leaf by leaf: light from the upper left, deep shade inside, sky showing through. */
function treeTexture() {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S * PICS;
  c.height = S;
  const g = c.getContext('2d');
  const r = seededRandom(771);
  g.fillStyle = 'rgba(92,108,58,0.004)';
  g.fillRect(0, 0, S * PICS, S);
  g.lineCap = 'round';
  const limb = (x0, y0, x1, y1, w, col = '#54483b') => {
    g.strokeStyle = col;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x0, y0);
    g.quadraticCurveTo(x0 + (x1 - x0) * 0.2, y0 + (y1 - y0) * 0.6, x1, y1);
    g.stroke();
  };
  /** A mass of leaves: lobes of uneven size, each shaded as a ball, drawn from the back to the front. */
  const foliage = (lobes, leaf, per) => {
    lobes.sort((a, b) => b[1] - a[1]);
    const top = Math.min(...lobes.map((l) => l[1] - l[2])), low = Math.max(...lobes.map((l) => l[1] + l[2]));
    lobes.forEach(([x, y, R], i) => {
      const n = Math.round((per * R * R) / 1000);
      const front = i / lobes.length;
      for (let k = 0; k < n; k++) {
        const a = r() * 6.283, d = Math.pow(r(), 0.42) * R * (0.86 + 0.3 * r());
        const dx = Math.cos(a) * d, dy = Math.sin(a) * d * 0.78;
        const sun = Math.max(0, (-dy * 0.8 - dx * 0.45) / R); // towards the light
        const high = 1 - (y + dy - top) / (low - top + 1);
        const l = (0.44 + 0.24 * high + 0.5 * sun + 0.14 * front) * (0.72 + r() * 0.56);
        const warm = r() < 0.12 ? 0.5 + r() * 0.5 : r() * 0.2; // old leaves turn yellow
        g.fillStyle = `rgb(${Math.round((176 + 60 * warm) * l)},${Math.round(198 * l)},${Math.round((112 - 90 * warm) * l)})`;
        g.beginPath();
        g.ellipse(x + dx, y + dy, leaf * (0.7 + r() * 0.9), leaf * (0.35 + r() * 0.4), r() * 3.14, 0, 6.283);
        g.fill();
      }
    });
  };
  // 0: a broad, open crown (neem, rain tree): boughs spread low, leaves in layers with gaps
  limb(256, S, 246, 320, 22);
  const boughs = [];
  for (let k = 0; k < 11; k++) {
    const t = k / 10;
    const x = 62 + t * 388 + (r() - 0.5) * 30, y = 250 - Math.sin(t * 3.14) * 165 + (r() - 0.5) * 40;
    limb(248, 372 - r() * 60, x, y, 5 + r() * 6);
    for (let q = 0; q < 7; q++) boughs.push([x + (r() - 0.5) * 104, y + (r() - 0.6) * 74, 12 + r() * r() * 34]);
  }
  for (let k = 0; k < 26; k++) boughs.push([100 + r() * 310, 130 + r() * 160, 14 + r() * 26]);
  foliage(boughs, 3.4, 210);
  // 1: coconut palm
  let px = S + 256, top = 130;
  limb(px - 4, S, px, top, 10, '#8a7a64');
  for (let k = 0; k < 26; k++) {
    const a = (k / 26) * 6.283 + r() * 0.2, len = 135 + r() * 50;
    const ex = Math.cos(a) * len, ey = Math.sin(a) * len * 0.5 + 60;
    const l = 0.5 + 0.5 * (1 - (Math.sin(a) + 1) / 2) + r() * 0.15;
    g.strokeStyle = `rgb(${Math.round(142 * l)},${Math.round(168 * l)},${Math.round(88 * l)})`;
    for (let q = 0.06; q < 1; q += 0.03) {
      const bx = px + ex * q, by = top + ey * q * q - 92 * q * (1 - q);
      g.lineWidth = 2;
      for (const side of [-1, 1]) {
        g.beginPath();
        g.moveTo(bx, by);
        g.lineTo(bx + side * (12 + r() * 6) * (1 - q * 0.6) + Math.cos(a) * 12, by + 20 * (1 - q * 0.4) + r() * 8);
        g.stroke();
      }
    }
  }
  // 2: palmyra: a straight dark trunk and a round head of stiff fans, the dead ones hanging under it
  px = S * 2 + 256;
  top = 108;
  limb(px, S, px + 3, top, 17, '#57504a');
  for (let y = S; y > top + 60; y -= 7) { g.fillStyle = `rgba(30,26,22,${0.2 + r() * 0.2})`; g.fillRect(px - 8, y, 17, 1.6); }
  for (let k = 0; k < 30; k++) {
    const dead = k < 7;
    const a = dead ? 0.5 + r() * 2.1 : r() * 6.283;
    const d = dead ? 48 + r() * 30 : 8 + Math.sqrt(r()) * 74;
    const cx = px + Math.cos(a) * d, cy = top + Math.sin(a) * d * 0.9;
    const R = 30 + r() * 20;
    const l = (dead ? 0.5 : 0.52 + 0.4 * Math.max(0, -Math.sin(a)) + 0.12 * Math.max(0, -Math.cos(a))) * (0.85 + r() * 0.3);
    g.strokeStyle = dead ? `rgb(${Math.round(190 * l)},${Math.round(160 * l)},${Math.round(112 * l)})` : `rgb(${Math.round(146 * l)},${Math.round(172 * l)},${Math.round(104 * l)})`;
    for (let q = -1.25; q <= 1.25; q += 0.2) {
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(cx - Math.cos(a) * R * 0.4, cy - Math.sin(a) * R * 0.4);
      g.lineTo(cx + Math.cos(a + q) * R, cy + Math.sin(a + q) * R);
      g.stroke();
    }
  }
  // 3: a bush (lantana, prosopis): many thin stems, leaves down to the ground
  px = S * 3;
  for (let k = 0; k < 26; k++) limb(px + 200 + r() * 110, S, px + 40 + r() * 430, 190 + r() * 200, 2 + r() * 3, '#6b5b48');
  const bush = [];
  for (let k = 0; k < 64; k++) {
    const x = 50 + r() * 412, edge = Math.sin(((x - 50) / 412) * 3.14);
    bush.push([px + x, 480 - r() * (90 + 280 * edge), 20 + r() * 34]);
  }
  foliage(bush, 4.6, 150);
  // 4: a taller tree (teak, eucalyptus, young peepal): clumps up a clear stem
  px = S * 4 + 256;
  limb(px, S, px + 8, 90, 15, '#7c6f5d');
  const tiers = [];
  for (let k = 0; k < 40; k++) {
    const t = r(), w = 105 * Math.sin(Math.min(3.0, 0.5 + t * 2.5));
    const x = px + (r() - 0.5) * 2 * w, y = 46 + t * 290;
    if (k < 14) limb(px + 4, y + 40, x, y, 3.5, '#7c6f5d');
    tiers.push([x, y, 12 + r() * 20]);
    tiers.push([x + (r() - 0.5) * 60, y + (r() - 0.5) * 50, 9 + r() * 15]);
  }
  foliage(tiers, 3.6, 200);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** `n` crossed cards showing picture `k`; 1 wide and 1 tall, standing on y = 0. */
function cards(k, n = 3) {
  const pos = [], nor = [], uv = [], idx = [];
  for (let q = 0; q < n; q++) {
    const a = (q / n) * Math.PI;
    const x = Math.cos(a) * 0.5, z = Math.sin(a) * 0.5, b = q * 4;
    pos.push(-x, -0.02, -z, x, -0.02, z, x, 0.98, z, -x, 0.98, -z);
    nor.push(-x, 0.5, -z, x, 0.5, z, x * 0.8, 1, z * 0.8, -x * 0.8, 1, -z * 0.8); // rounded, as a crown is lit
    const u0 = k / PICS + 0.0008, u1 = (k + 1) / PICS - 0.0008;
    uv.push(u0, 0, u1, 0, u1, 1, u0, 1);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Footprints (half sizes along and across the line, m) of the hills the trees gather round (models/realLandmarks.js). */
const HILLS = { rockfort: [196, 124], tors: [235, 105], hilltemple: [132, 92] };

function plant(biome, farm, occ, density, sites) {
  const cfg = COVER[biome] ?? COVER.plains;
  const wild = WILD[farm] ?? cfg.wild;
  const palmyra = PALMYRA[farm] ?? cfg.palmyra;
  const coconut = COCONUT[farm] ?? cfg.coconut;
  const farming = farmingOf(farm);
  const r = seededRandom(4207);
  const L = route.length;
  const out = [[], [], [], [], []];
  const reach = 950;
  const p = {}, F = {};
  const hills = ROUTE.landmarks.filter((l) => HILLS[l.type]).map((l) => ({ s: l.s, lat: l.lat, a: HILLS[l.type][0] * (l.scale ?? 1), b: HILLS[l.type][1] * (l.scale ?? 1) }));
  const inHill = (s, lat) => hills.some((h) => ((s - h.s) / h.a) ** 2 + ((lat - h.lat) / h.b) ** 2 < 0.92);
  const herd = (s, lat) => Math.abs(lat) < 42 && (sites ?? []).some((h) => Math.abs(h.s - s) < 21 && (h.crosses || Math.sign(lat) === h.side)); // where animals stand and walk
  const blocked = (s, lat) => herd(s, lat) || inStationYard(s, lat) || onBridgeOrPortal(s, lat) || onRoad(s, lat, 3, 2) || folded(s, lat) || terrain.underwater(s, lat) || inHill(s, lat) || (occ && occ.at(s, lat) >= 2);
  const at = (s, lat) => {
    route.sample(Math.min(L, Math.max(0, s)), p);
    const over = s < 0 ? s : s > L ? s - L : 0;
    return [p.x + p.lx * lat + Math.cos(p.heading) * over, p.z + p.lz * lat + Math.sin(p.heading) * over];
  };
  // how full each side is, per 120 m: the thinner side is filled up at the end
  const BIN = 120;
  const full = new Map();
  const near = (s, lat, v) => {
    if (Math.abs(lat) > 140) return;
    const k = `${Math.floor(s / BIN)},${Math.sign(lat)}`;
    full.set(k, (full.get(k) ?? 0) + v);
  };
  const put = (kind, s, lat, x, z, size, tint) => {
    const h = kind === 3 ? 0.9 + size * size * 2.4 : kind === 1 ? 9 + size * 6 : kind === 2 ? 10 + size * 6 : kind === 4 ? 8 + size * 7 : 5.5 + size * size * 8;
    const w = kind === 3 ? h * (1.3 + tint * 0.9) : kind === 2 ? h * 0.92 : kind === 1 ? h * 0.85 : kind === 4 ? h * 0.8 : h * (1.15 + tint * 0.4);
    if (onTrack(x, z, 3.4 + w * 0.45)) return false; // never on or over a track, wherever the curve brings it
    near(s, lat, kind === 3 ? 0.4 : 1);
    out[kind].push({ x, y: terrain.groundY(s, lat) - 0.08, z, sx: w, sy: h, sz: w, yaw: r() * 3.14, color: kind === 1 || kind === 2 ? '#c3cb9c' : cfg.cols[Math.floor(tint * cfg.cols.length)] });
    return true;
  };
  const kindOf = (k, size) => (k < coconut ? 1 : k < coconut + palmyra ? 2 : size > 0.62 && k > 0.72 ? 4 : 0);
  const n = Math.min(MAX, Math.round((cfg.n * density * (L + 800) * 2 * (reach - cfg.from)) / 1000));
  for (let k = 0; k < n; k++) {
    const s = -400 + r() * (L + 800);
    const u = r();
    const lat = (r() < 0.5 ? 1 : -1) * (cfg.from + (reach - cfg.from) * (0.4 * u + 0.6 * u * u)); // denser near the line
    const size = r(), tint = r(), kind = r(), luck = r();
    const [x, z] = at(s, lat);
    const grove = grassCover(x * 0.35 + 90, z * 0.35);
    fieldAt(x, z, farming, F);
    const bank = F.edge < 2.4;
    const fallow = F.crop === CROP.FALLOW;
    // trees stand on the banks, thick on the fallow land, and singly in a field now and then
    const keep = bank ? 0.25 + 0.75 * grove : fallow ? wild * (grove > 0.7 ? 1.5 : 0.45) : wild > 0.5 ? wild * 0.6 : 0.012;
    if (luck > keep || blocked(s, lat)) continue;
    put(kindOf(kind, size), s, lat, x, z, size, tint);
  }
  // bushes: a ragged belt along the railway land, the banks, and the fallow land
  const m = Math.round(((L + 400) * 2 * density * 300 * 9) / 1000);
  for (let k = 0; k < m; k++) {
    const s = -200 + r() * (L + 400);
    const belt = r() < 0.34;
    const u = r();
    const lat = (r() < 0.5 ? 1 : -1) * (belt ? 12.5 + r() * 9 : 20 + 300 * u * u);
    const size = r(), tint = r(), luck = r();
    const [x, z] = at(s, lat);
    const grove = grassCover(x * 0.8 + 31, z * 0.8);
    fieldAt(x, z, farming, F);
    const keep = belt ? (Math.abs(lat) > FARM_FROM - 4 ? 0.75 : 0.4) * smooth(grove) : F.edge < 1.6 ? 0.7 : F.crop === CROP.FALLOW ? 0.5 * smooth(grove) + wild * 0.3 : 0;
    if (luck > keep || blocked(s, lat)) continue;
    put(3, s, lat, x, z, belt ? size * 0.75 : size, tint);
  }
  // the green foot of every hill
  for (const h of hills) for (let k = 0; k < 900 * density; k++) {
    const a = r() * 6.283, d = 0.97 + r() * r() * 0.55, size = r(), tint = r(), kind = r();
    const s = h.s + Math.cos(a) * h.a * d, lat = h.lat + Math.sin(a) * h.b * d;
    if (Math.abs(lat) < 40 || s < 0 || s > L || blocked(s, lat)) continue;
    const [x, z] = at(s, lat);
    put(kind < 0.6 ? 3 : kindOf((kind - 0.6) * 2.5, size), s, lat, x, z, size, tint);
  }
  for (let b = 0; b < L / BIN; b++) {
    const sides = [1, -1].map((side) => {
      let v = full.get(`${b},${side}`) ?? 0;
      if (occ) for (let i = 0; i < 6; i++) for (let lat = 16; lat < 140; lat += 12) if (occ.at((b + (i + 0.5) / 6) * BIN, side * lat) >= 2) v += 0.35;
      return v;
    });
    const want = Math.max(0.9 * Math.max(...sides), (8 + 10 * wild) * density);
    [1, -1].forEach((side, q) => {
      for (let k = 0, v = sides[q]; v < want && k < 110; k++) {
        const s = (b + r()) * BIN, u = r(), lat = side * (17 + 115 * u), size = r(), tint = r(), kind = r();
        const [x, z] = at(s, lat);
        fieldAt(x, z, farming, F);
        // on the banks first; after many tries a lone tree in the field will do
        if ((F.crop !== CROP.FALLOW && F.edge > 3 && k < 60) || blocked(s, lat)) continue;
        const bush = Math.abs(lat) < 27 || kind < 0.3;
        if (put(bush ? 3 : kindOf((kind - 0.3) / 0.7, size), s, lat, x, z, size, tint)) v += bush ? 0.4 : 1;
      }
    });
  }
  return out;
}
const smooth = (g) => Math.min(1, Math.max(0, (g - 0.35) * 2));

export default function Forest({ sites, occ, biome, farm = biome, maxDistance, density = 1 }) {
  const data = useMemo(() => plant(biome, farm, occ, density, sites), [biome, farm, occ, density, sites]);
  const res = useMemo(() => {
    const map = treeTexture();
    const material = litMaterial({ map, alphaTest: 0.3, alphaToCoverage: true, side: THREE.DoubleSide }, true);
    material.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <alphatest_fragment>', `{ vec2 px = fwidth(vMapUv) * vec2(${(512 * PICS).toFixed(1)}, 512.0); diffuseColor.a *= 1.0 + max(0.0, log2(max(px.x, px.y))) * 0.13; }\n#include <alphatest_fragment>`)
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
    };
    material.customProgramCacheKey = () => 'brs-forest-3';
    return { map, material, shapes: [cards(0), cards(1), cards(2), cards(3, 2), cards(4)] };
  }, []);
  useEffect(
    () => () => {
      res.map.dispose();
      res.material.dispose();
      res.shapes.forEach((g) => g.dispose());
    },
    [res],
  );
  return (
    <>
      {data.map((items, k) => items.length > 0 && <ChunkedInstances key={k} items={items} geometry={res.shapes[k]} material={res.material} cellSize={k === 3 ? 400 : 600} maxDistance={k === 3 ? Math.min(900, maxDistance) : maxDistance} />)}
    </>
  );
}
