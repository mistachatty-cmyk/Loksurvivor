import test from 'node:test';
import assert from 'node:assert/strict';
import { GALLERY_COMMISSIONS } from './galleryCommissions';
import { SHOP_PALETTES, THEMED_PALETTES_BY_ID } from './themedPalettes';
import { createInitialMeta, reducer } from '@/game/state/metaStore';

test('twenty new original commissions are distinct, available and priced using the current tiers', () => {
  assert.equal(GALLERY_COMMISSIONS.length, 20);
  assert.equal(new Set(GALLERY_COMMISSIONS.map(p => p.id)).size, 20);
  assert.equal(new Set(GALLERY_COMMISSIONS.map(p => JSON.stringify(p.palette))).size, 20);
  const tiers = new Set<string>();
  for (const p of GALLERY_COMMISSIONS) {
    assert.equal(THEMED_PALETTES_BY_ID[p.id], p);
    assert.ok(SHOP_PALETTES.includes(p));
    assert.equal(p.availability, undefined);
    assert.equal(p.owned, undefined);
    tiers.add(p.tier ?? 'standard');
    for (const color of Object.values(p.palette)) assert.match(color, /^#[0-9a-f]{6}$/i);
    assert.equal(p.cost, { standard: 1, uncommon: 2, rare: 3, legendary: 4 }[p.tier ?? 'standard']);
    if (p.effect) assert.ok(p.effect.intensity > 0 && p.effect.intensity <= 1 && p.effect.speed > 0);
  }
  assert.equal(tiers.size, 4);
  assert.equal(GALLERY_COMMISSIONS.filter(p => p.effect).length, 12);
});

test('every commission can be purchased and equipped once using existing local fallback rules', () => {
  for (const p of GALLERY_COMMISSIONS) {
    const start = { meta: { ...createInitialMeta(), lootTokens: 10 }, lastRun: null };
    assert.equal(reducer(start, { type: 'equipPalette', id: p.id }), start);
    const bought = reducer(start, { type: 'buyPalette', id: p.id });
    assert.equal(bought.meta.lootTokens, 10 - p.cost);
    assert.ok(bought.meta.ownedPaletteIds.includes(p.id));
    assert.equal(reducer(bought, { type: 'buyPalette', id: p.id }), bought);
    assert.equal(reducer(bought, { type: 'equipPalette', id: p.id }).meta.activePaletteId, p.id);
  }
});

test('reserve and brand colors cannot be purchased through the local action', () => {
  const start = { meta: { ...createInitialMeta(), lootTokens: 999 }, lastRun: null };
  for (const palette of Object.values(THEMED_PALETTES_BY_ID).filter(p => p.availability)) {
    assert.equal(reducer(start, { type: 'buyPalette', id: palette.id }), start);
  }
});
