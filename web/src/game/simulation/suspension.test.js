import test from 'node:test';
import assert from 'node:assert/strict';
import { createSuspension, stepSuspension, LIMITS, SUSPENSION } from './suspension.js';

const run = (kind, env, secs, dt = 1 / 60, from = 0) => {
  const st = createSuspension(kind);
  let s = from;
  const seen = { z: 0, roll: 0, pitch: 0, y: 0 };
  for (let t = 0; t < secs; t += dt) {
    s += (env.speed ?? 0) * dt;
    stepSuspension(st, { ...env, s }, dt);
    for (const k of Object.keys(seen)) seen[k] = Math.max(seen[k], Math.abs(st[k]));
  }
  return { st, seen };
};

test('a parked vehicle never moves and sleeps', () => {
  const { st, seen } = run('coach', { speed: 0 }, 5);
  assert.equal(st.awake, false);
  assert.deepEqual(seen, { z: 0, roll: 0, pitch: 0, y: 0 });
});

test('a moving coach moves a little on its springs, smoothly, and stays within the limits, at any frame rate', () => {
  for (const kind of Object.keys(SUSPENSION)) {
    for (const kmh of [20, 60, 110, 160]) {
      for (const dt of [1 / 144, 1 / 60, 1 / 20, 0.1]) {
        const { seen } = run(kind, { speed: kmh / 3.6 }, 30, dt);
        for (const k of Object.keys(seen)) assert.ok(seen[k] <= LIMITS[k] && Number.isFinite(seen[k]), `${kind} ${kmh} ${k} ${seen[k]}`);
        if (kmh >= 60) assert.ok(seen.z > 0.0004 && seen.roll > 0.0002, `${kind} ${kmh} km/h barely moves: ${seen.z} ${seen.roll}`);
        if (kind !== 'wagon') assert.ok(seen.z < 0.008 && seen.roll < 0.006, `${kind} ${kmh} km/h is shaky: ${seen.z} ${seen.roll}`);
      }
    }
  }
});

test('leans outwards on a curve: to the right when the track turns left', () => {
  const left = run('coach', { speed: 25, curvature: 1 / 900 }, 20).st;
  const right = run('coach', { speed: 25, curvature: -1 / 900 }, 20).st;
  assert.ok(left.roll > right.roll + 0.01);
});

test('nose dips under braking and lifts under power', () => {
  assert.ok(run('locomotive', { speed: 0.5, accel: -1 }, 6).st.pitch < -0.002);
  assert.ok(run('locomotive', { speed: 0.5, accel: 0.6 }, 6).st.pitch > 0.001);
});

test('settles and sleeps after a stop', () => {
  const { st } = run('coach', { speed: 25 }, 10);
  assert.equal(st.awake, true);
  for (let i = 0; i < 60 * 25; i++) stepSuspension(st, { s: 100, speed: 0 }, 1 / 60);
  assert.equal(st.awake, false);
  assert.equal(st.z, 0);
});

test('no time passing changes nothing (paused)', () => {
  const st = createSuspension('coach');
  stepSuspension(st, { s: 10, speed: 30 }, 0);
  assert.equal(st.vz, 0);
});
