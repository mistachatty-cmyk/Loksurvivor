import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextInDirection, consoleKeyAction, nextEnabledOption, padIsNeutral } from './consolePad.ts';

test('picks the nearest control in the pressed direction', () => {
  const others = [{ x: 100, y: 0 }, { x: 300, y: 0 }, { x: 0, y: 80 }];
  assert.equal(nextInDirection({ x: 0, y: 0 }, others, 'right'), 0);
  assert.equal(nextInDirection({ x: 0, y: 0 }, others, 'down'), 2);
  assert.equal(nextInDirection({ x: 0, y: 0 }, others, 'up'), -1);
});

test('Xbox virtual button fallback maps navigation but never invents an action for unknown keys', () => {
  assert.equal(consoleKeyAction(195), 'a');
  assert.equal(consoleKeyAction(196), 'b');
  assert.equal(consoleKeyAction(199), 'rb');
  assert.equal(consoleKeyAction(200), 'lb');
  assert.equal(consoleKeyAction(203), 'up');
  assert.equal(consoleKeyAction(206), 'right');
  assert.equal(consoleKeyAction(207), 'start');
  assert.equal(consoleKeyAction(218), undefined);
});

test('controller selects skip disabled options and stop at the ends', () => {
  assert.equal(nextEnabledOption(0, [true,false,true], 1), 2);
  assert.equal(nextEnabledOption(2, [true,false,true], -1), 0);
  assert.equal(nextEnabledOption(2, [true,false,true], 1), 2);
  assert.equal(nextEnabledOption(0, [true,false,false], 1), 0);
});

test('a reconnected pad must release buttons and center both sticks', () => {
  const neutral = {down: new Set<never>(), lx:0, ly:0, rx:0, ry:0};
  assert.equal(padIsNeutral(neutral), true);
  assert.equal(padIsNeutral({...neutral, ly:.6}), false);
  assert.equal(padIsNeutral({...neutral, rx:.3}), false);
  assert.equal(padIsNeutral({...neutral, down:new Set(['a'] as const)}), false);
});
