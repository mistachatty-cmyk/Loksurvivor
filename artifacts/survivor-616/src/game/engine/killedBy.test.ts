import assert from 'node:assert/strict';
import test from 'node:test';

import { AREAS } from '@/game/data/areas';
import { CHARACTERS } from '@/game/data/characters';
import { ENEMIES_BY_ID } from '@/game/data/enemies';
import { buildResult, createWorld, stepWorld } from '@/game/engine/world';

const neutral = { moveX: 0, moveY: 0, ultimate: false };

test('a run that ends by an enemy hit records which enemy it was, and a clear records none', () => {
  const area = AREAS.find((a) => a.id === 'monroe-strip')!;
  const w = createWorld(area, CHARACTERS[0]!, CHARACTERS[0]!.stats, 616);
  w.player.hp = 1;
  for (let i = 0; i < 30 * 240 && w.outcome === 'running'; i += 1) stepWorld(w, 1 / 30, neutral);
  assert.equal(w.outcome, 'dead', 'a stationary player at 1 hp does not survive');
  assert.ok(w.killedByEnemyId, 'the killer was recorded');
  assert.ok(ENEMIES_BY_ID[w.killedByEnemyId!], `unknown enemy ${w.killedByEnemyId}`);
  const result = buildResult(w);
  assert.equal(result.cleared, false);
  assert.equal(result.killedByEnemyId, w.killedByEnemyId);
  const cleared = buildResult({ ...w, outcome: 'cleared' } as typeof w);
  assert.equal(cleared.killedByEnemyId, undefined);
});
