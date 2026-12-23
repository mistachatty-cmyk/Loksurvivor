/**
 * One death pipeline for every enemy: the rig is baked into small blocks once, and each style moves, recolours and
 * removes those blocks over time. A new enemy gets all of them for free.
 */
import type { SpritePalette, SpriteRig } from '@/game/types';
import { DEATH_STYLES, hash01, type DeathStyle } from '@/game/data/enemyDeaths';

interface Block { x: number; y: number; color: keyof SpritePalette }
interface Body { blocks: Block[]; size: number; minX: number; maxX: number; top: number }

const BODIES = new WeakMap<SpriteRig, Body>();

/** Sprite space: origin at the feet, +y up. Higher z wins where parts overlap. */
function bodyOf(rig: SpriteRig): Body {
  const cached = BODIES.get(rig);
  if (cached) return cached;
  const size = Math.max(1, Math.round(rig.pixelHeight / 13));
  const map = new Map<string, Block>();
  for (const part of [...rig.parts].sort((a, b) => (a.z ?? 0) - (b.z ?? 0))) {
    for (let x = Math.floor(part.x / size); x * size < part.x + part.w; x += 1) {
      for (let y = Math.floor(part.y / size); y * size < part.y + part.h; y += 1) {
        map.set(`${x},${y}`, { x: (x + 0.5) * size, y: (y + 0.5) * size, color: part.color });
      }
    }
  }
  const blocks = [...map.values()];
  const body: Body = {
    blocks, size,
    minX: Math.min(0, ...blocks.map((b) => b.x)),
    maxX: Math.max(0, ...blocks.map((b) => b.x)),
    top: Math.max(1, ...blocks.map((b) => b.y)),
  };
  BODIES.set(rig, body);
  return body;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeOut = (v: number) => 1 - (1 - v) ** 3;
const FLAMES = ['#fff3b0', '#fbbf24', '#f97316', '#dc2626'];
const CONFETTI = ['#fde047', '#f472b6', '#38bdf8', '#4ade80', '#c084fc'];

export function drawEnemyDeath(
  ctx: CanvasRenderingContext2D, rig: SpriteRig, palette: SpritePalette, style: DeathStyle,
  elapsedMs: number, x: number, y: number, facing: 1 | -1, scale: number, seed: number,
) {
  const t = clamp01(elapsedMs / DEATH_STYLES[style]);
  const body = bodyOf(rig);
  const { blocks, size, top } = body;
  const half = Math.max(1, (body.maxX - body.minX) / 2);
  const mid = (body.maxX + body.minX) / 2;
  const px = Math.max(1, Math.ceil(size * scale));
  const tall = top * scale;
  const fade = t > 0.75 ? 1 - (t - 0.75) / 0.25 : 1;
  const baseAlpha = ctx.globalAlpha;

  /** Draw one square centred at sprite coords (+y up). */
  const put = (sx: number, sy: number, color: string, alpha = 1, w = px, h = px) => {
    if (alpha <= 0.02) return;
    ctx.globalAlpha = baseAlpha * Math.min(1, alpha);
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x + sx * facing * scale - w / 2), Math.round(y - sy * scale - h / 2), w, h);
  };

  ctx.save();
  for (let i = 0; i < blocks.length; i += 1) {
    const b = blocks[i]!;
    const r = hash01(seed, i);
    const r2 = hash01(seed + 7, i);
    const color = palette[b.color];
    const up = b.y / top;
    switch (style) {
      case 'vaporize': {
        const go = clamp01((t - (1 - up) * 0.3 - r * 0.15) / 0.5);
        if (go <= 0) put(b.x, b.y, t < 0.12 ? '#ffffff' : color);
        else put(b.x + (r - 0.5) * go * 16, b.y + easeOut(go) * (14 + r2 * 18), go < 0.4 ? '#e0f2fe' : color, 1 - go, Math.max(1, Math.round(px * (1 - go * 0.6))), Math.max(1, Math.round(px * (1 - go * 0.6))));
        break;
      }
      case 'burn': {
        const line = t * 1.7 - 0.15;
        const d = line - up + (r - 0.5) * 0.18;
        if (d < 0) put(b.x, b.y, color);
        else if (d < 0.18) put(b.x + (r - 0.5), b.y, FLAMES[Math.floor(r2 * 4)]!);
        else {
          const fall = clamp01((d - 0.18) / 0.5);
          put(b.x + (r - 0.5) * fall * 8, b.y * (1 - fall * fall) + r2 * fall * 2, fall > 0.9 ? '#44403c' : '#1c1917', fade);
          if (r < 0.12 && fall < 0.6) put(b.x + Math.sin(elapsedMs / 90 + i) * 2, b.y + fall * 22, FLAMES[1 + Math.floor(r2 * 3)]!, 1 - fall);
        }
        break;
      }
      case 'hole': {
        const dist = Math.hypot(b.x - mid, b.y - top * 0.52);
        const radius = Math.min(half, top / 2) * 0.72;
        if (dist < radius) {
          const fly = easeOut(clamp01(t * 3));
          put(b.x - fly * (14 + r * 16), b.y + (r2 - 0.5) * fly * 14, color, 1 - fly);
          break;
        }
        const drop = clamp01((t - 0.45) / 0.35) ** 2;
        const ang = drop * Math.PI / 2;
        put(b.x * Math.cos(ang) - b.y * Math.sin(ang), Math.abs(b.x * Math.sin(ang) + b.y * Math.cos(ang)), dist < radius + size * 1.2 ? (t < 0.3 ? '#fb923c' : '#431407') : color, fade);
        break;
      }
      case 'bees': {
        // Pecked away bite by bite, then what is left drops.
        const eaten = r < clamp01((t - 0.15) / 0.75) * 0.85;
        if (eaten) break;
        const drop = clamp01((t - 0.75) / 0.2) ** 2;
        const jerk = hash01(Math.floor(elapsedMs / 70), i >> 3) - 0.5;
        put(b.x + jerk * 1.6 * (1 - drop), b.y * (1 - drop * 0.85), color, fade);
        break;
      }
      case 'shatter': {
        if (t < 0.35) { put(b.x, b.y, r > 0.8 ? '#ffffff' : r > 0.4 ? '#7dd3fc' : '#38bdf8'); break; }
        const go = clamp01((t - 0.35) / 0.65);
        const sx = b.x + (b.x - mid) * go * 1.8 + (r - 0.5) * go * 8;
        put(sx, Math.max(0, b.y + go * (r2 * 20 - 2) - go * go * (b.y + 24)), r > 0.6 ? '#e0f2fe' : '#7dd3fc', fade);
        break;
      }
      case 'electrocute': {
        if (t < 0.6) {
          const on = Math.floor(elapsedMs / 110) % 2 === 0;
          put(b.x + (hash01(Math.floor(elapsedMs / 45), i) - 0.5) * 1.8, b.y, on ? (b.color === 'body' || b.color === 'bodyDark' ? '#0f172a' : '#e0f2fe') : color);
        } else {
          const go = clamp01((t - 0.6) / 0.3) ** 2;
          put(b.x * (1 + go * 0.8), b.y * (1 - go * 0.9), go > 0.5 ? '#334155' : color, fade);
        }
        break;
      }
      case 'melt': {
        const go = easeOut(clamp01((t - r * 0.25) / 0.7));
        const spread = 1 + go * (1.1 - up);
        put(mid + (b.x - mid) * spread, b.y * (1 - go * 0.94), go > 0.55 && r2 > 0.5 ? '#84cc16' : color, fade);
        break;
      }
      case 'sliced': {
        const above = b.y - top * 0.5 > (b.x - mid) * 0.45;
        const go = easeOut(clamp01((t - 0.18) / 0.6));
        if (t < 0.18 && Math.abs(b.y - top * 0.5 - (b.x - mid) * 0.45) < size) { put(b.x, b.y, '#ffffff'); break; }
        if (above) put(b.x + go * 9, Math.max(0, b.y - go * go * top * 0.75), color, fade);
        else put(b.x - go * 2, b.y * (1 - clamp01((t - 0.6) / 0.3) * 0.5), color, fade);
        break;
      }
      case 'glitch': {
        const row = Math.round(b.y / size);
        const shift = (hash01(Math.floor(elapsedMs / 60), row + seed) - 0.5) * t * 26;
        if (hash01(row, Math.floor(elapsedMs / 80)) < t - 0.35) break;
        if (r < 0.2) put(b.x + shift + 3, b.y, r < 0.1 ? '#22d3ee' : '#f43f5e', fade);
        put(b.x + shift, b.y, color, fade);
        break;
      }
      case 'burst': {
        const go = easeOut(t);
        const a = Math.atan2(b.y - top * 0.5, b.x - mid) + (r - 0.5);
        const speed = 10 + r2 * 22;
        put(b.x + Math.cos(a) * speed * go, Math.max(0, b.y + Math.sin(a) * speed * go - t * t * 26), t < 0.08 ? '#ffffff' : color, fade, px + 1, px + 1);
        break;
      }
      case 'crushed': {
        const go = easeOut(clamp01(t / 0.18));
        put(mid + (b.x - mid) * (1 + go * 1.1), b.y * (1 - go * 0.62), color, fade, px + 1, px + 1);
        break;
      }
      case 'vortex': {
        const go = clamp01(t * 1.15) ** 2;
        const dx = b.x - mid;
        const dy = b.y - top * 0.5;
        const a = Math.atan2(dy, dx) + go * 9;
        const d = Math.hypot(dx, dy) * (1 - go);
        put(mid + Math.cos(a) * d, top * 0.5 + Math.sin(a) * d, r < go * 0.5 ? '#a78bfa' : color, go > 0.96 ? 0 : 1);
        break;
      }
      case 'ascend': {
        // The body slumps and greys while a pale copy rises out of it.
        const go = clamp01((t - 0.2) / 0.8);
        put(b.x * (1 + t * 0.3), b.y * (1 - easeOut(clamp01(t * 2.5)) * 0.7), '#57534e', fade);
        if (go > 0 && i % 2 === 0) put(b.x + Math.sin(elapsedMs / 130 + up * 4) * 2, b.y + go * 30, '#e0f2fe', (1 - go) * 0.8);
        break;
      }
      case 'topple': {
        const go = clamp01(t / 0.45) ** 2;
        const bounce = t > 0.45 ? Math.abs(Math.sin((t - 0.45) * 14)) * Math.max(0, 0.65 - t) * 8 : 0;
        const ang = go * Math.PI / 2;
        put(b.x * Math.cos(ang) - b.y * Math.sin(ang), Math.abs(b.x * Math.sin(ang) + b.y * Math.cos(ang)) + bounce, color, fade);
        break;
      }
      case 'petrify': {
        const stone = up < t * 2.6 ? (r > 0.6 ? '#a8a29e' : '#78716c') : color;
        const go = clamp01((t - 0.45 - (1 - up) * 0.2) / 0.3) ** 2;
        put(b.x + (r - 0.5) * go * 9, Math.max(r2 * 2.5 * go, b.y * (1 - go)), stone, fade);
        break;
      }
      case 'deleted': {
        const line = 1 - t * 1.25;
        if (up < line) put(b.x, b.y, color);
        else if (up < line + 0.09) put(b.x, b.y, '#4ade80', 1, px + 2, px);
        else if (r < 0.3) put(b.x, b.y - (up - line) * 14, '#166534', 1 - (up - line) * 2);
        break;
      }
      case 'sonic': {
        const wave = Math.sin(up * 9 - elapsedMs / 55) * t * 9;
        const go = clamp01((t - 0.55) / 0.45);
        put(b.x + wave + (b.x - mid) * go * 2, b.y + go * (r - 0.5) * 14, color, 1 - go);
        break;
      }
      case 'balloon': {
        if (t < 0.55) {
          const k = 1 + easeOut(t / 0.55) * 0.75;
          const wobble = Math.sin(elapsedMs / 35) * t * 1.6;
          put(mid + (b.x - mid) * k + wobble, top * 0.5 + (b.y - top * 0.5) * k + t * 8, color, 1, Math.ceil(px * k), Math.ceil(px * k));
        } else {
          const go = easeOut((t - 0.55) / 0.45);
          const a = r * Math.PI * 2;
          put(mid + Math.cos(a) * (half + go * 20), top * 0.5 + 4 + Math.sin(a) * (top * 0.5 + go * 14), color, 1 - go, Math.max(2, px - 1), Math.max(2, px - 1));
        }
        break;
      }
      case 'encore': {
        // Moonwalk, bow, gone.
        const walk = clamp01(t / 0.55);
        const bow = Math.sin(clamp01((t - 0.55) / 0.25) * Math.PI);
        const slide = -walk * 20;
        const hop = Math.abs(Math.sin(walk * Math.PI * 5)) * 3 * (t < 0.55 ? 1 : 0);
        const lean = b.y > top * 0.5 ? bow : 0;
        if (t < 0.85) put(b.x + slide + lean * (b.y - top * 0.5) * 0.8, b.y - lean * (b.y - top * 0.5) * 0.7 + hop, color);
        break;
      }
    }
  }

  // Extras that are not made of the body's own blocks.
  const dot = Math.max(2, Math.round(scale));
  if (style === 'bees') {
    for (let k = 0; k < 7; k += 1) {
      const a = elapsedMs / (90 + k * 11) + k * 0.9;
      const peck = Math.abs(Math.sin(elapsedMs / 85 + k * 2));
      const reach = (half + 3 + peck * 7) * (1 + clamp01((t - 0.8) / 0.2) * 2);
      const bx = mid + Math.cos(a) * reach;
      const by = top * 0.55 + Math.sin(a * 1.4) * (top * 0.45);
      put(bx, by, '#fbbf24', fade, dot * 2, dot * 2 - 1);
      put(bx, by, '#1c1917', fade, Math.max(1, dot - 1), dot * 2 - 1);
      put(bx - 0.6, by + 1.6, '#e0f2fe', fade * (Math.floor(elapsedMs / 40 + k) % 2 ? 0.95 : 0.4), dot + 1, dot);
    }
  } else if (style === 'electrocute' && t < 0.6) {
    ctx.globalAlpha = baseAlpha;
    ctx.strokeStyle = '#bae6fd';
    ctx.lineWidth = 2;
    for (let k = 0; k < 3; k += 1) {
      const f = Math.floor(elapsedMs / 60) + k * 31;
      ctx.beginPath();
      ctx.moveTo(x + (hash01(f, 1) - 0.5) * half * scale * 3, y - hash01(f, 2) * tall);
      ctx.lineTo(x + (hash01(f, 3) - 0.5) * half * scale * 3, y - hash01(f, 4) * tall);
      ctx.lineTo(x + (hash01(f, 5) - 0.5) * half * scale * 3, y - hash01(f, 6) * tall);
      ctx.stroke();
    }
  } else if (style === 'burn') {
    for (let k = 0; k < 8; k += 1) {
      const rise = (elapsedMs / 500 + k / 8) % 1;
      put(mid + (hash01(seed, k) - 0.5) * half * 2, rise * top * 1.4, '#57534e', (1 - rise) * 0.5 * fade, dot * 3, dot * 3);
    }
  } else if (style === 'melt' || style === 'crushed') {
    ctx.globalAlpha = baseAlpha * 0.55 * fade;
    ctx.fillStyle = style === 'melt' ? '#65a30d' : '#a8a29e';
    ctx.beginPath();
    ctx.ellipse(x, y, half * scale * (1 + easeOut(t)), Math.max(2, half * scale * 0.35), 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (style === 'vortex') {
    ctx.globalAlpha = baseAlpha * (1 - t);
    ctx.strokeStyle = '#a78bfa';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x + mid * facing * scale, y - tall * 0.5, tall * 0.6 * (1 - t) + 2, elapsedMs / 80, elapsedMs / 80 + 4.5);
    ctx.stroke();
  } else if (style === 'ascend') {
    put(mid, top + 4 + t * 30, '#fde68a', fade, dot * 5, dot);
  } else if (style === 'encore' && t > 0.8) {
    const go = (t - 0.8) / 0.2;
    for (let k = 0; k < 24; k += 1) {
      const a = hash01(seed, k) * Math.PI * 2;
      put(-20 + Math.cos(a) * go * 22, top * 0.6 + Math.sin(a) * go * 18 - go * go * 10, CONFETTI[k % 5]!, 1 - go, dot, dot * 2);
    }
  }
  ctx.restore();
}

