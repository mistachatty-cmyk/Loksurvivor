/**
 * sceneKit.ts -- the contract a Lok Party board's scenery follows, plus the drawing helpers the new boards
 * share (prisms, crenellations, cone roofs, flames, water). Same projection and world size as the Monroe
 * Loop (boardArt.ts `P`), so the board screen's camera, depth sort and hit tests work unchanged.
 *
 * Everything is procedural Canvas2D: no bitmaps, no emoji, no stock symbols.
 */

import { P, Z_PX, rgba, type Mood, type Sprite } from './boardArt';
import type { BoardEvent } from './lokBoard';

export interface SceneLive {
  /** 0 day .. 1 night, crossfaded. */
  night: number;
  /** Board clock in ms. */
  t: number;
  /** 0..1 music/beat pulse. */
  pulse: number;
  /** Board cycle state (drawbridge, tide) and when it last changed (board clock). */
  cycle: number;
  cycleAt: number;
  /** Coins in the bank pot. */
  pot: number;
  /** 0 when the player asked for reduced motion. */
  motion: number;
}

export interface SceneEnt {
  sort: number;
  draw: (ctx: CanvasRenderingContext2D) => void;
}

export interface SceneStructure {
  key: string;
  sort: number;
  /** Fade see-through when it would hide a player, the owl or a path choice. */
  xray?: boolean;
  bake: (mood: Mood, scale: number) => Sprite;
}

export interface SceneTap {
  sound: 'pickup' | 'hit' | 'crack' | 'bank';
  colors: string[];
  /** World point for the confetti (defaults to the tap). */
  at?: { x: number; y: number };
  burst?: number;
  ripple?: boolean;
}

export interface BoardScene {
  id: string;
  /** Canvas clear color, day and night (shows past the world edge on very wide screens). */
  clear: [string, string];
  bakeGround: (mood: Mood, scale: number) => HTMLCanvasElement;
  structures: SceneStructure[];
  /** Drawn right after the ground: water, light pools, anything flat. */
  liveGround?: (ctx: CanvasRenderingContext2D, L: SceneLive) => void;
  /** Depth-sorted live things (drawbridge, statues, chest, barge). */
  liveEnts?: (L: SceneLive) => SceneEnt[];
  /** Drawn over everything in the world: weather, flags, drones. */
  liveAir?: (ctx: CanvasRenderingContext2D, L: SceneLive) => void;
  /** A tap the board itself did not use: the scene reacts (cosmetic only, never a reward). */
  tap?: (wx: number, wy: number, L: SceneLive) => SceneTap | null;
  /** Board events the scenery reacts to (a statue leaps, the chest bursts). */
  onEvent?: (e: BoardEvent, L: SceneLive) => void;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * k)));
  const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * k)));
  const b = Math.min(255, Math.max(0, Math.round((n & 255) * k)));
  return `rgb(${r},${g},${b})`;
}

export function mix(a: string, b: string, k: number): string {
  const na = parseInt(a.slice(1), 16);
  const nb = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((na >> s) & 255) * (1 - k) + ((nb >> s) & 255) * k);
  return `#${((1 << 24) + (ch(16) << 16) + (ch(8) << 8) + ch(0)).toString(16).slice(1)}`;
}

export function poly(ctx: CanvasRenderingContext2D, pts: { x: number; y: number }[]) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

/** Ground-plane rectangle (board units) as a projected quad. */
export function groundQuad(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, z = 0) {
  poly(ctx, [P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)]);
}

export interface PrismColors {
  top: string;
  front: string;
  side: string;
}

/** A box from z0 to z1 over a ground rectangle: right side, front and top faces. Returns the front-face rect. */
export function prism(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, c: PrismColors) {
  const fl = P(x0, y1, z0);
  const fr = P(x1, y1, z0);
  const tl = P(x0, y1, z1);
  const tr = P(x1, y1, z1);
  const br = P(x1, y0, z1);
  const bl = P(x0, y0, z1);
  const sb = P(x1, y0, z0);
  ctx.fillStyle = c.side;
  poly(ctx, [fr, sb, br, tr]);
  ctx.fill();
  ctx.fillStyle = c.front;
  poly(ctx, [fl, fr, tr, tl]);
  ctx.fill();
  ctx.fillStyle = c.top;
  poly(ctx, [tl, tr, br, bl]);
  ctx.fill();
  return { x: fl.x, y: tl.y, w: fr.x - fl.x, h: fl.y - tl.y };
}

/** Screen box around a prism (for sprite bakes), with padding for roofs and flags. */
export function prismBox(x0: number, y0: number, x1: number, y1: number, z1: number, padTop = 40, padSide = 16) {
  const fl = P(x0, y1, 0);
  const br = P(x1, y0, z1);
  const bl = P(x0, y0, z1);
  const x = fl.x - padSide;
  const y = Math.min(br.y, bl.y) - padTop;
  return { x, y, w: Math.max(br.x, P(x1, y1, 0).x) + padSide - x, h: fl.y + 6 - y };
}

