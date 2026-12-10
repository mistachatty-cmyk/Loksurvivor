import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cyclePath, nextPartyControls, padWanted, pickPath, partyDirection, partyPointerAllowed } from './partyControls';

const opts = [{ id: 'left', dx: -100, dy: 0 }, { id: 'up', dx: 0, dy: -100 }, { id: 'right', dx: 100, dy: 10 }];

test('a push picks the path that lies that way, and a tiny push keeps the choice', () => {
  assert.equal(pickPath(opts, 0.9, 0, 'left'), 'right');
  assert.equal(pickPath(opts, 0, -0.8, 'left'), 'up');
  assert.equal(pickPath(opts, -1, 0.1, 'up'), 'left');
  assert.equal(pickPath(opts, 0.1, 0.1, 'up'), 'up');
  assert.equal(pickPath([], 1, 0, 'x'), 'x');
});

test('cycling loops forwards and backwards', () => {
  assert.equal(cyclePath(opts, 'left'), 'up');
  assert.equal(cyclePath(opts, 'right'), 'left');
  assert.equal(cyclePath(opts, 'left', -1), 'right');
});

test('modes: auto follows the controller, gamepad forces it, touch ignores it', () => {
  assert.equal(padWanted('auto', true), true);
  assert.equal(padWanted('auto', false), false);
  assert.equal(padWanted('pad', false), true);
  assert.equal(padWanted('touch', true), false);
  assert.equal(nextPartyControls('auto'), 'pad');
  assert.equal(nextPartyControls('touch'), 'auto');
});

test('directional steering wins over stale pointer aim, but Touch ignores a connected pad', () => {
  const pad = { connected: true, lx: 0.6, ly: -0.2, down: new Set(['right']) };
  assert.deepEqual(partyDirection('auto', 0, 0, pad), { x: 0.6, y: -0.2 });
  assert.deepEqual(partyDirection('touch', 0, 0, pad), { x: 0, y: 0 });
  assert.deepEqual(partyDirection('auto', -1, 0, pad), { x: -1, y: 0 });
  assert.deepEqual(partyDirection('pad', 0, 0, { ...pad, connected: false }), { x: 0, y: 0 });
  assert.deepEqual(partyDirection('auto', 0, 0, { ...pad, lx: 0, ly: 0 }), { x: 1, y: 0 });
  assert.equal(partyPointerAllowed('pad', true), false);
  assert.equal(partyPointerAllowed('pad', false), true);
  assert.equal(partyPointerAllowed('auto', true), true);
  assert.equal(partyPointerAllowed('touch', true), true);
});
