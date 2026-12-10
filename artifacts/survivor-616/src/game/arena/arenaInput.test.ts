import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ArenaPadSeats, readArenaInputs } from './arenaInput';

const pad = (x: number, y: number) => ({ axes: [x, y] });
test('a single controller drives the online or crew player', () => {
  assert.deepEqual(readArenaInputs(new Set(), 1, [pad(1, 0)]), [{ moveX: 1, moveY: 0 }]);
});
test('two console controllers drive the first two seats independently', () => {
  assert.deepEqual(readArenaInputs(new Set(), 2, [pad(1, 0), pad(0, -1)]), [{ moveX: 1, moveY: 0 }, { moveX: 0, moveY: -1 }]);
});
test('mixed four-seat matches keep the two original keyboard seats', () => {
  assert.deepEqual(readArenaInputs(new Set(['w', 'l']), 4, [pad(-1, 0), pad(0, 1)]), [
    { moveX: 0, moveY: -1 }, { moveX: 1, moveY: 0 }, { moveX: -1, moveY: 0 }, { moveX: 0, moveY: 1 },
  ]);
});
test('four controllers occupy all four seats and idle pad allows keyboard fallback', () => {
  const result = readArenaInputs(new Set(['w']), 4, [pad(0, 0), pad(1, 0), pad(0, 1), pad(-1, 0)]);
  assert.deepEqual(result, [{ moveX: 0, moveY: -1 }, { moveX: 1, moveY: 0 }, { moveX: 0, moveY: 1 }, { moveX: -1, moveY: 0 }]);
});

test('disconnect and reconnect preserve local controller seat identity', () => {
  const seats = new ArenaPadSeats();
  const first = { ...pad(1, 0), index: 0 };
  const second = { ...pad(0, -1), index: 1 };
  readArenaInputs(new Set(), 2, [first, second], seats);
  assert.deepEqual(readArenaInputs(new Set(), 2, [second], seats), [{ moveX: 0, moveY: 0 }, { moveX: 0, moveY: -1 }]);
  assert.deepEqual(readArenaInputs(new Set(), 2, [second, first], seats), [{ moveX: 1, moveY: 0 }, { moveX: 0, moveY: -1 }]);
});

test('arena accepts D-pad movement as an alternative to analog sticks', () => {
  const buttons = Array.from({ length: 16 }, (_, i) => ({ pressed: i === 14, touched: false, value: i === 14 ? 1 : 0 }));
  assert.deepEqual(readArenaInputs(new Set(), 1, [{ axes: [0, 0], buttons }]), [{ moveX: -1, moveY: 0 }]);
});