/** Stone block courses on a front face. */
export function stoneCourses(ctx: CanvasRenderingContext2D, r: { x: number; y: number; w: number; h: number }, seed: number, k = 1) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(r.x, r.y, r.w, r.h);
  ctx.clip();
  const rowH = 9 * k;
  for (let y = r.y, row = 0; y < r.y + r.h; y += rowH, row += 1) {
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(r.x, y);
    ctx.lineTo(r.x + r.w, y);
    ctx.stroke();
    const bw = 18 * k;
    for (let x = r.x + (row % 2) * bw * 0.5, i = 0; x < r.x + r.w; x += bw, i += 1) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + rowH);
      ctx.stroke();
      const v = hash(seed * 31 + row * 7 + i * 13);
      if (v > 0.6) {
        ctx.fillStyle = v > 0.85 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)';
        ctx.fillRect(x + 1, y + 1, bw - 2, rowH - 2);
      }
    }
  }
  // Top highlight.
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(r.x, r.y, r.w, 2);
  ctx.restore();
}

/** Merlons along the front top edge of a wall (x0..x1 at depth y, top at z). */
export function crenels(ctx: CanvasRenderingContext2D, x0: number, x1: number, y: number, z: number, step: number, c: PrismColors) {
  for (let x = x0; x < x1 - step * 0.4; x += step) prism(ctx, x, y - 10, x + step * 0.55, y, z, z + 0.32, c);
}

/** A cone roof (towers): base center (x, y, z), radius in board units, height in z. */
export function coneRoof(ctx: CanvasRenderingContext2D, x: number, y: number, z: number, r: number, h: number, color: string, mood: Mood) {
  const base = P(x, y, z);
  const tip = P(x, y, z + h);
  const rx = r;
  const ry = r * 0.6;
  // Shadowed body.
  const g = ctx.createLinearGradient(base.x - rx, 0, base.x + rx, 0);
  g.addColorStop(0, shade(color, mood.night ? 0.75 : 1.15));
  g.addColorStop(0.55, shade(color, mood.night ? 0.55 : 0.85));
  g.addColorStop(1, shade(color, mood.night ? 0.35 : 0.55));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(base.x - rx, base.y);
  ctx.lineTo(tip.x, tip.y);
  ctx.lineTo(base.x + rx, base.y);
  ctx.ellipse(base.x, base.y, rx, ry, 0, 0, Math.PI);
  ctx.closePath();
  ctx.fill();
  // Shingle rows.
  ctx.strokeStyle = 'rgba(0,0,0,0.2)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 6; i += 1) {
    const k = i / 6;
    const yy = tip.y + (base.y - tip.y) * k;
    const w = rx * k;
    ctx.beginPath();
    ctx.ellipse(tip.x + (base.x - tip.x) * k, yy, w, w * 0.6 * 0.6, 0, 0.1, Math.PI - 0.1);
    ctx.stroke();
  }
  ctx.strokeStyle = rgba(mood.rim, 0.6);
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.lineTo(base.x - rx, base.y);
  ctx.stroke();
}

