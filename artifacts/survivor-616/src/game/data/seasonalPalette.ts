import type { SeasonMode, SpritePalette } from '@/game/types';
import { BASE_PALETTES_BY_ID, makeVariant, seasonForMonth, toSevenSlot, type Season } from '../../../../../lib/lok-universe/src/palettes';

export const SEASON_MODES: readonly SeasonMode[] = ['off', 'auto', 'winter', 'autumn'];
export const SEASON_MODE_LABEL: Record<SeasonMode, string> = { off: 'Off', auto: 'Auto (follow the calendar)', winter: 'Winter', autumn: 'Autumn' };

/** Which overlay applies for a mode and a calendar month (1..12). The caller supplies the month so this stays a pure function. */
export function activeSeason(mode: SeasonMode, month: number): Season {
  if (mode === 'off') return null;
  return mode === 'auto' ? seasonForMonth(month) : mode;
}

/**
 * The seasonal overlay of a registry theme (cosmetic only, never saved). Only the base look of an everyday registry
 * theme takes an overlay: midnight, retro16, brand, pool and the original 616 palettes stay exactly as chosen.
 */
export function seasonalOverlay(paletteId: string, mode: SeasonMode, month: number): SpritePalette | undefined {
  const season = activeSeason(mode, month);
  const base = season ? BASE_PALETTES_BY_ID[paletteId] : undefined;
  if (!season || !base) return undefined;
  return toSevenSlot(makeVariant(base, season));
}
