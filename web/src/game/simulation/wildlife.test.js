import test from 'node:test';
import assert from 'node:assert/strict';
import { HABITAT, KINDS, arrival, createWildlife, planWildlife, seeded, stepWildlife } from './wildlife.js';

const ZONE = [-8.3, 3];
const plan = (habitat, seed) => planWildlife({ length: 16000, habitat, seed });

test('animals stand on both sides, off the tracks, only where their kind lives', () => {
  for (const habitat of Object.keys(HABITAT)) {
    const sites = plan(habitat, 3);
    assert.ok(sites.length >= 6, habitat);
    assert.ok(sites.some((x) => x.side > 0) && sites.some((x) => x.side < 0) && sites.some((x) => x.crosses));
    for (const x of sites) {
      assert.ok(HABITAT[habitat][x.kind] > 0);
      for (const m of x.members) assert.ok(m.lat > ZONE[1] + 4 || m.lat < ZONE[0] - 4);
    }
  }
  assert.deepEqual(plan('forest', 5), plan('forest', 5));
});

test('no train ever meets an animal on the tracks, whatever the driver does', () => {
  let crossings = 0, hitsNear = 0;
  for (let run = 0; run < 24; run++) {
    const r = seeded(run + 50);
    const site = { ...plan(run % 2 ? 'forest' : 'plains', run).find((x) => x.crosses), s: 3000 };
    const live = createWildlife([site]);
    const me = { lo: 1100, hi: 1400, v: r() * 36, player: true };
    const other = { lo: 3000 + 400 + r() * 2500, hi: 0, v: -(10 + r() * 25) };
    other.hi = other.lo + 400;
    let pull = 0;
    for (let i = 0; i < 60 * 240; i++) {
      if (i % 240 === 0) pull = r() < 0.5 ? 0.9 : r() < 0.5 ? -0.9 : 0;
      me.v = Math.max(0, Math.min(44, me.v + pull / 60));
      me.lo += me.v / 60; me.hi += me.v / 60;
      other.lo += other.v / 60; other.hi += other.v / 60;
      stepWildlife(live, 1 / 60, { trains: [me, other], horn: i % 900 < 40, zone: () => ZONE });
      for (const m of live[0].members) if (m.onTrack) for (const t of [me, other]) if (m.s > t.lo - 1 && m.s < t.hi + 1) hitsNear++;
    }
    crossings += live[0].members.filter((m) => m.crossed).length;
  }
  assert.equal(hitsNear, 0);
  assert.ok(crossings > 40, `${crossings} crossed`);
});

test('a herd crosses in front of a train that waits', () => {
  const live = createWildlife([{ ...plan('forest', 1).find((x) => x.crosses && x.kind === 'elephant') ?? plan('odisha', 1).find((x) => x.crosses), s: 3000 }]);
  const me = { lo: 2300, hi: 2600, v: 0, player: true };
  for (let i = 0; i < 60 * 120; i++) stepWildlife(live, 1 / 60, { trains: [me], horn: false, zone: () => ZONE });
  assert.equal(live[0].state, 'over');
  assert.ok(live[0].members.every((m) => Number.isFinite(m.h) && Math.sign(m.lat) === -live[0].side));
});

test('arrival allows for the hardest pull', () => {
  assert.equal(arrival({ lo: 0, hi: 100, v: 10, player: true }, 50), 0);
  assert.equal(arrival({ lo: 0, hi: 100, v: 10, player: true }, -50), Infinity);
  assert.ok(arrival({ lo: 0, hi: 100, v: 20, player: true }, 1103) < 50);
  assert.ok(Object.values(KINDS).every((k) => k.hurry > k.walk));
});
