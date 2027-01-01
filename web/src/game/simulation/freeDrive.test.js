// Free drive: the player controls everything, the game never takes over.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTrainState, stepTrain, cycleDirection, applyEmergency, DIRECTION } from './trainSimulation.js';
import { TRAIN, DIFFICULTY, trainConfigFor } from '../config/gameConfig.js';

const cfg = trainConfigFor?.('wap7', 'red') ?? TRAIN;
const make = (v = 0) => Object.assign(createTrainState({ startDistance: 1000, minDistance: 0, maxDistance: 90000, coachCount: 8, cfg }), { speedMps: v, brakeHandle: 0, bp: cfg.bpNormal, bc: 0, brakeSignal: 0 });
const run = (t, input, s, env = { free: true }) => {
  for (let i = 0; i < s * 60; i++) stepTrain(t, input, 1 / 60, cfg, env);
  return t;
};

test('free drive has no automatic brake, vigilance device or end of the run', () => {
  const d = DIFFICULTY.free;
  assert.ok(d.free && !d.kavach && !d.vcd && d.spad === 'free');
});
test('power works even with the brakes on', () => {
  const t = make();
  t.brakeHandle = 1;
  t.lever = 1;
  run(t, {}, 5);
  assert.ok(!t.tractionCut && t.teActual > 50);
});
test('the reverser can be thrown while rolling: power then slows the train, and it goes the other way', () => {
  const t = make(12);
  assert.ok(cycleDirection(t, cfg, true).ok);
  cycleDirection(t, cfg, true);
  assert.equal(t.reverser, DIRECTION.REVERSE);
  const from = t.routeDistance;
  run(t, { leverUp: true }, 3);
  assert.ok(t.speedMps < 12 && t.routeDistance > from, 'still rolling forward, slower');
  run(t, {}, 100);
  assert.equal(t.direction, DIRECTION.REVERSE);
  assert.ok(t.routeDistance < 1e6 && t.speedMps > 0);
});
test('an emergency brake can be released while moving', () => {
  const t = make(25);
  applyEmergency(t);
  run(t, {}, 1);
  assert.ok(t.emergency);
  run(t, { brakeRelease: true }, 0.1);
  assert.ok(!t.emergency && t.speedMps > 5);
});
test('the other levels keep their interlocks', () => {
  const t = make(12);
  assert.equal(cycleDirection(t, cfg).ok, false);
});
