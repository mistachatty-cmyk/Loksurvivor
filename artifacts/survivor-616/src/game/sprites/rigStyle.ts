/**
 * Rig styling: patterns, body forms and trim, applied to ANY `SpriteRig`.
 *
 * Nothing here is authored per character. Every layer is computed from the rig's own parts, found by `PartKey`
 * (torso, legs, arms, head), so a new humanoid, quadruped, blob or forged operator gets patterns that fill its real
 * body, trim that follows its real edges and forms that stretch its real proportions, with no extra work.
 *
 *  - Pattern: small overlay cells painted over the torso, legs and arms (`overlay` parts: no outline, so cells stay crisp).
 *  - Form:    body proportion zones (legs / torso / head scale) plus optional attachments (horns, tail, wings...).
 *  - Trim:    stripes, hems, collars, perimeters and sashes laid along each body part's edges.
 *
 * Presentation only. `pixelHeight`, hitboxes and anims are untouched, so styling never changes gameplay. A style is a
 * `{ pattern, form, trim }` triple of ids from `data/looks.ts`; `styledRig` caches the result per (rig, triple) so the
 * sprite bake cache in `render/sprite.ts` keeps hitting the same object.
 */
import type { PartKey, SpritePalette, SpritePart, SpriteRig } from '@/game/types';

type Slot = keyof SpritePalette;

export interface RigStyleSpec {
  pattern?: string;
  form?: string;
  trim?: string;
  /** Attached head-top accessory id (data/toppers.ts). Floating toppers are drawn by render/topper.ts, not here. */
  topper?: string;
}

export const NO_PATTERN_ID = 'pattern-plain';
export const NO_FORM_ID = 'form-stock';
export const NO_TRIM_ID = 'trim-none';
export const NO_TOPPER_ID = 'topper-none';

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function hash2(x: number, y: number, seed: number): number {
  let h = (x + 1) * 374761393 + (y + 1) * 668265263 + seed * 2147483647;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function seedOf(id: string): number {
  let s = 7;
  for (let i = 0; i < id.length; i += 1) s = (s * 31 + id.charCodeAt(i)) % 9973;
  return s;
}

interface Rect { x: number; y: number; w: number; h: number }

function boundsOf(parts: SpritePart[], key: PartKey): Rect | null {
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  for (const p of parts) {
    if (p.key !== key || p.overlay) continue;
    x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x + p.w); y1 = Math.max(y1, p.y + p.h);
  }
  return Number.isFinite(x0) ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}

/** The body part a style paints on: the largest non-overlay part of a key (a rig may carry extras under the same key). */
function hostIndex(parts: SpritePart[], key: PartKey): number {
  let best = -1; let area = 0;
  parts.forEach((p, i) => {
    if (p.key !== key || p.overlay || p.color === 'ink') return;
    if (p.w * p.h > area) { best = i; area = p.w * p.h; }
  });
  return best;
}

const PATTERN_KEYS: PartKey[] = ['torso', 'legL', 'legR', 'armL', 'armR'];
const TRIM_KEYS: PartKey[] = ['torso', 'head', 'legL', 'legR', 'armL', 'armR'];

/* ------------------------------------------------------------------ */
/* Patterns                                                            */
/* ------------------------------------------------------------------ */

interface Cell { x: number; y: number; w: number; h: number; base: Slot; alt: Slot; seed: number }
type PatternFn = (c: Cell) => Slot | null;

const mid = (c: Cell) => Math.floor((c.w - 1) / 2);

