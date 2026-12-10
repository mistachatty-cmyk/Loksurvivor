import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FixedFrameClock, safeFrameDelta, consumeStepRequest } from './fixedFrame';

test('120 Hz input waits for the next simulation step and fires exactly once', () => {
  const clock = new FixedFrameClock(1 / 60, 6);
  const request = { current: true };
  clock.add(1 / 120);
  assert.equal(clock.takeStep(), false);
  assert.equal(request.current, true);
  clock.add(1 / 120);
  assert.equal(clock.takeStep(), true);
  assert.equal(consumeStepRequest(request), true);
  clock.add(1 / 30);
  assert.equal(clock.takeStep(), true);
  assert.equal(consumeStepRequest(request), false);
  assert.equal(clock.takeStep(), true);
  assert.equal(clock.takeStep(), false);
});

test('stalls are bounded and pause discards leftover time', () => {
  const clock = new FixedFrameClock(1 / 60, 6);
  clock.add(20);
  let steps = 0;
  while (clock.takeStep()) steps++;
  assert.equal(steps, 6);
  clock.add(1 / 120);
  clock.reset();
  clock.add(1 / 120);
  assert.equal(clock.takeStep(), false);
});

test('invalid or reversed frame timestamps never poison simulation', () => {
  assert.equal(safeFrameDelta(5, 10), 0);
  assert.equal(safeFrameDelta(Infinity, 0), 0);
  assert.equal(safeFrameDelta(1000, 0), 0.1);
  assert.equal(safeFrameDelta(25, 10), 0.015);
});
