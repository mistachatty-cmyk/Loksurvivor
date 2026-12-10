import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gameplayCanvasDpr } from './renderScale';

test('4K console canvas never exceeds the 720p backing budget', () => {
  assert.equal(gameplayCanvasDpr(3840, 2160, 2, true), 1 / 3);
  assert.equal(gameplayCanvasDpr(1920, 1080, 1, true), 2 / 3);
  assert.equal(gameplayCanvasDpr(1280, 720, 2, true), 1);
});
test('desktop remains crisp and unusual display ratios are bounded', () => {
  assert.equal(gameplayCanvasDpr(3840, 2160, 3, false), 2);
  assert.equal(gameplayCanvasDpr(1000, 1000, 2, true), 0.72);
  assert.equal(gameplayCanvasDpr(100, 100, NaN, false), 1);
});
