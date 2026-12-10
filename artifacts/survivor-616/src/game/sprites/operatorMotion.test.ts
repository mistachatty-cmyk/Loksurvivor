import assert from 'node:assert/strict';
import test from 'node:test';
import { buildOperatorRig, generateOperatorDesign, normalizeDesign, generateForgedOperator, exportForgedOperator, importForgedOperator } from '@/game/data/operatorForge';
import { applyOperatorMotion, FORGE_MOTIONS } from './operatorMotion';
import { humanoidRig } from './rigs';

test('reusable motion styles preserve original geometry and have distinct timed poses', () => {
  const base = humanoidRig({ height: 22, width: 10 });
  const idle = new Set<string>(), attacks = new Set<string>();
  for (const motion of FORGE_MOTIONS) {
    const r = applyOperatorMotion(base, motion.id);
    assert.strictEqual(r.parts, base.parts);
    assert.equal(r.pixelHeight, base.pixelHeight);
    assert.equal(r.anims.idle.frames.length, 8);
    assert.equal(r.anims.attack.frameMs * r.anims.attack.frames.length, 280);
    assert.deepEqual(r.anims.attack.frames.at(-1), {});
    idle.add(JSON.stringify(r.anims.idle));
    attacks.add(JSON.stringify(r.anims.attack));
  }
  assert.equal(idle.size, FORGE_MOTIONS.length);
  assert.equal(attacks.size, FORGE_MOTIONS.length);
});

test('motion is optional for existing Forge saves and chosen styles survive normalization', () => {
  const design = generateOperatorDesign('reusable-parts');
  const legacy = normalizeDesign(design);
  assert.equal(legacy.motion, undefined);
  const withMotion = normalizeDesign({ ...design, motion: 'caster' });
  assert.equal(withMotion.motion, 'caster');
  assert.equal(normalizeDesign({ ...design, motion: 'invalid' }).motion, undefined);
  const rig = buildOperatorRig(withMotion);
  assert.ok(rig.parts.some(p => p.lockSize));
  assert.ok(rig.parts.some(p => !p.lockSize));
  assert.equal(rig.anims.attack.frames.length, 4);
  assert.deepEqual(rig.anims.attack.frames.at(-1), {});
});

test('chosen motion survives Forge sharing and original roster additions retain their own rig silhouette', async () => {
  const { EXTRA_ORIGINAL_MOTION } = await import('./operatorMotion');
  const { CHARACTERS_BY_ID } = await import('@/game/data/characters');
  const op = generateForgedOperator('motion-code', 'shade', new Set(), 100);
  op.design.motion = 'performer';
  const restored = importForgedOperator(exportForgedOperator(op), new Set(), 100);
  assert.equal(restored?.design.motion, 'performer');
  assert.equal(Object.keys(EXTRA_ORIGINAL_MOTION).length, 9);
  for (const [id, motion] of Object.entries(EXTRA_ORIGINAL_MOTION)) {
    const rig = CHARACTERS_BY_ID[id]!.rig;
    assert.equal(rig.anims.idle.frames.length, 8);
    assert.deepEqual(rig.anims.attack, applyOperatorMotion(rig, motion).anims.attack);
  }
});

test('animated eye details follow the head and blink independently of face accessories', () => {
  const design = generateOperatorDesign('blink');
  design.look.eyes = 'dots';
  design.look.headwear = 'none';
  design.motion = 'duelist';
  const rig = buildOperatorRig(design);
  assert.ok(rig.parts.some(p => p.key === 'eyes' && !p.lockSize));
  const blink = rig.anims.idle.frames[6]!;
  assert.equal(blink.eyes?.dw, 1);
  assert.equal(blink.eyes?.dh, -1);
  for (const frame of [...rig.anims.walk.frames, ...rig.anims.attack.frames, ...rig.anims.hurt.frames, ...rig.anims.death.frames]) {
    assert.equal(frame.eyes?.dx ?? 0, frame.head?.dx ?? 0);
    assert.equal(frame.eyes?.dy ?? 0, frame.head?.dy ?? 0);
  }
  const visor = buildOperatorRig({ ...design, look: { ...design.look, eyes: 'visor' } });
  assert.ok(!visor.parts.some(p => p.key === 'eyes'));
  assert.ok(!buildOperatorRig({ ...design, motion: undefined }).parts.some(p => p.key === 'eyes'));
});

test('held gear follows the outer edge of the striking arm and mirrors the attack for left-handed designs', () => {
  const design = generateOperatorDesign('articulated-grip');
  design.look.held = 'tuningfork';
  design.look.back = 'cape';
  design.look.top = 'scarf';
  design.motion = 'duelist';
  const right = buildOperatorRig(design);
  const left = buildOperatorRig({ ...design, heldHand: 'left' });
  const rGear = right.parts.filter(p => p.key === 'gripR');
  const lGear = left.parts.filter(p => p.key === 'gripL');
  assert.ok(rGear.length > 0);
  assert.equal(rGear.length, lGear.length);
  assert.ok(rGear.every(p => p.lockSize));
  assert.deepEqual(lGear.map(p => [p.x, p.y, p.w, p.h, p.color]), rGear.map(p => [-p.x - p.w, p.y, p.w, p.h, p.color]));
  const strike = right.anims.attack.frames[1]!;
  const mirrored = left.anims.attack.frames[1]!;
  assert.equal(strike.gripR?.dx, (strike.armR?.dx ?? 0) + (strike.armR?.dw ?? 0));
  assert.equal(mirrored.armL?.dx, -(strike.armR?.dx ?? 0) - (strike.armR?.dw ?? 0));
  assert.equal(mirrored.gripL?.dx, mirrored.armL?.dx);
  assert.equal(mirrored.gripL?.dy, mirrored.armL?.dy);
  assert.equal(right.anims.attack.frameMs * right.anims.attack.frames.length, 280);
  assert.ok(right.parts.some(p => p.key === 'cloth'));
  assert.ok(right.anims.walk.frames.some(f => (f.cloth?.dx ?? 0) !== (f.torso?.dx ?? 0)));
  assert.ok(right.parts.filter(p => p.key === 'cloth').every(p => p.lockSize));
  assert.deepEqual(right.anims.attack.frames.at(-1), {});
  assert.equal(buildOperatorRig({ ...design, motion: undefined }).parts.some(p => p.key === 'cloth'), false);
});

test('legacy motion and non-held layers keep their original geometry while explicit left hand is shareable', async () => {
  const { addOperatorLayer, editOperatorLayer } = await import('@/game/data/operatorAssets');
  const op = generateForgedOperator('grip-stack-code', 'shade', new Set(), 100);
  op.design.look.held = 'tuningfork';
  op.design = addOperatorLayer(op.design, 'held', 'lantern');
  op.design = editOperatorLayer(op.design, 0, { hand: 'left' });
  const rig = buildOperatorRig(op.design);
  assert.ok(rig.parts.some(p => p.assetLayer === 0 && p.key === 'gripL'));
  op.design.heldHand = 'left';
  op.design.motion = 'staff';
  const restored = importForgedOperator(exportForgedOperator(op), new Set(), 100);
  assert.equal(restored?.design.heldHand, 'left');
  assert.equal(restored?.design.extraLayers?.[0]?.hand, 'left');
  assert.equal(restored?.design.motion, 'staff');
  assert.equal(normalizeDesign({ ...op.design, heldHand: 'bad' }).heldHand, undefined);
  assert.equal(normalizeDesign({ ...op.design, extraLayers: [{slot:'back', asset:'cape', color:'glow', hand:'left'}] }).extraLayers?.[0]?.hand, undefined);
});
