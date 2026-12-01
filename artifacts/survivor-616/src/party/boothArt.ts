/**
 * boothArt.ts -- backdrops and stickers for the Lok Photo Booth. All procedural Canvas2D: the board
 * backdrops are the real Lok Party boards (scenery only, no spaces) cropped to a photo frame, the rest are
 * painted here. Stickers are original drawn shapes (no emoji, no stock symbols).
 */

import { drawCrown, drawOwl } from './boardArt';
import { renderBoardThumb } from './boardScenes';
import { BOARDS } from './boards';
import { drawChessPiece } from './pawnfordArt';
import { hash } from './sceneKit';

export const STAGE_W = 960;
export const STAGE_H = 640;

export type BgId = 'pawnford' | 'floodwall' | 'monroe' | 'studio' | 'neon' | 'comic' | 'rooftop' | 'snow' | 'harvest';
export const BG_IDS: BgId[] = ['pawnford', 'floodwall', 'monroe', 'studio', 'neon', 'comic', 'rooftop', 'snow', 'harvest'];
/** The floor line actors stand on for each backdrop (stage y). */
export const BG_FLOOR: Record<BgId, number> = { pawnford: 560, floodwall: 560, monroe: 560, studio: 560, neon: 560, comic: 580, rooftop: 560, snow: 570, harvest: 570 };

const BOARD_CROP: Partial<Record<BgId, { board: string; x: number; y: number; w: number }>> = {
  pawnford: { board: 'pawnford', x: 430, y: 40, w: 1050 },
  floodwall: { board: 'floodwall', x: 420, y: 20, w: 1050 },
  monroe: { board: 'monroe-loop', x: 240, y: 90, w: 1100 },
};

const cache = new Map<string, HTMLCanvasElement>();

