import type { ReactivePaletteKind } from '@/game/data/reactivePalettes';

const clamp01 = (n: number) => Math.min(1, Math.max(0, Number.isFinite(n) ? n : 0));

/** Pure action readout. No damage, healing, hitboxes, timestamps or player state writes. */
export function reactivePaletteAmount(kind: ReactivePaletteKind, now: number, dashUntil: number, dashStartedAt: number, hp: number, maxHp: number, attacking: boolean, animStartedAt: number, motion: boolean): number {
  if (kind === 'vital-thread') return maxHp > 0 ? clamp01(hp / maxHp) : 0;
  if (!motion) return 0;
  if (kind === 'dash-lattice') {
    if (dashUntil <= 0 || now < dashStartedAt) return 0;
    if (now < dashUntil) return .55 + .45 * clamp01((now - dashStartedAt) / Math.max(1, (dashUntil - dashStartedAt) * .4));
    return clamp01(1 - (now - dashUntil) / 220);
  }
  return attacking && now >= animStartedAt ? clamp01(1 - (now - animStartedAt) / 260) : 0;
}

/** Same bounded geometry in the world and the shop. Coordinates local to feet.
 * No particle arrays, canvas gradients, or persistent animation state. */
export function drawReactivePalette(ctx: CanvasRenderingContext2D, kind: ReactivePaletteKind, radius: number, amount: number, intensity: number, highlight: string, glow: string, lowCost = false): void {
  const a = clamp01(amount), strength = clamp01(intensity), tier = lowCost ? 4 : 8;
  const r = Math.max(4, Math.min(64, radius));
  ctx.save();
  ctx.shadowBlur = 0;
  ctx.lineCap = 'butt';
  ctx.lineWidth = 1.5;
  if (kind === 'dash-lattice') {
    // Four articulated brackets fold open, never fill the gameplay plane.
    const spread = r + 6 + a * 13;
    for (let i = 0; i < 4; i++) {
      const side = i < 2 ? -1 : 1, vertical = i % 2 ? 1 : -1;
      ctx.strokeStyle = i % 2 ? highlight : glow;
      ctx.globalAlpha = (.3 + a * .5) * strength;
      ctx.beginPath();
      ctx.moveTo(side * (spread - 7), vertical * (r * .35 + 2));
      ctx.lineTo(side * spread, vertical * (r * .35 + 2 + a * 4));
      ctx.lineTo(side * (spread + 3), vertical * (r * .18));
      ctx.stroke();
      if (!lowCost) {
        ctx.fillStyle = highlight;
        ctx.fillRect(side * spread - 1, vertical * (r * .35 + 2 + a * 4) - 1, 2, 2);
      }
    }
  } else if (kind === 'vital-thread') {
    // Evenly spaced stitches remain visible in reduced-motion mode.
    for (let i = 0; i < tier; i++) {
      const theta = Math.PI * 2 * i / tier;
      const x = Math.cos(theta) * (r + 10), y = Math.sin(theta) * (r + 10) * .42;
      const lit = clamp01(a * tier - i);
      ctx.strokeStyle = lit > 0 ? highlight : glow;
      ctx.globalAlpha = (.14 + .65 * lit) * strength;
      ctx.beginPath();
      ctx.moveTo(x - 2, y - 2); ctx.lineTo(x + 2, y + 2);
      ctx.moveTo(x - 2, y + 2); ctx.lineTo(x + 2, y - 2);
      ctx.stroke();
    }
  } else {
    // Stamped metallic facets flare on attack, then contract to the sides.
    for (let i = 0; i < (lowCost ? 2 : 4); i++) {
      const side = i % 2 ? 1 : -1, row = Math.floor(i / 2);
      const x = side * (r + 6 + a * (9 + row * 3)), y = -4 - row * 10;
      ctx.fillStyle = row ? glow : highlight;
      ctx.globalAlpha = (.12 + a * .65) * strength;
      ctx.beginPath();
      ctx.moveTo(x, y - 3); ctx.lineTo(x + side * (3 + a * 5), y);
      ctx.lineTo(x, y + 3); ctx.lineTo(x - side * 2, y);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
}
