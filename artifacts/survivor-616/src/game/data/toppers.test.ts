import assert from 'node:assert/strict';
import test from 'node:test';

import { CHARACTERS } from '@/game/data/characters';
import { ENEMIES } from '@/game/data/enemies';
import { NO_TOPPER_ID, TOPPERS, floatTopperStyle } from '@/game/data/toppers';
import { drawFloatTopper } from '@/game/render/topper';
import { ATTACHED_TOPPER_FNS, styledRig } from '@/game/sprites/rigStyle';
import { LOKTOKEN_ONLY_KINDS } from '@/lib/lokStoreCatalog';
import { createInitialMeta, normalizeMeta, reducer } from '@/game/state/metaStore';

test('toppers: unique ids, every tier stocked, no banned word, both modes present', () => {
  assert.equal(new Set(TOPPERS.map((entry) => entry.id)).size, TOPPERS.length);
  const tiers = new Set(TOPPERS.map((entry) => entry.tier));
  for (const tier of ['uncommon', 'rare', 'epic', 'legendary', 'mythic']) assert.ok(tiers.has(tier as never), tier);
  assert.ok(TOPPERS.filter((entry) => entry.mode === 'float').length >= 12 && TOPPERS.filter((entry) => entry.mode === 'attached').length >= 12);
  for (const entry of TOPPERS) assert.ok(!/signal/i.test(`${entry.id} ${entry.name} ${entry.description}`), entry.id);
});

test('every attached topper has a rig implementation and every float topper draws without error', () => {
  for (const entry of TOPPERS.filter((e) => e.mode === 'attached' && e.id !== NO_TOPPER_ID)) assert.ok(ATTACHED_TOPPER_FNS[entry.id.replace(/^topper-/, '')], entry.id);
  const calls: string[] = [];
  const ctx = new Proxy({}, { get: (_t, key) => (key === 'canvas' ? {} : (...args: unknown[]) => { calls.push(String(key)); return args; }), set: () => true }) as unknown as CanvasRenderingContext2D;
  const pal = { ink: '#000000', body: '#111111', bodyDark: '#222222', accent: '#333333', accentBright: '#444444', skin: '#555555', glow: '#666666' };
  for (const entry of TOPPERS.filter((e) => e.mode === 'float')) {
    const before = calls.length;
    for (const motion of [true, false]) drawFloatTopper(ctx, floatTopperStyle(entry.id)!, 1.7, pal, motion, 0.5);
    assert.ok(calls.length > before + 4, `${entry.id} drew nothing`);
  }
  assert.equal(floatTopperStyle(NO_TOPPER_ID), undefined);
});

test('attached toppers sit on top of the head of every fighter and enemy, whatever its shape', () => {
  for (const rig of [...CHARACTERS.map((c) => c.rig), ...ENEMIES.map((e) => e.rig)]) {
    const base = styledRig(rig, { form: 'form-tall' });
    const headTop = Math.max(...base.parts.filter((p) => p.key === 'head').map((p) => p.y + p.h), -Infinity);
    for (const entry of TOPPERS.filter((e) => e.mode === 'attached' && e.id !== NO_TOPPER_ID)) {
      const out = styledRig(rig, { form: 'form-tall', topper: entry.id });
      const added = out.parts.slice(base.parts.length);
      assert.ok(added.length >= 3, `${entry.id} added parts`);
      assert.ok(added.every((p) => p.w > 0 && p.h > 0 && Number.isFinite(p.x) && Number.isFinite(p.y)));
      assert.ok(!Number.isFinite(headTop) || Math.min(...added.map((p) => p.y)) >= headTop - 3, `${entry.id} rises from the head top`);
    }
    assert.equal(styledRig(rig, { topper: 'topper-petal-drift' }), rig, 'a floating topper never changes the rig');
  }
});

test('toppers are LokToken-only: no loot-token buy path, and ownership comes from a grant', () => {
  assert.ok(LOKTOKEN_ONLY_KINDS.has('topper'));
  const entry = TOPPERS.find((e) => e.id === 'topper-tiara')!;
  const start = { meta: { ...createInitialMeta(), lootTokens: 9999 }, lastRun: null };
  assert.equal(reducer(start, { type: 'equipTopper', id: entry.id }).meta.activeTopperId, NO_TOPPER_ID, 'locked until granted');
  const granted = reducer(start, { type: 'grantTopper', id: entry.id });
  assert.equal(granted.meta.lootTokens, 9999, 'granting never touches loot tokens');
  assert.equal(reducer(granted, { type: 'equipTopper', id: entry.id }).meta.activeTopperId, entry.id);
  assert.equal(reducer(start, { type: 'grantTopper', id: 'nope' }).meta.ownedTopperIds.length, 1);
  const bad = normalizeMeta({ ...createInitialMeta(), ownedTopperIds: [], activeTopperId: 'topper-tiara' } as never);
  assert.equal(bad.activeTopperId, NO_TOPPER_ID);
  assert.ok(bad.ownedTopperIds.includes(NO_TOPPER_ID));
});
