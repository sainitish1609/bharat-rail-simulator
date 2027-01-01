import test from 'node:test';
import assert from 'node:assert/strict';
import { moreServices } from './services.js';
import { createAiTrains, stepAiTrains } from '../simulation/aiTraffic.js';

const own = [{ id: 'express', type: 'lhb', coaches: 16, departAt: 50, startFront: 19000, stopFront: 150, maxKmh: 110 }, { id: 'goods', type: 'boxn', coaches: 40, departAt: 300, startFront: 19000, stopFront: 1100, maxKmh: 75 }];
test('a long line gets a steady service, a short or single line none', () => {
  const t = moreServices({ length: 20000, trains: own, seed: 5 });
  assert.ok(t.length >= 3 && t.length <= 8);
  assert.equal(new Set(t.map((x) => x.id)).size, t.length);
  for (let i = 1; i < t.length; i++) assert.ok(t[i].departAt - t[i - 1].departAt >= 200);
  assert.deepEqual(moreServices({ length: 20000, trains: own, seed: 5 }), t);
  assert.equal(moreServices({ length: 8000, trains: own }).length, 0);
  assert.equal(moreServices({ length: 20000, trains: [] }).length, 0);
});
test('fast trains never run into a slow one ahead', () => {
  const defs = [...own, ...moreServices({ length: 20000, trains: own, seed: 9 })];
  const trains = createAiTrains(defs, (d) => d.coaches * 24);
  const ahead = (a, b) => b.front - (a.front + a.length); // a is in front (lower s), b follows
  for (let t = 0; t < 2400; t += 0.5) {
    stepAiTrains(trains, 0.5, t, { limits: [{ from: 6000, to: 7000, kmh: 30 }], playerFront: 500 });
    const on = trains.filter((x) => x.state === 'running' || x.state === 'arrived').sort((a, b) => a.front - b.front);
    for (let i = 1; i < on.length; i++) assert.ok(ahead(on[i - 1], on[i]) > 100 || on[i].front > 18900, `${on[i - 1].id} / ${on[i].id} at ${t} s`);
  }
});
