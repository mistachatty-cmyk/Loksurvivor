import type { AnimClip, AnimName, FrameDelta, RenderAnimName, SpriteRig } from '@/game/types';
import type { ForgeMotion } from './operatorMotion';

// These poses use existing part anchors and never modify a character's geometry.
export function withMovementMotion(rig: SpriteRig, motion: ForgeMotion = 'steady'): SpriteRig {
  const heavy = motion === 'brawler' || motion === 'guard' || motion === 'shieldbearer';
  const light = motion === 'agile' || motion === 'sneak' || motion === 'duelist';
  const heldHigh = motion === 'staff' || motion === 'caster' || motion === 'sharpshooter';
  const headX = light ? 2 : 1;
  const paired = rig.parts.some(p => p.key === 'legL') && rig.parts.some(p => p.key === 'legR');
  const duck = (depth: number, dx = 0): FrameDelta => ({
    torso: { dx, dy: -depth },
    ...(paired ? { legL: { dh: -depth }, legR: { dh: -depth } } : {}),
    head: { dx, dy: -depth }, crest: { dx, dy: -depth }, face: { dx, dy: -depth },
    eyes: { dx, dy: -depth }, aura: { dx, dy: -depth },
    armL: { dx, dy: -depth + 1 }, armR: { dx, dy: -depth + 1 },
  });
  const stride: FrameDelta = {
    ...duck(light ? 2 : 1, headX),
    armL: { dx: heavy ? 1 : -1, dy: heavy ? 2 : 0 },
    armR: { dx: heldHigh ? 0 : headX, dy: heldHigh ? 2 : 0 },
    legL: { dx: -1 }, legR: { dx: 1, dy: 1, dh: -1 },
  };
  // Single-base and pet-like rigs don't acquire a fictional pair of legs.
  if (!paired) { delete stride.legL; delete stride.legR; }
  const ready = duck(1, heavy ? 0 : -1);
  const settle = duck(1);
  const crouch = duck(2);
  if (heavy) crouch.armL = { dy: 1 };
  if (heldHigh) crouch.armR = { dy: 1 };
  return { ...rig, movement: {
    dash: { frameMs: 45, loop: false, frames: [ready, stride, settle, {}] },
    crouch: { frameMs: 90, loop: false, frames: [{}, duck(1), crouch] },
  } };
}

/** No new required saved clips; a rig without movement data uses existing art. */
export function studioMovementAnim(anim: RenderAnimName): AnimName {
  return anim === 'dash' ? 'walk' : anim === 'crouch' ? 'idle' : anim;
}
export function movementClip(rig: SpriteRig, anim: RenderAnimName): AnimClip {
  if (anim === 'dash' || anim === 'crouch') return rig.movement?.[anim] ?? rig.anims[studioMovementAnim(anim)];
  return rig.anims[anim];
}

export function playerMovementAnim(anim: AnimName, live: boolean, falling: boolean, motion: boolean, until: number, now: number): RenderAnimName {
  return live && !falling && motion && anim !== 'hurt' && anim !== 'death' && until > now ? 'dash' : anim;
}

/** Normalize both normal dashes and the longer character ability to the same clip. */
export function dashPoseElapsed(now: number, started: number, until: number): number {
  return 180 * Math.max(0, Math.min(1, (now - started) / Math.max(1, until - started)));
}
