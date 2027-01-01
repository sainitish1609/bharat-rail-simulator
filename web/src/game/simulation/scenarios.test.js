import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { RADIO_LINES } from './radioLines.js';
import { TALK, answerTalk, createTalk, planScenarios, stepTalk } from './scenarios.js';
import { MOVE_S, overPoint, stepPoint } from './points.js';

const base = { start: 400, length: 20000, stations: [{ id: 'a', name: 'A', s: 400 }, { id: 'b', name: 'B', s: 9000, points: 8600 }, { id: 'c', name: 'C', s: 19000, points: 18600 }],
  crossings: [3000, 3100, 12000], wildlife: [{ s: 4500, kind: 'elephant', crosses: true }, { s: 14000, kind: 'tiger', crosses: false }], gangs: [11000], coaches: 8, rand: () => 0.3 };
const env = (o) => ({ s: 500, kmh: 60, atStation: false, passed: false, canChoose: null, ...o });

test('calls are planned well apart, in order and ahead of their place', () => {
  const { events } = planScenarios(base);
  assert.ok(events.length >= 4);
  events.forEach((e, i) => { assert.ok(e.at < e.s - 500); if (i) assert.ok(e.at - events[i - 1].at >= TALK.apart); });
});
const run = (t, from, to, kmh, o = {}) => { const said = []; for (let s = from; s < to; s += kmh / 36) { stepTalk(t, 0.1, env({ s, kmh, ...o })); if (t.say) { said.push(t.say); t.say = null; } } return said; };
test('elephants: thanked when slow, nobody complains when fast', () => {
  const one = { events: [{ type: 'herd', kind: 'elephant', s: 4500, at: 3350 }], smokeCoach: 0 };
  assert.deepEqual(run(createTalk(one), 2800, 4700, 40), ['allright', 'elephants', 'elephantsOk']);
  assert.deepEqual(run(createTalk(one), 2800, 4700, 90), ['allright', 'elephants']);
});
test('the station master offers a track only where points can be set; an unanswered call goes away', () => {
  const plan = { events: [{ type: 'loop', s: 8600, at: 6300, stationId: 'b', name: 'B' }], smokeCoach: 0 };
  let t = createTalk(plan); t.started = true;
  assert.deepEqual(run(t, 6200, 6500, 60), []);
  t = createTalk(plan); t.started = true;
  assert.deepEqual(run(t, 6200, 6500, 60, { canChoose: 'b' }), ['loop']);
  assert.equal(answerTalk(t, 'nonsense'), null);
  assert.equal(answerTalk(t, 'side'), 'side');
  t = createTalk(plan); t.started = true;
  run(t, 6200, 8500, 60, { canChoose: 'b' });
  assert.equal(t.message, null);
});
test('a smoking coach: the guard checks only once the train stands', () => {
  const t = createTalk({ events: [], smokeCoach: 3 }); t.started = true; t.quiet = 9;
  stepTalk(t, 0.1, env({ passed: true }));
  assert.match(t.message.text, /coach 3/);
  answerTalk(t, 'stop');
  assert.ok(!run(t, 1000, 2000, 60).includes('smokeFixed'));
  const said = []; for (let i = 0; i < 300; i++) { stepTalk(t, 0.1, env({ kmh: 0 })); if (t.say) { said.push(t.say); t.say = null; } }
  assert.deepEqual(said, ['smokeFixed']);
});
test('every line has its recording', () => {
  for (const id of Object.keys(RADIO_LINES)) assert.ok(fs.existsSync(new URL(`../../../public/assets/audio/radio/${id}.mp3`, import.meta.url)), id);
});
test('points travel in a few seconds and never under a train', () => {
  const p = { at: -1 };
  assert.equal(stepPoint(p, true, true, 1), false);
  assert.equal(p.at, -1);
  let n = 0; while (stepPoint(p, true, false, 0.1)) n++;
  assert.ok(Math.abs(n * 0.1 - MOVE_S) < 0.2 && p.at === 1);
  assert.ok(overPoint(1000, 1, 900, 1005) && !overPoint(1000, 1, 1030, 1200) && !overPoint(1000, -1, 1010, 1200));
});
