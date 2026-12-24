import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AREAS } from '@/game/data/areas';
import { CHARACTERS } from '@/game/data/characters';
import { WALK_ALONGS } from '@/game/data/walkAlongs';
import { createWorld, stepWorld } from '@/game/engine/world';

const idle = { moveX: 0.6, moveY: 0.2, ultimate: false };
const make = (kindId: string, empowered: boolean) => createWorld(
  AREAS[0]!, CHARACTERS[0]!, CHARACTERS[0]!.stats, 616, undefined, undefined, undefined, undefined,
  { walkAlong: { kindId, empowered } },
);

test('every walk-along survives a long stretch of a real run', () => {
  for (const def of WALK_ALONGS) {
    for (const empowered of [false, true]) {
      const w = make(def.kindId, empowered);
      w.player.maxHp = w.player.hp = 1e9;
      for (let i = 0; i < 60 * 45; i += 1) stepWorld(w, 1 / 60, idle);
      assert.ok(Number.isFinite(w.walkAlong!.x) && Number.isFinite(w.walkAlong!.y), def.kindId);
      assert.ok(w.enemies.every((e) => Number.isFinite(e.x) && Number.isFinite(e.y)), def.kindId);
    }
  }
});
