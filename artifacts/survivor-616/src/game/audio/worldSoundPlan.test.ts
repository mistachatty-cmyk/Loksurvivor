import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AREAS } from '@/game/data/areas';
import { ENEMIES } from '@/game/data/enemies';
import { BUDGET, TIMING } from '@lok/sound';
import {
  VOICE_DIGITIZE,
  advanceStride,
  isNightPhase,
  nextChatterDelaySec,
  planAccents,
  soundscapeForArea,
  spatialize,
  voiceForEnemy,
} from './worldSoundPlan';

test('every area gets a soundscape with a bed and something to hear', () => {
  for (const area of AREAS) {
    const s = soundscapeForArea(area);
    const bed = Object.values(s.bed).reduce((a, b) => a + b, 0);
    assert.ok(bed > 0, `${area.id} has a silent bed`);
    assert.ok(Object.keys(s.day).length > 0, `${area.id} has no accents`);
  }
});

test('rain areas rain, roofed areas have no sky birds, docks have water', () => {
  const rain = AREAS.find((a) => a.sky === 'rain')!;
  assert.ok(soundscapeForArea(rain).bed.rain > 0);
  assert.equal(soundscapeForArea(rain).footstep === 'grass', false);
  for (const area of AREAS.filter((a) => a.sky === 'roofed')) {
    const s = soundscapeForArea(area);
    assert.equal(s.day.bird, undefined, area.id);
    assert.equal(s.day.birdFlyby, undefined, area.id);
  }
  const docks = AREAS.find((a) => a.endlessTheme === 'docks');
  if (docks) assert.ok(soundscapeForArea(docks).bed.water > 0);
});

test('accent plans are deterministic, capped and in the window', () => {
  const s = soundscapeForArea(AREAS[0]!);
  const a = planAccents(s, 3, 7, 4, false);
  const b = planAccents(s, 3, 7, 4, false);
  assert.deepEqual(a, b);
  for (let i = 0; i < 50; i += 1) {
    const plan = planAccents(s, 1, i, 4, i % 2 === 0, 0.5);
    assert.ok(plan.length <= BUDGET.maxAccentsPerWindow);
    for (const e of plan) assert.ok(e.at >= 0 && e.at < 4 && e.pan >= -1 && e.pan <= 1);
  }
});

test('a crowded screen thins nature sounds', () => {
  const s = soundscapeForArea(AREAS.find((a) => a.endlessTheme === 'streets') ?? AREAS[0]!);
  let calm = 0;
  let busy = 0;
  for (let i = 0; i < 200; i += 1) {
    calm += planAccents(s, 9, i, 4, false, 0).length;
    busy += planAccents(s, 9, i, 4, false, 1).length;
  }
  assert.ok(busy < calm);
});

test('night is around midnight on the cycle clock', () => {
  assert.equal(isNightPhase(0), true);
  assert.equal(isNightPhase(0.5), false);
  assert.equal(isNightPhase(0.9), true);
});

test('stride lands a step per stride and ignores standing still and teleports', () => {
  const st = { travelled: 0, foot: 0 as 0 | 1 };
  let steps = 0;
  for (let i = 0; i < 100; i += 1) if (advanceStride(st, TIMING.strideUnits / 4)) steps += 1;
  assert.equal(steps, 25);
  assert.equal(advanceStride(st, 0), false);
  assert.equal(advanceStride(st, TIMING.strideUnits * 10), false);
});

test('every enemy has a voice and bosses roar', () => {
  for (const def of ENEMIES) {
    const v = voiceForEnemy(def);
    assert.ok(v.length > 0);
    if (def.family === 'Boss') assert.equal(v, 'roar', def.id);
  }
  assert.equal(voiceForEnemy({ family: 'bat', name: 'X' }), 'screech');
  assert.equal(voiceForEnemy({ family: 'mechanical', name: 'X' }), 'servo');
  assert.equal(voiceForEnemy({ family: 'blob', name: 'X' }), 'gurgle');
});

test('chatter never floods and falls off with distance', () => {
  for (const n of [0, 1, 10, 1000]) assert.ok(nextChatterDelaySec(n, 0) >= 0.7);
  const near = spatialize(10, 0);
  const far = spatialize(400, 0);
  assert.ok(near.gain > far.gain);
  assert.ok(far.pan > 0 && spatialize(-200, 0).pan < 0);
  assert.equal(spatialize(5000, 0).gain, 0);
});

test('616 is a digital dystopia: no crowds, digitized nature, drones and a PA for nobody', () => {
  for (const area of AREAS) {
    const s = soundscapeForArea(area);
    assert.equal(s.style, 'digital-dystopia', area.id);
    assert.ok((s.digitize ?? 0) > 0, `${area.id} sounds organic`);
    assert.equal(s.day.murmur, undefined, `${area.id} has a crowd`);
  }
  const streets = soundscapeForArea(AREAS.find((a) => a.endlessTheme === 'streets')!);
  assert.ok((streets.day.drone ?? 0) > 0 && (streets.day.broadcast ?? 0) > 0);
  assert.ok(streets.bed.data > 0);
});

test('people are the least digitized voices, glitch-born ones carry it in the recipe', () => {
  assert.ok(VOICE_DIGITIZE.grunt < VOICE_DIGITIZE.growl);
  assert.equal(VOICE_DIGITIZE.glitch, 0);
});
