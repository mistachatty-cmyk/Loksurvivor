import assert from 'node:assert/strict';
import test from 'node:test';
import { CHARACTERS } from '@/game/data/characters';
import { characterUnlocked, createInitialMeta, welcomeTraveler } from '@/game/state/metaStore';

test('the Unknown Traveler joins only those who bring the invite', () => {
  const traveler = CHARACTERS.find((c) => c.id === 'unknown-traveler')!;
  const fresh = createInitialMeta();
  assert.equal(characterUnlocked(traveler, fresh), false);
  assert.equal(welcomeTraveler(fresh, '?x=1'), fresh);
  assert.equal(characterUnlocked(traveler, welcomeTraveler(fresh, '?traveler=1')), true);
});
