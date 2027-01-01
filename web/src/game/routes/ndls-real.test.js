import test from 'node:test';
import assert from 'node:assert/strict';
import { ROUTE_DEFS, SCENE_DEFS, getRouteDef, isRouteId } from './index.js';
import { buildRoute } from './buildRoute.js';
import { validateRoute } from './validateRoute.js';

test('the New Delhi showcase is a valid route, listed apart from the classic ones', () => {
  const def = SCENE_DEFS.find((r) => r.id === 'ndls-real');
  assert.ok(def && !ROUTE_DEFS.includes(def));
  assert.ok(isRouteId('ndls-real'));
  assert.equal(getRouteDef('ndls-real'), def);
  assert.deepEqual(validateRoute(buildRoute(def)), []);
});

test('it leaves the original Delhi route alone', () => {
  const st = getRouteDef('ndls-gzb').stations[0];
  assert.notEqual(st.layout, 'terminal9');
  assert.notEqual(st.signature, 'newdelhiGrand');
});
