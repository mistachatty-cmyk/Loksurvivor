import assert from 'node:assert/strict';
import test from 'node:test';
import { buildOperatorRig, generateOperatorDesign } from '@/game/data/operatorForge';
import { CHARACTERS_BY_ID } from '@/game/data/characters';
import { portraitFitScale, workshopPortraitFit } from '@/game/render/portraitFit';
import { frameIndex } from '@/game/render/sprite';
import { movementClip, playerMovementAnim, dashPoseElapsed, studioMovementAnim } from './movementMotion';

test('dash and crouch poses preserve the five editable Studio clips, with style-specific movement', () => {
  const design = generateOperatorDesign('movement-art');
  design.look.held = 'wardstaff';
  design.look.top = 'scarf';
  design.look.back = 'cape';
  const rig = buildOperatorRig({ ...design, motion: 'staff', heldHand: 'left' });
  const agile = buildOperatorRig({ ...design, motion: 'agile' });
  assert.deepEqual(Object.keys(rig.anims), ['idle', 'walk', 'attack', 'hurt', 'death']);
  const dash = movementClip(rig, 'dash');
  assert.equal(dash.frameMs * dash.frames.length, 180);
  assert.equal(dash.loop, false);
  assert.deepEqual(dash.frames.at(-1), {});
  assert.notDeepEqual(dash, movementClip(agile, 'dash'));
  const crouch = movementClip(rig, 'crouch');
  assert.ok(crouch.frames.at(-1)!.head!.dy! < 0);
  assert.equal(crouch.loop, false);
  for (const frame of [...dash.frames, ...crouch.frames]) {
    if (frame.armL) assert.equal(frame.gripL?.dx, frame.armL.dx ?? 0);
    assert.equal(frame.eyes?.dy ?? 0, frame.head?.dy ?? 0);
  }
  assert.ok(dash.frames.some(f => f.cloth?.dx !== undefined && f.cloth.dx < 0));
  assert.ok(portraitFitScale(rig, 'dash', 208) > 0);
  assert.equal(frameIndex(rig, 'dash', 1800), 3);
  assert.equal(frameIndex(rig, 'dash', 45), 1);
  assert.equal(movementClip(CHARACTERS_BY_ID.shade!.rig, 'dash').frames.length, 4);
});

test('existing dash state selects the visual pose only during live, non-falling movement', () => {
  assert.equal(playerMovementAnim('attack', true, false, true, 200, 100), 'dash');
  assert.equal(playerMovementAnim('attack', true, false, false, 200, 100), 'attack');
  assert.equal(playerMovementAnim('hurt', true, true, true, 200, 100), 'hurt');
  assert.equal(playerMovementAnim('hurt', true, false, true, 200, 100), 'hurt');
  assert.equal(playerMovementAnim('death', false, false, true, 200, 100), 'death');
  assert.equal(playerMovementAnim('walk', true, false, true, 200, 200), 'walk');
  assert.equal(dashPoseElapsed(165, 0, 330), 90);
  assert.equal(dashPoseElapsed(90, 0, 180), 90);
  assert.equal(dashPoseElapsed(200, 0, 180), 180);
  assert.equal(studioMovementAnim('dash'), 'walk');
  assert.equal(studioMovementAnim('crouch'), 'idle');
});

test('common workshop baseline fits the entire seven-action pose library without miniature standing portraits', () => {
  const design = generateOperatorDesign('movement-art');
  design.look.held = 'wardstaff';
  design.look.back = 'cape';
  design.look.top = 'scarf';
  const rig = buildOperatorRig({ ...design, motion: 'staff' });
  const anims = ['idle', 'walk', 'attack', 'dash', 'crouch', 'hurt', 'death'] as const;
  const fit = workshopPortraitFit(rig, anims, 208);
  assert.ok(fit.scale > portraitFitScale(rig, 'death', 208));
  assert.ok(fit.scale * rig.pixelHeight > 100);
  for (const anim of anims) for (const frame of movementClip(rig, anim).frames) for (const part of rig.parts) {
    const d = frame[part.key];
    const y = part.y + (d?.dy ?? 0), h = Math.max(1, part.h + (part.lockSize ? 0 : d?.dh ?? 0));
    assert.ok(fit.baseline - (y + h) * fit.scale >= 0);
    assert.ok(fit.baseline - y * fit.scale <= 208);
  }
});
