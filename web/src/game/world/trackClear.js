// Where the tracks really lie in the world, so nothing ever stands on them. Scenery is placed by its distance across the line
// (s, lat); inside a curve a spot hundreds of metres "away" can lie on another part of the same line, and only the world
// position shows it (owner, 2026-12-31: "trees are on tracks sometimes"). No Three.js / React (+test).
import { onRouteChange } from '../routes/activeRoute.js';
import { TUNNELS } from '../config/gameConfig.js';
import { lines, extraLines, crossoverLines } from './trackLayout.js';
import { terrain } from './terrain.js';

const CELL = 8;
const STEP = 3;
const key = (i, j) => (i + 32768) * 65536 + (j + 32768);

/** Grid of track points [x, z]: nearest(x, z, r) = true if one lies within r metres. */
export function createTrackGrid(points) {
  const cells = new Map();
  for (const p of points) {
    const k = key(Math.floor(p[0] / CELL), Math.floor(p[1] / CELL));
    const list = cells.get(k);
    if (list) list.push(p[0], p[1]);
    else cells.set(k, [p[0], p[1]]);
  }
  return (x, z, r) => {
    const i0 = Math.floor((x - r) / CELL), i1 = Math.floor((x + r) / CELL), j0 = Math.floor((z - r) / CELL), j1 = Math.floor((z + r) / CELL);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const list = cells.get(key(i, j));
      if (list) for (let n = 0; n < list.length; n += 2) if ((list[n] - x) ** 2 + (list[n + 1] - z) ** 2 < r * r) return true;
    }
    return false;
  };
}

let near = null;
onRouteChange(() => (near = null));

function build() {
  const pts = [];
  const p = {};
  for (const l of [...lines, ...extraLines, ...crossoverLines]) for (let s = Math.max(0, l.from); s <= Math.min(l.length, l.to); s += STEP) {
    if (TUNNELS.some((t) => s > t.from + 12 && s < t.to - 12)) continue; // under the hill
    l.sample(s, p);
    pts.push([p.x, p.z]);
  }
  return createTrackGrid(pts);
}

/** True if the middle of some track lies within r metres of world position (x, z). */
export const onTrack = (x, z, r = 4) => (near ??= build())(x, z, r);
/** True if (s, lat) is past the point where the inside of a curve folds over itself: nothing belongs there. */
export const folded = (s, lat) => Math.abs(lat) > terrain.corridorLimit(s, lat >= 0 ? 1 : -1) - 5;
