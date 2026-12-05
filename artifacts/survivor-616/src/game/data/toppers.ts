import type { CosmeticTier } from '@/game/types';
import { LOOK_COST_BY_TIER } from '@/game/data/looks';

/**
 * Head-top accessories. LOK shop only: bought with LokTokens (`LOKTOKEN_ONLY_KINDS` includes `topper`), never loot tokens.
 * They stack with the old hats (one hat plus one topper).
 *
 *  - `float`:    flows above the head as a canvas effect (`render/topper.ts`), so it moves, drifts and glows.
 *  - `attached`: pixel parts sitting on the top of the head, built from the model's own head bounds in
 *                `sprites/rigStyle.ts`, so the same topper fits every model.
 *
 * `cost` is only the export marker (a non-zero cost means "sold"); the live price is the LokToken catalog price,
 * falling back to `LOKTOKEN_PRICE_BY_TIER`.
 */
export type TopperMode = 'float' | 'attached';

export type FloatTopperStyle =
  | 'aurora-ribbon' | 'comet-halo' | 'petal-drift' | 'spark-fountain' | 'rune-ring' | 'crescent-moon'
  | 'storm-wreath' | 'koi-loop' | 'prism-shards' | 'ember-plume' | 'star-veil' | 'glass-bubbles';
export type AttachedTopperStyle =
  | 'laurel' | 'tiara' | 'gold-horns' | 'plume' | 'mohawk-crest' | 'jester-points'
  | 'spiked-crown' | 'cat-ears' | 'bunny-ears' | 'sprout' | 'flame-crest' | 'royal-antlers';

export interface TopperDef {
  id: string;
  name: string;
  description: string;
  tier: CosmeticTier;
  mode: TopperMode;
  style: FloatTopperStyle | AttachedTopperStyle | 'none';
  cost: number;
}

import { NO_TOPPER_ID } from '@/game/sprites/rigStyle';
export { NO_TOPPER_ID };

const t = (id: string, name: string, tier: CosmeticTier, mode: TopperMode, style: TopperDef['style'], description: string): TopperDef =>
  ({ id: `topper-${id}`, name, description, tier, mode, style, cost: LOOK_COST_BY_TIER[tier] });

export const TOPPERS: TopperDef[] = [
  { id: NO_TOPPER_ID, name: 'No Topper', description: 'Nothing over the head.', tier: 'standard', mode: 'attached', style: 'none', cost: 0 },
  // Flowing, above the head.
  t('petal-drift', 'Petal Drift', 'uncommon', 'float', 'petal-drift', 'Pale petals fall slowly around the top of the head and never reach the ground.'),
  t('glass-bubbles', 'Glass Bubbles', 'uncommon', 'float', 'glass-bubbles', 'Bubbles rise off the crown, wobble, and pop without a sound.'),
  t('crescent-moon', 'Crescent Moon', 'rare', 'float', 'crescent-moon', 'A small moon rocks gently over the head like a cradle.'),
  t('star-veil', 'Star Veil', 'rare', 'float', 'star-veil', 'A hanging arc of stars that twinkle one after another.'),
  t('koi-loop', 'Koi Loop', 'rare', 'float', 'koi-loop', 'A bright koi swims a lazy figure eight above the head.'),
  t('ember-plume', 'Ember Plume', 'epic', 'float', 'ember-plume', 'A tall plume of flame that leans away from whichever way you run.'),
  t('rune-ring', 'Rune Ring', 'epic', 'float', 'rune-ring', 'A slow ring of glowing marks turning above the head.'),
  t('spark-fountain', 'Spark Fountain', 'epic', 'float', 'spark-fountain', 'Sparks leap up from the crown and fall back in a bright arc.'),
  t('storm-wreath', 'Storm Wreath', 'legendary', 'float', 'storm-wreath', 'A thin wreath of cloud with a bolt that picks its moment.'),
  t('aurora-ribbon', 'Aurora Ribbon', 'legendary', 'float', 'aurora-ribbon', 'Ribbons of light stream over the head and trail behind.'),
  t('comet-halo', 'Comet Halo', 'mythic', 'float', 'comet-halo', 'A comet circles the head, leaving a long glowing tail.'),
  t('prism-shards', 'Prism Shards', 'mythic', 'float', 'prism-shards', 'A ring of glass shards turning, each flashing a different color.'),
  // Attached, part of the head.
  t('sprout', 'Sprout', 'uncommon', 'attached', 'sprout', 'A small green-gold shoot with two leaves and a bud.'),
  t('cat-ears', 'Cat Ears', 'uncommon', 'attached', 'cat-ears', 'Two pointed ears with a bright inner lining.'),
  t('bunny-ears', 'Bunny Ears', 'rare', 'attached', 'bunny-ears', 'Two tall ears that rise straight up.'),
  t('mohawk-crest', 'Mohawk Crest', 'rare', 'attached', 'mohawk-crest', 'A bright, uneven ridge from front to back.'),
  t('laurel', 'Laurel', 'rare', 'attached', 'laurel', 'A leaf wreath that wraps the top and sides of the head.'),
  t('jester-points', 'Jester Points', 'epic', 'attached', 'jester-points', 'Two long points with glowing bells at the ends.'),
  t('plume', 'Plume', 'epic', 'attached', 'plume', 'A tall curving feather that changes color as it rises.'),
  t('tiara', 'Tiara', 'epic', 'attached', 'tiara', 'A thin band with three points and a glowing gem.'),
  t('spiked-crown', 'Spiked Crown', 'legendary', 'attached', 'spiked-crown', 'A hard band with bright spikes, each tipped with light.'),
  t('flame-crest', 'Flame Crest', 'legendary', 'attached', 'flame-crest', 'A crest of three layered flames fixed to the head.'),
  t('gold-horns', 'Gilded Horns', 'mythic', 'attached', 'gold-horns', 'Large curved horns in bright gold, set into the head.'),
  t('royal-antlers', 'Royal Antlers', 'mythic', 'attached', 'royal-antlers', 'Branching antlers with a bright tip on every prong.'),
];

export const TOPPERS_BY_ID: Record<string, TopperDef> = Object.fromEntries(TOPPERS.map((entry) => [entry.id, entry]));
export const topperOf = (id: string | undefined): TopperDef | undefined => (id ? TOPPERS_BY_ID[id] : undefined);
export const topperPrice = (entry: TopperDef, tierPrices: Record<string, number>): number => tierPrices[entry.tier] ?? tierPrices.standard ?? 150;

/** The canvas style for a floating topper id, or undefined for none/attached ones. */
export function floatTopperStyle(id: string | undefined): FloatTopperStyle | undefined {
  const entry = topperOf(id);
  return entry && entry.mode === 'float' ? (entry.style as FloatTopperStyle) : undefined;
}
