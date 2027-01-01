import test from 'node:test';
import assert from 'node:assert/strict';
import { sleeperLook, trackAge, trackStray } from './trackAge.js';

test('the track is different from place to place and the same on every run', () => {
  const kinds = { fresh: 0, oil: 0, mud: 0, weeds: 0 };
  for (let s = 0; s < 20000; s += 5) {
    const a = trackAge(s, 1);
    for (const k in kinds) {
      assert.ok(a[k] >= 0 && a[k] <= 1);
      kinds[k] += a[k] > 0.5;
    }
    assert.deepEqual(a, trackAge(s, 1));
  }
  for (const k in kinds) assert.ok(kinds[k] > 100 && kinds[k] < 2600, `${k} ${kinds[k]}`);
});

test('dips and kinks stay small and smooth enough for the wheels', () => {
  for (let s = 0; s < 5000; s += 1) {
    const a = trackStray(s), b = trackStray(s + 1);
    assert.ok(Math.abs(a.y) < 0.022 && Math.abs(a.lat) < 0.026);
    assert.ok(Math.abs(a.y - b.y) < 0.006 && Math.abs(a.lat - b.lat) < 0.006);
  }
});

test('sleepers differ, but none is turned or moved far', () => {
  const tones = new Set();
  for (let n = 0; n < 3000; n++) {
    const l = sleeperLook(n, n * 0.6);
    tones.add(Math.round(l.tone * 20));
    assert.ok(Math.abs(l.yaw) < 0.03 && Math.abs(l.along) < 0.03);
  }
  assert.ok(tones.size > 8);
});
