import type { PaletteEffectKind, SpritePalette, ThemedPaletteDef } from '@/game/types';
import { GSIX_REGISTRY_PALETTES } from './gsixRegistryPalettes';
import { mixColor } from '@/game/sprites/paletteStyles';
import { clarifySpritePalette } from '@/game/sprites/paletteValue';

export const REACTIVE_KINDS = ['dash-lattice', 'vital-thread', 'strike-foil'] as const;
export type ReactivePaletteKind = typeof REACTIVE_KINDS[number];
export function isReactivePalette(kind: PaletteEffectKind | undefined): kind is ReactivePaletteKind {
  return kind === 'dash-lattice' || kind === 'vital-thread' || kind === 'strike-foil';
}
export const REACTIVE_LABELS: Record<ReactivePaletteKind, string> = {
  'dash-lattice': 'Dodge: folds outward during a dash, closes as it recovers.',
  'vital-thread': 'Health: eight woven stitches show the remaining health fraction.',
  'strike-foil': 'Attack: foil facets flare outward and settle on each attack.',
};
const byId = new Map(GSIX_REGISTRY_PALETTES.map(p => [p.id, p]));
type Recipe = [id: string, name: string, base: string, trim: string, kind: ReactivePaletteKind, tier: 'rare' | 'legendary', note: string];
const RECIPES: Recipe[] = [
  ['calder-fold', 'Calder Fold', 'gr-03', 'gr-04', 'dash-lattice', 'legendary', 'Burnt steel, enamel blue and cold folded light.'],
  ['river-loom', 'River Loom', 'gr-06', 'gr-21', 'vital-thread', 'rare', 'River moss threaded with slate and foamy blue.'],
  ['walnut-foil', 'Walnut Foil', 'gr-05', 'gr-03', 'strike-foil', 'rare', 'Warm timber with lacquered red steel facets.'],
  ['gaslight-origami', 'Gaslight Origami', 'gr-08', 'gr-07', 'dash-lattice', 'rare', 'Brick red and brass with pleated paper light.'],
  ['fern-stitched', 'Fern Stitched', 'gr-11', 'gr-06', 'vital-thread', 'rare', 'Dry fern and river jade interwoven.'],
  ['ceramic-refrain', 'Ceramic Refrain', 'gr-30', 'gr-05', 'strike-foil', 'legendary', 'Lake dawn glaze and warm walnut trim.'],
  ['bridge-fold', 'Bridge Fold', 'gr-04', 'gr-22', 'dash-lattice', 'rare', 'Cobalt steel with ice-pink articulated edges.'],
  ['amber-weft', 'Amber Weft', 'gr-09', 'gr-24', 'vital-thread', 'legendary', 'Amber brick and green neon woven together.'],
  ['slate-hammer', 'Slate Hammer', 'gr-21', 'gr-03', 'strike-foil', 'rare', 'Rain-wet slate with a red-hot foil edge.'],
];
export const REACTIVE_PALETTES: ThemedPaletteDef[] = RECIPES.map(([id, name, base, trim, kind, tier, note]) => {
  const a = byId.get(base)!, b = byId.get(trim)!;
  const p = a.palette, q = b.palette;
  const palette: SpritePalette = clarifySpritePalette({
    ink: mixColor(p.ink, q.ink, .35),
    body: mixColor(p.body, q.body, .18),
    bodyDark: mixColor(p.bodyDark, q.bodyDark, .28),
    accent: mixColor(p.accent, q.accent, .72),
    accentBright: mixColor(p.accentBright, q.accentBright, .65),
    skin: p.skin,
    glow: mixColor(p.glow, q.glow, .64),
  });
  return { id, name, description: `${note} Remixed from ${a.name} and ${b.name}. ${REACTIVE_LABELS[kind]}`,
    cost: tier === 'rare' ? 3 : 4, tier, effect: { kind, label: kind === 'dash-lattice' ? 'Dodge fold' : kind === 'vital-thread' ? 'Woven vitality' : 'Strike foil', speed: .55, intensity: tier === 'rare' ? .65 : .82 }, palette };
});
export const REACTIVE_PALETTE_IDS: ReadonlySet<string> = new Set(REACTIVE_PALETTES.map(p => p.id));
export const REACTIVE_PALETTES_BY_ID = Object.fromEntries(REACTIVE_PALETTES.map(p => [p.id, p]));
