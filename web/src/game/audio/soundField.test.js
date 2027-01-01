import test from 'node:test';
import assert from 'node:assert/strict';
import { airCutoff, distanceGain, dopplerRate, makeEcho, pickLoudest, soundField, speakerGains } from './soundField.js';
import { OBJECT_SOUNDS, isLoop, makeObjectSound } from './objectSounds.js';

test('every object sound is finite, loud enough, without a click at its ends', () => {
  for (const kind of OBJECT_SOUNDS) {
    const s = makeObjectSound(kind, 22050);
    let peak = 0;
    let jump = 0;
    for (let i = 0; i < s.length; i++) {
      assert.ok(Number.isFinite(s[i]), kind);
      peak = Math.max(peak, Math.abs(s[i]));
      if (i) jump = Math.max(jump, Math.abs(s[i] - s[i - 1]));
    }
    assert.ok(peak > 0.3 && peak < 1, `${kind} ${peak}`);
    if (isLoop(kind)) assert.ok(Math.abs(s[0] - s.at(-1)) <= jump * 1.05, `${kind} loop seam`);
    else assert.ok(Math.abs(s.at(-1)) < 0.01, `${kind} ends in silence`);
  }
});

test('5.1: a sound stands between its two speakers at constant power', () => {
  for (let a = -180; a <= 180; a += 7) {
    const g = speakerGains(a);
    assert.ok(Math.abs(g.reduce((s, x) => s + x * x, 0) - 1) < 1e-5, `${a}`);
    assert.equal(g[3], 0); // never the subwoofer alone
  }
  assert.ok(speakerGains(0)[2] > 0.99); // ahead = centre
  assert.ok(speakerGains(-110)[4] > 0.99 && speakerGains(110)[5] > 0.99);
  const back = speakerGains(180);
  assert.ok(Math.abs(back[4] - back[5]) < 1e-5);
});

test('far is quieter and duller, coming nearer is higher', () => {
  assert.equal(distanceGain(1), 1);
  assert.ok(distanceGain(20) < distanceGain(10) && distanceGain(500) === 0);
  assert.ok(airCutoff(100) < airCutoff(10));
  assert.ok(dopplerRate(20) > 1 && dopplerRate(-20) < 1);
});

test('the loudest voices win and the field only fills while someone listens', () => {
  const list = [{ key: 'a', heard: 0.2 }, { key: 'b', heard: 0.22 }, { key: 'c', heard: 0.001 }];
  assert.deepEqual(pickLoudest(list, 1, new Map([['a', 1]])).map((e) => e.key), ['a']);
  assert.equal(pickLoudest(list, 9).length, 2);
  soundField.on = false;
  soundField.hit('step', 0, 0, 0);
  assert.equal(soundField.hits.length, 0);
});

test('echo dies away', () => {
  const [l] = makeEcho(8000, 1, [[0.02, 0.5]]);
  const sum = (a, b) => l.slice(a, b).reduce((s, x) => s + x * x, 0);
  assert.ok(sum(0, 2000) > 50 * sum(6000, 8000));
});
