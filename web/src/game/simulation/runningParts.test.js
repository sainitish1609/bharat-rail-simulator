import test from 'node:test';
import assert from 'node:assert/strict';
import { BRAKES, COUPLERS, brakeGrip, couplerForce, createRunningParts, stepRunningParts } from './runningParts.js';

const CFG = { bcEmergencyMax: 3.8, decelAtEmergency: 1.0, startingTE_kN: 322, coachRes: [1.4, 0.01, 0.0002] };
const DT = 1 / 60;
const make = (type = 'lhb', count = 16) => createRunningParts({ type, count, vehicleT: type === 'boxn' ? 81 : 50, spacing: type === 'boxn' ? 10.7 : 24 });
/** Runs s seconds; f(t) gives { a, bc, te }. */
function run(p, s, v0, f) {
  const train = { speedMps: v0, direction: 1, bc: 0, teActual: 0, grade: 0 };
  let worst = 0;
  for (let t = 0; t < s; t += DT) {
    const { a = 0, bc = 0, te = 0 } = f(t);
    train.speedMps = Math.max(0, train.speedMps + a * DT);
    train.bc = bc;
    train.teActual = te;
    stepRunningParts(p, train, DT, CFG);
    for (const u of p.u) worst = Math.max(worst, Math.abs(u));
  }
  return { train, worst };
}

test('a coupling has free play, then pulls or pushes', () => {
  const c = COUPLERS.icf;
  assert.equal(couplerForce(c, 0, 0), 0);
  assert.equal(couplerForce(c, c.slack * 0.9, 1), 0);
  assert.ok(couplerForce(c, c.slack + 0.01, 0) > 0);
  assert.ok(couplerForce(c, -c.slack - 0.01, 0) < 0);
});
test('pulling away: the first coupler carries the whole train, the last one a single coach', () => {
  const p = make();
  run(p, 30, 1, () => ({ a: 0.25, te: 300 }));
  const resist = 50 * 0.00981 * (1.4 + 0.01 * 30 + 0.0002 * 900);
  assert.ok(Math.abs(p.force[1] - 16 * (50 * 0.25 + resist)) < 16 * 1.5, `${p.force[1]} kN`);
  assert.ok(p.force[1] > p.force[8] && p.force[8] > p.force[16] && p.force[16] > 0);
  assert.ok(p.u[16] < p.u[1] && p.u[1] < 0, 'the rake is stretched');
});
test('a brake application reaches the last wagon later and bunches the train', () => {
  const p = make('boxn', 40);
  run(p, 5, 15, () => ({}));
  run(p, 0.5, 15, () => ({ bc: 3, a: -0.5 }));
  assert.ok(p.bc[1] > 2.9 && p.bc[40] === 0);
  let push = 0;
  run(p, 2, 15, () => { push = Math.max(push, p.buff); return { bc: 3, a: -0.5 }; });
  assert.ok(push > 20, `${push} kN`);
});
test('it stays bounded in rough handling, for every kind of stock and the longest rakes', () => {
  for (const [type, n] of [['lhb', 16], ['icf', 18], ['boxn', 40]]) {
    const { worst } = run(make(type, n), 60, 20, (t) => (t % 8 < 4 ? { a: 0.3, te: 322 } : { a: -0.9, bc: 3.8 }));
    assert.ok(worst < 2 * n * COUPLERS[type].slack + 2, `${type}: ${worst} m`); // all the free play plus the springs
  }
});
test('standing still, the springs come to rest', () => {
  const p = make();
  run(p, 5, 3, () => ({ a: -0.8, bc: 3 }));
  run(p, 20, 0, () => ({ bc: 3 }));
  assert.ok(Math.max(...p.v.map(Math.abs)) < 1e-3);
});
test('one stop warms the brakes without fade; long dragging does fade them', () => {
  const p = make();
  run(p, 60, 36, () => ({ a: -0.6, bc: 2.3 }));
  assert.ok(p.brakeC[1] > 60 && p.brakeC[1] < BRAKES.lhb.fadeFrom, `${p.brakeC[1]} °C`);
  assert.equal(p.brakeScale, 1);
  run(p, 300, 30, () => ({ bc: 3.4 }));
  assert.ok(p.brakeScale < 0.95);
  assert.equal(brakeGrip(BRAKES.lhb, 20), 1);
});
test('motors: a start is free, full effort for half an hour is not', () => {
  const p = make();
  run(p, 120, 10, () => ({ te: 322 }));
  assert.equal(p.teScale, 1);
  run(p, 1800, 10, () => ({ te: 322 }));
  assert.ok(p.teScale < 1 && p.teScale >= 0.5);
});
