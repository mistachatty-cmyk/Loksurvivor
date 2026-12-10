import assert from 'node:assert/strict';
import test from 'node:test';
import { CHARACTERS_BY_ID } from '@/game/data/characters';
import { quadrupedRig, serpentRig } from './rigs';
import { CREATURE_MOVEMENT_IDS, refineCreatureMovement } from './creatureMotion';
import { movementClip } from './movementMotion';

test('creature-specific movement keeps authored geometry, Studio clips and recovery intact', () => {
  const base = quadrupedRig();
  const before = JSON.stringify(base);
  const next = refineCreatureMovement('llamaste', base);
  assert.equal(next.parts, base.parts);
  assert.equal(next.anims, base.anims);
  assert.equal(JSON.stringify(base), before);
  assert.equal(refineCreatureMovement('shade', base), base);
  assert.equal(CREATURE_MOVEMENT_IDS.length, 13);
  const launches = new Set<string>();
  for (const id of CREATURE_MOVEMENT_IDS) {
    const r = CHARACTERS_BY_ID[id]!.rig;
    const expected = refineCreatureMovement(id, r);
    assert.deepEqual(r.movement, expected.movement, id);
    const dash = movementClip(r, 'dash');
    assert.equal(dash.frameMs * dash.frames.length, 180);
    assert.deepEqual(dash.frames.at(-1), {});
    launches.add(JSON.stringify(dash.frames[1]));
    for (const f of [...dash.frames, ...movementClip(r, 'crouch').frames]) {
      assert.equal(f.head?.dx ?? 0, f.face?.dx ?? 0, id);
      assert.equal(f.head?.dy ?? 0, f.face?.dy ?? 0, id);
    }
  }
  assert.equal(launches.size, 8);
});

test('four hooves move in diagonal pairs; swimmers undulate instead of inventing footsteps', () => {
  const quadruped = movementClip(refineCreatureMovement('llamaste', quadrupedRig()), 'dash').frames[1]!;
  assert.deepEqual(quadruped.legL, quadruped.armR);
  assert.deepEqual(quadruped.legR, quadruped.armL);
  assert.notEqual(quadruped.legL!.dx, quadruped.legR!.dx);
  const serpent = movementClip(refineCreatureMovement('sleet', serpentRig()), 'dash').frames[1]!;
  assert.notEqual(serpent.legL!.dy, serpent.legR!.dy);
  assert.equal(serpent.legL!.dh, undefined);
  assert.equal(serpent.legR!.dh, undefined);
  const wheel = movementClip(CHARACTERS_BY_ID.mawheel!.rig, 'dash').frames[1]!;
  assert.equal(wheel.legL, undefined);
  assert.equal(wheel.legR, undefined);
});
