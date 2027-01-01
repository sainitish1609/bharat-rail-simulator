import test from 'node:test';
import assert from 'node:assert/strict';
import { wheelContact, axleLoads, bogieNod, rideIndex } from './wheelRail.js';
import { createSuspension, stepSuspension } from './suspension.js';

test('a loco wheel presses on a spot of about 1 cm² to 3 cm², at hundreds of MPa', () => {
  const c = wheelContact((20.5 * 9.81) / 2, 0.546);
  assert.ok(c.area > 90 && c.area < 300, `${c.area} mm²`);
  assert.ok(c.mean > 450 && c.mean < 1100, `${c.mean} MPa`);
  assert.ok(wheelContact(60, 0.4575).area < c.area, 'a lighter coach wheel has a smaller spot');
});

test('braking moves weight to the front axles and the sum stays the weight', () => {
  const xs = [8.73, 6.17, -6.17, -8.73];
  const still = axleLoads(52, xs);
  const brake = axleLoads(52, xs, -1);
  assert.ok(Math.abs(still[0] - (52 * 9.81) / 4) < 1e-9);
  assert.ok(brake[0] > still[0] && brake[3] < still[3]);
  assert.ok(Math.abs(brake.reduce((a, b) => a + b) - 52 * 9.81) < 1e-9);
  assert.ok(bogieNod(-1) < 0 && bogieNod(1) > 0);
});

/** Ride of a body at this speed: index and largest acceleration (g). */
function ride(kind, kmh) {
  const st = createSuspension(kind);
  const a = [];
  let s = 0, last = 0;
  for (let i = 0; i < 60 * 24; i++) {
    s += kmh / 3.6 / 60;
    stepSuspension(st, { s, speed: kmh / 3.6 }, 1 / 60);
    if (i >= 60 * 7) a.push((st.vz - last) * 60);
    last = st.vz;
  }
  return { index: rideIndex(a.slice(0, 1000), 60), g: Math.max(...a.map(Math.abs)) / 9.81 };
}

test('coach and loco ride as smoothly as the real ones must', () => {
  for (const [kind, kmh] of [['coach', 60], ['coach', 110], ['coach', 130], ['coach', 160], ['locomotive', 60], ['locomotive', 110], ['locomotive', 130]]) {
    const r = ride(kind, kmh);
    assert.ok(r.index > 1 && r.index < 2.75, `${kind} ${kmh} km/h: ride index ${r.index}`);
    assert.ok(r.g < 0.1, `${kind} ${kmh} km/h: ${r.g} g`);
  }
});
