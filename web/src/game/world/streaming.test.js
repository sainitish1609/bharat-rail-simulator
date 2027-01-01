import test from 'node:test';
import assert from 'node:assert/strict';
import { CellGrid, residency, STREAM, toHalf, compactVertices, packArrays, unpackArrays } from './streaming.js';

const line = Array.from({ length: 200 }, (_, i) => ({ id: i, x: i * 100 - 5000, z: (i % 7) * 40 - 100, r: 60 }));

test('the grid finds exactly what a full search finds', () => {
  const g = new CellGrid(line, 400);
  for (const [x, z, range] of [[0, 0, 500], [-5000, 900, 1200], [14000, -30, 50], [1e5, 0, 300]]) {
    const got = [];
    g.near(x, z, range, (it) => got.push(it.id));
    assert.deepEqual(got.sort((a, b) => a - b), line.filter((it) => Math.hypot(it.x - x, it.z - z) - it.r < range).map((it) => it.id));
  }
});

test('nearest cells load first; a cell on the edge is not loaded and dropped in turn', () => {
  const g = new CellGrid(line, 400);
  const loaded = new Set();
  const first = residency(g, loaded, 0, 0, 800);
  const gap = (it) => Math.hypot(it.x, it.z) - it.r;
  for (let i = 1; i < first.load.length; i++) assert.ok(gap(first.load[i - 1]) <= gap(first.load[i]));
  first.load.forEach((it) => loaded.add(it));
  for (const x of [20, -20, 150, -150]) assert.equal(residency(g, loaded, x, 0, 800).drop.length, 0);
  assert.ok(STREAM.drop > STREAM.lead);
  const far = residency(g, loaded, 6000, 0, 800);
  assert.ok(far.drop.length > 0 && far.load.length > 0);
});

test('half floats and byte normals stay close to the originals', () => {
  const half = (h) => (h >> 15 ? -1 : 1) * ((h >> 10) & 31 ? 2 ** (((h >> 10) & 31) - 15) * (1 + (h & 1023) / 1024) : 0);
  for (const v of [0, 0.004, 0.18, 0.5, 0.999, 1, 1.12, 1.9, -0.3]) assert.ok(Math.abs(half(toHalf(v)) - v) <= Math.abs(v) / 1024 + 1e-6, `${v}`);
  const { nor, col } = compactVertices(new Float32Array([0, 1, 0, -0.6, 0, 0.8]), new Float32Array([0, 1, 0.5, 0.2, 0.2, 0.2]));
  assert.deepEqual([...nor], [0, 127, 0, 0, -76, 0, 102, 0]);
  assert.equal(col.length, 6);
});

test('packed arrays come back unchanged, whatever their sizes', async () => {
  const a = [new Float32Array([1.5, -2, 3e7]), new Int8Array([1, -2, 3]), new Uint16Array([7, 65535]), new Float32Array([0.1])];
  const b = await unpackArrays(await packArrays(a));
  assert.deepEqual(b.map((x) => [...x]), a.map((x) => [...x]));
});
