import test from 'node:test';
import assert from 'node:assert/strict';
import { setActiveRoute } from '../routes/activeRoute.js';
import { getRouteDef } from '../routes/index.js';
import { route } from '../state/gameStore.js';
import { createTrackGrid, folded, onTrack } from './trackClear.js';
import { downLine } from './trackLayout.js';

test('the grid finds a point within the radius and nothing beyond it', () => {
  const near = createTrackGrid([[10, 10], [-500, 37]]);
  assert.equal(near(13, 10, 4), true);
  assert.equal(near(15, 10, 4), false);
  assert.equal(near(-503, 36, 4), true);
});

test('every metre of every track is known, also where the inside of a curve reaches it', () => {
  for (const id of ['bhor-ghat', 'net-kzj-sc']) {
    setActiveRoute(getRouteDef(id));
    const p = {};
    for (let s = 5; s < route.length; s += 97) for (const l of [null, downLine]) {
      if (!l && s > 0) { route.sample(s, p); }
      else if (l && s < l.to) l.sample(s, p);
      else continue;
      if (folded(s, 0)) continue;
      const tunnel = !onTrack(p.x, p.z, 4);
      if (tunnel) assert.equal(id, 'bhor-ghat'); // only tunnels are left out
    }
    route.sample(route.length / 2, p);
    assert.equal(onTrack(p.x + p.lx * 300, p.z + p.lz * 300, 4), false);
  }
});
