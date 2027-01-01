// Realistic look: what the railway leaves lying beside the line, never twice the same: old rails, thrown-out sleepers, a cable pipe
// that comes and goes, bags and heaps of stone, a drain in the six-foot. After photos of Indian tracks; where things lie is the game's
// choice (own random stream). At most 5 draw calls per 300 m cell in view, none at stations, on bridges, in tunnels or on roads.
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { BRIDGES, LEVEL_CROSSINGS, TUNNELS } from '../../config/gameConfig.js';
import { seededRandom } from '../../world/geometry.js';
import { litMaterial } from '../../world/litMaterial.js';
import { layScan } from '../../world/realMaterials.js';
import { terrain } from '../../world/terrain.js';
import { crossoverLines, extraLines, lines, mainLine } from '../../world/trackLayout.js';
import ChunkedInstances from '../../world/ChunkedInstances.jsx';
import { drift } from '../../world/trackAge.js';

function shapes() {
  const rail = new THREE.ExtrudeGeometry(
    new THREE.Shape([[-0.075, 0], [0.075, 0], [0.075, 0.012], [0.012, 0.03], [0.012, 0.12], [0.034, 0.13], [0.034, 0.172], [-0.034, 0.172], [-0.034, 0.13], [-0.012, 0.12], [-0.012, 0.03], [-0.075, 0.012]].map(([x, y]) => new THREE.Vector2(x, y))),
    { depth: 1, bevelEnabled: false },
  ).translate(0, 0, -0.5).rotateY(Math.PI / 2);
  const heap = new THREE.IcosahedronGeometry(1, 3);
  const hp = heap.attributes.position;
  for (let i = 0; i < hp.count; i++) {
    const [x, y, z] = [hp.getX(i), hp.getY(i), hp.getZ(i)];
    const k = 1 + 0.16 * Math.sin(x * 7 + z * 3) * Math.cos(z * 8 + y * 5);
    hp.setXYZ(i, x * k, Math.max(-0.05, y * 0.5 * k), z * k);
  }
  heap.computeVertexNormals();
  const sack = new THREE.SphereGeometry(0.5, 12, 8);
  const kp = sack.attributes.position;
  for (let i = 0; i < kp.count; i++) kp.setXYZ(i, Math.sign(kp.getX(i)) * Math.abs(kp.getX(i) * 2) ** 0.6 * 0.5, Math.max(-0.2, kp.getY(i) * 0.55), Math.sign(kp.getZ(i)) * Math.abs(kp.getZ(i) * 2) ** 0.7 * 0.33);
  sack.computeVertexNormals();
  return { rail, sleeper: new THREE.BoxGeometry(2.6, 0.2, 0.25), pipe: new THREE.CylinderGeometry(0.06, 0.06, 1, 8, 1, true).rotateZ(Math.PI / 2), heap, sack };
}

