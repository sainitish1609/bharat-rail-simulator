import test from 'node:test';
import assert from 'node:assert/strict';
import { createNpcs, stepNpcs, planPath, holdOf, animOf, HOLD } from './npc.js';

const rng = (s = 5) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const blocks = [[-20, -18, -7, -5.6], [-5, -2, -7.2, -5.5], [4, 6, -6.6, -6], [30, 33, -7, -5.8]];
const make = () =>
  createNpcs({ pf: { x0: -150, x1: 150, z0: -10.78, z1: -1.78, edges: [-1.78] }, home: -1.78, seats: [{ x: 5, z: -5.9, yaw: -Math.PI / 2 }], stalls: [{ x: -3.5, z: -6.3 }], blocks, rand: rng() });
const run = (w, s, ctx, each) => {
  for (let i = 0; i < s * 30; i++) {
    stepNpcs(w, 1 / 30, ctx);
    each?.(w);
  }
};
const inside = (x, z, m = 0.12) => blocks.some(([a, b, c, d]) => x > a - m && x < b + m && z > c - m && z < d + m);

test('a way round the furniture never cuts through it', () => {
  for (const [a, b] of [[{ x: -30, z: -6 }, { x: 40, z: -6.4 }], [{ x: 40, z: -3 }, { x: -40, z: -6 }]]) {
    const p = [a, ...planPath(a, b, blocks, -10.2, -2.9)];
    assert.deepEqual([p.at(-1).x, p.at(-1).z], [b.x, b.z]);
    for (let i = 1; i < p.length; i++) for (let f = 0; f <= 1; f += 0.01) assert.ok(!inside(p[i - 1].x + (p[i].x - p[i - 1].x) * f, p[i - 1].z + (p[i].z - p[i - 1].z) * f));
  }
});
test('with no train everybody stays on the platform, behind the line, and does different things', () => {
  const w = make();
  const modes = new Set();
  run(w, 240, { train: 'none', doors: [], dir: 1 }, () => {
    for (const a of w.agents) {
      if (a.hidden) continue;
      assert.ok(a.z <= -1.78 - 0.8 && a.z > -10.78, `${a.role} at ${a.z}`);
      assert.ok(Number.isFinite(a.x + a.z + a.yaw));
      modes.add(a.mode);
    }
  });
  assert.ok(modes.size >= 5, [...modes].join());
});
test('nobody jumps: a step is never longer than a walking pace (sitting down and getting up apart)', () => {
  const w = make();
  let last = w.agents.map((a) => [a.x, a.z, a.hidden]);
  run(w, 120, { train: 'none', doors: [], dir: 1 }, () => {
    w.agents.forEach((a, i) => assert.ok(last[i][2] || Math.hypot(a.x - last[i][0], a.z - last[i][1]) < 0.8));
    last = w.agents.map((a) => [a.x, a.z, a.hidden]);
  });
});
test('a train: some board through its doors, those on it get off, the porter carries bags, the flag is shown', () => {
  const w = make();
  const on = () => w.agents.filter((a) => a.hidden).length;
  run(w, 20, { train: 'none', doors: [], dir: 1 });
  const start = new Set(w.agents.filter((a) => a.hidden).map((a) => a.id));
  run(w, 12, { train: 'coming', doors: [], dir: 1 });
  let bags = false;
  const doors = Array.from({ length: 11 }, (_, i) => -100 + i * 20);
  run(w, 45, { train: 'open', doors, dir: 1 }, () => (bags ||= w.agents.some((a) => a.role === 'porter' && holdOf(a) === HOLD.head)));
  assert.ok(bags);
  assert.ok(w.agents.filter((a) => a.hidden && !start.has(a.id)).length >= 5, 'people boarded');
  assert.ok([...start].every((id) => !w.agents[id].hidden), 'people got off');
  run(w, 8, { train: 'moving', doors: [], dir: 1 });
  assert.equal(holdOf(w.agents.find((a) => a.role === 'master')), HOLD.flag);
  const n = on();
  run(w, 90, { train: 'none', doors: [], dir: 1 });
  assert.ok(on() < n, 'new people come to the platform');
});
test('the shader numbers keep the hold and the gait apart', () => {
  const w = make();
  const a = w.agents.find((x) => x.role === 'sweeper');
  Object.assign(a, { gait: 1, path: [{ x: 0, z: 0 }] });
  assert.equal(Math.floor(animOf(a, [])[1]), HOLD.broom);
});
