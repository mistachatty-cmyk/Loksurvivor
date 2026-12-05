import type { CosmeticTier } from '@/game/types';
import { NO_FORM_ID, NO_PATTERN_ID, NO_TRIM_ID } from '@/game/sprites/rigStyle';

/**
 * Body looks: patterns, forms and trim. Each is a record that names an implementation in `sprites/rigStyle.ts`
 * (`pattern-<name>`, `form-<name>`, `trim-<name>`); that file computes the result from any rig's own parts, so a
 * new model needs no entry here. One of each kind is equipped at a time and they stack with palettes, auras and hats.
 * Presentation only: a look never changes stats, hitboxes or animations.
 */
export type LookKind = 'pattern' | 'form' | 'trim';

export interface LookDef {
  id: string;
  kind: LookKind;
  name: string;
  description: string;
  /** Loot token cost. 0 = always owned. */
  cost: number;
  tier: CosmeticTier;
}

export const LOOK_COST_BY_TIER: Record<CosmeticTier, number> = { standard: 1, uncommon: 2, rare: 3, epic: 4, legendary: 5, mythic: 8 };

const withId = (id: string, kind: LookKind, name: string, tier: CosmeticTier, description: string): LookDef => ({ id, kind, name, description, cost: LOOK_COST_BY_TIER[tier], tier });

export const PATTERNS: LookDef[] = [
  { id: NO_PATTERN_ID, kind: 'pattern', name: 'Plain', description: 'No pattern. The authored fabric, untouched.', cost: 0, tier: 'standard' },
  withId('pattern-pinstripe', 'pattern', 'Pinstripe', 'standard', 'Thin tailor lines running down the body.'),
  withId('pattern-hoops', 'pattern', 'Hoops', 'standard', 'Horizontal rugby bands wrapped around the torso and limbs.'),
  withId('pattern-checker', 'pattern', 'Checkerboard', 'standard', 'A flat two-tone checker, like a diner floor you can wear.'),
  withId('pattern-polka', 'pattern', 'Polka', 'uncommon', 'Bright dots on a sparse grid.'),
  withId('pattern-chevron', 'pattern', 'Chevron', 'uncommon', 'Sergeant-stripe arrows pointing up from the belt.'),
  withId('pattern-zigzag', 'pattern', 'Zigzag', 'uncommon', 'A lightning-bolt weave that never repeats the same way twice in a row.'),
  withId('pattern-houndstooth', 'pattern', 'Houndstooth', 'uncommon', 'Broken checks with a sharp little tooth.'),
  withId('pattern-hazard', 'pattern', 'Hazard Tape', 'rare', 'Diagonal caution bands with a black edge.'),
  withId('pattern-plaid', 'pattern', 'Plaid', 'rare', 'Crossing bands with a bright knot at every crossing.'),
  withId('pattern-scales', 'pattern', 'Scales', 'rare', 'Overlapping rows of small armor scales.'),
  withId('pattern-argyle', 'pattern', 'Argyle', 'rare', 'Diamond lattices with a sweater-vest attitude.'),
  withId('pattern-bricks', 'pattern', 'Brickwork', 'rare', 'Mortar lines that make the wearer look like part of the block.'),
  withId('pattern-camo', 'pattern', 'Street Camo', 'rare', 'Mottled blotches that hide you from nobody and look great doing it.'),
  withId('pattern-waves', 'pattern', 'Riverwaves', 'epic', 'Bright ripples that follow the Grand River across the body.'),
  withId('pattern-halftone', 'pattern', 'Halftone', 'epic', 'Comic-book dots that grow denser toward the feet.'),
  withId('pattern-tiger', 'pattern', 'Tiger Stripe', 'epic', 'Ragged diagonal stripes with gaps where the fur breaks up.'),
  withId('pattern-speckle', 'pattern', 'Moonspeckle', 'epic', 'Fine bright flecks, as if the fabric kept a little night inside it.'),
  withId('pattern-circuit', 'pattern', 'Circuit Board', 'legendary', 'Glowing traces and solder nodes running through the body.'),
  withId('pattern-stars', 'pattern', 'Starfield', 'legendary', 'Scattered stars and the odd colored glint.'),
  withId('pattern-blueprint', 'pattern', 'Blueprint Grid', 'legendary', 'A glowing drafting grid, as if the wearer is still being designed.'),
  withId('pattern-prismatic', 'pattern', 'Prismatic Bands', 'mythic', 'Three glowing color bands sweeping diagonally, one after the other.'),
  withId('pattern-stormfront', 'pattern', 'Stormfront', 'mythic', 'Jagged bolt-lines and static speckle crossing the body.'),
];

