import test from 'node:test';
import assert from 'node:assert/strict';
import { CROP, FARMING, FIELD_GLSL, farmingOf, fieldAt } from './farmland.js';

test('the share of farmed land follows the biome', () => {
  for (const biome of ['delta', 'plateau', 'ghats']) {
    let farmed = 0;
    const n = 20000;
    for (let k = 0; k < n; k++) farmed += fieldAt((k * 37.7) % 9000, (k * 91.3) % 7000, FARMING[biome]).crop !== CROP.FALLOW;
    assert.ok(Math.abs(farmed / n - FARMING[biome][0]) < 0.06, `${biome} ${farmed / n}`);
  }
  assert.equal(farmingOf('nowhere'), FARMING.plains);
});

test('fields are of a believable size and every crop appears', () => {
  const crops = new Set();
  let widest = 0;
  for (let x = -3000; x < 3000; x += 7) for (let z = -500; z < 500; z += 11) {
    const f = fieldAt(x, z, FARMING.plateau);
    crops.add(f.crop);
    widest = Math.max(widest, f.edge);
    assert.ok(f.edge >= 0);
  }
  assert.equal(crops.size, 6);
  assert.ok(widest > 15 && widest < 40);
});

test('the shader uses the same numbers', () => {
  for (const n of ['0.7548777', '0.6180339', '0.5698403', '0.3819660', '0.2360680']) assert.ok(FIELD_GLSL.includes(n));
});
