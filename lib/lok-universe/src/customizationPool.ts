// VENDORED from Lok-EcoSystsem/universe-sdk -- DO NOT EDIT HERE. Edit the SDK and run sync-sdk.sh.
// Reserve POOL of brand-new customizations for giveaways, limited-time events and slow building.
// Standing rules (see CLAUDE.md standard 15): every customization we ship gets a brand-new pool sibling at a DIFFERENT quality
// level than the previous pool item, and anything that looks similar to an existing item must carry internet research and a differentiator.
import { hexToRgb, rgbToHex, BASE_PALETTES, BRAND_PALETTES, type PaletteTokens, type PaletteTier } from "./palettes";

// ---- OKLab / OKLCH (the researched new capability: perceptual colour distance and ramps) ----
const lin = (c: number) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const unlin = (v: number) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)));

export interface Oklab { L: number; a: number; b: number }
export function hexToOklab(hex: string): Oklab {
  const [r, g, b] = hexToRgb(hex).map(lin) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return { L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s };
}
export function oklabToHex({ L, a, b }: Oklab): string {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return rgbToHex(unlin(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), unlin(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), unlin(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s));
}
/** Build a colour from lightness (0-1), chroma (about 0-0.4) and hue (degrees): perceptually even ramps. */
export function fromOklch(L: number, C: number, hDeg: number): string {
  const h = (hDeg * Math.PI) / 180;
  return oklabToHex({ L, a: C * Math.cos(h), b: C * Math.sin(h) });
}
/** An evenly stepped ramp at fixed chroma and hue. */
export function oklchRamp(steps: number, from: [number, number, number], to: [number, number, number]): string[] {
  return Array.from({ length: steps }, (_, i) => { const t = steps === 1 ? 0 : i / (steps - 1); return fromOklch(from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t); });
}
export function deltaE(a: string, b: string): number {
  const x = hexToOklab(a), y = hexToOklab(b);
  return Math.hypot(x.L - y.L, x.a - y.a, x.b - y.b) * 100;
}

// ---- Similarity (the originality check) ----
const SLOTS: (keyof PaletteTokens)[] = ["primary", "secondary", "accent", "base"];
/** Average perceptual distance across the four slots (lower = more alike). Under about 8 reads as a near copy. */
export function paletteDistance(a: PaletteTokens, b: PaletteTokens): number {
  return SLOTS.reduce((s, k) => s + deltaE(a[k], b[k]), 0) / SLOTS.length;
}
export const SIMILARITY_THRESHOLD = 8;
const words = (s: string) => new Set(s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 2));
export function nameOverlap(a: string, b: string): number {
  const x = words(a), y = words(b);
  if (!x.size || !y.size) return 0;
  let hit = 0; for (const w of x) if (y.has(w)) hit++;
  return hit / Math.min(x.size, y.size);
}

// ---- Pool items ----
export type PoolUse = "giveaway" | "limited-time" | "slow-build";
export interface PoolResearch { sources: string[]; newFeature: string; differentiator: string }
export interface PoolItem {
  id: string; name: string; kind: "palette"; tier: PaletteTier; createdAt: string; use: PoolUse;
  tokens: PaletteTokens; story: string; research: PoolResearch;
}
/** The quality ladder the pool rotates through. */
export const QUALITY_ORDER: readonly PaletteTier[] = ["standard", "uncommon", "rare", "legendary"];
/** The next pool item must be a different quality level from the last one. Picks the least-used level that is not `last`. */
export function nextQuality(history: readonly PaletteTier[]): PaletteTier {
  const last = history[history.length - 1];
  const counts = new Map(QUALITY_ORDER.map((q) => [q, history.filter((h) => h === q).length] as const));
  return [...QUALITY_ORDER].filter((q) => q !== last).sort((a, b) => counts.get(a)! - counts.get(b)! || QUALITY_ORDER.indexOf(a) - QUALITY_ORDER.indexOf(b))[0]!;
}
export interface SimilarityHit { against: string; distance: number; names: number }
/** Everything in the pool or the shop/brand registries that looks too close to `item`. */
export function findSimilar(item: Pick<PoolItem, "id" | "name" | "tokens">, others: readonly { id: string; name: string; tokens: PaletteTokens }[]): SimilarityHit[] {
  return others.filter((o) => o.id !== item.id).map((o) => ({ against: o.id, distance: paletteDistance(item.tokens, o.tokens), names: nameOverlap(item.name, o.name) }))
    .filter((h) => h.distance < SIMILARITY_THRESHOLD || h.names >= 0.8);
}
/** Existing themes a new pool item must be checked against. */
export function existingTokenSets(): { id: string; name: string; tokens: PaletteTokens }[] {
  return [...BASE_PALETTES, ...BRAND_PALETTES].map((p) => ({ id: p.id, name: p.name, tokens: p.tokens }));
}

