/** Reusable sprite motion library for modular Forge designs and existing operators. */
import type { AnimClip, AnimName, FrameDelta, PartKey, RenderAnimName, SpriteRig } from '@/game/types';

import { withMovementMotion } from './movementMotion';

export const FORGE_MOTIONS = [
  { id: 'steady', name: 'Steady', note: 'Relaxed breathing, a measured reach and recovery.' },
  { id: 'agile', name: 'Agile', note: 'Quick checks, light steps and a sharp lunge.' },
  { id: 'caster', name: 'Caster', note: 'Open hands and a deliberate channel-and-release pose.' },
  { id: 'brawler', name: 'Brawler', note: 'Heavy bracing and a committed forward strike.' },
  { id: 'performer', name: 'Performer', note: 'A rhythmic shoulder shift and expressive flourish.' },
  { id: 'guard', name: 'Guard', note: 'Alert stance, protective lift and counterstrike.' },
  { id: 'duelist', name: 'Duelist', note: 'A narrow stance, drawn-back hand and precise thrust.' },
  { id: 'sharpshooter', name: 'Sharpshooter', note: 'A steady aim, braced shoulder and short recoil.' },
  { id: 'sneak', name: 'Sneak', note: 'Low posture, watchful glances and an abrupt strike.' },
  { id: 'staff', name: 'Staff keeper', note: 'Raises a staff, plants it and finishes with a measured sweep.' },
  { id: 'shieldbearer', name: 'Shieldbearer', note: 'Protective stance, a raised guard and a short counter.' },
] as const;
export type ForgeMotion = typeof FORGE_MOTIONS[number]['id'];
export function isForgeMotion(value: unknown): value is ForgeMotion {
  return FORGE_MOTIONS.some(m => m.id === value);
}
const rest: FrameDelta = {};
const rise: FrameDelta = { torso: { dh: 1 }, head: { dy: 1 }, crest: { dy: 1 }, face: { dy: 1 }, armL: { dy: 1 }, armR: { dy: 1 } };
const glance = (dx: number): FrameDelta => ({ head: { dx }, face: { dx }, crest: { dx } });
const brace: FrameDelta = { torso: { dh: -1 }, head: { dy: -1 }, face: { dy: -1 }, crest: { dy: -1 } };
const lean = (dx: number): FrameDelta => ({ torso: { dx }, head: { dx }, crest: { dx }, face: { dx }, armL: { dx }, armR: { dx } });
const reach = (dx: number, dy: number, dw: number): FrameDelta => ({ ...lean(1), armR: { dx, dy, dw } });
const open: FrameDelta = { ...rise, armL: { dx: -1, dy: 2 }, armR: { dx: 1, dy: 2 } };
const style: Record<ForgeMotion, { ms: number; walkMs: number; idle: FrameDelta[]; attack: FrameDelta[] }> = {
  steady: { ms: 190, walkMs: 95, idle: [rest, rest, rise, rise, rest, glance(1), rest, rest], attack: [brace, reach(1, 1, 1), reach(2, 1, 2), rest] },
  agile: { ms: 145, walkMs: 75, idle: [rest, glance(-1), rest, rise, glance(1), rest, rise, rest], attack: [lean(-1), reach(2, 2, 2), reach(3, 1, 3), rest] },
  caster: { ms: 205, walkMs: 110, idle: [rest, { armR: { dy: 1 } }, rise, open, rise, rest, { armL: { dy: 1 } }, rest], attack: [brace, open, { ...rise, armL: { dx: -2, dy: 1, dw: 1 }, armR: { dx: 2, dy: 1, dw: 1 } }, rest] },
  brawler: { ms: 185, walkMs: 110, idle: [rest, brace, rest, rise, rise, { armL: { dy: 1 } }, rest, rest], attack: [ { ...brace, armR: { dx: -1, dy: 1 } }, reach(1, 2, 2), reach(3, 1, 4), rest] },
  performer: { ms: 150, walkMs: 85, idle: [rest, { armL: { dy: 1 } }, rise, { armR: { dy: 2 } }, rest, glance(-1), { armL: { dy: 2 } }, rest], attack: [lean(-1), open, { ...reach(2, 3, 2), armL: { dx: -1, dy: 1 } }, rest] },
  guard: { ms: 200, walkMs: 100, idle: [rest, { armR: { dy: 1 } }, brace, rest, glance(1), rise, rest, rest], attack: [ { ...brace, armL: { dy: 2 } }, { ...rise, armL: { dy: 2 }, armR: { dy: 1 } }, reach(2, 2, 2), rest] },
  duelist: { ms: 175, walkMs: 90, idle: [rest, { armR: { dx: -1, dy: 1 } }, rise, { armR: { dy: 2 } }, rest, glance(-1), rest, rest], attack: [{ ...lean(-1), armR: { dx: -2, dy: 1 } }, { ...lean(1), armR: { dx: 3, dy: 1, dw: 3 }, armL: { dx: -1 } }, { ...rise, armR: { dx: 1, dy: 1 } }, rest] },
  sharpshooter: { ms: 230, walkMs: 100, idle: [rest, { armR: { dy: 1 } }, { armR: { dy: 2 }, armL: { dy: 1 } }, rest, glance(1), rest, brace, rest], attack: [{ ...brace, armR: { dy: 2, dx: 1 }, armL: { dy: 1 } }, { ...lean(1), armR: { dy: 2, dx: 2, dw: 1 }, armL: { dy: 1 } }, { ...lean(-1), armR: { dy: 3, dx: -1 } }, rest] },
  sneak: { ms: 180, walkMs: 80, idle: [brace, { ...brace, head: { dx: -1, dy: -1 }, crest: { dx: -1, dy: -1 }, face: { dx: -1, dy: -1 } }, brace, rest, glance(1), brace, brace, rest], attack: [{ ...brace, armR: { dx: -2, dy: -1 } }, { ...lean(2), armR: { dx: 3, dy: 1, dw: 2 } }, { ...brace, armR: { dx: 1 } }, rest] },
  staff: { ms: 215, walkMs: 120, idle: [rest, rise, { armR: { dy: 2 } }, rest, glance(1), { armR: { dy: -1 } }, rise, rest], attack: [{ ...brace, armR: { dy: 3 } }, { ...lean(1), armR: { dx: 2, dy: 3 } }, { ...lean(2), armR: { dx: 2, dy: -1, dw: 2 } }, rest] },
  shieldbearer: { ms: 210, walkMs: 115, idle: [rest, { armL: { dy: 2 } }, brace, { ...brace, armL: { dy: 2 } }, rest, glance(-1), rise, rest], attack: [{ ...brace, armL: { dx: 1, dy: 3 }, armR: { dx: -1 } }, { ...brace, armL: { dx: 2, dy: 3 }, armR: { dy: 1 } }, { ...lean(1), armL: { dy: 2 }, armR: { dx: 2, dy: 1, dw: 2 } }, rest] },

};

