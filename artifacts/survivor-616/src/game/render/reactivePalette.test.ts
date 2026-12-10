import test from 'node:test';
import assert from 'node:assert/strict';
import { drawReactivePalette, reactivePaletteAmount } from './reactivePalette';
import { REACTIVE_KINDS } from '@/game/data/reactivePalettes';

const amount = (kind: typeof REACTIVE_KINDS[number], now: number, hp = 100, attacking = true, motion = true) =>
  reactivePaletteAmount(kind, now, 330, 100, hp, 100, attacking, 100, motion);

test('dodge folds open then settle, no premature activity or motion when disabled', () => {
  assert.equal(amount('dash-lattice', 50), 0);
  assert.ok(amount('dash-lattice', 200) > amount('dash-lattice', 100));
  assert.ok(amount('dash-lattice', 400) < amount('dash-lattice', 320));
  assert.equal(amount('dash-lattice', 600), 0);
  assert.equal(amount('dash-lattice', 200, 100, true, false), 0);
});
test('vital stitches follow bounded health and attack foil reacts only to current attack', () => {
  assert.equal(amount('vital-thread', 200, 37), .37);
  assert.equal(amount('vital-thread', 200, -30), 0);
  assert.equal(amount('vital-thread', 200, 150), 1);
  assert.equal(amount('vital-thread', 200, 37, false, false), .37);
  assert.equal(amount('strike-foil', 100), 1);
  assert.ok(amount('strike-foil', 200) < 1);
  assert.equal(amount('strike-foil', 400), 0);
  assert.equal(amount('strike-foil', 200, 100, false), 0);
});
test('reactive drawing stays bounded, finite, balanced in canvas state and cheaper in performance mode', () => {
  for (const kind of REACTIVE_KINDS) {
    function render(lowCost: boolean) {
      let depth = 0, strokes = 0;
      const fn = (...args: number[]) => {
        assert.ok(args.every(Number.isFinite));
        assert.ok(args.every(a => Math.abs(a) < 100));
        strokes++;
      };
      const ctx = { save: () => depth++, restore: () => depth--, beginPath: () => {}, closePath: () => {}, stroke: () => {}, fill: () => {}, moveTo: fn, lineTo: fn, fillRect: fn } as unknown as CanvasRenderingContext2D;
      drawReactivePalette(ctx, kind, 20, .7, .8, '#ffffff', '#22ddaa', lowCost);
      assert.equal(depth, 0);
      assert.ok(strokes > 0 && strokes <= 40);
      return strokes;
    }
    assert.ok(render(true) <= render(false));
  }
});
