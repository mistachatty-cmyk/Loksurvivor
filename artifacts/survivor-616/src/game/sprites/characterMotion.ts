import type { AnimClip, AnimName, FrameDelta, SpriteRig } from '@/game/types';

type Profile = { idleMs: number; idle: FrameDelta[]; attack: FrameDelta[] };
const rest: FrameDelta = {};
// Small, integer-pixel changes preserve the authored silhouette and palette.
// Crest and staff shaft travel together on staff users; faces follow heads.
const breathe: FrameDelta = { torso: { dh: 1 }, head: { dy: 1 }, crest: { dy: 1 }, armL: { dy: 1 }, armR: { dy: 1 } };
const nod: FrameDelta = { head: { dy: -1 }, crest: { dy: -1 } };
const brace: FrameDelta = { torso: { dh: -1 }, head: { dy: -1 }, crest: { dy: -1 }, armL: { dx: -1 }, armR: { dx: 1 } };
const staffLift: FrameDelta = { torso: { dh: 1 }, head: { dy: 1 }, crest: { dy: 1 }, aura: { dy: 1 }, armR: { dy: 1 } };
const staffPlant: FrameDelta = { torso: { dh: -1 }, head: { dy: -1 }, crest: { dy: -1 }, aura: { dy: -1 }, armR: { dy: -1 } };
const llamaBreath: FrameDelta = { torso: { dh: 1 }, head: { dy: 1 }, crest: { dy: 1 } };
const hoof: FrameDelta = { armR: { dy: 1, dh: -1 }, head: { dx: 1 }, crest: { dx: 1 } };
const profiles: Record<string, Profile> = {
  shade: { idleMs: 180, idle: [rest, rest, breathe, breathe, rest, nod, rest, rest],
    attack: [brace, { torso: { dx: 1 }, head: { dx: 1 }, crest: { dx: 1 }, armR: { dx: 2, dy: 2, dw: 2 } }, { torso: { dx: 2 }, head: { dx: 2 }, crest: { dx: 2 }, armR: { dx: 3, dy: 1, dw: 4 }, armL: { dx: 1 } }, rest] },
  queenbee: { idleMs: 145, idle: [rest, { aura: { dy: 1, dh: -1 } }, breathe, { ...breathe, aura: { dy: 2, dh: -2 } }, breathe, rest, { aura: { dy: 1, dh: -1 } }, rest],
    attack: [ { ...brace, aura: { dh: -2 } }, { ...breathe, aura: { dy: 1, dh: 2 }, armR: { dx: 1, dy: 2, dw: 2 } }, { aura: { dh: 2 }, armR: { dx: 2, dw: 2 }, head: { dx: 1 }, crest: { dx: 1 } }, rest] },
  lilstinger: { idleMs: 155, idle: [rest, { head: { dx: -1 }, crest: { dx: -1 } }, rest, breathe, rest, { head: { dx: 1 }, crest: { dx: 1 }, armR: { dy: 1 } }, rest, rest],
    attack: [brace, { armL: { dx: -1, dy: 2 }, armR: { dy: 2, dw: 2 }, crest: { dy: 1 }, head: { dy: 1 } }, { armR: { dx: 2, dy: 2, dw: 2 }, armL: { dy: 1 } }, rest] },
  masky: { idleMs: 190, idle: [rest, rest, { ...breathe, legL: { dh: 1 } }, { ...breathe, legL: { dh: 1 } }, rest, nod, rest, rest],
    attack: [brace, { torso: { dh: 1 }, head: { dy: 1 }, armL: { dx: -1, dy: 1, dw: 1 }, armR: { dx: 1, dy: 1, dw: 1 } }, { armL: { dx: -2, dw: 2 }, armR: { dx: 2, dw: 2 } }, rest] },
  llamaste: { idleMs: 200, idle: [rest, rest, llamaBreath, llamaBreath, rest, nod, nod, rest],
    attack: [nod, { torso: { dh: 1 }, head: { dy: 1 }, crest: { dy: 1 }, armR: { dy: 1 } }, { torso: { dw: 1 }, head: { dx: 1 }, crest: { dx: 1 } }, rest] },
  'llama-mama': { idleMs: 170, idle: [rest, llamaBreath, llamaBreath, rest, hoof, rest, nod, rest],
    attack: [ { head: { dx: -1 }, crest: { dx: -1 }, armR: { dy: 1, dh: -1 } }, { ...llamaBreath, legR: { dy: 1 }, armR: { dy: 1 } }, { head: { dx: 2 }, crest: { dx: 2 }, torso: { dx: 1 }, legR: { dx: 1 }, armR: { dx: 1 } }, rest] },
  'llama-overlord': { idleMs: 195, idle: [rest, llamaBreath, { ...llamaBreath, head: { dy: 1, dh: 1 }, crest: { dy: 2 } }, llamaBreath, rest, hoof, rest, rest],
    attack: [ { torso: { dh: -1 }, head: { dy: -1 }, crest: { dy: -1 } }, { ...llamaBreath, armL: { dy: 1 }, armR: { dy: 1 } }, { torso: { dw: 2 }, head: { dx: 1, dy: 1 }, crest: { dx: 1, dy: 1 }, legL: { dx: -1 }, legR: { dx: 1 } }, rest] },
  glacierwarden: { idleMs: 210, idle: [rest, rest, staffLift, staffLift, rest, staffPlant, rest, rest],
    attack: [staffPlant, { ...staffLift, armR: { dx: 1, dy: 2, dw: 1 } }, { head: { dx: 1 }, crest: { dx: 1 }, aura: { dx: 1 }, torso: { dx: 1 }, armR: { dx: 2, dw: 1 } }, rest] },
  riftwitch: { idleMs: 160, idle: [rest, staffLift, { ...staffLift, armL: { dy: 2 } }, rest, { armL: { dy: 1 } }, staffPlant, rest, rest],
    attack: [ { ...staffPlant, armL: { dy: 2 } }, { ...staffLift, armL: { dx: -1, dy: 2, dw: 1 }, armR: { dx: 1, dy: 2 } }, { armL: { dx: -2, dw: 2 }, armR: { dx: 2, dw: 1 }, head: { dx: 1 }, crest: { dx: 1 }, aura: { dx: 1 } }, rest] },
  finblum: { idleMs: 190, idle: [rest, staffPlant, rest, staffLift, staffLift, rest, { armL: { dx: -1 } }, rest],
    attack: [ { ...staffPlant, armL: { dx: -1 } }, { ...staffLift, armR: { dx: 1, dy: 1 } }, { torso: { dx: 1 }, head: { dx: 2 }, crest: { dx: 2 }, aura: { dx: 2 }, armR: { dx: 2, dw: 2 }, armL: { dx: 1 } }, rest] },
  artisanvalor: { idleMs: 180, idle: [rest, { armL: { dy: 1 } }, rest, staffLift, rest, staffPlant, staffPlant, rest],
    attack: [staffLift, { ...staffPlant, armR: { dx: 1, dy: -2, dw: 1 } }, { torso: { dx: 1 }, head: { dx: 1 }, crest: { dx: 1 }, aura: { dx: 1 }, armR: { dx: 2, dy: 1, dw: 2 } }, rest] },
  foreman: { idleMs: 185, idle: [rest, brace, rest, breathe, breathe, { armR: { dy: 1 } }, rest, rest],
    attack: [brace, { armR: { dy: 2, dh: 1 }, head: { dy: 1 }, crest: { dy: 1 } }, { torso: { dx: 1 }, head: { dx: 1 }, crest: { dx: 1 }, armR: { dx: 2, dw: 3, dy: 2 } }, rest] },
};