/** Marks on a living enemy showing what is hitting it: bees, flames, sparks. */
export function drawHitReaction(ctx: CanvasRenderingContext2D, kind: 'bees' | 'burning' | 'shock', x: number, y: number, radius: number, now: number, seed: number) {
  ctx.save();
  if (kind === 'bees') {
    for (let k = 0; k < 3; k += 1) {
      const a = now / (110 + k * 17) + k * 2.1 + seed;
      const bx = x + Math.cos(a) * (radius + 5);
      const by = y - radius + Math.sin(a * 1.6) * radius * 0.8;
      ctx.fillStyle = '#fbbf24'; ctx.fillRect(bx - 2, by - 1, 5, 3);
      ctx.fillStyle = '#1c1917'; ctx.fillRect(bx, by - 1, 1, 3);
      ctx.fillStyle = '#e0f2fe'; ctx.fillRect(bx - 1, by - 3, 3, 2);
    }
  } else if (kind === 'burning') {
    for (let k = 0; k < 4; k += 1) {
      const rise = (now / 420 + k / 4 + seed * 0.13) % 1;
      ctx.globalAlpha = 1 - rise;
      ctx.fillStyle = FLAMES[k]!;
      const s = 2 + (1 - rise) * 3;
      ctx.fillRect(x + (hash01(seed, k) - 0.5) * radius * 1.6, y - rise * radius * 2.4, s, s);
    }
  } else {
    ctx.strokeStyle = '#bae6fd';
    ctx.lineWidth = 1.5;
    const f = Math.floor(now / 70) + seed;
    ctx.beginPath();
    ctx.moveTo(x - radius, y - hash01(f, 1) * radius * 2);
    ctx.lineTo(x + (hash01(f, 2) - 0.5) * radius, y - hash01(f, 3) * radius * 2);
    ctx.lineTo(x + radius, y - hash01(f, 4) * radius * 2);
    ctx.stroke();
  }
  ctx.restore();
}