function place() {
  const out = { rail: [], sleeper: [], pipe: [], heap: [], sack: [] };
  const r = seededRandom(7717);
  const all = [...lines, ...extraLines, ...crossoverLines];
  const L = mainLine.length;
  const p = {};
  const free = (s, half) =>
    !TUNNELS.some((t) => s > t.from - half - 5 && s < t.to + half + 5) && !BRIDGES.some((b) => s > b.from - half - 5 && s < b.to + half + 5) && !LEVEL_CROSSINGS.some((c) => Math.abs(c.s - s) < half + 16);
  const clear = (s, lat) => Math.min(...all.filter((l) => s > l.from - 15 && s < l.to + 15).map((l) => Math.abs(l.offsetAt(s) - lat)));
  const put = (kind, s, lat, extra = {}) => {
    mainLine.sample(s, p);
    out[kind].push({ x: p.x + p.lx * lat, y: terrain.groundY(s, lat) + (extra.up ?? 0), z: p.z + p.lz * lat, yaw: -p.heading + (extra.yaw ?? 0), ...extra.size, tilt: extra.tilt, color: extra.color });
  };
  const edge = (side) => (side > 0 ? 1 : -1) * (3.3 + r() * 1.5);
  const outer = (s, side) => {
    const near = all.filter((l) => s > l.from && s < l.to).map((l) => l.offsetAt(s));
    return (side > 0 ? Math.max(0, ...near) : Math.min(0, ...near)) + edge(side);
  };
  const yard = (s) => lines.some((l) => !['main', 'down'].includes(l.id) && !l.extra && s > l.from - 20 && s < l.to + 20);
  for (let s = 60; s < L - 60; s += 14 + r() * 46) {
    const side = r() < 0.5 ? 1 : -1;
    const k = r(), lat = outer(s, side);
    if (!free(s, 9) || yard(s) || clear(s, lat) < 3.1) continue;
    if (k < 0.3) {
      const len = r() < 0.5 ? 13 : 2 + r() * 7;
      for (let i = 0, n = r() < 0.3 ? 2 + Math.floor(r() * 3) : 1; i < n; i++) put('rail', s + r(), lat + i * 0.19 * side, { yaw: (r() - 0.5) * 0.05, size: { sx: len }, tilt: Math.atan2(terrain.groundY(s + len / 2, lat) - terrain.groundY(s - len / 2, lat), len), up: 0.01, color: r() < 0.5 ? '#8a5a3c' : '#6b4a38' });
    } else if (k < 0.6) {
      for (let i = 0, n = 1 + Math.floor(r() * r() * 5); i < n; i++) put('sleeper', s + i * (0.35 + r() * 0.5), lat + (r() - 0.5) * 0.5, { up: 0.04 + r() * 0.06, yaw: r() < 0.6 ? r() * 0.5 : 1.2 + r() * 0.5, color: r() < 0.25 ? '#5d4a3a' : '#9a948a' });
    } else if (k < 0.8) put('heap', s, lat + 0.5 * side, { up: -0.02, yaw: r() * 6, size: { sx: 0.8 + r() * 1.5, sy: 0.5 + r() * 0.6, sz: 0.6 + r() * 0.6 }, color: r() < 0.5 ? '#a9a49a' : '#8b8175' });
    else for (let i = 0, n = 1 + Math.floor(r() * 4); i < n; i++) put('sack', s + i * 0.52 + r() * 0.1, lat + (r() - 0.5) * 0.25, { up: 0.07, yaw: 1.57 + (r() - 0.5) * 0.7, size: { sx: 0.62, sy: 0.7, sz: 0.95 }, color: r() < 0.6 ? '#8f8a78' : '#77725f' });
  }
  // a cable pipe on the ground that runs for a while, dips out of sight and starts again
  for (let s = 40; s < L - 40; s += 6) {
    if (drift(s, 240, 71) < 0.52 || r() < 0.06 || !free(s, 4) || yard(s)) continue;
    const near = all.filter((l) => s > l.from - 10 && s < l.to + 10).map((l) => l.offsetAt(s));
    const lat = Math.max(0, ...near) + 3.9 + drift(s, 30, 72) * 0.5;
    if (clear(s, lat) < 3.2) continue;
    put('pipe', s, lat, { up: 0.03 + drift(s, 13, 73) * 0.05, yaw: (drift(s + 3, 30, 72) - drift(s - 3, 30, 72)) * 0.08, size: { sx: 6.05 }, color: drift(s, 90, 74) < 0.5 ? '#77716a' : '#3c3a38' });
  }
  return out;
}

export default function TrackSide({ maxDistance = 320 }) {
  const items = useMemo(place, []);
  const res = useMemo(() => {
    const plain = layScan(litMaterial({ color: '#ffffff', roughness: 0.95 }, true), 'concrete', { scale: 0.7, amount: 0.8, grime: 0.8, cheap: true });
    const rust = layScan(litMaterial({ color: '#ffffff', roughness: 0.9 }, true), 'rust', { scale: 1.4, amount: 0.5, grime: 0.6, cheap: true });
    const stone = layScan(litMaterial({ color: '#ffffff', roughness: 1 }, true), 'ballast', { scale: 0.55, amount: 1, grime: 0.4, tint: [0.62, 0.56, 0.5], cheap: true });
    return { geo: shapes(), mat: { rail: rust, sleeper: plain, pipe: plain, heap: stone, sack: plain }, all: [plain, rust, stone] };
  }, []);
  useEffect(() => () => { Object.values(res.geo).forEach((g) => g.dispose()); res.all.forEach((m) => m.dispose()); }, [res]);
  return Object.keys(items).map((k) => items[k].length > 0 && <ChunkedInstances key={k} items={items[k]} geometry={res.geo[k]} material={res.mat[k]} cellSize={300} maxDistance={maxDistance} receiveShadow castShadow={k !== 'pipe'} />);
}
