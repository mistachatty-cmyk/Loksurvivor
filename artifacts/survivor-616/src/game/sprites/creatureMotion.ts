import type { AnimClip, FrameDelta, SpriteRig } from '@/game/types';

type CreatureStyle = 'quadruped' | 'swimmer' | 'serpent' | 'floater' | 'crawler' | 'wheel' | 'rooster' | 'mantis';
const CREATURE_STYLES: Readonly<Record<string, CreatureStyle>> = {
  llamaste: 'quadruped', 'llama-mama': 'quadruped', 'llama-overlord': 'quadruped', emberback: 'quadruped',
  'glass-eel': 'swimmer', sleet: 'serpent', 'neon-leviathan': 'serpent',
  'orbit-whale': 'floater', bloomheart: 'floater', hoarfrost: 'crawler', mawheel: 'wheel',
  'cluck-616': 'rooster', 'cryo-mantis': 'mantis',
};
export const CREATURE_MOVEMENT_IDS = Object.keys(CREATURE_STYLES);
const rest: FrameDelta = {};
const face = (dx: number, dy: number): FrameDelta => ({ head: { dx, dy }, face: { dx, dy } });
const neck = (dx: number, dy: number): FrameDelta => ({ ...face(dx, dy), crest: { dx, dy } });
const glide = (dx: number, dy: number): FrameDelta => ({ torso: { dx, dy }, ...neck(dx, dy), aura: { dx, dy } });
const trot = (a: number, b: number): FrameDelta => ({
  torso: { dy: -1 }, ...neck(0, -1),
  legL: { dx: a, dh: -1 }, armR: { dx: a, dh: -1 },
  legR: { dx: b, dh: -1 }, armL: { dx: b, dh: -1 },
});
const swim = (a: number, b: number): FrameDelta => ({
  torso: { dy: a }, ...face(0, a), crest: { dy: b },
});
const slither = (a: number, b: number): FrameDelta => ({
  legL: { dy: a }, legR: { dy: b }, ...face(0, a), crest: { dy: a }, aura: { dy: a },
});
const float = (dy: number): FrameDelta => ({ ...glide(0, dy), legL: { dh: dy }, legR: { dh: dy } });
const skitter = (a: number, b: number): FrameDelta => ({
  ...neck(0, 0), legL: { dy: a }, legR: { dy: b },
});
const peck = (dx: number, dy: number): FrameDelta => ({ ...neck(dx, dy), aura: { dy: -dy }, armL: { dy: 1 }, armR: { dy: 1 } });
const profiles: Record<CreatureStyle, { brace: FrameDelta; launch: FrameDelta; recover: FrameDelta; lower: FrameDelta }> = {
  quadruped: { brace: trot(0, 0), launch: { ...trot(-1, 1), ...neck(1, -1) }, recover: trot(1, -1), lower: trot(0, 0) },
  swimmer: { brace: swim(-1, 1), launch: { ...swim(1, -2), ...face(1, 1) }, recover: swim(0, 1), lower: swim(-2, -1) },
  serpent: { brace: slither(-1, 1), launch: slither(1, -2), recover: slither(-1, 1), lower: slither(-1, -1) },
  floater: { brace: float(-1), launch: { ...float(1), ...glide(1, 1) }, recover: float(1), lower: float(-1) },
  crawler: { brace: skitter(-1, 1), launch: { ...skitter(1, -1), ...neck(1, 0) }, recover: skitter(0, 1), lower: { ...skitter(-1, -1), torso: { dy: -1 }, ...neck(0, -1) } },
  wheel: { brace: { ...glide(-1, 0), armL: { dx: -1 }, armR: { dx: -1 } }, launch: { ...glide(1, 0), armL: { dx: 1 }, armR: { dx: 1 } }, recover: glide(0, 1), lower: glide(0, -1) },
  rooster: { brace: peck(-1, -1), launch: { ...peck(2, 0), legL: { dy: 1 }, legR: { dx: 1 } }, recover: peck(0, 1), lower: peck(0, -2) },
  mantis: { brace: { ...neck(0, -1), armL: { dy: 2 }, armR: { dy: 2 } }, launch: { ...glide(1, 0), armL: { dx: -1, dy: 1 }, armR: { dx: 1, dy: 1 } }, recover: { armL: { dy: 1 }, armR: { dy: 1 } }, lower: { ...glide(0, -1), armL: { dy: -1 }, armR: { dy: -1 } } },
};

const clip = (frameMs: number, frames: FrameDelta[]): AnimClip => ({ frameMs, loop: false, frames });

/** Anatomy-specific movement preserves the base parts and the five approved animation clips. */
export function refineCreatureMovement(id: string, rig: SpriteRig): SpriteRig {
  const style = CREATURE_STYLES[id];
  if (!style) return rig;
  const p = profiles[style];
  return { ...rig, movement: {
    dash: clip(45, [p.brace, p.launch, p.recover, rest]),
    crouch: clip(90, [rest, p.brace, p.lower]),
  } };
}