export const PATTERN_FNS: Record<string, PatternFn> = {
  pinstripe: (c) => (c.x % 3 === 0 ? c.alt : null),
  hoops: (c) => (c.y % 3 === 1 ? c.alt : null),
  checker: (c) => ((c.x + c.y) % 2 === 0 ? c.alt : null),
  polka: (c) => (c.x % 3 === 1 && c.y % 3 === 1 ? 'accentBright' : null),
  chevron: (c) => ((Math.abs(c.x - mid(c)) + c.y) % 4 === 0 ? 'accent' : null),
  hazard: (c) => ((c.x + c.y) % 6 < 2 ? 'accent' : (c.x + c.y) % 6 === 3 ? 'ink' : null),
  plaid: (c) => (c.x % 4 === 1 && c.y % 4 === 1 ? 'accent' : c.x % 4 === 1 || c.y % 4 === 1 ? c.alt : null),
  scales: (c) => ((c.x + (((c.y >> 1) & 1) * 2)) % 4 === 0 && c.y % 2 === 0 ? 'accent' : null),
  circuit: (c) => {
    if (c.y % 3 === 0 && c.x % 8 < 5) return c.x % 8 === 4 ? 'accentBright' : 'glow';
    if (c.x % 4 === 2 && hash2(c.x >> 2, c.y / 3 | 0, c.seed) < 0.55) return 'glow';
    return null;
  },
  camo: (c) => {
    const n = hash2(c.x >> 1, c.y >> 1, c.seed);
    return n < 0.3 ? 'bodyDark' : n > 0.86 ? 'ink' : n > 0.7 ? 'accent' : null;
  },
  stars: (c) => ((c.x * 7 + c.y * 13 + c.seed) % 11 === 0 ? 'accentBright' : (c.x * 5 + c.y * 3 + c.seed) % 17 === 0 ? 'glow' : null),
  argyle: (c) => (Math.abs((c.x % 6) - 3) + Math.abs((c.y % 6) - 3) === 2 ? 'accent' : null),
  waves: (c) => ((c.y + Math.round(Math.sin(c.x * 1.1))) % 4 === 0 ? 'accentBright' : null),
  bricks: (c) => (c.y % 3 === 0 ? 'ink' : c.x % 4 === (((c.y / 3) | 0) % 2) * 2 ? 'ink' : null),
  zigzag: (c) => ((c.x + (c.y % 4 < 2 ? c.y % 4 : 4 - (c.y % 4))) % 4 === 0 ? 'accent' : null),
  halftone: (c) => (c.x % 2 === 0 && c.y % 2 === 0 && hash2(c.x, c.y, c.seed) < (c.y + 1) / (c.h + 1) ? 'accent' : null),
  tiger: (c) => (((c.x + c.y * 2) % 7 < 2) && hash2(c.x >> 1, c.y >> 1, c.seed) < 0.78 ? 'ink' : null),
  speckle: (c) => { const n = hash2(c.x, c.y, c.seed); return n < 0.1 ? 'accentBright' : n < 0.22 ? 'bodyDark' : null; },
  houndstooth: (c) => ((((c.x >> 1) + (c.y >> 1)) % 2 === 0) && (c.x + c.y) % 2 === 0 ? c.alt : null),
  blueprint: (c) => (c.x % 4 === 0 || c.y % 4 === 0 ? 'glow' : null),
  prismatic: (c) => {
    const band = (c.x + c.y) % 6;
    return band === 0 ? 'glow' : band === 2 ? 'accentBright' : band === 4 ? 'accent' : null;
  },
  stormfront: (c) => {
    const bolt = (c.x + Math.round(Math.sin(c.y * 0.9) * 2)) % 6 === 0;
    return bolt ? 'accentBright' : hash2(c.x, c.y >> 1, c.seed) < 0.12 ? 'glow' : null;
  },
};

