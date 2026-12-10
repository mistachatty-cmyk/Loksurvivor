import test from 'node:test';
import assert from 'node:assert/strict';
import { CHARACTERS } from '@/game/data/characters';
import { movementClip } from '@/game/sprites/movementMotion';
import { workshopPortraitFit } from './portraitFit';

test('the original roster fits idle and attack into a stable shared cosmetic preview footprint', () => {
  for (const { id, rig } of CHARACTERS) {
    if (rig.studioV3?.approvalState === 'approved') continue;
    for (const size of [72, 158]) {
      const fit = workshopPortraitFit(rig, ['idle', 'attack'], size);
      assert.ok(Number.isFinite(fit.scale) && fit.scale > 0, id);
      for (const anim of ['idle', 'attack'] as const) for (const frame of movementClip(rig, anim).frames) {
        for (const part of rig.parts) {
          const d = frame[part.key];
          const x = part.x + (d?.dx ?? 0), y = part.y + (d?.dy ?? 0);
          const w = Math.max(1, part.w + (part.lockSize ? 0 : d?.dw ?? 0));
          const h = Math.max(1, part.h + (part.lockSize ? 0 : d?.dh ?? 0));
          assert.ok(size / 2 + x * fit.scale >= 0 && size / 2 + (x + w) * fit.scale <= size, id);
          assert.ok(fit.baseline - (y + h) * fit.scale >= -0.00001 && fit.baseline - y * fit.scale <= size, id);
        }
      }
    }
  }
});