export const FORMS: LookDef[] = [
  { id: NO_FORM_ID, kind: 'form', name: 'Stock Frame', description: 'The authored proportions, untouched.', cost: 0, tier: 'standard' },
  withId('form-broad-shoulders', 'form', 'Broad Shoulders', 'standard', 'A wider chest and arms. Everything else stays put.'),
  withId('form-lean', 'form', 'Lean Frame', 'standard', 'A narrower body with a slightly longer leg line.'),
  withId('form-tall', 'form', 'Tall Order', 'uncommon', 'Stretches the legs and torso upward.'),
  withId('form-stout', 'form', 'Stout Build', 'uncommon', 'Shorter, rounder and harder to look past.'),
  withId('form-pauldrons', 'form', 'Pauldrons', 'uncommon', 'Shoulder plates that sit on top of whatever arms the model has.'),
  withId('form-big-head', 'form', 'Big Head', 'rare', 'An oversized head and face. Hats stay on top, so check the preview.'),
  withId('form-horned', 'form', 'Horned', 'rare', 'Stepped horns rise from the top of the head.'),
  withId('form-antennae', 'form', 'Antennae', 'rare', 'Two bright-tipped antennae, spaced to the width of the head.'),
  withId('form-wide-stance', 'form', 'Wide Stance', 'rare', 'Legs planted far apart and a little shorter.'),
  withId('form-tail', 'form', 'Long Tail', 'rare', 'A stepped tail with a glowing tip trails out behind.'),
  withId('form-powerhouse', 'form', 'Powerhouse', 'epic', 'A huge chest, thick arms and short, heavy legs.'),
  withId('form-lanky-spiked', 'form', 'Lanky Spiked', 'epic', 'A tall, thin body topped with a row of spikes.'),
  withId('form-jetpack', 'form', 'Jet Pack', 'epic', 'A back-mounted booster with a glowing nozzle.'),
  withId('form-dorsal-fin', 'form', 'Dorsal Fin', 'epic', 'A stepped fin along the back.'),
  withId('form-winged', 'form', 'Winged', 'legendary', 'A taller body with three layers of glowing wing on each side.'),
  withId('form-crowned-titan', 'form', 'Crowned Titan', 'legendary', 'A towering frame with horns and shoulder plates.'),
  withId('form-prism-colossus', 'form', 'Prism Colossus', 'mythic', 'A huge chest, oversized head, horns, pauldrons and wings.'),
  withId('form-apex-wraith', 'form', 'Apex Wraith', 'mythic', 'A thin, tall body with wings, antennae and a long tail.'),
];

export const TRIMS: LookDef[] = [
  { id: NO_TRIM_ID, kind: 'trim', name: 'No Trim', description: 'Clean edges. Nothing added.', cost: 0, tier: 'standard' },
  withId('trim-hem', 'trim', 'Hem Line', 'standard', 'A bright line along the bottom of the body and the soles of the feet.'),
  withId('trim-cuffs', 'trim', 'Cuffs', 'standard', 'Bands at the wrists and ankles.'),
  withId('trim-collar', 'trim', 'Collar', 'uncommon', 'A neckline band where the body meets the head.'),
  withId('trim-belt', 'trim', 'Belt and Buckle', 'uncommon', 'A dark belt with a bright buckle, set low on the torso.'),
  withId('trim-racing-stripes', 'trim', 'Racing Stripes', 'uncommon', 'Two stripes down the chest and one down each leg.'),
  withId('trim-double-line', 'trim', 'Double Line', 'rare', 'Two thin lines across the lower body.'),
  withId('trim-studs', 'trim', 'Studs', 'rare', 'Metal studs along the top and bottom edges of the torso.'),
  withId('trim-sash', 'trim', 'Sash', 'rare', 'A diagonal sash from shoulder to hip.'),
  withId('trim-neon-edge', 'trim', 'Neon Edge', 'rare', 'A one-pixel glowing outline around the torso, head and arms.'),
  withId('trim-spine-line', 'trim', 'Spine Line', 'epic', 'A glowing center line down the head, torso and legs.'),
  withId('trim-rune-band', 'trim', 'Rune Band', 'epic', 'A staggered band of glowing marks across the chest.'),
  withId('trim-gilded-frame', 'trim', 'Gilded Frame', 'epic', 'Bright border lines on every part of the body, with darker corners.'),
  withId('trim-circuit-trim', 'trim', 'Circuit Trim', 'legendary', 'A glowing border with small branches running inward.'),
  withId('trim-royal-ermine', 'trim', 'Royal Ermine', 'legendary', 'A thick bright collar studded with dark flecks.'),
  withId('trim-aurora-weave', 'trim', 'Aurora Weave', 'mythic', 'A border that cycles three glow colors bead by bead.'),
  withId('trim-sunburst-sash', 'trim', 'Sunburst Sash', 'mythic', 'A bright sash with glowing corner sparks and glowing soles.'),
];

export const ALL_LOOKS: LookDef[] = [...PATTERNS, ...FORMS, ...TRIMS];
export const LOOKS_BY_ID: Record<string, LookDef> = Object.fromEntries(ALL_LOOKS.map((entry) => [entry.id, entry]));
export const LOOKS_BY_KIND: Record<LookKind, LookDef[]> = { pattern: PATTERNS, form: FORMS, trim: TRIMS };
export const DEFAULT_LOOK_BY_KIND: Record<LookKind, string> = { pattern: NO_PATTERN_ID, form: NO_FORM_ID, trim: NO_TRIM_ID };

export function lookOf(id: string | undefined, kind: LookKind): LookDef | undefined {
  const entry = id ? LOOKS_BY_ID[id] : undefined;
  return entry && entry.kind === kind ? entry : undefined;
}
