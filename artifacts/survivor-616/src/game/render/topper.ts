/**
 * Floating head-top accessories (the `float` toppers in data/toppers.ts), drawn on canvas.
 * Origin (0, 0) is the centre of the space just above the head; +y is down. Every shape is a pure function of
 * `t` (seconds-like phase), so nothing is stored. `motion` false freezes the phase for reduced-motion players.
 * Presentation only.
 */
import type { SpritePalette } from '@/game/types';
import type { FloatTopperStyle } from '@/game/data/toppers';

const TAU = Math.PI * 2;

export function drawFloatTopper(ctx: CanvasRenderingContext2D, style: FloatTopperStyle, phase: number, pal: SpritePalette, motion: boolean, lean = 0): void {
  const t = motion ? phase : 0;
  ctx.save();
  ctx.shadowColor = pal.glow;
  ctx.shadowBlur = 8;
  ctx.lineCap = 'round';
  switch (style) {
    case 'petal-drift':
      for (let i = 0; i < 7; i += 1) {
        const k = (t * 0.25 + i / 7) % 1;
        const x = Math.sin(i * 2.4 + k * 5) * 11;
        ctx.globalAlpha = Math.sin(k * Math.PI) * 0.9;
        ctx.fillStyle = i % 2 ? pal.accentBright : pal.accent;
        ctx.save(); ctx.translate(x, -10 + k * 22); ctx.rotate(k * 6 + i);
        ctx.beginPath(); ctx.ellipse(0, 0, 2.6, 1.3, 0, 0, TAU); ctx.fill(); ctx.restore();
      }
      break;
    case 'glass-bubbles':
      ctx.lineWidth = 1;
      for (let i = 0; i < 5; i += 1) {
        const k = (t * 0.3 + i / 5) % 1;
        const r = 1.5 + k * 3;
        ctx.globalAlpha = (1 - k) * 0.85;
        ctx.strokeStyle = i % 2 ? pal.accentBright : pal.glow;
        ctx.beginPath(); ctx.arc(Math.sin(i * 3 + k * 4) * 7, 4 - k * 22, r, 0, TAU); ctx.stroke();
      }
      break;
    case 'crescent-moon': {
      const rock = Math.sin(t * 1.4) * 0.28;
      ctx.rotate(rock);
      ctx.fillStyle = pal.accentBright;
      ctx.beginPath(); ctx.arc(0, -4, 8, 0.15 * Math.PI, 0.85 * Math.PI, false); ctx.arc(0, -8, 8.2, 0.85 * Math.PI, 0.15 * Math.PI, true); ctx.closePath(); ctx.fill();
      break;
    }
    case 'star-veil':
      for (let i = 0; i < 5; i += 1) {
        const a = Math.PI + (i / 4) * Math.PI;
        const x = Math.cos(a) * 11; const y = -Math.sin(a) * 6 - 2;
        const tw = 0.45 + 0.55 * Math.sin(t * 3 - i * 0.9);
        ctx.globalAlpha = Math.max(0.2, tw);
        ctx.fillStyle = i % 2 ? pal.accentBright : pal.glow;
        ctx.fillRect(x - 2.2, y - 0.6, 4.4, 1.2); ctx.fillRect(x - 0.6, y - 2.2, 1.2, 4.4);
      }
      break;
    case 'koi-loop': {
      const a = t * 1.5;
      const x = Math.sin(a) * 10; const y = Math.sin(a * 2) * 3.5 - 3;
      const dir = Math.cos(a) >= 0 ? 1 : -1;
      ctx.fillStyle = pal.accent;
      ctx.beginPath(); ctx.ellipse(x, y, 4.2, 2.2, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = pal.accentBright;
      ctx.beginPath(); ctx.moveTo(x - dir * 4, y); ctx.lineTo(x - dir * 8, y - 2.4); ctx.lineTo(x - dir * 8, y + 2.4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = pal.ink; ctx.fillRect(x + dir * 2, y - 0.8, 1, 1);
      break;
    }
    case 'ember-plume':
      for (let i = 0; i < 9; i += 1) {
        const k = (t * 0.7 + i / 9) % 1;
        const x = Math.sin(i * 7.3 + k * 4) * (2 + k * 3) + lean * k * 6;
        ctx.globalAlpha = (1 - k) * 0.95;
        ctx.fillStyle = k < 0.35 ? pal.accentBright : i % 2 ? pal.accent : pal.glow;
        const s = 3.2 * (1 - k * 0.7);
        ctx.fillRect(x - s / 2, 3 - k * 24, s, s * 1.4);
      }
      break;
    case 'rune-ring': {
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.55; ctx.strokeStyle = pal.glow;
      ctx.beginPath(); ctx.ellipse(0, 0, 11, 3.6, 0, 0, TAU); ctx.stroke();
      for (let i = 0; i < 8; i += 1) {
        const a = t * 0.9 + (i / 8) * TAU;
        const front = Math.sin(a) > 0;
        ctx.globalAlpha = front ? 0.95 : 0.4;
        ctx.fillStyle = i % 2 ? pal.accentBright : pal.glow;
        ctx.fillRect(Math.cos(a) * 11 - 1, Math.sin(a) * 3.6 - (i % 3 === 0 ? 2 : 1), 2, i % 3 === 0 ? 4 : 2);
      }
      break;
    }
    case 'spark-fountain':
      for (let i = 0; i < 10; i += 1) {
        const k = (t * 0.8 + i / 10) % 1;
        const vx = Math.sin(i * 12.9) * 9;
        const x = vx * k; const y = 3 - (k * (1 - k) * 4) * 22;
        ctx.globalAlpha = 1 - k * 0.8;
        ctx.fillStyle = i % 3 === 0 ? pal.accentBright : pal.glow;
        ctx.fillRect(x - 1, y - 1, 2, 2);
      }
      break;
    case 'storm-wreath': {
      ctx.fillStyle = pal.accentBright; ctx.globalAlpha = 0.85;
      for (let i = 0; i < 5; i += 1) { ctx.beginPath(); ctx.arc(-9 + i * 4.5, -1 + Math.sin(t + i) * 0.8, 3.1, 0, TAU); ctx.fill(); }
      const strike = Math.sin(t * 2.3) > 0.82;
      if (strike) {
        ctx.globalAlpha = 1; ctx.strokeStyle = pal.glow; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(1, 2); ctx.lineTo(-2, 7); ctx.lineTo(1, 7); ctx.lineTo(-1, 12); ctx.stroke();
      }
      break;
    }
    case 'aurora-ribbon':
      ctx.lineWidth = 2.4;
      for (let r = 0; r < 3; r += 1) {
        ctx.globalAlpha = 0.65; ctx.strokeStyle = [pal.glow, pal.accent, pal.accentBright][r]!;
        ctx.beginPath();
        for (let s = 0; s <= 12; s += 1) {
          const x = -13 + s * 2.2 + lean * (s / 12) * -4;
          const y = -2 - r * 2.4 + Math.sin(t * 2 + s * 0.6 + r * 1.3) * 2.6;
          if (s === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      break;
    case 'comet-halo': {
      for (let k = 0; k < 14; k += 1) {
        const a = t * 2.2 - k * 0.14;
        const x = Math.cos(a) * 11; const y = Math.sin(a) * 3.8;
        ctx.globalAlpha = (1 - k / 14) * (Math.sin(a) > 0 ? 0.95 : 0.5);
        ctx.fillStyle = k === 0 ? pal.accentBright : pal.glow;
        const s = k === 0 ? 3.4 : 2.6 - k * 0.12;
        ctx.fillRect(x - s / 2, y - s / 2, s, s);
      }
      break;
    }
    case 'prism-shards':
      for (let i = 0; i < 6; i += 1) {
        const a = t * 1.1 + (i / 6) * TAU;
        const x = Math.cos(a) * 10.5; const y = Math.sin(a) * 3.4;
        ctx.globalAlpha = Math.sin(a) > 0 ? 0.95 : 0.45;
        ctx.fillStyle = [pal.glow, pal.accent, pal.accentBright][i % 3]!;
        ctx.save(); ctx.translate(x, y); ctx.rotate(a);
        ctx.beginPath(); ctx.moveTo(0, -3); ctx.lineTo(1.6, 0); ctx.lineTo(0, 3); ctx.lineTo(-1.6, 0); ctx.closePath(); ctx.fill(); ctx.restore();
      }
      break;
  }
  ctx.restore();
}
