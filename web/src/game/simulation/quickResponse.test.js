import test from 'node:test';
import assert from 'node:assert/strict';
import { createTrainState, quickResponse, releaseBrakes, stepTrain } from './trainSimulation.js';
import { trainConfigFor } from '../config/gameConfig.js';

const real = trainConfigFor('wap7', 'red');
const cfg = quickResponse(real);
const make = (kmh = 0) => Object.assign(releaseBrakes(createTrainState({ startDistance: 1000, minDistance: 0, maxDistance: 90000, coachCount: 8, cfg }), cfg), { speedMps: kmh / 3.6 });
/** Seconds of holding `input` until `done`. */
const after = (t, input, done) => {
  for (let i = 0; i < 1200; i++) {
    if (done(t)) return i / 60;
    stepTrain(t, input, 1 / 60, cfg, { free: true });
  }
  return Infinity;
};

test('Free drive answers at once', () => {
  assert.ok(after(make(), { leverUp: true }, (t) => t.speedMps > 0.1) < 1, 'pulls away');
  assert.ok(after(make(72), { leverUp: true }, (t) => t.teActual > 100) < 0.6, 'pulls');
  assert.ok(after(make(72), { brakeApply: true }, (t) => t.bc > 1) < 0.8, 'brakes');
  const braked = Object.assign(make(72), { brakeHandle: 1, bp: cfg.bpFullService, bc: cfg.bcServiceMax, brakeSignal: cfg.bcServiceMax });
  assert.ok(after(braked, { brakeRelease: true }, (t) => t.bc < 0.4) < 1.6, 'lets go');
});

test('only the waiting changes: same forces, and the real delays stay for the other levels', () => {
  for (const k of ['startingTE_kN', 'power_kW', 'bcServiceMax', 'decelAtEmergency']) assert.equal(cfg[k], real[k]);
  assert.equal(real.bcReleaseTau, 5);
  assert.equal(quickResponse(real), cfg);
});
