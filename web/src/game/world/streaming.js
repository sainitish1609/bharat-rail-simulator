// World streaming: keep in memory only what is near the player (pure: no Three.js / React; +test).
//  · CellGrid       a spatial hash: "which cells are within r of here?" looks at a few buckets, never at the whole route
//  · residency      what to load (nearest first) and what to drop, with a gap between the two distances so a cell on
//                   the edge is not loaded and dropped again and again (hysteresis)
//  · compactVertices, packArrays, unpackArrays   smaller vertices, and gzip (the browser's own, off the main thread)
//                   for cells that are far away

/** Metres beyond the drawing distance at which a cell is fetched, and at which it is dropped again. */
export const STREAM = { lead: 400, drop: 700 };

export class CellGrid {
  /** items: [{ x, z, r }] (centre and radius). `size` = bucket side in metres. */
  constructor(items, size = 400) {
    this.size = size;
    this.maxR = 0;
    this.buckets = new Map();
    for (const it of items) {
      const k = this._key(Math.floor(it.x / size), Math.floor(it.z / size));
      if (!this.buckets.has(k)) this.buckets.set(k, []);
      this.buckets.get(k).push(it);
      this.maxR = Math.max(this.maxR, it.r);
    }
  }
  _key(i, j) {
    return i * 1000003 + j;
  }
  /** Calls fn(item, gap) for every item whose edge is nearer than `range` (gap = distance to its edge, < 0 inside it). */
  near(x, z, range, fn) {
    const c = this.size;
    const reach = range + this.maxR;
    const i1 = Math.floor((x + reach) / c);
    const j1 = Math.floor((z + reach) / c);
    for (let i = Math.floor((x - reach) / c); i <= i1; i++) {
      for (let j = Math.floor((z - reach) / c); j <= j1; j++) {
        const b = this.buckets.get(this._key(i, j));
        if (!b) continue;
        for (const it of b) {
          const gap = Math.hypot(it.x - x, it.z - z) - it.r;
          if (gap < range) fn(it, gap);
        }
      }
    }
  }
}

/**
 * Compare what is loaded (a Set of items) with what is near. Returns { load, drop }: items to load, nearest first,
 * and items now too far away to keep.
 */
export function residency(grid, loaded, x, z, range, cfg = STREAM) {
  const want = [];
  grid.near(x, z, range + cfg.lead, (it, gap) => {
    if (!loaded.has(it)) want.push([gap, it]);
  });
  want.sort((a, b) => a[0] - b[0]);
  const drop = [];
  for (const it of loaded) if (Math.hypot(it.x - x, it.z - z) - it.r > range + cfg.drop) drop.push(it);
  return { load: want.map((w) => w[1]), drop };
}

const f32 = new Float32Array(1);
const u32 = new Uint32Array(f32.buffer);
/** A number as a 16-bit half float (values 0…2 keep 11 bits: finer than the eye). */
export function toHalf(v) {
  f32[0] = v;
  const x = u32[0];
  const sign = (x >>> 16) & 0x8000;
  const e = ((x >>> 23) & 0xff) - 112;
  if (e <= 0) return sign; // tiny: 0
  if (e >= 31) return sign | 0x7bff; // too big: the largest half
  return sign | Math.min(0x7bff, ((e << 10) | ((x >>> 13) & 0x3ff)) + ((x >>> 12) & 1));
}

/** Normals as signed bytes (4 a vertex, for alignment) and colours as half floats: 34 bytes a vertex become of 48. */
export function compactVertices(normal, color) {
  const n = normal.length / 3;
  const nor = new Int8Array(n * 4);
  const col = new Uint16Array(n * 3);
  for (let i = 0; i < n; i++) {
    nor[i * 4] = Math.round(normal[i * 3] * 127);
    nor[i * 4 + 1] = Math.round(normal[i * 3 + 1] * 127);
    nor[i * 4 + 2] = Math.round(normal[i * 3 + 2] * 127);
  }
  for (let i = 0; i < col.length; i++) col[i] = toHalf(color[i]);
  return { nor, col };
}

/** Gzip several typed arrays into one Blob. Returns { blob, parts } for unpackArrays. */
export async function packArrays(arrays) {
  const parts = arrays.map((a) => ({ type: a.constructor, length: a.length, bytes: a.byteLength }));
  const blob = await new Response(new Blob(arrays).stream().pipeThrough(new CompressionStream('gzip'))).blob();
  return { blob, parts };
}
export async function unpackArrays({ blob, parts }) {
  const buf = await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  let at = 0;
  return parts.map((p) => {
    const part = at % p.type.BYTES_PER_ELEMENT === 0 ? new p.type(buf, at, p.length) : new p.type(buf.slice(at, at + p.bytes));
    at += p.bytes;
    return part;
  });
}