export const CHARACTER_MOTION_IDS = Object.keys(profiles);

function attached(frame: FrameDelta, rig: SpriteRig, anim: AnimName): FrameDelta {
  const head = frame.head;
  const face = rig.parts.find(p => p.key === 'face');
  const baseHead = rig.parts.find(p => p.key === 'head');
  if (!head || !face || !baseHead) return frame;
  const maxY = baseHead.y + Math.max(1, baseHead.h + (head.dh ?? 0)) - face.h;
  const faceY = Math.max(baseHead.y, Math.min(face.y, maxY));
  const result: FrameDelta = { ...frame, face: { dx: head.dx ?? 0, dy: (head.dy ?? 0) + faceY - face.y } };
  // Staff shafts and heads share their displacement in the existing walk/hurt/death.
  if (anim !== 'idle' && anim !== 'attack' && rig.parts.some(p => p.key === 'aura' && p.y === 0 && p.h > 15)) {
    result.aura = { dx: frame.crest?.dx ?? 0, dy: frame.crest?.dy ?? 0 };
  }
  return result;
}

/** Keep feet connected at the hip while they lift; narrow original rigs
 * otherwise collapse overlapping legs in the old two-pixel walk offsets. */
function groundedWalk(id: string, rig: SpriteRig): AnimClip {
  const { frameMs } = rig.anims.walk;
  if (id.startsWith('llama')) {
    return { frameMs, loop: true, frames: [
      { legL: { dy: 1, dh: -1 }, armR: { dy: 1, dh: -1 } },
      { head: { dy: 1 }, crest: { dy: 1 }, torso: { dh: 1 } },
      { legR: { dy: 1, dh: -1 }, armL: { dy: 1, dh: -1 } },
      rest,
    ] };
  }
  if (id === 'masky') {
    const glide = (dx: number): FrameDelta => ({
      legL: { dx }, torso: { dx }, head: { dx }, armL: { dx }, armR: { dx },
    });
    return { frameMs, loop: true, frames: [rest, glide(1), rest, glide(-1)] };
  }
  const staff = rig.parts.some(p => p.key === 'aura' && p.y === 0 && p.h > 15);
  const step = (left: boolean): FrameDelta => ({
    [left ? 'legL' : 'legR']: { dy: 1, dh: -1 },
    armL: { dy: left ? 1 : 0 },
    armR: { dy: staff ? 0 : left ? 0 : 1 },
  });
  const rise = staff ? staffLift : breathe;
  return { frameMs, loop: true, frames: [step(true), rise, step(false), rest] };
}

export function refineCharacterMotion(id: string, rig: SpriteRig): SpriteRig {
  const profile = profiles[id];
  if (!profile) return rig;
  const anims = { ...rig.anims };
  const attachClip = (anim: AnimName, clip: AnimClip): AnimClip => ({
    ...clip, frames: clip.frames.map(frame => attached(frame, rig, anim)),
  });
  anims.idle = attachClip('idle', { frameMs: profile.idleMs, loop: true, frames: profile.idle });
  anims.attack = attachClip('attack', { frameMs: 70, loop: false, frames: profile.attack });
  anims.walk = attachClip('walk', groundedWalk(id, rig));
  for (const anim of ['hurt', 'death'] as const) anims[anim] = attachClip(anim, rig.anims[anim]);
  return { ...rig, anims };
}

/** Continuous weapon effects may trigger a pose without resetting it every hit. */
export function cuePrimaryAttackAnimation(actor: { anim: AnimName; animStartedAt: number }, now: number): boolean {
  if (actor.anim !== 'idle' && actor.anim !== 'walk') return false;
  actor.anim = 'attack';
  actor.animStartedAt = now;
  return true;
}
