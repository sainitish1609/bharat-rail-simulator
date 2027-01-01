import test from 'node:test';
import assert from 'node:assert/strict';
import { findFalls } from './waterfalls.js';

const hill = (s, lat) => (s > 2000 && s < 5000 && lat > 0 ? Math.max(0, lat - 30) * 0.7 : 0);
test('waterfalls run only on steep slopes, well apart and never where it is closed', () => {
  const f = findFalls(8000, hill, (s) => s > 3000 && s < 3600);
  assert.ok(f.length >= 2);
  for (const x of f) assert.ok(x.side === 1 && x.s > 2000 && x.s < 5000 && !(x.s > 3000 && x.s < 3600) && hill(x.s, x.top) - hill(x.s, x.foot) >= 22);
  for (let i = 1; i < f.length; i++) assert.ok(f[i].s - f[i - 1].s >= 550);
});
test('flat country has none', () => assert.equal(findFalls(8000, () => 0).length, 0));