function patternParts(parts: SpritePart[], patternId: string): Map<number, SpritePart[]> {
  const fn = PATTERN_FNS[patternId.replace(/^pattern-/, '')];
  const out = new Map<number, SpritePart[]>();
  if (!fn) return out;
  const seed = seedOf(patternId);
  for (const key of PATTERN_KEYS) {
    const i = hostIndex(parts, key);
    if (i < 0) continue;
    const host = parts[i]!;
    if (host.w < 2 || host.h < 2) continue;
    const alt: Slot = host.color === 'bodyDark' ? 'body' : 'bodyDark';
    const cells: SpritePart[] = [];
    for (let y = 0; y < host.h; y += 1) {
      let runSlot: Slot | null = null; let runStart = 0;
      const flush = (end: number) => {
        if (runSlot && end > runStart) cells.push({ key, x: host.x + runStart, y: host.y + y, w: end - runStart, h: 1, color: runSlot, z: (host.z ?? 0) + 0.5, overlay: true });
      };
      for (let x = 0; x < host.w; x += 1) {
        const slot = fn({ x, y, w: host.w, h: host.h, base: host.color, alt, seed });
        if (slot !== runSlot) { flush(x); runSlot = slot; runStart = x; }
      }
      flush(host.w);
    }
    out.set(i, cells);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Forms                                                               */
/* ------------------------------------------------------------------ */

/** [x scale, y scale] for the legs, torso (and arms) and head zones. */
export interface FormZones { l: [number, number]; t: [number, number]; h: [number, number] }

type Attach = 'horned' | 'spiked' | 'antennae' | 'pauldrons' | 'tail' | 'dorsal-fin' | 'jetpack' | 'wings';

export interface FormRecipe { zones?: FormZones; attach?: Attach[] }

export const FORM_RECIPES: Record<string, FormRecipe> = {
  'broad-shoulders': { zones: { l: [1, 1], t: [1.25, 1.05], h: [1, 1] } },
  lean: { zones: { l: [0.9, 1.1], t: [0.8, 1.05], h: [0.9, 1] } },
  tall: { zones: { l: [0.95, 1.2], t: [0.95, 1.12], h: [0.95, 1.05] } },
  stout: { zones: { l: [1.15, 0.8], t: [1.2, 0.92], h: [1.1, 0.95] } },
  pauldrons: { attach: ['pauldrons'] },
  'big-head': { zones: { l: [1, 1], t: [1, 0.95], h: [1.45, 1.4] } },
  horned: { attach: ['horned'] },
  antennae: { attach: ['antennae'] },
  'wide-stance': { zones: { l: [1.45, 0.95], t: [1, 1], h: [1, 1] } },
  tail: { attach: ['tail'] },
  powerhouse: { zones: { l: [1.1, 0.85], t: [1.4, 1.12], h: [0.95, 0.95] } },
  'lanky-spiked': { zones: { l: [0.85, 1.3], t: [0.8, 1.2], h: [0.9, 1] }, attach: ['spiked'] },
  jetpack: { attach: ['jetpack'] },
  'dorsal-fin': { attach: ['dorsal-fin'] },
  winged: { zones: { l: [0.95, 1.12], t: [0.95, 1.1], h: [1, 1] }, attach: ['wings'] },
  'crowned-titan': { zones: { l: [1.1, 0.9], t: [1.4, 1.15], h: [1.05, 1] }, attach: ['horned', 'pauldrons'] },
  'prism-colossus': { zones: { l: [1.2, 0.9], t: [1.45, 1.15], h: [1.4, 1.3] }, attach: ['horned', 'pauldrons', 'wings'] },
  'apex-wraith': { zones: { l: [0.8, 1.35], t: [0.75, 1.25], h: [0.95, 1.05] }, attach: ['wings', 'antennae', 'tail'] },
};

function applyZones(parts: SpritePart[], z: FormZones): SpritePart[] {
  const torso = boundsOf(parts, 'torso');
  if (!torso) return parts;
  const legs = [boundsOf(parts, 'legL'), boundsOf(parts, 'legR')].filter((b): b is Rect => !!b);
  const head = boundsOf(parts, 'head');
  const L = legs.length ? Math.max(...legs.map((b) => b.y + b.h)) : torso.y;
  const T = torso.y + torso.h;
  const H = head ? head.y + head.h : T;
  const Lp = L * z.l[1];
  const Tp = Lp + (T - L) * z.t[1];
  const Hp = Tp + (H - T) * z.h[1];
  const F = (y: number) => (y <= L ? y * z.l[1] : y <= T ? Lp + (y - L) * z.t[1] : y <= H ? Tp + (y - T) * z.h[1] : Hp + (y - H));
  const kxOf = (p: SpritePart): number => {
    if (p.key === 'legL' || p.key === 'legR') return z.l[0];
    if (p.key === 'torso' || p.key === 'armL' || p.key === 'armR') return z.t[0];
    if (p.key === 'head' || p.key === 'face') return z.h[0];
    const cy = p.y + p.h / 2;
    return cy <= L ? z.l[0] : cy <= T ? z.t[0] : z.h[0];
  };
  return parts.map((p) => {
    if (p.key === 'shadow') return p;
    const k = kxOf(p);
    const x0 = Math.round(p.x * k); const x1 = Math.round((p.x + p.w) * k);
    const y0 = Math.round(F(p.y)); const y1 = Math.round(F(p.y + p.h));
    return { ...p, x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) };
  });
}

function attachParts(parts: SpritePart[], attach: Attach): { front: SpritePart[]; back: SpritePart[] } {
  const front: SpritePart[] = []; const back: SpritePart[] = [];
  const head = boundsOf(parts, 'head');
  const torso = boundsOf(parts, 'torso');
  const armL = boundsOf(parts, 'armL');
  const armR = boundsOf(parts, 'armR');
  if (attach === 'horned' && head) {
    const top = head.y + head.h; const r = head.x + head.w;
    front.push(
      { key: 'head', x: head.x, y: top, w: 2, h: 2, color: 'accentBright', z: 8 }, { key: 'head', x: head.x - 1, y: top + 1, w: 2, h: 2, color: 'accentBright', z: 8 }, { key: 'head', x: head.x - 2, y: top + 2, w: 1, h: 2, color: 'accent', z: 8 },
      { key: 'head', x: r - 2, y: top, w: 2, h: 2, color: 'accentBright', z: 8 }, { key: 'head', x: r - 1, y: top + 1, w: 2, h: 2, color: 'accentBright', z: 8 }, { key: 'head', x: r + 1, y: top + 2, w: 1, h: 2, color: 'accent', z: 8 },
    );
  } else if (attach === 'spiked' && head) {
    const top = head.y + head.h;
    for (let x = head.x, i = 0; x < head.x + head.w; x += 2, i += 1) front.push({ key: 'head', x, y: top, w: 1, h: i % 2 ? 3 : 2, color: i % 2 ? 'accent' : 'accentBright', z: 8 });
  } else if (attach === 'antennae' && head) {
    const top = head.y + head.h; const inset = Math.max(0, Math.floor(head.w / 4));
    for (const ax of [head.x + inset, head.x + head.w - 1 - inset]) {
      front.push({ key: 'head', x: ax, y: top, w: 1, h: 3, color: 'ink', z: 8 }, { key: 'head', x: ax - 1, y: top + 3, w: 3, h: 2, color: 'glow', z: 9 });
    }
  } else if (attach === 'pauldrons') {
    for (const [a, key] of [[armL, 'armL'], [armR, 'armR']] as const) {
      if (a) front.push({ key, x: a.x - 1, y: a.y + a.h - 1, w: a.w + 2, h: 2, color: 'accent', z: 7 }, { key, x: a.x, y: a.y + a.h + 1, w: a.w, h: 1, color: 'accentBright', z: 7 });
    }
  } else if (attach === 'tail' && torso) {
    const x0 = torso.x; const y0 = torso.y;
    back.push(
      { key: 'torso', x: x0 - 2, y: y0 + 1, w: 3, h: 2, color: 'bodyDark', z: 0 }, { key: 'torso', x: x0 - 4, y: y0 + 3, w: 3, h: 2, color: 'bodyDark', z: 0 },
      { key: 'torso', x: x0 - 5, y: y0 + 5, w: 2, h: 2, color: 'accent', z: 0 }, { key: 'torso', x: x0 - 5, y: y0 + 7, w: 2, h: 2, color: 'glow', z: 0 },
    );
  } else if (attach === 'dorsal-fin' && torso) {
    for (let r = 0; r < torso.h; r += 2) back.push({ key: 'torso', x: torso.x - 2 - ((r / 2) % 2 === 0 ? 0 : 1), y: torso.y + r, w: 2, h: 1, color: 'accent', z: 0 });
  } else if (attach === 'jetpack' && torso) {
    back.push(
      { key: 'torso', x: torso.x - 3, y: torso.y + 1, w: 3, h: Math.max(3, Math.round(torso.h * 0.75)), color: 'bodyDark', z: 0 },
      { key: 'torso', x: torso.x - 3, y: torso.y, w: 2, h: 1, color: 'ink', z: 0 }, { key: 'torso', x: torso.x - 3, y: torso.y - 2, w: 2, h: 2, color: 'glow', z: 0 },
    );
  } else if (attach === 'wings' && torso) {
    const slots: Slot[] = ['glow', 'accentBright', 'accent'];
    for (let i = 0; i < 3; i += 1) {
      const wd = 5 - i; const y = Math.max(torso.y - 1, torso.y + torso.h - 2 - i * 2);
      back.push({ key: 'aura', x: torso.x - wd - 1, y, w: wd, h: 2, color: slots[i]!, z: 0 }, { key: 'aura', x: torso.x + torso.w + 1, y, w: wd, h: 2, color: slots[i]!, z: 0 });
    }
  }
  return { front, back };
}

/* ------------------------------------------------------------------ */
/* Trims                                                               */
/* ------------------------------------------------------------------ */

type Emit = (x: number, y: number, w: number, h: number, slot: Slot) => void;
interface TrimCtx { w: number; h: number; key: PartKey; e: Emit; seed: number }
type TrimFn = (c: TrimCtx) => void;

function perimeter(c: TrimCtx, slotAt: (i: number) => Slot) {
  const { w, h, e } = c;
  if (w < 3 || h < 3) { e(0, 0, w, h, slotAt(0)); return; }
  let i = 0;
  for (let x = 0; x < w; x += 1) { e(x, h - 1, 1, 1, slotAt(i++)); e(x, 0, 1, 1, slotAt(i++)); }
  for (let y = 1; y < h - 1; y += 1) { e(0, y, 1, 1, slotAt(i++)); e(w - 1, y, 1, 1, slotAt(i++)); }
}

function sash(c: TrimCtx, slot: Slot) {
  if (c.key !== 'torso' || c.w < 3) return;
  for (let r = 0; r < c.h; r += 1) {
    const x = c.h > 1 ? Math.floor((r * (c.w - 2)) / (c.h - 1)) : 0;
    c.e(x, c.h - 1 - r, 2, 1, slot);
  }
}

export const TRIM_FNS: Record<string, TrimFn> = {
  hem: (c) => { if (c.key === 'torso') c.e(0, 0, c.w, 1, 'accent'); else if (c.key === 'legL' || c.key === 'legR') c.e(0, 0, c.w, 1, 'accentBright'); },
  cuffs: (c) => { if (c.key === 'armL' || c.key === 'armR') c.e(0, 0, c.w, Math.min(2, c.h), 'accent'); else if (c.key === 'legL' || c.key === 'legR') c.e(0, c.h - 1, c.w, 1, 'accent'); },
  collar: (c) => { if (c.key === 'torso') c.e(0, c.h - 1, c.w, 1, 'accentBright'); else if (c.key === 'head') c.e(0, 0, c.w, 1, 'accent'); },
  belt: (c) => {
    if (c.key !== 'torso') return;
    const by = Math.floor(c.h * 0.35);
    c.e(0, by, c.w, 1, 'ink');
    if (c.w >= 3) c.e(Math.floor(c.w / 2) - 1, by, 2, 1, 'accentBright');
  },
  'racing-stripes': (c) => {
    if (c.key === 'torso') { c.e(Math.floor(c.w / 4), 0, 1, c.h, 'accent'); c.e(c.w - 1 - Math.floor(c.w / 4), 0, 1, c.h, 'accent'); }
    else if (c.key === 'legL' || c.key === 'legR') c.e(Math.floor((c.w - 1) / 2), 0, 1, c.h, 'accent');
  },
  'double-line': (c) => { if (c.key === 'torso') { c.e(0, 1, c.w, 1, 'accent'); if (c.h > 4) c.e(0, 3, c.w, 1, 'accent'); } },
  'neon-edge': (c) => { if (c.key === 'torso' || c.key === 'head' || c.key === 'armL' || c.key === 'armR') perimeter(c, () => 'glow'); },
  studs: (c) => { if (c.key === 'torso') for (let x = 0; x < c.w; x += 2) { c.e(x, c.h - 1, 1, 1, 'accentBright'); c.e(x, 0, 1, 1, 'accentBright'); } },
  sash: (c) => sash(c, 'accent'),
  'spine-line': (c) => { if (c.key === 'torso' || c.key === 'head' || c.key === 'legL' || c.key === 'legR') c.e(Math.floor((c.w - 1) / 2), 0, 1, c.h, 'glow'); },
  'gilded-frame': (c) => {
    perimeter(c, () => 'accentBright');
    c.e(0, 0, 1, 1, 'accent'); c.e(c.w - 1, 0, 1, 1, 'accent'); c.e(0, c.h - 1, 1, 1, 'accent'); c.e(c.w - 1, c.h - 1, 1, 1, 'accent');
  },
  'rune-band': (c) => {
    if (c.key !== 'torso') return;
    const my = Math.floor(c.h / 2);
    for (let x = 0; x < c.w; x += 2) { c.e(x, my, 1, 1, 'glow'); c.e(x + 1, Math.min(c.h - 1, my + 1), 1, 1, 'accentBright'); }
  },
  'circuit-trim': (c) => {
    perimeter(c, () => 'glow');
    if (c.key === 'torso' || c.key === 'armL' || c.key === 'armR') for (let x = 2; x < c.w - 1; x += 3) { c.e(x, c.h - 2, 1, 1, 'accent'); c.e(x, 1, 1, 1, 'accent'); }
  },
  'royal-ermine': (c) => {
    if (c.key === 'torso') {
      c.e(0, Math.max(0, c.h - 2), c.w, Math.min(2, c.h), 'accentBright');
      for (let x = 0; x < c.w; x += 3) c.e(x, c.h - 2 + ((x / 3) % 2), 1, 1, 'ink');
    } else if (c.key === 'head') c.e(0, 0, c.w, 1, 'accentBright');
  },
  'aurora-weave': (c) => { const cycle: Slot[] = ['glow', 'accentBright', 'accent']; perimeter(c, (i) => cycle[i % 3]!); },
  'sunburst-sash': (c) => {
    sash(c, 'accentBright');
    if (c.key === 'torso') { c.e(0, 0, 1, 1, 'glow'); c.e(c.w - 1, c.h - 1, 1, 1, 'glow'); c.e(c.w - 1, 0, 1, 1, 'accent'); c.e(0, c.h - 1, 1, 1, 'accent'); }
    if (c.key === 'legL' || c.key === 'legR') c.e(0, 0, c.w, 1, 'glow');
  },
};

function trimParts(parts: SpritePart[], trimId: string): Map<number, SpritePart[]> {
  const fn = TRIM_FNS[trimId.replace(/^trim-/, '')];
  const out = new Map<number, SpritePart[]>();
  if (!fn) return out;
  const seed = seedOf(trimId);
  for (const key of TRIM_KEYS) {
    const i = hostIndex(parts, key);
    if (i < 0) continue;
    const host = parts[i]!;
    const cells: SpritePart[] = [];
    const e: Emit = (x, y, w, h, slot) => {
      const x0 = Math.max(0, x); const y0 = Math.max(0, y);
      const x1 = Math.min(host.w, x + w); const y1 = Math.min(host.h, y + h);
      if (x1 > x0 && y1 > y0) cells.push({ key, x: host.x + x0, y: host.y + y0, w: x1 - x0, h: y1 - y0, color: slot, z: (host.z ?? 0) + 0.6, overlay: true });
    };
    fn({ w: host.w, h: host.h, key, e, seed });
    out.set(i, cells);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Attached head-top accessories                                       */
/* ------------------------------------------------------------------ */

/** The top of the head (or of the whole model when it has no head part): x, width and the y the accessory sits on. */
interface Crown { l: number; r: number; w: number; c: number; t: number }

function crownOf(parts: SpritePart[]): Crown {
  const head = boundsOf(parts, 'head');
  const base = head ?? (() => {
    let x0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
    for (const p of parts) { if (p.key === 'shadow' || p.overlay) continue; if (p.y + p.h > y1) { y1 = p.y + p.h; x0 = p.x; x1 = p.x + p.w; } }
    return { x: x0, y: y1, w: x1 - x0, h: 0 };
  })();
  const l = base.x; const w = Math.max(2, base.w);
  // Sit on top of hair, hoods and other crest parts that rise out of the head, not inside them.
  let t = base.y + base.h;
  for (const p of parts) {
    if (p.overlay || (p.key !== 'crest' && p.key !== 'face')) continue;
    if (p.x < l + w && p.x + p.w > l && p.y <= t + 1) t = Math.max(t, p.y + p.h);
  }
  return { l, r: l + w, w, c: l + Math.floor(w / 2), t };
}

const tp = (x: number, y: number, w: number, h: number, color: Slot, z = 9): SpritePart => ({ key: 'head', x, y, w, h, color, z });

export const ATTACHED_TOPPER_FNS: Record<string, (c: Crown) => SpritePart[]> = {
  sprout: (c) => [tp(c.c, c.t, 1, 3, 'accent'), tp(c.c - 2, c.t + 3, 2, 1, 'accentBright'), tp(c.c + 1, c.t + 2, 2, 1, 'accentBright'), tp(c.c, c.t + 3, 1, 1, 'glow')],
  'cat-ears': (c) => [
    tp(c.l, c.t, 3, 1, 'bodyDark'), tp(c.l, c.t + 1, 2, 1, 'bodyDark'), tp(c.l, c.t + 2, 1, 1, 'bodyDark'), tp(c.l + 1, c.t, 1, 1, 'accent'),
    tp(c.r - 3, c.t, 3, 1, 'bodyDark'), tp(c.r - 2, c.t + 1, 2, 1, 'bodyDark'), tp(c.r - 1, c.t + 2, 1, 1, 'bodyDark'), tp(c.r - 2, c.t, 1, 1, 'accent'),
  ],
  'bunny-ears': (c) => [
    tp(c.l + 1, c.t, 2, 5, 'bodyDark'), tp(c.l + 1, c.t, 1, 4, 'accent'), tp(c.r - 3, c.t, 2, 5, 'bodyDark'), tp(c.r - 2, c.t, 1, 4, 'accent'),
  ],
  'mohawk-crest': (c) => {
    const out: SpritePart[] = [];
    const inset = c.w >= 8 ? Math.floor(c.w / 4) : 0;
    const from = c.l + inset; const to = c.r - inset;
    for (let x = from, i = 0; x < to; x += 1, i += 1) out.push(tp(x, c.t, 1, 3 + (i % 3 === 1 ? 1 : 0), i % 2 ? 'accentBright' : 'accent'));
    return out;
  },
  laurel: (c) => {
    const out: SpritePart[] = [tp(c.l - 1, c.t - 3, 1, 3, 'accent'), tp(c.r, c.t - 3, 1, 3, 'accent'), tp(c.l - 2, c.t - 1, 1, 1, 'accentBright'), tp(c.r + 1, c.t - 1, 1, 1, 'accentBright')];
    for (let x = c.l, i = 0; x < c.r; x += 2, i += 1) out.push(tp(x, c.t, 1, i % 2 ? 2 : 1, 'accent'));
    return out;
  },
  'jester-points': (c) => [
    tp(c.l, c.t, c.w, 1, 'accentBright'),
    tp(c.l - 1, c.t + 1, 2, 2, 'accent'), tp(c.l - 3, c.t + 3, 2, 2, 'accent'), tp(c.l - 4, c.t + 5, 2, 2, 'glow'),
    tp(c.r - 1, c.t + 1, 2, 2, 'accent'), tp(c.r + 1, c.t + 3, 2, 2, 'accent'), tp(c.r + 2, c.t + 5, 2, 2, 'glow'),
  ],
  plume: (c) => [tp(c.c, c.t, 1, 2, 'ink'), tp(c.c - 1, c.t + 2, 3, 2, 'accentBright'), tp(c.c, c.t + 4, 3, 2, 'accent'), tp(c.c + 1, c.t + 6, 2, 2, 'glow')],
  tiara: (c) => [tp(c.l, c.t, c.w, 1, 'accentBright'), tp(c.c, c.t + 1, 1, 2, 'accentBright'), tp(c.l + 1, c.t + 1, 1, 1, 'accent'), tp(c.r - 2, c.t + 1, 1, 1, 'accent'), tp(c.c, c.t + 2, 1, 1, 'glow')],
  'spiked-crown': (c) => {
    const out: SpritePart[] = [tp(c.l, c.t, c.w, 1, 'ink')];
    for (let x = c.l, i = 0; x < c.r; x += 2, i += 1) { out.push(tp(x, c.t + 1, 1, 2 + (i % 2), 'accentBright')); out.push(tp(x, c.t + 3 + (i % 2), 1, 1, 'glow')); }
    return out;
  },
  'flame-crest': (c) => [
    tp(c.c - 2, c.t, 1, 2, 'accent'), tp(c.c + 2, c.t, 1, 2, 'accent'),
    tp(c.c - 1, c.t, 3, 3, 'glow'), tp(c.c, c.t + 3, 1, 2, 'glow'), tp(c.c, c.t, 1, 2, 'accentBright'),
  ],
  'gold-horns': (c) => [
    tp(c.l, c.t, 2, 2, 'accentBright'), tp(c.l - 1, c.t + 2, 2, 2, 'accentBright'), tp(c.l - 2, c.t + 4, 2, 2, 'accentBright'), tp(c.l - 2, c.t + 6, 1, 2, 'glow'),
    tp(c.r - 2, c.t, 2, 2, 'accentBright'), tp(c.r - 1, c.t + 2, 2, 2, 'accentBright'), tp(c.r, c.t + 4, 2, 2, 'accentBright'), tp(c.r + 1, c.t + 6, 1, 2, 'glow'),
  ],
  'royal-antlers': (c) => [
    tp(c.l, c.t, 1, 5, 'accentBright'), tp(c.l - 1, c.t + 2, 1, 1, 'accentBright'), tp(c.l - 1, c.t + 4, 1, 1, 'glow'), tp(c.l + 1, c.t + 4, 1, 1, 'glow'), tp(c.l - 2, c.t + 3, 1, 1, 'accentBright'),
    tp(c.r - 1, c.t, 1, 5, 'accentBright'), tp(c.r, c.t + 2, 1, 1, 'accentBright'), tp(c.r, c.t + 4, 1, 1, 'glow'), tp(c.r - 2, c.t + 4, 1, 1, 'glow'), tp(c.r + 1, c.t + 3, 1, 1, 'accentBright'),
  ],
};

/* ------------------------------------------------------------------ */
/* Public entry                                                        */
/* ------------------------------------------------------------------ */

const cache = new WeakMap<SpriteRig, Map<string, SpriteRig>>();

const isActive = (id: string | undefined, none: string) => !!id && id !== none;

export function rigStyleKey(spec: RigStyleSpec | undefined): string {
  if (!spec) return '';
  return `${isActive(spec.pattern, NO_PATTERN_ID) ? spec.pattern : ''}|${isActive(spec.form, NO_FORM_ID) ? spec.form : ''}|${isActive(spec.trim, NO_TRIM_ID) ? spec.trim : ''}|${isActive(spec.topper, NO_TOPPER_ID) && ATTACHED_TOPPER_FNS[spec.topper!.replace(/^topper-/, '')] ? spec.topper : ''}`;
}

export function styledRig(rig: SpriteRig, spec: RigStyleSpec | undefined): SpriteRig {
  const key = rigStyleKey(spec);
  if (!spec || key === '|||') return rig;
  let byKey = cache.get(rig);
  if (!byKey) { byKey = new Map(); cache.set(rig, byKey); }
  const hit = byKey.get(key);
  if (hit) return hit;

  let parts: SpritePart[] = rig.parts.map((p) => ({ ...p }));
  const recipe = isActive(spec.form, NO_FORM_ID) ? FORM_RECIPES[spec.form!.replace(/^form-/, '')] : undefined;
  let back: SpritePart[] = []; let front: SpritePart[] = [];
  if (recipe) {
    if (recipe.zones) parts = applyZones(parts, recipe.zones);
    for (const attach of recipe.attach ?? []) {
      const a = attachParts(parts, attach);
      back = back.concat(a.back); front = front.concat(a.front);
    }
  }
  const patterns = isActive(spec.pattern, NO_PATTERN_ID) ? patternParts(parts, spec.pattern!) : new Map<number, SpritePart[]>();
  const trims = isActive(spec.trim, NO_TRIM_ID) ? trimParts(parts, spec.trim!) : new Map<number, SpritePart[]>();

  // Behind-the-body attachments go after any leading ground shadow so the shadow never covers a tail or wing.
  let lead = 0;
  while (lead < parts.length && parts[lead]!.key === 'shadow') lead += 1;
  const merged: SpritePart[] = [];
  parts.forEach((p, i) => {
    if (i === lead) merged.push(...back);
    merged.push(p);
    const pat = patterns.get(i); if (pat) merged.push(...pat);
    const trim = trims.get(i); if (trim) merged.push(...trim);
  });
  if (lead >= parts.length) merged.push(...back);
  merged.push(...front);
  const topperFn = isActive(spec.topper, NO_TOPPER_ID) ? ATTACHED_TOPPER_FNS[spec.topper!.replace(/^topper-/, '')] : undefined;
  if (topperFn) merged.push(...topperFn(crownOf(merged)));

  const styled: SpriteRig = { ...rig, parts: merged };
  byKey.set(key, styled);
  return styled;
}

export const BODY_PART_KEYS = TRIM_KEYS;
