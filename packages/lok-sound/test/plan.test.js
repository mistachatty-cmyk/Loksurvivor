import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BUDGET, MIX, TIMING, WORLD_STYLES,
  planAccents, advanceStride, nextChatterDelaySec, spatialize, isNightPhase,
  bedLevelFor, canBeatLock, snapToGrid,
} from '../src/index.js';

const scape = { id: 't', bed: { wind: 1, rain: 0, water: 0, hum: 0, buzz: 0, room: 0, data: 0 }, day: { bird: 6, drip: 6, glitch: 6 }, footstep: 'concrete' };

test('plans are deterministic, capped and inside the window', () => {
  assert.deepEqual(planAccents(scape, 3, 7, 4, false), planAccents(scape, 3, 7, 4, false));
  for (let i = 0; i < 40; i += 1) {
    const p = planAccents(scape, 1, i, 4, false, 0.5);
    assert.ok(p.length <= BUDGET.maxAccentsPerWindow);
    for (const e of p) assert.ok(e.at >= 0 && e.at < 4);
  }
});

test('combat thins accents', () => {
  let calm = 0, busy = 0;
  for (let i = 0; i < 200; i += 1) { calm += planAccents(scape, 9, i, 4, false, 0).length; busy += planAccents(scape, 9, i, 4, false, 1).length; }
  assert.ok(busy < calm);
});

test('stride, chatter, spatial and night rules', () => {
  const st = { travelled: 0, foot: 0 };
  let steps = 0;
  for (let i = 0; i < 100; i += 1) if (advanceStride(st, TIMING.strideUnits / 4)) steps += 1;
  assert.equal(steps, 25);
  assert.equal(advanceStride(st, TIMING.strideUnits * 10), false);
  for (const n of [0, 5, 5000]) assert.ok(nextChatterDelaySec(n, 0) >= BUDGET.minChatterSec);
  assert.ok(spatialize(10, 0).gain > spatialize(300, 0).gain);
  assert.equal(spatialize(9999, 0).gain, 0);
  assert.ok(isNightPhase(0) && !isNightPhase(0.5));
});

test('the bed breathes against the music', () => {
  assert.equal(bedLevelFor(false, 0), MIX.bedSolo);
  assert.ok(bedLevelFor(true, 0) > bedLevelFor(true, 0.8));
  assert.ok(bedLevelFor(true, 1) >= MIX.bedUnderMusic - 1e-9);
  assert.ok(bedLevelFor(true, 0) < MIX.bedSolo);
});

test('beat lock only with a trustworthy clock, and only forward within the wait limit', () => {
  assert.equal(canBeatLock({ bpm: 120, phase: 0, confidence: 0.2 }), false);
  const frame = { bpm: 120, phase: 0.25, confidence: 0.9 }; // half beat = 0.25 s, 0.125 s into it... phase*2%1 = .5
  const now = 10;
  const snapped = snapToGrid(10.01, now, frame, 2);
  assert.ok(snapped >= 10.01 && snapped - 10.01 <= TIMING.maxBeatWaitSec);
  // grid points are 0.25 s apart starting at now + 0.125
  assert.ok(Math.abs(((snapped - (now + 0.125)) / 0.25) % 1) < 1e-6);
  assert.equal(snapToGrid(10.01, now, { bpm: 0, phase: 0, confidence: 1 }), 10.01);
});

test('styles: 616 is digital, Queens N Kings is clean', () => {
  assert.ok(WORLD_STYLES['digital-dystopia'].creatureDigitize > 0.4);
  assert.equal(WORLD_STYLES['medieval-realm'].digitize, 0);
});