/** Pose-only profiles. Gear follows the same anchor as the body, but its
 * authored dimensions remain intact when a limb extends or compresses. */
export function applyOperatorMotion(rig: SpriteRig, motion: ForgeMotion): SpriteRig {
  const p = style[motion];
  const step = (left: boolean): FrameDelta => ({
    [left ? 'legL' : 'legR']: { dy: 1, dh: -1 },
    armL: { dy: left ? 1 : 0 }, armR: { dy: left ? 0 : 1 },
  });
  const hasTwoLegs = rig.parts.some(part => part.key === 'legR');
  let walk = hasTwoLegs ? [step(true), rise, rest, step(false), rise, rest] : [rest, rise, rest, glance(-1), rise, rest];
  if (motion === 'sneak') walk = walk.map(frame => ({ ...frame, ...brace, armL: { dy: 1 }, armR: { dy: 1 } }));
  if (motion === 'sharpshooter') walk = walk.map(frame => ({ ...frame, armR: { dy: 2, dx: 1 }, armL: { dy: 1 } }));
  if (motion === 'duelist') walk = walk.map(frame => ({ ...frame, armR: { dy: 1, dx: -1 } }));
  if (motion === 'staff') walk = walk.map(frame => ({ ...frame, armR: { dy: frame.armR?.dy ?? 0, dx: 1 } }));
  if (motion === 'shieldbearer') walk = walk.map(frame => ({ ...frame, armL: { dy: 2, dx: 1 } }));
  const follow = (anim: AnimName) => ({ ...rig.anims[anim], frames: rig.anims[anim].frames.map(frame => {
    if (!frame.head) return frame;
    return { ...frame, face: { dx: frame.head.dx ?? 0, dy: frame.head.dy ?? 0 } };
  }) });
  const hasEyes = rig.parts.some(part => part.key === 'eyes');
  const animateEyes = (frames: FrameDelta[], idle = false): FrameDelta[] => !hasEyes ? frames : frames.map((frame, index) => {
    const head = frame.head;
    if (!head && !(idle && index === 6)) return frame;
    return { ...frame, eyes: { dx: head?.dx ?? 0, dy: head?.dy ?? 0, ...(idle && index === 6 ? { dw: 1, dh: -1 } : {}) } };
  });
  const hurt = follow('hurt'), death = follow('death');
  return withMovementMotion({ ...rig, anims: {
    idle: { frameMs: p.ms, loop: true, frames: animateEyes(p.idle, true) },
    walk: { frameMs: p.walkMs, loop: true, frames: animateEyes(walk) },
    attack: { frameMs: 70, loop: false, frames: animateEyes(p.attack) },
    hurt: { ...hurt, frames: animateEyes(hurt.frames) }, death: { ...death, frames: animateEyes(death.frames) },
  } }, motion);
}

