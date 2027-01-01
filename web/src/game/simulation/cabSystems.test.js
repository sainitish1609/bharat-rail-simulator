import test from 'node:test';
import assert from 'node:assert/strict';
import { CAB, createCab, powerBlock, setBreaker, stepCab } from './cabSystems.js';
import { createTrainState, stepTrain } from './trainSimulation.js';
import { trainConfigFor } from '../config/gameConfig.js';

const cfg = { leverRate: 0.4, loco: { massT: 123 } };
const still = () => ({ bp: 5, lever: 0, brakeHandle: 0, speedMps: 0, emergency: false });
const run = (cab, train, seconds, input = {}, env = {}) => {
  for (let t = 0; t < seconds; t += 1 / 60) stepCab(cab, train, input, 1 / 60, cfg, env);
  return env;
};

test('a loco left alone is ready and stays ready', () => {
  const cab = createCab();
  const env = run(cab, still(), 1200);
  assert.equal(env.noPower, false);
  assert.equal(env.locoBrake_kN, 0);
  assert.ok(cab.mr >= CAB.CUT_IN - 0.1);
});

test('pantograph down opens the breaker; it closes again only under the wire', () => {
  const cab = createCab();
  cab.pan = false;
  const env = run(cab, still(), 1);
  assert.equal(cab.breaker, false);
  assert.equal(env.noPower, true);
  assert.equal(setBreaker(cab, true), false);
  cab.pan = true;
  run(cab, still(), CAB.PAN_S + 1);
  assert.equal(powerBlock(cab), 'Main breaker is open');
  assert.equal(setBreaker(cab, true), true);
  assert.equal(powerBlock(cab), null);
});

test('without the compressor the air runs out', () => {
  const cab = createCab();
  cab.compressor = false;
  const env = run(cab, still(), 300, { horn: true });
  assert.ok(cab.mr < CAB.MR_MIN);
  assert.equal(env.noPower, true);
});

test('constant speed holds the speed and lets go when a handle moves', () => {
  const cab = createCab();
  const train = { ...still(), speedMps: 20, lever: 0.3 };
  cab.cruise = 72;
  for (let t = 0; t < 200; t += 1 / 60) {
    stepCab(cab, train, {}, 1 / 60, cfg, {});
    train.speedMps += (train.lever * 0.4 - 0.08) / 60;
  }
  assert.ok(Math.abs(train.speedMps * 3.6 - 72) < 1.5, `${train.speedMps * 3.6}`);
  stepCab(cab, train, { leverDown: true }, 1 / 60, cfg, {});
  assert.equal(cab.cruise, null);
  assert.equal(cab.event, 'cruiseOff');
});

test('no power means no pull, and the loco brake holds', () => {
  const real = trainConfigFor('wap7', 'red');
  const make = (speedMps) => Object.assign(createTrainState({ startDistance: 1000, minDistance: 0, maxDistance: 90000, coachCount: 8, cfg: real }), { speedMps, lever: 1, brakeHandle: 0, bp: real.bpNormal, bc: 0, brakeSignal: 0 });
  for (const free of [true, false]) {
    const t = make(0);
    for (let i = 0; i < 300; i++) stepTrain(t, {}, 1 / 60, real, { free, noPower: true });
    assert.equal(t.speedMps, 0);
    assert.equal(t.tractionCut, true);
  }
  const a = make(10), b = make(10);
  a.lever = b.lever = 0;
  for (let i = 0; i < 300; i++) {
    stepTrain(a, {}, 1 / 60, real, {});
    stepTrain(b, {}, 1 / 60, real, { locoBrake_kN: 90 });
  }
  assert.ok(b.speedMps < a.speedMps - 0.2);
});

test('constant speed set at full power does not run away', () => {
  const real = trainConfigFor('wap7', 'red');
  for (const kmh of [20, 90]) {
    const cab = createCab();
    const t = Object.assign(createTrainState({ startDistance: 1000, minDistance: 0, maxDistance: 90000, coachCount: 8, cfg: real }), { speedMps: kmh / 3.6, lever: 1, brakeHandle: 0, bp: real.bpNormal, bc: 0, brakeSignal: 0 });
    cab.cruise = kmh;
    let top = 0;
    for (let i = 0; i < 60 * 180; i++) {
      const env = stepCab(cab, t, {}, 1 / 60, real, {});
      stepTrain(t, {}, 1 / 60, real, env);
      top = Math.max(top, t.speedMps * 3.6);
    }
    assert.ok(top < kmh + 3, `top ${top}`);
    assert.ok(Math.abs(t.speedMps * 3.6 - kmh) < 1, `ends at ${t.speedMps * 3.6}`);
  }
});
