import type { SpritePalette } from '@/game/types';
import { mixColor } from './paletteStyles';

/** Perceptual byte-weighted value, used for pixel-art separation, not WCAG contrast. */
export function paletteValue(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  return .2126 * ((n >> 16) & 255) + .7152 * ((n >> 8) & 255) + .0722 * (n & 255);
}
function atMost(hex: string, max: number): string {
  const v = paletteValue(hex);
  return v <= max ? hex : mixColor(hex, '#000000', 1 - Math.max(0, max - 1) / v);
}
function atLeast(hex: string, min: number): string {
  const v = paletteValue(hex);
  return v >= min ? hex : mixColor(hex, '#ffffff', Math.min(1, (min + 1 - v) / (255 - v)));
}
/** Keep shadow, body, outline and highlight visually distinct, while keeping
 * hues and the authored skin channel intact. Only applied to opted-in recolors. */
export function clarifySpritePalette(p: SpritePalette): SpritePalette {
  const body = atLeast(p.body, 48);
  const bodyDark = atMost(p.bodyDark, paletteValue(body) - 24);
  const ink = atMost(p.ink, Math.max(8, paletteValue(bodyDark) - 12));
  const accent = atMost(p.accent, 226);
  const accentBright = atLeast(p.accentBright, paletteValue(accent) + 20);
  return { ...p, body, bodyDark, ink, accent, accentBright };
}
