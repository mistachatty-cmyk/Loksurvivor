import assert from 'node:assert/strict';
import test from 'node:test';
import { createChestLatch, advanceChestLatch, isChestLatchAligned, CHEST_LATCH_STEPS } from './chestLatch';

test('the fictional lock is repeatable within a chest window and starts unsolved', () => {
  for (let window = 0; window < 100; window++) {
    const lock = createChestLatch(window);
    assert.deepEqual(lock, createChestLatch(window));
    assert.equal(lock.targets.length, 3);
    assert.ok(lock.targets.every(v => v > 0 && v < CHEST_LATCH_STEPS));
    assert.equal(isChestLatchAligned(lock), false);
    let current = lock;
    for (const [i, target] of lock.targets.entries()) {
      for (let n = 0; n < target; n++) current = advanceChestLatch(current, i);
    }
    assert.equal(isChestLatchAligned(current), true);
    assert.deepEqual(lock.positions, [0, 0, 0]);
    assert.equal(advanceChestLatch(current, 0), current);
  }
});

test('invalid controls and already aligned individual dials cannot undo progress', () => {
  const initial = createChestLatch(10);
  assert.equal(advanceChestLatch(initial, -1), initial);
  assert.equal(advanceChestLatch(initial, 3), initial);
  assert.equal(advanceChestLatch(initial, 0.5), initial);
  let current = initial;
  for (let n = 0; n < initial.targets[1]!; n++) current = advanceChestLatch(current, 1);
  assert.equal(advanceChestLatch(current, 1), current);
  assert.equal(isChestLatchAligned(current), false);
});
