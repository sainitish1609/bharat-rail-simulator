import test from 'node:test';
import assert from 'node:assert/strict';
import { VIEW_SOUND, viewKey, isInside } from './viewSound.js';

test('people are not heard in the closed cab or the AC coach, only outside and through open windows', () => {
  assert.equal(VIEW_SOUND.cab.people, 0);
  assert.equal(VIEW_SOUND.interiorAc.people, 0);
  assert.ok(VIEW_SOUND.interiorOpen.people > 0 && VIEW_SOUND.interiorOpen.people < VIEW_SOUND.exterior.people);
  assert.ok(VIEW_SOUND.cab.pa <= 0.1);
});

test('the radio and the desk are heard in the cab only', () => {
  for (const [k, v] of Object.entries(VIEW_SOUND)) assert.equal(v.radio > 0 && v.desk > 0, k === 'cab', k);
});

test('every camera has a row with every level', () => {
  const keys = Object.keys(VIEW_SOUND.cab);
  for (const mode of ['cab', 'interior', 'door', 'rear', 'chase', 'bird', 'drone', 'orbit', 'trackside']) for (const type of ['icf', 'lhb']) {
    const row = VIEW_SOUND[viewKey(mode, type)];
    for (const k of keys) assert.ok(Number.isFinite(row[k]), `${mode} ${k}`);
  }
  assert.ok(isInside('cab') && isInside('interiorAc') && !isInside('door'));
});
