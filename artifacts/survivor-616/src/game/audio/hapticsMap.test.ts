import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SFX_CUE_BASE } from './sfxCues';
import { SFX_HAPTICS, hapticForSfx } from './hapticsMap';

test('every sound cue has a decided feel (a cue or an explicit none)', () => {
  for (const id of Object.keys(SFX_CUE_BASE)) assert.ok(id in SFX_HAPTICS, id);
});

test('plain hits are lighter than crits, and boss kills are the biggest moment', () => {
  assert.ok(SFX_HAPTICS.hit!.intensity < SFX_HAPTICS.critHit!.intensity);
  assert.equal(SFX_HAPTICS.bossKill!.cue, 'bigKill');
  assert.equal(SFX_HAPTICS.playerHurt!.cue, 'hurt');
});

test('on-beat lands a little harder, never over 1', () => {
  assert.ok(hapticForSfx('hit', true)!.intensity > hapticForSfx('hit', false)!.intensity);
  assert.ok(hapticForSfx('ultimate', true)!.intensity <= 1);
  assert.equal(hapticForSfx('meow'), null);
});
