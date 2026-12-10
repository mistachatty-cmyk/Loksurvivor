import test from 'node:test';
import assert from 'node:assert/strict';
import { REACTIVE_PALETTES, REACTIVE_KINDS } from './reactivePalettes';
import { SHOP_PALETTES } from './themedPalettes';
import { CHARACTERS } from './characters';
import { getCharacterSkins, resolveCharacterCosmeticPalette } from './characterSkins';
import { paletteValue } from '@/game/sprites/paletteValue';
import { createInitialMeta, reducer } from '@/game/state/metaStore';
import type { SpritePalette } from '@/game/types';

function assertReadable(p: SpritePalette) {
  for (const color of Object.values(p)) assert.match(color, /^#[0-9a-f]{6}$/i);
  assert.ok(paletteValue(p.body) - paletteValue(p.bodyDark) >= 23.5);
  assert.ok(paletteValue(p.accentBright) - paletteValue(p.accent) >= 19.5);
}
test('nine library remix commissions are unique, balanced, and shop-listed', () => {
  assert.equal(REACTIVE_PALETTES.length, 9);
  assert.equal(new Set(REACTIVE_PALETTES.map(p => JSON.stringify(p.palette))).size, 9);
  for (const kind of REACTIVE_KINDS) assert.equal(REACTIVE_PALETTES.filter(p => p.effect?.kind === kind).length, 3);
  for (const p of REACTIVE_PALETTES) {
    assertReadable(p.palette);
    assert.ok(SHOP_PALETTES.includes(p));
    assert.match(p.description, /Remixed from .+ and .+/);
    assert.equal(p.cost, p.tier === 'rare' ? 3 : 4);
  }
});
test('all original fighters have three new personal finishes while original and progression remain intact', () => {
  for (const ch of CHARACTERS) {
    const skins = getCharacterSkins(ch);
    const reactive = skins.filter(s => REACTIVE_KINDS.some(k => k === s.effect?.kind));
    assert.equal(reactive.length, 3);
    assert.deepEqual(skins[0]!.palette, ch.palette);
    for (const s of reactive) {
      assertReadable(s.palette);
      assert.equal(s.palette.skin, ch.palette.skin);
      assert.equal(s.episodeRequired, false);
      assert.notDeepEqual(s.palette, ch.palette);
      const saved = reducer({meta: createInitialMeta(), lastRun: null}, {type:'selectCharacterSkin', characterId: ch.id, skinId: s.id});
      assert.equal(saved.meta.characterSkinByCharacterId[ch.id], s.id);
      assertReadable(resolveCharacterCosmeticPalette(ch, s.id, REACTIVE_PALETTES[0]!.palette, true));
    }
    assert.deepEqual(resolveCharacterCosmeticPalette(ch, skins[0]!.id, REACTIVE_PALETTES[0]!.palette, false), ch.palette);
  }
});
