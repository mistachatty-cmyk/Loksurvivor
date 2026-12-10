import { buildOperatorRig, FORGE_CATEGORIES, categoryOf, normalizeExtraLayers, type FeatureField, type OperatorDesign } from './operatorForge';
import { HAIR, HEADWEAR, EYES, BROWS, MOUTHS, MARKS, TOPS, SHOULDERS, SLEEVES, BELTS, LEGWEAR, BOOTS, ACCESSORIES, BACKS, HELD, readOperatorGeo, MAX_EXTRA_LAYERS, type ExtraLayerSlot, type OperatorExtraLayer } from '@/game/sprites/operatorDetail';
import type { SpritePalette, SpriteRig } from '@/game/types';

/** The wardrobe is a stack of interchangeable slots, not a flattened hero. */
export const OPERATOR_ASSET_COUNT = FORGE_CATEGORIES.reduce((sum, cat) => sum + cat.ids.length, 0);
export function equipOperatorAsset(design: OperatorDesign, slot: FeatureField, asset: string): OperatorDesign {
  const cat = categoryOf(slot);
  if (!cat?.ids.includes(asset)) return design;
  return { ...design, style: 'detailed', look: { ...design.look, [slot]: asset } };
}
export function recolorOperatorAsset(design: OperatorDesign, slot: FeatureField, color: keyof SpritePalette): OperatorDesign {
  const cat = categoryOf(slot);
  if (!cat || !Object.hasOwn(design.palette, color)) return design;
  return { ...design, style: 'detailed', look: { ...design.look, [cat.colorField]: color } };
}
/** Start with face and body defaults; no changes to body measurements, palette,
 * motion, identity, saved source or kit. Undo is handled by Forge history. */
export function clearOperatorAssets(design: OperatorDesign): OperatorDesign {
  const look = { ...design.look };
  for (const cat of FORGE_CATEGORIES) look[cat.field] = cat.none ?? (cat.field === 'hair' ? 'bald' : cat.ids[0]!);
  return { ...design, style: 'detailed', look, extraLayers: undefined, heldHand: undefined };
}

const ASSET_TABLES = { hair: HAIR, headwear: HEADWEAR, eyes: EYES, brows: BROWS, mouth: MOUTHS, mark: MARKS, top: TOPS, shoulders: SHOULDERS, sleeves: SLEEVES, belt: BELTS, legwear: LEGWEAR, boots: BOOTS, accessory: ACCESSORIES, back: BACKS, held: HELD };

/** Static thumbnail contains the actual reusable item, not another hero pose. */
export function operatorAssetSwatch(design: OperatorDesign, slot: FeatureField, asset: string): SpriteRig | null {
  const cat = categoryOf(slot);
  const make = ASSET_TABLES[slot]?.[asset];
  if (!cat?.ids.includes(asset) || !make) return null;
  const base = buildOperatorRig({ ...design, style: 'classic', motion: undefined });
  const geo = readOperatorGeo(base);
  if (!geo) return null;
  const parts = make(geo, design.look[cat.colorField]);
  if (!parts.length) return null;
  const minX = Math.min(...parts.map(part => part.x));
  const maxX = Math.max(...parts.map(part => part.x + part.w));
  const minY = Math.min(...parts.map(part => part.y));
  const maxY = Math.max(...parts.map(part => part.y + part.h));
  const center = Math.floor((minX + maxX) / 2);
  return { ...base, pixelHeight: Math.max(1, maxY - minY), parts: parts.map(part => ({ ...part, x: part.x - center, y: part.y - minY })).sort((a,b) => (a.z ?? 0) - (b.z ?? 0)),
    anims: { ...base.anims, idle: { frames: [{}], frameMs: 200, loop: true } } };
}

export { MAX_EXTRA_LAYERS };
export function addOperatorLayer(design: OperatorDesign, slot: ExtraLayerSlot, asset: string): OperatorDesign {
  const layers = design.extraLayers ?? [];
  if (layers.length >= MAX_EXTRA_LAYERS) return design;
  const cat = categoryOf(slot);
  if (!cat?.ids.includes(asset) || asset === cat.none) return design;
  const next = normalizeExtraLayers([...layers, { slot, asset, color: design.look[cat.colorField], x: 0, y: 0 }]);
  return next.length > layers.length ? { ...design, style: 'detailed', extraLayers: next } : design;
}
export function editOperatorLayer(design: OperatorDesign, index: number, patch: Partial<Pick<OperatorExtraLayer, 'x' | 'y' | 'color' | 'hand'>>): OperatorDesign {
  if (!design.extraLayers?.[index]) return design;
  return { ...design, extraLayers: normalizeExtraLayers(design.extraLayers.map((layer, i) => i === index ? { ...layer, ...patch } : layer)) };
}
export function removeOperatorLayer(design: OperatorDesign, index: number): OperatorDesign {
  if (!design.extraLayers?.[index]) return design;
  const next = design.extraLayers.filter((_, i) => i !== index);
  return { ...design, extraLayers: next.length ? next : undefined };
}