// More of the existing authored cast gains motion; no replacement artwork.
export const EXTRA_ORIGINAL_MOTION: Readonly<Record<string, ForgeMotion>> = {
  punchline: 'brawler', afterimage: 'agile', harrow: 'guard', 'storm-chaser': 'caster',
  'apex-shade': 'guard', 'chrono-runner': 'agile', 'elder-warden': 'steady', jackpot: 'performer',
  'eclipse-survivor': 'guard',
};

/** Derived attachment clips are baked with the same pose data everywhere:
 * in-game sprites, portraits and Studio projection. No per-draw calculations. */
export function applyOperatorAttachments(rig: SpriteRig, leftHanded = false): SpriteRig {
  if (!rig.movement) rig = withMovementMotion(rig);
  const gripR = rig.parts.some(p => p.key === 'gripR');
  const gripL = rig.parts.some(p => p.key === 'gripL');
  const cloth = rig.parts.some(p => p.key === 'cloth');
  if (!gripR && !gripL && !cloth && !leftHanded) return rig;
  // Mirroring a width-changing rectangle requires reflecting its right edge.
  const mirror = (frame: FrameDelta): FrameDelta => {
    const result: FrameDelta = {};
    for (const key of Object.keys(frame) as PartKey[]) {
      const d = frame[key]!;
      const target = key === 'armR' ? 'armL' : key === 'armL' ? 'armR' : key === 'legL' ? 'legR' : key === 'legR' ? 'legL' : key;
      result[target] = { ...d, ...(d.dx !== undefined || d.dw !== undefined ? { dx: -(d.dx ?? 0) - (d.dw ?? 0) } : {}) };
    }
    return result;
  };
  const anims = { ...rig.anims };
  const attachClip = (name: RenderAnimName, clip: AnimClip): AnimClip => ({ ...clip, frames: clip.frames.map((base, index) => {
      const frame = leftHanded && name === 'attack' ? mirror(base) : base;
      const r = frame.armR, l = frame.armL, t = frame.torso;
      const flutter = cloth ? name === 'walk' ? [0, -1, -1, 0, 1, 0][index % 6]! : name === 'idle' ? [0, 0, -1, -1, 0, 0, 1, 0][index % 8]! : name === 'attack' ? [0, -1, -2, 0][index % 4]! * (leftHanded ? -1 : 1) : name === 'dash' ? [0, -2, -1, 0][index % 4]! : 0 : 0;
      const next = { ...frame };
      if (gripR && r) next.gripR = { dx: (r.dx ?? 0) + (r.dw ?? 0), dy: r.dy ?? 0 };
      if (gripL && l) next.gripL = { dx: l.dx ?? 0, dy: l.dy ?? 0 };
      if (cloth && (t?.dx || t?.dy || flutter)) next.cloth = { dx: (t?.dx ?? 0) + flutter, dy: t?.dy ?? 0 };
      return next;
    }) });
  for (const name of Object.keys(anims) as AnimName[]) anims[name] = attachClip(name, anims[name]);
  const movement = { dash: attachClip('dash', rig.movement!.dash), crouch: attachClip('crouch', rig.movement!.crouch) };
  return { ...rig, anims, movement };
}
