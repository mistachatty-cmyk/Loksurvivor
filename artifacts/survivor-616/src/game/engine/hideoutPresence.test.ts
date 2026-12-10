import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPresence, stepPresence, sceneBodyHeight, rigScale, presenceOpacity, invitePresence } from './hideoutPresence';

test('crew visits start quiet, are bounded and do not immediately repeat', () => {
  const rng = () => 0;
  const state = createPresence(0, rng);
  const ids = ['a', 'b', 'c', 'd'];
  assert.equal(stepPresence(state, ids, 0, rng, 'on'), null);
  assert.equal(stepPresence(state, ids, 8000, rng, 'on'), 'a');
  assert.equal(stepPresence(state, ids, 18000, rng, 'on'), null);
  assert.equal(stepPresence(state, ids, 62999, rng, 'on'), null);
  assert.equal(stepPresence(state, ids, 63000, rng, 'on'), 'b');
  assert.equal(stepPresence(state, ids, 64000, rng, 'off'), null);
});
test('a departed or removed actor cannot remain in the scene', () => {
  const state = createPresence(0, () => 0);
  assert.equal(stepPresence(state, ['a'], 8000, () => 0, 'on'), 'a');
  assert.equal(stepPresence(state, ['b'], 9000, () => 0, 'on'), null);
});
test('scene height is capped and independent of the operator rig and pixel ratio', () => {
  for (const [w,h] of [[320,150],[390,220],[1920,220],[844,150]]) {
    const height = sceneBodyHeight(w!,h!);
    assert.ok(height <= 104 && height <= h! * .5);
    assert.equal(rigScale(24, height) * 24, rigScale(80, height) * 80);
  }
});

test('quiet visits have longer gaps, and an interaction postpones departure', () => {
  const state = createPresence(0, () => 0);
  stepPresence(state, ['a','b'], 8000, () => 0, 'quiet');
  assert.equal(presenceOpacity(state, 8000), 0);
  assert.equal(presenceOpacity(state, 8650), 1);
  assert.equal(stepPresence(state, ['a','b'], 18001, () => 0, 'quiet', true), 'a');
  assert.equal(presenceOpacity(state, 18001, true), 1);
  assert.equal(stepPresence(state, ['a','b'], 18002, () => 0, 'quiet'), null);
  assert.equal(state.next, 153002);
});

test('explicit crew commands invite exactly one ally even when ambient visits are off', () => {
  const state = createPresence(0, () => 0);
  assert.equal(invitePresence(state, ['a','b'], 10, () => 0), 'a');
  assert.equal(stepPresence(state, ['a','b'], 11, () => 0, 'off'), 'a');
  assert.equal(stepPresence(state, ['a','b'], 18011, () => 0, 'off'), null);
});
