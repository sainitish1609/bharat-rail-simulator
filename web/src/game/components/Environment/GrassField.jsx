// Realistic look (Medium and above): grass around the camera, as open-world games do it. A fixed pool of grass
// clumps covers the ground near the player; cells that fall behind are refilled ahead, a few per frame, so a route of any
// length costs the same memory. 1 draw call. Blades are painted on a canvas (original artwork) and sway in the shader.
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { game, route, useQuality } from '../../state/gameStore.js';
import { STATIONS, BRIDGES } from '../../config/gameConfig.js';
import { lines, extraLines, crossoverLines } from '../../world/trackLayout.js';
import { inStationYard, overTunnelOrBridge } from '../../world/placement.js';
import { onRoad } from '../../world/roadLayout.js';
import { terrain } from '../../world/terrain.js';
import { folded, onTrack } from '../../world/trackClear.js';
import { seededRandom } from '../../world/geometry.js';
import { kitWind } from '../../world/sceneryAtlas.js';
import { litMaterial } from '../../world/litMaterial.js';
import { trackAge } from '../../world/trackAge.js';
import { CROP, FARM_FROM, farmingOf, fieldAt } from '../../world/farmland.js';
import { grassCover, grassCells, cellOf } from '../../world/grassCover.js';

/**
 * Two rings (owner, 2026-12-31: the land beyond the first one looked empty). near: single tufts round the camera; far: broad, sparse
 * tufts out to `along` × `across` m, which grow in where the near ones sink. per: tufts per cell on High and Medium; max: cells a frame.
 */
const RINGS = {
  near: { cell: 10, along: 90, across: 80, per: [230, 90], max: 5, fade: [58, 82], size: 1, high: 90, lat: 400 },
  far: { cell: 40, along: 340, across: 270, per: [400, 170], max: 1, grow: [50, 78], fade: [265, 335], size: 2.7, high: 260, lat: 700 },
};