/** A backdrop painted at stage size (cached per id and mood). */
export function backdrop(id: BgId, night: boolean): HTMLCanvasElement {
  const key = `${id}:${night ? 1 : 0}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = STAGE_W;
  c.height = STAGE_H;
  const ctx = c.getContext('2d')!;
  const crop = BOARD_CROP[id];
  if (crop) {
    const board = BOARDS.find((b) => b.id === crop.board) ?? BOARDS[0];
    const k = STAGE_W / crop.w;
    const full = renderBoardThumb(board, Math.round(2000 * k), night, false);
    ctx.drawImage(full, -crop.x * k, -crop.y * k);
    // A soft floor so actors stand in front of the scenery, not inside it.
    const g = ctx.createLinearGradient(0, STAGE_H * 0.72, 0, STAGE_H);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, night ? 'rgba(5,4,26,0.55)' : 'rgba(40,20,10,0.32)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  } else paint(ctx, id, night);
  cache.set(key, c);
  return c;
}

function paint(ctx: CanvasRenderingContext2D, id: BgId, night: boolean) {
  const W = STAGE_W;
  const H = STAGE_H;
  if (id === 'studio') {
    const wall = ctx.createLinearGradient(0, 0, 0, H * 0.75);
    wall.addColorStop(0, night ? '#151033' : '#2f6f8f');
    wall.addColorStop(1, night ? '#2a1d5c' : '#8fd3e8');
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, W, H);
    // Paper sweep curving into the floor.
    const floor = ctx.createLinearGradient(0, H * 0.62, 0, H);
    floor.addColorStop(0, night ? '#3a2d70' : '#d8f1f6');
    floor.addColorStop(1, night ? '#120c30' : '#7fbfd2');
    ctx.fillStyle = floor;
    ctx.beginPath();
    ctx.moveTo(0, H * 0.66);
    ctx.quadraticCurveTo(W / 2, H * 0.6, W, H * 0.66);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();
    // Spotlight.
    const spot = ctx.createRadialGradient(W / 2, H * 0.78, 10, W / 2, H * 0.78, W * 0.45);
    spot.addColorStop(0, 'rgba(255,255,240,0.55)');
    spot.addColorStop(1, 'rgba(255,255,240,0)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, W, H);
    // Softboxes.
    for (const x of [90, W - 150]) {
      ctx.fillStyle = '#1a1020';
      ctx.fillRect(x + 28, 140, 4, 300);
      ctx.fillStyle = night ? '#d8d0ff' : '#ffffff';
      ctx.fillRect(x, 90, 60, 70);
      ctx.strokeStyle = '#1a1020';
      ctx.lineWidth = 4;
      ctx.strokeRect(x, 90, 60, 70);
      const glow = ctx.createRadialGradient(x + 30, 125, 4, x + 30, 125, 120);
      glow.addColorStop(0, 'rgba(255,255,255,0.35)');
      glow.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - 100, 0, 260, 300);
    }
    ctx.font = '900 64px ui-sans-serif, system-ui';
    ctx.textAlign = 'center';
    ctx.fillStyle = night ? 'rgba(126,243,255,0.18)' : 'rgba(255,255,255,0.35)';
    ctx.fillText('LOK', W / 2, 200);
  } else if (id === 'neon') {
    ctx.fillStyle = '#07061a';
    ctx.fillRect(0, 0, W, H);
    const hz = H * 0.5;
    const glow = ctx.createLinearGradient(0, hz - 140, 0, hz + 20);
    glow.addColorStop(0, 'rgba(255,63,210,0)');
    glow.addColorStop(1, night ? 'rgba(255,63,210,0.55)' : 'rgba(56,242,255,0.55)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, hz - 140, W, 160);
    // Sun disc with bands.
    ctx.fillStyle = night ? '#ff3fd2' : '#ffcf3c';
    ctx.beginPath();
    ctx.arc(W / 2, hz, 120, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#07061a';
    for (let i = 0; i < 6; i += 1) ctx.fillRect(W / 2 - 130, hz - 14 - i * 16, 260, 3 + i * 0.5);
    // Grid floor.
    ctx.fillStyle = '#120a2e';
    ctx.fillRect(0, hz, W, H - hz);
    ctx.strokeStyle = night ? '#ff3fd2' : '#38f2ff';
    ctx.lineWidth = 2;
    for (let i = -14; i <= 14; i += 1) {
      ctx.beginPath();
      ctx.moveTo(W / 2 + i * 12, hz);
      ctx.lineTo(W / 2 + i * 120, H);
      ctx.stroke();
    }
    for (let k = 0; k < 9; k += 1) {
      const y = hz + (H - hz) * (k / 8) ** 1.8;
      ctx.globalAlpha = 0.3 + 0.7 * (k / 8);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (id === 'comic') {
    ctx.fillStyle = night ? '#3a1d7a' : '#ffcf3c';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = night ? '#5a2fb0' : '#ff9a2f';
    for (let i = 0; i < 24; i += 2) {
      const a0 = (i / 24) * Math.PI * 2;
      const a1 = ((i + 1) / 24) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(W / 2, H * 0.45);
      ctx.lineTo(W / 2 + Math.cos(a0) * 1200, H * 0.45 + Math.sin(a0) * 1200);
      ctx.lineTo(W / 2 + Math.cos(a1) * 1200, H * 0.45 + Math.sin(a1) * 1200);
      ctx.closePath();
      ctx.fill();
    }
    // Halftone dots.
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    for (let y = 8; y < H; y += 16)
      for (let x = (y / 16) % 2 ? 8 : 0; x < W; x += 16) {
        const r = 1 + 3 * (Math.hypot(x - W / 2, y - H * 0.45) / 600);
        ctx.beginPath();
        ctx.arc(x, y, Math.min(4, r), 0, Math.PI * 2);
        ctx.fill();
      }
    ctx.strokeStyle = '#1a1020';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, W - 10, H - 10);
  } else if (id === 'rooftop') {
    const sky = ctx.createLinearGradient(0, 0, 0, H * 0.7);
    sky.addColorStop(0, night ? '#05041a' : '#ff8a5c');
    sky.addColorStop(1, night ? '#2a1d5c' : '#ffd59a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    if (night) {
      for (let i = 0; i < 120; i += 1) {
        ctx.fillStyle = `rgba(255,255,255,${0.3 + hash(i) * 0.6})`;
        ctx.fillRect(hash(i + 3) * W, hash(i + 9) * H * 0.5, 1.5, 1.5);
      }
      ctx.fillStyle = '#fff6d8';
      ctx.beginPath();
      ctx.arc(W * 0.78, 110, 46, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2a1d5c';
      ctx.beginPath();
      ctx.arc(W * 0.78 + 18, 100, 42, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(255,240,200,0.9)';
      ctx.beginPath();
      ctx.arc(W * 0.25, H * 0.5, 80, 0, Math.PI * 2);
      ctx.fill();
    }
    // Skyline.
    let x = -10;
    let i = 0;
    while (x < W) {
      const w = 50 + hash(i * 3) * 80;
      const h = 80 + hash(i * 7) * 200;
      ctx.fillStyle = night ? '#120c30' : '#7a4a6a';
      ctx.fillRect(x, H * 0.66 - h, w, h);
      for (let wy = H * 0.66 - h + 10; wy < H * 0.66 - 8; wy += 14)
        for (let wx = x + 6; wx < x + w - 8; wx += 12)
          if (hash(wx + wy * 3) > (night ? 0.55 : 0.85)) {
            ctx.fillStyle = night ? '#ffcf6e' : 'rgba(255,230,180,0.7)';
            ctx.fillRect(wx, wy, 5, 7);
          }
      x += w + 6;
      i += 1;
    }
    // Roof deck, parapet, string lights, water tower.
    ctx.fillStyle = night ? '#2a2450' : '#8a6a5a';
    ctx.fillRect(0, H * 0.66, W, H);
    ctx.fillStyle = night ? '#3a3266' : '#a5826e';
    ctx.fillRect(0, H * 0.66, W, 18);
    ctx.strokeStyle = '#1a1020';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 120);
    ctx.quadraticCurveTo(W / 2, 220, W, 120);
    ctx.stroke();
    for (let k = 0; k < 18; k += 1) {
      const t = k / 17;
      const lx = t * W;
      const ly = 120 + 4 * 100 * t * (1 - t);
      ctx.fillStyle = ['#ffcf3c', '#ff3fd2', '#38f2ff', '#7cff6b'][k % 4];
      ctx.beginPath();
      ctx.arc(lx, ly + 6, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = night ? '#1a1238' : '#5a3a2a';
    ctx.fillRect(W - 170, H * 0.36, 90, 110);
    ctx.beginPath();
    ctx.moveTo(W - 180, H * 0.36);
    ctx.lineTo(W - 125, H * 0.28);
    ctx.lineTo(W - 70, H * 0.36);
    ctx.fill();
    ctx.fillRect(W - 165, H * 0.36 + 110, 6, 60);
    ctx.fillRect(W - 92, H * 0.36 + 110, 6, 60);
  } else if (id === 'snow') {
    const sky = ctx.createLinearGradient(0, 0, 0, H * 0.6);
    sky.addColorStop(0, night ? '#0b1240' : '#8fb8e8');
    sky.addColorStop(1, night ? '#3a4a8a' : '#e8f4ff');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    for (const [base, col, amp] of [
      [H * 0.55, night ? '#5a6aa8' : '#cfe4f7', 40],
      [H * 0.66, night ? '#7a8ac8' : '#f4fbff', 30],
    ] as const) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 20) ctx.lineTo(x, base - amp * Math.sin(x / 140 + base));
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fill();
    }
    // Voxel pines.
    for (let i = 0; i < 7; i += 1) {
      const px = 60 + i * 140 + hash(i) * 40;
      const py = H * 0.6 - hash(i + 4) * 30;
      for (let k = 0; k < 4; k += 1) {
        const w = 60 - k * 13;
        ctx.fillStyle = k % 2 ? (night ? '#1f4a5a' : '#2f7a5a') : night ? '#16384a' : '#24654a';
        ctx.fillRect(px - w / 2, py - 24 - k * 22, w, 24);
        ctx.fillStyle = night ? '#bfe8ff' : '#ffffff';
        ctx.fillRect(px - w / 2, py - 24 - k * 22, w, 5);
      }
      ctx.fillStyle = '#5a3a2a';
      ctx.fillRect(px - 5, py, 10, 14);
    }
    // Data snow.
    for (let i = 0; i < 160; i += 1) {
      ctx.fillStyle = hash(i * 7) > 0.85 ? 'rgba(56,242,255,0.8)' : 'rgba(255,255,255,0.85)';
      ctx.fillRect(hash(i * 3) * W, hash(i * 5) * H, 3, 3);
    }
  } else if (id === 'harvest') {
    const sky = ctx.createLinearGradient(0, 0, 0, H * 0.62);
    sky.addColorStop(0, night ? '#1a1038' : '#f4a35a');
    sky.addColorStop(1, night ? '#5a3a5a' : '#ffe2a8');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    // A fat harvest moon or low sun.
    ctx.fillStyle = night ? '#ffe9b0' : '#ffb347';
    ctx.beginPath();
    ctx.arc(W * 0.74, H * 0.3, 74, 0, Math.PI * 2);
    ctx.fill();
    // Rolling fields in bands of stubble and soil.
    const bands = [
      [H * 0.52, night ? '#4a3a2a' : '#c98a3a', 26],
      [H * 0.6, night ? '#3a2c22' : '#a96a2a', 22],
      [H * 0.7, night ? '#2a2018' : '#7a4a22', 18],
    ] as const;
    for (const [base, col, amp] of bands) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 20) ctx.lineTo(x, base - amp * Math.sin(x / 120 + base));
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fill();
    }
    // Voxel haystacks and a fence.
    for (let i = 0; i < 5; i += 1) {
      const hx = 70 + i * 190 + hash(i + 11) * 50;
      const hy = H * 0.64 + hash(i + 2) * 14;
      ctx.fillStyle = night ? '#6a5a2a' : '#e8c15a';
      ctx.fillRect(hx - 30, hy - 26, 60, 26);
      ctx.fillRect(hx - 22, hy - 44, 44, 18);
      ctx.fillStyle = night ? '#4a3a1a' : '#b8913a';
      ctx.fillRect(hx - 30, hy - 8, 60, 8);
      ctx.fillRect(hx - 14, hy - 56, 28, 12);
    }
    ctx.fillStyle = night ? '#3a2a1a' : '#6a4222';
    for (let x = 0; x < W; x += 56) ctx.fillRect(x, H * 0.7 - 30, 8, 34);
    ctx.fillRect(0, H * 0.7 - 22, W, 6);
    // Falling leaves in autumn colors.
    const leaf = ['#d9531e', '#f0a020', '#b83a1a', '#e8c030'];
    for (let i = 0; i < 70; i += 1) {
      ctx.fillStyle = leaf[i % leaf.length];
      ctx.fillRect(hash(i * 3 + 1) * W, hash(i * 5 + 3) * H, 6, 4);
    }
  }
}

// ---------------------------------------------------------------------------
// Stickers
// ---------------------------------------------------------------------------

export type StickerId = 'crown' | 'coin' | 'heart' | 'burst' | 'bubble' | 'shades' | 'stache' | 'party-hat' | 'bolt' | 'knight' | 'owl' | 'star';
export const STICKER_IDS: StickerId[] = ['bubble', 'burst', 'crown', 'shades', 'stache', 'party-hat', 'heart', 'star', 'bolt', 'coin', 'knight', 'owl'];
/** Stickers that carry a line of text the player types. */
export const TEXT_STICKERS: StickerId[] = ['bubble', 'burst'];

const INK = '#1a1020';

/** Draw a sticker centered at (0, 0), about `size` px across. */
export function drawSticker(ctx: CanvasRenderingContext2D, id: StickerId, size: number, text = '', t = 0) {
  const k = size / 100;
  ctx.save();
  ctx.scale(k, k);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6;
  switch (id) {
    case 'crown':
      ctx.scale(1.9, 1.9);
      drawCrown(ctx, 0, 6, 44, 0, true);
      break;
    case 'coin': {
      ctx.fillStyle = '#e8a91c';
      ctx.beginPath();
      ctx.ellipse(4, 4, 42, 42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffcf3c';
      ctx.beginPath();
      ctx.ellipse(0, 0, 42, 42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#a5650a';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(-8, -18);
      ctx.lineTo(-8, 16);
      ctx.lineTo(14, 16);
      ctx.stroke();
      break;
    }
    case 'heart': {
      ctx.fillStyle = '#ff3f7a';
      ctx.beginPath();
      ctx.moveTo(0, 38);
      ctx.bezierCurveTo(-60, -4, -30, -52, 0, -18);
      ctx.bezierCurveTo(30, -52, 60, -4, 0, 38);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.beginPath();
      ctx.ellipse(-20, -18, 8, 5, -0.6, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'star': {
      ctx.fillStyle = '#ffe14a';
      ctx.beginPath();
      for (let i = 0; i < 10; i += 1) {
        const a = -Math.PI / 2 + (i / 10) * Math.PI * 2;
        const r = i % 2 ? 20 : 46;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'bolt': {
      ctx.fillStyle = '#38f2ff';
      ctx.beginPath();
      ctx.moveTo(10, -48);
      ctx.lineTo(-26, 6);
      ctx.lineTo(-2, 6);
      ctx.lineTo(-12, 48);
      ctx.lineTo(28, -10);
      ctx.lineTo(4, -10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'shades': {
      ctx.fillStyle = INK;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(s * 6, -12);
        ctx.lineTo(s * 46, -14);
        ctx.quadraticCurveTo(s * 46, 18, s * 24, 16);
        ctx.quadraticCurveTo(s * 6, 14, s * 6, -12);
        ctx.fill();
      }
      ctx.fillRect(-8, -14, 16, 6);
      ctx.fillStyle = 'rgba(126,243,255,0.75)';
      for (const s of [-1, 1]) ctx.fillRect(s > 0 ? 14 : -38, -8, 10, 4);
      break;
    }
    case 'stache': {
      ctx.fillStyle = '#3b2a20';
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.bezierCurveTo(-20, -22, -42, -10, -50, 6);
      ctx.bezierCurveTo(-40, 0, -30, 14, -14, 8);
      ctx.bezierCurveTo(-6, 6, -2, 2, 0, 0);
      ctx.bezierCurveTo(2, 2, 6, 6, 14, 8);
      ctx.bezierCurveTo(30, 14, 40, 0, 50, 6);
      ctx.bezierCurveTo(42, -10, 20, -22, 0, -8);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'party-hat': {
      ctx.fillStyle = '#ff3fd2';
      ctx.beginPath();
      ctx.moveTo(-30, 40);
      ctx.lineTo(0, -40);
      ctx.lineTo(30, 40);
      ctx.closePath();
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#ffcf3c';
      for (let i = -3; i < 4; i += 1) {
        ctx.beginPath();
        ctx.moveTo(-40, i * 22);
        ctx.lineTo(40, i * 22 - 26);
        ctx.lineTo(40, i * 22 - 16);
        ctx.lineTo(-40, i * 22 + 10);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      ctx.beginPath();
      ctx.moveTo(-30, 40);
      ctx.lineTo(0, -40);
      ctx.lineTo(30, 40);
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = '#38f2ff';
      ctx.beginPath();
      ctx.arc(0, -42, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'knight':
      drawChessPiece(ctx, 'knight', 0, 46, 80, false, false, t);
      break;
    case 'owl':
      drawOwl(ctx, 0, 40, 0.85, t);
      break;
    case 'burst': {
      ctx.fillStyle = '#ffe14a';
      ctx.beginPath();
      for (let i = 0; i < 24; i += 1) {
        const a = (i / 24) * Math.PI * 2;
        const r = i % 2 ? 40 : 60 + (i % 4 === 0 ? 8 : 0);
        ctx.lineTo(Math.cos(a) * r * 1.35, Math.sin(a) * r * 0.85);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      stickerText(ctx, text || 'POW!', 112, 52, '#e3264a');
      break;
    }
    case 'bubble': {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(0, -6, 74, 42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-30, 26);
      ctx.lineTo(-48, 58);
      ctx.lineTo(-6, 32);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-30, 30);
      ctx.lineTo(-48, 58);
      ctx.lineTo(-8, 36);
      ctx.stroke();
      stickerText(ctx, text || 'LOK!', 120, 40, INK, -6);
      break;
    }
  }
  ctx.restore();
}

/** Bold sticker lettering, shrunk to fit `maxW`. */
function stickerText(ctx: CanvasRenderingContext2D, text: string, maxW: number, px: number, color: string, y = 2) {
  let size = px;
  ctx.font = `900 ${size}px ui-sans-serif, system-ui`;
  while (size > 10 && ctx.measureText(text).width > maxW) {
    size -= 2;
    ctx.font = `900 ${size}px ui-sans-serif, system-ui`;
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, size / 8);
  ctx.strokeStyle = '#ffffff';
  ctx.strokeText(text, 0, y);
  ctx.fillStyle = color;
  ctx.fillText(text, 0, y);
}

/** Brush colors for Draw. */
export const BRUSH_COLORS = ['#1a1020', '#ffffff', '#e3264a', '#ff9a2f', '#ffcf3c', '#5fe36f', '#38d5ff', '#b56cff', '#ff3fd2', '#8a5b3c'];
export const BRUSH_SIZES = [4, 9, 18];
