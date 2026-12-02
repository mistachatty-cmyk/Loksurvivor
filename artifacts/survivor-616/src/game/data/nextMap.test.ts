import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AREAS } from './areas';
import { nextMapAfter } from './nextMap';

const get = (id: string) => AREAS.find((a) => a.id === id)!;

test('clearing a map offers the map it unlocks', () => {
  const next = nextMapAfter('monroe-strip', AREAS, AREAS);
  assert.equal(next?.id, 'back-alley');
});

test('a map not yet unlocked is never offered', () => {
  const playable = [get('monroe-strip')];
  assert.equal(nextMapAfter('monroe-strip', AREAS, playable), null);
});

test('uncleared maps come first among several successors', () => {
  const next = nextMapAfter('rooftops', AREAS, AREAS, ['bar-siege']);
  assert.equal(next?.id, 'riverfront');
});

test('2x leads to 2x, endless never shows up and endless runs get none', () => {
  assert.equal(nextMapAfter('monroe-strip-2x', AREAS, AREAS)?.id, 'back-alley-2x');
  for (const a of AREAS) {
    const n = nextMapAfter(a.id, AREAS, AREAS);
    if (a.endless) assert.equal(n, null, a.id);
    else if (n) assert.equal(n.endless, undefined, `${a.id} -> ${n.id}`);
  }
});

test('a map at the end of its chain still moves forward in its category', () => {
  const next = nextMapAfter('riverfront', AREAS, AREAS, ['monroe-strip', 'back-alley', 'rooftops', 'riverfront']);
  assert.ok(next && next.id !== 'riverfront');
});
