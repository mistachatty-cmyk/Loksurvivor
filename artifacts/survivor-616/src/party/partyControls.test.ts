import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cyclePath, nextPartyControls, padWanted, pickPath } from './partyControls';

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
