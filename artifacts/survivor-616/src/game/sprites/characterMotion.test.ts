import assert from 'node:assert/strict';
import test from 'node:test';
import { CHARACTERS_BY_ID } from '@/game/data/characters';
import { frameIndex, portraitFrameIndex } from '@/game/render/sprite';
import { portraitFitScale } from '@/game/render/portraitFit';
import { humanoidRig } from '@/game/sprites/rigs';
import { CHARACTER_MOTION_IDS, cuePrimaryAttackAnimation, refineCharacterMotion } from './characterMotion';
import type { AnimName } from '@/game/types';

test('motion changes clips without changing the original authored parts, base height or source rig', () => {
  const base = humanoidRig({ height: 22, halo: true });
  const before = JSON.stringify(base);
  const result = refineCharacterMotion('shade', base);
  assert.equal(result.parts, base.parts);
  assert.equal(result.pixelHeight, base.pixelHeight);
  assert.equal(JSON.stringify(base), before);
  assert.equal(refineCharacterMotion('unknown', base), base);
});

test('twelve operators retain distinct restrained idle and 280ms attacks', () => {
  assert.equal(CHARACTER_MOTION_IDS.length, 12);
  const idle = new Set<string>();
  const attack = new Set<string>();
  for (const id of CHARACTER_MOTION_IDS) {
    const { rig } = CHARACTERS_BY_ID[id]!;
    idle.add(JSON.stringify(rig.anims.idle));
    attack.add(JSON.stringify(rig.anims.attack));
    assert.equal(rig.anims.attack.frameMs * rig.anims.attack.frames.length, 280);
    assert.equal(rig.anims.attack.loop, false);
    assert.deepEqual(rig.anims.attack.frames.at(-1), {});
    assert.equal(rig.anims.idle.loop, true);
    assert.ok(rig.anims.idle.frames.length >= 8);
    for (const frame of rig.anims.idle.frames)
      for (const delta of Object.values(frame))
        assert.ok(Object.values(delta).every(n => Number.isInteger(n) && Math.abs(n) <= 2));
    for (const anim of ['idle', 'walk', 'attack', 'hurt'] as const) {
      const scale = portraitFitScale(rig, anim, 96);
      assert.ok(scale > 0);
      const head = rig.parts.find(p => p.key === 'head')!;
      const face = rig.parts.find(p => p.key === 'face')!;
      for (const frame of rig.anims[anim].frames) {
        assert.equal(frame.face?.dx ?? 0, frame.head?.dx ?? 0);
        const faceY = face.y + (frame.face?.dy ?? 0);
        const headY = head.y + (frame.head?.dy ?? 0);
        assert.ok(faceY >= headY && faceY + face.h <= headY + head.h + (frame.head?.dh ?? 0));
      }
    }
  }
  assert.equal(idle.size, 12);
  assert.equal(attack.size, 12);
});

test('walking feet remain attached to the torso instead of overlapping', () => {
  for (const id of CHARACTER_MOTION_IDS) {
    if (id === 'masky') continue;
    const rig = CHARACTERS_BY_ID[id]!.rig;
    for (const frame of rig.anims.walk.frames) {
      for (const leg of rig.parts.filter(p => p.key === 'legL' || p.key === 'legR' || (id.startsWith('llama') && (p.key === 'armL' || p.key === 'armR')))) {
        const d = frame[leg.key];
        assert.equal((d?.dy ?? 0) + (d?.dh ?? 0), 0);
        assert.equal(d?.dx ?? 0, 0);
      }
    }
  }
});

test('portrait frame gating removes repeated redraws while retaining every changed frame', () => {
  let total = 0;
  const baseline = 600 * CHARACTER_MOTION_IDS.length;
  for (const id of CHARACTER_MOTION_IDS) {
    const rig = CHARACTERS_BY_ID[id]!.rig;
    let previous = -1;
    for (let tick = 0; tick < 600; tick++) {
      const frame = portraitFrameIndex(rig, 'idle', tick * 1000 / 60);
      assert.equal(frame, frameIndex(rig, 'idle', tick * 1000 / 60));
      if (frame !== previous) { total++; previous = frame; }
    }
    assert.equal(frameIndex(rig, 'attack', 10000), 3);
    assert.equal(frameIndex(rig, 'attack', -100), 0);
  }
  assert.ok(total < baseline * 0.13, `redraws ${total}/${baseline}`);
  console.log(`Portrait redraws for 12 idle operators, 10 s at 60 Hz: ${total}/${baseline}`);
});

test('continuous weapons cannot restart attacks or interrupt hurt and death', () => {
  const actor: {anim: AnimName; animStartedAt: number} = { anim: 'idle', animStartedAt: 0 };
  assert.ok(cuePrimaryAttackAnimation(actor, 100));
  assert.equal(actor.anim, 'attack');
  for (const anim of ['attack', 'hurt', 'death'] as const) {
    actor.anim = anim;
    assert.equal(cuePrimaryAttackAnimation(actor, 150), false);
    assert.equal(actor.animStartedAt, 100);
  }
  actor.anim = 'walk';
  assert.ok(cuePrimaryAttackAnimation(actor, 400));
});