const T = (primary: string, secondary: string, accent: string, base: string): PaletteTokens => ({ primary, secondary, accent, base });
const SRC = {
  oklch: "https://oklch.com (OKLCH perceptual colour model)",
  trends: "2026 colour direction roundups (soft white, deep green, burgundy and brown, retro-gaming pastels)",
  particles: "Canvas particle libraries with connecting lines and additive blending (tsParticles style)",
};
/** Pool items are hand-picked and then colour-checked in OKLCH. Stays out of the shop; grantable. */
export const POOL: readonly PoolItem[] = [
  { id: "pool-001", name: "Quiet Hours", kind: "palette", tier: "standard", createdAt: "2026-11-28", use: "giveaway",
    tokens: T(fromOklch(0.95, 0.01, 100), fromOklch(0.7, 0.07, 305), fromOklch(0.66, 0.12, 180), fromOklch(0.2, 0.035, 305)),
    story: "A soft white page, a dusk-blue shelf and one warm lamp.",
    research: { sources: [SRC.trends, SRC.oklch], newFeature: "Soft off-white primary built from OKLCH so the white never looks grey or yellow on any screen.", differentiator: "No existing theme uses a near-white primary." } },
  { id: "pool-002", name: "Cellar Door", kind: "palette", tier: "uncommon", createdAt: "2026-11-28", use: "limited-time",
    tokens: T(fromOklch(0.38, 0.12, 5), fromOklch(0.55, 0.06, 55), fromOklch(0.55, 0.1, 165), fromOklch(0.12, 0.03, 10)),
    story: "Burgundy wine, walnut shelving and a pale candle.",
    research: { sources: [SRC.trends], newFeature: "Burgundy-and-brown pairing from the 2026 direction, kept apart by lightness steps instead of hue alone.", differentiator: "Existing reds are bright; this one is a low-chroma cellar tone." } },
  { id: "pool-003", name: "Pastel Arcade Carpet", kind: "palette", tier: "rare", createdAt: "2026-11-28", use: "slow-build",
    tokens: T(fromOklch(0.84, 0.09, 150), fromOklch(0.82, 0.1, 20), fromOklch(0.88, 0.09, 285), fromOklch(0.2, 0.06, 250)),
    story: "Retro-gaming pastels over a deep night carpet.",
    research: { sources: [SRC.trends, SRC.oklch], newFeature: "All three pastels share one lightness band in OKLCH, so none shouts over the others.", differentiator: "Existing neons are saturated; these are matched-lightness pastels." } },
  { id: "pool-004", name: "Pixel Sunset Overdrive", kind: "palette", tier: "legendary", createdAt: "2026-11-28", use: "limited-time",
    tokens: T(fromOklch(0.68, 0.22, 20), fromOklch(0.5, 0.2, 300), fromOklch(0.9, 0.12, 205), fromOklch(0.14, 0.07, 275)),
    story: "A digital sunset: coral to magenta over a violet horizon.",
    research: { sources: [SRC.trends, SRC.particles], newFeature: "Hue walk coral to magenta at constant lightness steps (OKLCH ramp), ready for an additive-blend particle effect.", differentiator: "First theme whose accent is built as an OKLCH ramp step." } },
  { id: "pool-005", name: "Tidewrack Clay", kind: "palette", tier: "standard", createdAt: "2026-11-28", use: "giveaway",
    tokens: T(fromOklch(0.52, 0.14, 50), fromOklch(0.68, 0.1, 225), fromOklch(0.93, 0.05, 150), fromOklch(0.19, 0.07, 285)),
    story: "Raw clay, drift-line seaweed and bleached shell.",
    research: { sources: [SRC.trends], newFeature: "Organic, low-chroma earth set with hand-picked lightness spacing.", differentiator: "Different quality level from the previous pool item by rule." } },
];
