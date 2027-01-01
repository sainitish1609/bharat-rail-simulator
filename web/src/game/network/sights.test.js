import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRoute } from '../routes/buildRoute.js';
import { getRouteDef } from '../routes/index.js';

const leg = (id) => buildRoute(getRouteDef(id));

test('the power station stands by Ramagundam on the same side of the line in both directions', () => {
  for (const [id, sign] of [['net-bpq-kzj', -1], ['net-kzj-bpq', 1]]) {
    const r = leg(id);
    const plant = r.landmarks.filter((l) => l.type === 'powerplant');
    assert.equal(plant.length, 1);
    assert.equal(Math.sign(plant[0].lat), sign);
    const st = r.stations.find((s) => s.signature === 'ramagundam');
    assert.ok(Math.abs(plant[0].s - (st.platformStart + st.platformEnd) / 2) < 1000);
  }
});

test('sights keep clear of the railway, stations, bridges and tunnels', () => {
  for (const id of ['net-bpq-kzj', 'net-kzj-sc', 'net-sc-wadi', 'net-csmt-kyn', 'net-et-ngp']) {
    const r = leg(id);
    for (const l of r.landmarks) {
      if (l.type === 'powerplant' || l.type === 'rockfort') continue;
      assert.ok(Math.abs(l.lat) >= 46, `${id} ${l.type}`);
      assert.ok(!r.stations.some((s) => l.s > s.platformStart - 700 && l.s < s.platformEnd + 700), `${id} ${l.type} at a station`);
      assert.ok(![...r.bridges, ...r.tunnels].some((b) => l.s > b.from - 300 && l.s < b.to + 300), `${id} ${l.type} on a bridge or in a tunnel`);
    }
  }
});

test('sights are the same every time', () => {
  assert.deepEqual(getRouteDef('net-sc-wadi').landmarks, getRouteDef('net-sc-wadi').landmarks);
});
