import test from 'node:test';
import assert from 'node:assert/strict';
import { grassCover, grassCells, cellOf } from './grassCover.js';

test('grass cover stays within 0..1, with both bare and grassy spots', () => {
  let lo = 1, hi = 0;
  for (let x = -500; x < 500; x += 7) for (let z = -500; z < 500; z += 7) {
    const c = grassCover(x, z);
    assert.ok(c >= 0 && c <= 1);
    lo = Math.min(lo, c);
    hi = Math.max(hi, c);
  }
  assert.ok(lo < 0.25 && hi > 0.95);
});

test('grass cells are unique, surround the spot and give back their place', () => {
  const o = { cell: 10, along: 100, across: 50 };
  const keys = grassCells(1234, -17, o);
  assert.equal(new Set(keys).size, keys.length);
  assert.equal(keys.length, 21 * 11);
  for (const k of keys) {
    const [i, j] = cellOf(k);
    assert.ok(Math.abs(i * 10 + 5 - 1234) <= 106 && Math.abs(j * 10 + 5 + 17) <= 56);
  }
});