/** A round tower (drum) from z0 to z1. */
export function drum(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, z0: number, z1: number, color: string, mood: Mood, seed: number) {
  const b = P(x, y, z0);
  const t = P(x, y, z1);
  const rx = r;
  const ry = r * 0.6;
  const g = ctx.createLinearGradient(b.x - rx, 0, b.x + rx, 0);
  g.addColorStop(0, shade(color, mood.night ? 0.75 : 1.12));
  g.addColorStop(0.5, shade(color, mood.night ? 0.6 : 0.95));
  g.addColorStop(1, shade(color, mood.night ? 0.4 : 0.62));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(b.x - rx, t.y);
  ctx.lineTo(b.x - rx, b.y);
  ctx.ellipse(b.x, b.y, rx, ry, 0, Math.PI, 0, true);
  ctx.lineTo(b.x + rx, t.y);
  ctx.closePath();
  ctx.fill();
  // Courses.
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(b.x - rx, t.y);
  ctx.lineTo(b.x - rx, b.y);
  ctx.ellipse(b.x, b.y, rx, ry, 0, Math.PI, 0, true);
  ctx.lineTo(b.x + rx, t.y);
  ctx.closePath();
  ctx.clip();
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = 1;
  for (let yy = t.y + 8, row = 0; yy < b.y + ry; yy += 9, row += 1) {
    ctx.beginPath();
    ctx.ellipse(b.x, yy, rx, ry, 0, 0, Math.PI);
    ctx.stroke();
    for (let k = 0; k < 6; k += 1) {
      const a = ((k + (row % 2) * 0.5) / 6) * Math.PI;
      const xx = b.x + Math.cos(a) * rx;
      ctx.beginPath();
      ctx.moveTo(xx, yy + Math.sin(a) * ry);
      ctx.lineTo(xx, yy + Math.sin(a) * ry + 9);
      ctx.stroke();
    }
  }
  // Arrow slits.
  for (let k = 0; k < 2; k += 1) {
    const sy = t.y + 18 + k * 34;
    if (sy > b.y - 10) break;
    ctx.fillStyle = mood.night ? (hash(seed + k) > 0.4 ? '#ffcf6e' : '#0b0a1a') : '#2a1d18';
    ctx.fillRect(b.x - 2 + (k ? 6 : -6), sy, 4, 12);
  }
  ctx.restore();
  // Top cap.
  ctx.fillStyle = shade(color, mood.night ? 0.7 : 1.05);
  ctx.beginPath();
  ctx.ellipse(t.x, t.y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** A flame (torch, brazier). (x, y) is the base in world-screen space. */
export function flame(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, t: number, seed: number) {
  const f = 0.85 + 0.15 * Math.sin(t / 70 + seed * 3) + 0.08 * Math.sin(t / 37 + seed);
  const glow = ctx.createRadialGradient(x, y - size, 1, x, y - size, size * 3.2);
  glow.addColorStop(0, 'rgba(255,190,90,0.45)');
  glow.addColorStop(1, 'rgba(255,140,40,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y - size, size * 3.2, 0, Math.PI * 2);
  ctx.fill();
  const lean = Math.sin(t / 160 + seed) * size * 0.25;
  for (const [k, col] of [
    [1, '#ff6a1f'],
    [0.7, '#ffb43a'],
    [0.4, '#fff2b0'],
  ] as const) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(x - size * 0.5 * k, y);
    ctx.quadraticCurveTo(x - size * 0.6 * k, y - size * 1.1 * k * f, x + lean, y - size * 2.1 * k * f);
    ctx.quadraticCurveTo(x + size * 0.6 * k, y - size * 1.1 * k * f, x + size * 0.5 * k, y);
    ctx.closePath();
    ctx.fill();
  }
}

/** A waving pennant flag on a pole top (screen space). */
export function pennant(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, color: string, t: number, seed: number) {
  ctx.strokeStyle = '#2a2018';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - 26);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - 26);
  const n = 6;
  for (let i = 1; i <= n; i += 1) {
    const k = i / n;
    ctx.lineTo(x + len * k, y - 26 + Math.sin(t / 180 + k * 4 + seed) * 3 * k + k * 4);
  }
  for (let i = n; i >= 0; i -= 1) {
    const k = i / n;
    ctx.lineTo(x + len * k, y - 14 - k * 6 + Math.sin(t / 180 + k * 4 + seed) * 3 * k);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(x + 2, y - 25, len * 0.3, 2);
}

/** Water in a projected rect: gradient, moving shimmer bands. Live. */
export function water(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, cols: [string, string], t: number, night: number, alpha = 1, z = 0) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  groundQuad(ctx, x0, y0, x1, y1, z);
  ctx.clip();
  const a = P(x0, y0, z);
  const b = P(x0, y1, z);
  const g = ctx.createLinearGradient(0, a.y, 0, b.y);
  g.addColorStop(0, cols[1]);
  g.addColorStop(1, cols[0]);
  ctx.fillStyle = g;
  ctx.fillRect(P(x0, y1, z).x - 10, a.y - 10, P(x1, y0, z).x - P(x0, y1, z).x + 20, b.y - a.y + 20);
  ctx.strokeStyle = `rgba(255,255,255,${0.16 + 0.12 * night})`;
  ctx.lineWidth = 1.5;
  for (let yy = y0 + 10; yy < y1; yy += 22) {
    const off = ((t / 30 + yy * 3) % 120) - 60;
    for (let xx = x0 - 60 + off; xx < x1; xx += 120) {
      const p = P(xx, yy, z);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.quadraticCurveTo(p.x + 14, p.y - 3, p.x + 28, p.y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Sprite bake helper with the same contract as boardArt.makeSprite. */
export function bakeBox(box: { x: number; y: number; w: number; h: number }, scale: number, draw: (ctx: CanvasRenderingContext2D) => void): Sprite {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(box.w * scale));
  c.height = Math.max(1, Math.ceil(box.h * scale));
  const ctx = c.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.translate(-box.x, -box.y);
  draw(ctx);
  return { canvas: c, ...box };
}

/** Sky gradient + stars or sun over the whole world, for a ground bake. */
export function skyFill(ctx: CanvasRenderingContext2D, w: number, h: number, mood: Mood, top: string, low: string, sunX = 1600) {
  const sky = ctx.createLinearGradient(0, 0, 0, 420);
  sky.addColorStop(0, top);
  sky.addColorStop(1, low);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  if (mood.night) {
    for (let i = 0; i < 160; i += 1) {
      ctx.fillStyle = `rgba(255,255,255,${0.2 + hash(i) * 0.6})`;
      ctx.fillRect(hash(i + 7) * w, hash(i + 13) * 230, 1.5, 1.5);
    }
  } else {
    const sun = ctx.createRadialGradient(sunX, 110, 4, sunX, 110, 300);
    sun.addColorStop(0, 'rgba(255,244,214,0.95)');
    sun.addColorStop(0.2, 'rgba(255,214,140,0.5)');
    sun.addColorStop(1, 'rgba(255,180,100,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(sunX - 350, -200, 700, 640);
  }
}

/** Height in screen px of z units (for live props that stand up). */
export const zpx = (z: number) => z * Z_PX;