/** Two tufts side by side: thin curved blades, darker at the root, a few dry ones and seed heads. */
function grassTexture() {
  const W = 512, H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const r = seededRandom(4411);
  // the colour under the blades' soft edges, so smaller copies of the picture don't get dark rims
  g.fillStyle = 'rgba(150,158,92,0.004)';
  g.fillRect(0, 0, W, H);
  g.lineCap = 'round';
  for (let k = 0; k < 330; k++) {
    const x = 14 + r() * (W - 28);
    const edge = Math.min(1, Math.min(x, W - x) / 90);
    const h = H * (0.28 + 0.66 * r() * (0.45 + 0.55 * edge));
    const lean = (r() - 0.5) * 90;
    const dry = r() < 0.2;
    const v = 0.72 + r() * 0.4;
    const top = dry ? [190 * v, 172 * v, 118 * v] : [122 * v, 150 * v, 76 * v];
    const grad = g.createLinearGradient(0, H, 0, H - h);
    grad.addColorStop(0, `rgb(${top.map((t) => Math.round(t * 0.62)).join()})`);
    grad.addColorStop(0.5, `rgb(${top.map((t) => Math.round(t * 0.85)).join()})`);
    grad.addColorStop(1, `rgb(${top.map((t) => Math.round(Math.min(255, t * 1.12))).join()})`);
    g.fillStyle = grad;
    const w = 1.6 + r() * 2.6;
    const tx = Math.max(3, Math.min(W - 3, x + lean));
    g.beginPath();
    g.moveTo(x - w, H);
    g.quadraticCurveTo(x - w * 0.7 + lean * 0.25, H - h * 0.6, tx, H - h);
    g.quadraticCurveTo(x + w * 0.9 + lean * 0.25, H - h * 0.6, x + w, H);
    g.fill();
    if (dry && r() < 0.3) for (let q = 0; q < 7; q++) g.fillRect(tx - 2 + (r() - 0.5) * 5, H - h + q * 4, 3, 3);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function clumpGeometry() {
  const pos = [], uv = [], idx = [];
  // four short cards round the middle, leaning outwards, so the tuft is full from above too
  for (let k = 0; k < 4; k++) {
    const a = k * 0.785 + 0.3; // crossed in the middle: a tuft on bare earth is a tuft, not a box
    const w = 0.34 + (k % 3) * 0.06, h = 0.8 + ((k * 7) % 5) * 0.06;
    const cx = Math.cos(a) * w, cz = Math.sin(a) * w;
    const nx = -Math.sin(a), nz = Math.cos(a);
    const out = k % 2 ? 1 : -1, ox = nx * 0.03, oz = nz * 0.03, tx = nx * 0.2 * out, tz = nz * 0.2 * out;
    const b = pos.length / 3;
    pos.push(-cx + ox, -0.03, -cz + oz, cx + ox, -0.03, cz + oz, cx + tx, h, cz + tz, -cx + tx, h, -cz + tz);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); // lit like the ground it grows on
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function grassMaterial(map, { grow, fade }) {
  const m = litMaterial({ map, alphaTest: 0.28, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.95 }, true);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = kitWind;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWind;\nvarying float vRoot;\nvarying float vDry;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
{
  vec3 at = instanceMatrix[3].xyz;
  float d = distance((modelMatrix * vec4(at, 1.0)).xyz, cameraPosition);
  transformed.y *= (1.0 - smoothstep(${fade.map((v) => v.toFixed(1)).join()}, d))${grow ? ` * smoothstep(${grow.map((v) => v.toFixed(1)).join()}, d)` : ''}; // grows out of the ground at the ring's edge: no popping
  vRoot = uv.y;
  vDry = smoothstep(-0.5, 1.3, sin(at.x * 0.21 + sin(at.z * 0.13) * 2.0) + sin(at.z * 0.17 + at.x * 0.05) * 0.8);
  float gust = sin(uWind * 1.1 + at.x * 0.12 + at.z * 0.09) * 0.6 + sin(uWind * 2.9 + at.x * 0.7 + at.z) * 0.25;
  transformed.xz += vec2(0.1, 0.06) * gust * uv.y * uv.y;
}`,
    );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vRoot;\nvarying float vDry;')
      // smaller copies of the picture lose thin blades: lift their opacity with the distance
      .replace('#include <alphatest_fragment>', `{ vec2 px = fwidth(vMapUv) * vec2(512.0, 256.0); diffuseColor.a *= 1.0 + max(0.0, log2(max(px.x, px.y))) * 0.18; }\n#include <alphatest_fragment>`)
      // dusty Indian grass: less yellow, patches of green and straw over a few metres
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 0.95) * mix(vec3(0.9, 1.08, 0.58), vec3(1.12, 0.96, 0.62), vDry) * mix(0.62, 1.12, smoothstep(0.0, 0.9, vRoot));')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
  };
  m.customProgramCacheKey = () => `brs-grass-3-${fade}`;
  return m;
}

/** Blades of each crop of farmland.js: colour × picture, height in m; ploughed earth has none. */
const AGE = {};
const BLADES = { [CROP.PADDY]: [[0.46, 0.62, 0.3], 0.55], [CROP.YOUNG]: [[0.54, 0.68, 0.38], 0.3], [CROP.STRAW]: [[0.94, 0.74, 0.52], 0.45], [CROP.COTTON]: [[0.5, 0.66, 0.34], 0.7] };

/** Crops on the fields (colour × blade picture, height in m): wheat, mustard in flower, ripe wheat; paddy where it is wet. */
const CROPS = { dry: [[[0.42, 0.62, 0.3], 0.55], [[1.5, 1.28, 0.16], 0.95], [[1.15, 0.85, 0.42], 0.75], [[1.5, 1.28, 0.16], 0.95]], wet: [[[0.5, 0.82, 0.24], 0.5], [[0.62, 0.86, 0.26], 0.6], [[1.05, 0.9, 0.36], 0.7]] };

const cropsOf = (biome) => CROPS[['bengal', 'konkan', 'ghats'].includes(biome) ? 'wet' : 'dry'];
const cropFor = (f, biome) => cropsOf(biome)[Math.floor(f.r * 997) % cropsOf(biome).length];
/** Colour of the ground under a field's crop (also what the field shows beyond the blades). */
export function cropGround(f, biome) {
  const c = cropFor(f, biome)[0];
  return `#${new THREE.Color(0.24 * c[0], 0.27 * c[1], 0.1 * c[2]).getHexString()}`;
}

export default function GrassField(props) {
  return (
    <>
      <Ring {...props} ring={RINGS.near} />
      <Ring {...props} ring={RINGS.far} />
    </>
  );
}

function Ring({ sites, occ, biome = 'plains', farm = 'plains', ring }) {
  const quality = useQuality();
  const perCell = ring.per[(quality.fx?.ao ?? 0) > 0 ? 0 : 1];
  const { cell: CELL } = ring;
  const wide = ring.size > 1;
  const field = useMemo(() => {
    const cells = grassCells(0, 0, ring).length + 44; // one row more than can be wanted at once
    const geometry = clumpGeometry();
    const map = grassTexture();
    const material = grassMaterial(map, ring);
    const mesh = new THREE.InstancedMesh(geometry, material, cells * perCell);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceMatrix.array.fill(0);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cells * perCell * 3), 3);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false; // it is always all round the camera
    const green = { bengal: [0.3, 0.46, 0.34], konkan: [0.28, 0.46, 0.34], ghats: [0.26, 0.42, 0.32] }[biome] ?? [0.5, 0.6, 0.42];
    const dry = [0.86, 0.7, 0.72];
    const dryness = ['bengal', 'konkan', 'ghats'].includes(biome) ? 0.2 : 0.55;
    const farming = farmingOf(farm);
    const F = {};
    const all = [...lines, ...extraLines, ...crossoverLines];
    const p = {};
    const M = mesh.instanceMatrix.array;
    const C = mesh.instanceColor.array;
    const fill = (slot, key) => {
      const [i, j] = cellOf(key);
      const r = seededRandom(((i * 73856093) ^ (j * 19349663)) >>> 0);
      const s0 = i * CELL, lat0 = j * CELL;
      const herds = (sites ?? []).filter((h) => Math.abs(h.s - s0) < 34 + CELL);
      const beds = all.filter((l) => s0 + CELL > l.from - 4 && s0 < l.to + 4);
      const level = Math.abs(terrain.groundY(s0 + CELL, lat0) - terrain.groundY(s0, lat0)) + Math.abs(terrain.groundY(s0, lat0 + CELL) - terrain.groundY(s0, lat0)) < CELL * 0.2;
      const closed = s0 < 0 || s0 > route.length || overTunnelOrBridge(s0) || BRIDGES.some((b) => s0 > b.from - 20 && s0 < b.to + 10);
      const station = STATIONS.some((st) => s0 + CELL > st.platformStart - 30 && s0 < st.platformEnd + 30);
      for (let n = 0; n < perCell; n++) {
        const o = (slot * perCell + n) * 16;
        M.fill(0, o, o + 16); // nothing here unless every test below passes
        const s = s0 + r() * CELL, lat = lat0 + r() * CELL;
        const a = r() * 6.283, q = r(), h = r(), tone = r();
        if (closed || (station && inStationYard(s, lat))) continue;
        let bed = 99;
        if (folded(s, lat)) continue;
        for (const l of beds) bed = Math.min(bed, Math.abs(lat - l.offsetAt(s)));
        // weeds come up in the edge of the stones and in the six-foot where nobody has worked for years
        const wild = bed < 5 && bed > 1.75 ? trackAge(s, lat > -2.6 ? 1 : 2, AGE).weeds : 0;
        const rooted = wild > 0 && tone < wild * (bed < 3 ? 0.3 : 0.6);
        if (wide && bed < 7) continue;
        if (!rooted && (bed < 3.5 || (bed < 5 && q > (bed - 3.2) * 0.5))) continue; // ballast, then the walked cess
        if (occ && occ.at(s, lat) >= 2) continue;
        if (onRoad(s, lat, 0.3, 0.6) || terrain.underwater(s, lat)) continue;
        route.sample(s, p);
        const x = p.x + p.lx * lat, z = p.z + p.lz * lat;
        if (Math.abs(lat) > 30 && onTrack(x, z, 4)) continue; // another part of the line, round the curve
        const grazed = herds.length > 0 && Math.abs(lat) < 46 && herds.some((h) => (h.crosses || Math.sign(lat) === h.side) && Math.hypot(h.s - s, (Math.abs(lat) - 18) * 0.7) < 24 + 5 * Math.sin(a)); // eaten short where the animals live
        const cover = grassCover(x, z);
        // on the fields: paddy, straw and cotton as the ground below is painted (farmland.js); bare plough; weeds on the banks
        let plot = null;
        if (!grazed && level && Math.abs(lat) > FARM_FROM && !inStationYard(s, lat)) {
          fieldAt(x, z, farming, F);
          if (F.crop !== CROP.FALLOW && F.edge > 1.1) {
            plot = BLADES[F.crop];
            if (!plot) continue;
          } else if (F.edge < 0.4) continue;
        }
        if (!plot && !rooted && q > cover * 1.1) continue;
        const tall = h > 0.94 ? 1.7 : 1;
        let w = (0.72 + h * 0.5) * (tall > 1 ? 0.9 : 1);
        let H = plot ? plot[1] * (0.8 + h * 0.35) : (0.14 + 0.42 * cover * (0.3 + h * 0.85)) * tall;
        if (grazed) H = Math.min(H * 0.6, 0.2 + 0.1 * h);
        if (bed < 3.3) { w *= 0.5; H *= 0.55; }
        if (wide) { w *= ring.size; H *= 1.1; }
        const c = Math.cos(a) * w, sn = Math.sin(a) * w;
        M[o] = c;
        M[o + 2] = -sn;
        M[o + 5] = H;
        M[o + 8] = sn;
        M[o + 10] = c;
        M[o + 12] = x;
        M[o + 13] = terrain.groundY(s, lat) + (bed < 3 ? (3 - bed) * 0.2 : 0);
        M[o + 14] = z;
        M[o + 15] = 1;
        const d = dryness * Math.min(1, Math.max(0, tone * 0.9 + (0.6 - cover) * 0.9));
        const v = plot ? 0.85 + tone * 0.2 : 0.62 + tone * 0.5;
        const k = (slot * perCell + n) * 3;
        for (let e = 0; e < 3; e++) C[k + e] = (plot ? plot[0][e] : green[e] + (dry[e] - green[e]) * d) * v;
      }
      mesh.instanceMatrix.addUpdateRange(slot * perCell * 16, perCell * 16);
      mesh.instanceColor.addUpdateRange(slot * perCell * 3, perCell * 3);
    };
    const slots = new Map(); // cell key → its place in the pool
    const free = Array.from({ length: cells }, (_, k) => k);
    const update = (s, lat, max) => {
      const want = grassCells(s, lat, ring);
      const wanted = new Set(want);
      for (const [key, slot] of slots) {
        if (wanted.has(key)) continue;
        slots.delete(key);
        free.push(slot);
      }
      let n = 0;
      for (const key of want) {
        if (slots.has(key)) continue;
        if (n++ >= max || !free.length) break;
        const slot = free.pop();
        slots.set(key, slot);
        fill(slot, key);
      }
      if (n) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor.needsUpdate = true;
      }
    };
    update(game.train?.routeDistance ?? 0, 0, Infinity);
    return { mesh, geometry, material, map, update, hint: game.train?.routeDistance ?? 0, last: new THREE.Vector3(1e9, 0, 0) };
  }, [occ, sites, biome, perCell, farm, ring]);
  useEffect(
    () => () => {
      field.mesh.dispose();
      field.geometry.dispose();
      field.material.dispose();
      field.map.dispose();
    },
    [field],
  );
  const at = useRef({});
  useFrame(({ camera }) => {
    // camera → route coordinates: a local search along the line from the last answer
    const c = camera.position;
    const jumped = field.last.distanceToSquared(c) > 60 * 60;
    field.last.copy(c);
    const p = at.current;
    let s = field.hint;
    if (jumped) {
      let best = Infinity;
      for (let q = 0; q <= route.length; q += 50) {
        route.sample(q, p);
        const d = (p.x - c.x) ** 2 + (p.z - c.z) ** 2;
        if (d < best) {
          best = d;
          s = q;
        }
      }
    }
    for (let k = 0; k < 3; k++) {
      route.sample(s, p);
      s += (c.x - p.x) * Math.cos(p.heading) + (c.z - p.z) * Math.sin(p.heading);
    }
    s = Math.min(route.length, Math.max(0, s));
    field.hint = s;
    route.sample(s, p);
    const lat = (c.x - p.x) * p.lx + (c.z - p.z) * p.lz;
    field.mesh.visible = c.y - p.y < ring.high && Math.abs(lat) < ring.lat;
    if (field.mesh.visible) field.update(s, lat, jumped ? Infinity : ring.max);
  });
  return <primitive object={field.mesh} />;
}
