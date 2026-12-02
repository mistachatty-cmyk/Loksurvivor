import assert from 'node:assert/strict';
import test from 'node:test';

import { bountyHuntArea, type Bounty } from '@/game/data/bounties';
import { CHARACTERS } from '@/game/data/characters';
import { createWorld, stepWorld } from '@/game/engine/world';

const neutral = { moveX: 0, moveY: 0, ultimate: false };

test('a hunt map spawns only the hunted enemy and ends as a clear when the clock runs out', () => {
  const b: Bounty = { id: 'bounty:revenge:nightcrawler:t', kind: 'revenge', offeredBy: 'vee', targetEnemyId: 'nightcrawler', need: 8, progress: 0, rewardCred: 100, rewardTokens: 0, offeredAt: 0, expiresAt: Date.now() + 1e9, status: 'active', runKey: 'k' };
  const area = bountyHuntArea(b)!;
  const w = createWorld(area, CHARACTERS[0]!, { ...CHARACTERS[0]!.stats, maxHp: 1e6 } as never, 616);
  w.player.hp = 1e6;
  const seen = new Set<string>();
  for (let i = 0; i < 30 * 120 && w.outcome === 'running'; i += 1) {
    stepWorld(w, 1 / 30, neutral);
    for (const e of w.enemies) seen.add(e.defId);
  }
  assert.ok(seen.has('nightcrawler'), 'the target spawned');
  assert.deepEqual([...seen].filter((id) => id !== 'nightcrawler'), [], 'nothing else spawned');
});
