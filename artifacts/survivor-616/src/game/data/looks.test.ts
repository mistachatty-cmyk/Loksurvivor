import assert from 'node:assert/strict';
import test from 'node:test';

import { CHARACTERS } from '@/game/data/characters';
import { ENEMIES } from '@/game/data/enemies';
import { ALL_LOOKS, FORMS, PATTERNS, TRIMS, LOOKS_BY_ID } from '@/game/data/looks';
import { PASS_PALETTES, buildPalette } from '@/game/data/themedPalettes.passes';
import { THEMED_PALETTES } from '@/game/data/themedPalettes';
import { FORM_RECIPES, NO_FORM_ID, NO_PATTERN_ID, NO_TRIM_ID, PATTERN_FNS, TRIM_FNS, styledRig } from '@/game/sprites/rigStyle';
import { humanoidRig } from '@/game/sprites/rigs';
import { createInitialMeta, normalizeMeta, reducer } from '@/game/state/metaStore';

const TIERS = ['standard', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'];
const strip = (id: string, prefix: string) => id.replace(new RegExp(`^${prefix}-`), '');

test('every look record names a real implementation, and every implementation has a record', () => {
  assert.equal(new Set(ALL_LOOKS.map((entry) => entry.id)).size, ALL_LOOKS.length, 'unique ids');
  for (const entry of PATTERNS) if (entry.id !== NO_PATTERN_ID) assert.ok(PATTERN_FNS[strip(entry.id, 'pattern')], entry.id);
  for (const entry of FORMS) if (entry.id !== NO_FORM_ID) assert.ok(FORM_RECIPES[strip(entry.id, 'form')], entry.id);
  for (const entry of TRIMS) if (entry.id !== NO_TRIM_ID) assert.ok(TRIM_FNS[strip(entry.id, 'trim')], entry.id);
  assert.deepEqual(Object.keys(PATTERN_FNS).sort(), PATTERNS.filter((e) => e.id !== NO_PATTERN_ID).map((e) => strip(e.id, 'pattern')).sort());
  assert.deepEqual(Object.keys(FORM_RECIPES).sort(), FORMS.filter((e) => e.id !== NO_FORM_ID).map((e) => strip(e.id, 'form')).sort());
  assert.deepEqual(Object.keys(TRIM_FNS).sort(), TRIMS.filter((e) => e.id !== NO_TRIM_ID).map((e) => strip(e.id, 'trim')).sort());
});

test('every look kind is stocked at every tier except where free stock stands in', () => {
  for (const list of [PATTERNS, FORMS, TRIMS]) {
    const tiers = new Set(list.map((entry) => entry.tier));
    for (const tier of ['standard', 'uncommon', 'rare', 'epic', 'legendary']) assert.ok(tiers.has(tier as never), `${list[1]!.kind} ${tier}`);
  }
  assert.ok(new Set([...PATTERNS, ...FORMS].map((entry) => entry.tier)).has('mythic'));
  assert.ok(PATTERNS.length >= 20 && FORMS.length >= 18 && TRIMS.length >= 16);
  for (const entry of ALL_LOOKS) assert.ok(!/signal/i.test(`${entry.id} ${entry.name} ${entry.description}`), entry.id);
});

test('styling works on every fighter and enemy rig and never touches gameplay data', () => {
  const rigs = [...CHARACTERS.map((c) => c.rig), ...ENEMIES.map((e) => e.rig), humanoidRig({ cape: true, hood: true })];
  const combos = ALL_LOOKS.map((entry) => ({ [entry.kind]: entry.id }));
  for (const rig of rigs) {
    for (const spec of [...combos, { pattern: 'pattern-camo', form: 'form-prism-colossus', trim: 'trim-aurora-weave' }]) {
      const out = styledRig(rig, spec);
      assert.equal(out.pixelHeight, rig.pixelHeight);
      assert.equal(out.anims, rig.anims);
      assert.ok(out.parts.length >= rig.parts.length - 0);
      for (const part of out.parts) {
        for (const n of [part.x, part.y, part.w, part.h]) assert.ok(Number.isFinite(n), `${JSON.stringify(spec)} non-finite part`);
        assert.ok(part.w > 0 && part.h > 0);
      }
      assert.equal(styledRig(rig, spec), out, 'cached: same object so the sprite bake cache keeps hitting');
    }
  }
});

test('the stock look returns the very same rig, and a pattern or trim adds only overlay cells', () => {
  const rig = CHARACTERS[0]!.rig;
  assert.equal(styledRig(rig, undefined), rig);
  assert.equal(styledRig(rig, { pattern: NO_PATTERN_ID, form: NO_FORM_ID, trim: NO_TRIM_ID }), rig);
  const patterned = styledRig(rig, { pattern: 'pattern-plaid' });
  const base = patterned.parts.filter((part) => !part.overlay);
  assert.equal(base.length, rig.parts.length);
  assert.ok(patterned.parts.some((part) => part.overlay));
  const trimmed = styledRig(rig, { trim: 'trim-gilded-frame' });
  assert.ok(trimmed.parts.filter((part) => part.overlay).length > 4);
});

test('overlay cells stay inside the body part they decorate (so trim follows any model)', () => {
  for (const character of CHARACTERS.slice(0, 12)) {
    const rig = styledRig(character.rig, { form: 'form-powerhouse' });
    const out = styledRig(character.rig, { form: 'form-powerhouse', pattern: 'pattern-checker', trim: 'trim-neon-edge' });
    const hosts = rig.parts.filter((part) => ['torso', 'legL', 'legR', 'armL', 'armR', 'head'].includes(part.key));
    for (const cell of out.parts.filter((part) => part.overlay)) {
      assert.ok(hosts.some((host) => host.key === cell.key && cell.x >= host.x && cell.y >= host.y && cell.x + cell.w <= host.x + host.w && cell.y + cell.h <= host.y + host.h), `${character.id} overlay outside host`);
    }
  }
});

test('forms reshape differently per model: a tall form raises a tall rig more than a short one', () => {
  const top = (rig: { parts: { y: number; h: number }[] }) => Math.max(...rig.parts.map((part) => part.y + part.h));
  const short = humanoidRig({ height: 14 });
  const tall = humanoidRig({ height: 28 });
  const gainShort = top(styledRig(short, { form: 'form-tall' })) - top(short);
  const gainTall = top(styledRig(tall, { form: 'form-tall' })) - top(tall);
  assert.ok(gainTall > gainShort, `${gainTall} vs ${gainShort}`);
  const wide = (rig: { parts: { key: string; w: number }[] }) => Math.max(...rig.parts.filter((p) => p.key === 'torso').map((p) => p.w));
  assert.ok(wide(styledRig(short, { form: 'form-powerhouse' })) > wide(short));
});

test('looks are bought with loot tokens, equipped only when owned, and old saves migrate', () => {
  const entry = LOOKS_BY_ID['pattern-camo']!;
  const start = { meta: { ...createInitialMeta(), lootTokens: 10 }, lastRun: null };
  const locked = reducer(start, { type: 'equipLook', id: entry.id });
  assert.equal(locked.meta.activePatternId, NO_PATTERN_ID);
  const bought = reducer(start, { type: 'buyLook', id: entry.id });
  assert.equal(bought.meta.lootTokens, 10 - entry.cost);
  assert.equal(reducer(bought, { type: 'buyLook', id: entry.id }).meta.lootTokens, bought.meta.lootTokens, 'charged once');
  assert.equal(reducer(bought, { type: 'equipLook', id: entry.id }).meta.activePatternId, entry.id);
  const poor = reducer({ meta: { ...createInitialMeta(), lootTokens: 0 }, lastRun: null }, { type: 'buyLook', id: entry.id });
  assert.equal(poor.meta.ownedLookIds.includes(entry.id), false);
  // A form id cannot be equipped into the pattern slot, and bad saved ids fall back to stock.
  const migrated = normalizeMeta({ ...createInitialMeta(), activePatternId: 'form-tall', ownedLookIds: ['form-tall'], activeFormId: 'form-tall' } as never);
  assert.equal(migrated.activePatternId, NO_PATTERN_ID);
  assert.equal(migrated.activeFormId, 'form-tall');
  assert.deepEqual(normalizeMeta({ ...createInitialMeta() } as never).ownedLookIds.slice().sort(), [NO_FORM_ID, NO_PATTERN_ID, NO_TRIM_ID].sort());
});

test('palette passes: 58 new palettes, every tier stocked, most glowing, all hex and unique', () => {
  assert.equal(PASS_PALETTES.length, 58);
  for (const tier of TIERS) assert.ok(PASS_PALETTES.filter((p) => p.tier === tier).length >= 2, tier);
  assert.ok(PASS_PALETTES.filter((p) => p.effect).length >= 50);
  const kinds = new Set(PASS_PALETTES.flatMap((p) => p.effect?.kind ?? []));
  for (const kind of ['neon', 'aurora', 'molten']) assert.ok(kinds.has(kind as never), kind);
  assert.equal(new Set(THEMED_PALETTES.map((p) => p.id)).size, THEMED_PALETTES.length);
  for (const palette of PASS_PALETTES) {
    for (const color of Object.values(palette.palette)) assert.match(color, /^#[0-9a-f]{6}$/);
    assert.ok(palette.effect === undefined || (palette.effect.speed > 0 && palette.effect.intensity > 0 && palette.effect.intensity <= 1));
    assert.ok(!/signal/i.test(`${palette.id} ${palette.name} ${palette.description} ${palette.effect?.label ?? ''}`), palette.id);
  }
  // Higher quality passes use darker ink than the first pass at the same hue.
  const lum = (hex: string) => parseInt(hex.slice(1, 3), 16) + parseInt(hex.slice(3, 5), 16) + parseInt(hex.slice(5, 7), 16);
  assert.ok(lum(buildPalette(200, 'comp', 60, 3).ink) < lum(buildPalette(200, 'comp', 60, 1).ink));
  // Every palette keeps a readable body-to-ink gap.
  for (const palette of PASS_PALETTES) assert.ok(lum(palette.palette.body) - lum(palette.palette.ink) > 60, palette.id);
});
