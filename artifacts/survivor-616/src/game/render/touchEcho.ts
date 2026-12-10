/** Renderer-local contact effects: no damage, movement, RNG or network state. */
export interface TouchEcho { x: number; y: number; at: number; strength: number; }
export const TOUCH_ECHO_MS = 480;
export class TouchEchoPool {
  readonly items: TouchEcho[] = [];
  add(x: number, y: number, at: number, drag = false) {
    if (![x,y,at].every(Number.isFinite)) return;
    const last = this.items[this.items.length - 1];
    if (drag && last && (at-last.at < 85 || Math.hypot(x-last.x,y-last.y) < 28)) return;
    if (this.items.length >= 12) this.items.shift();
    this.items.push({x,y,at,strength:drag ? .45 : 1});
  }
  prune(now: number) {
    while (this.items.length && now-this.items[0]!.at >= TOUCH_ECHO_MS) this.items.shift();
  }
}
export function drawTouchEchoes(ctx: CanvasRenderingContext2D, items: readonly TouchEcho[], now: number, accent: string, reduced: boolean, minimal: boolean, beat: number, zoom: number, strength = 1) {
  if (!items.length || !Number.isFinite(strength) || strength <= 0) return;
  strength = Math.min(1,strength);
  ctx.save();
  const scale = 1 / Math.max(.1,zoom);
  for (const e of items) {
    const t = Math.max(0,(now-e.at)/TOUCH_ECHO_MS);
    if (t >= 1 || (reduced && t > .32)) continue;
    const fade = (1-t)**2 * e.strength * strength;
    const radius = (reduced ? 12 : 8+35*(1-(1-t)**2))*scale;
    ctx.strokeStyle = accent; ctx.fillStyle = accent;
    ctx.lineWidth = 1.7*scale;
    ctx.globalAlpha = .64*fade;
    ctx.beginPath(); ctx.ellipse(e.x,e.y,radius,radius*.62,0,0,Math.PI*2); ctx.stroke();
    ctx.fillStyle = '#f4f1df';
    ctx.globalAlpha = .68*fade;
    ctx.fillRect(e.x-2*scale,e.y-2*scale,4*scale,4*scale);
    if (!minimal && !reduced) {
      ctx.fillStyle = accent;
      ctx.globalAlpha = (.16+.16*Math.max(0,Math.min(1,beat)))*fade;
      ctx.beginPath(); ctx.ellipse(e.x,e.y,radius*1.35,radius*.84,0,0,Math.PI*2); ctx.stroke();
      for(let i=0;i<4;i++) {
        const angle = i*Math.PI/2+Math.PI/4;
        ctx.fillRect(e.x+Math.cos(angle)*radius*.85- scale,e.y+Math.sin(angle)*radius*.53-scale,2*scale,2*scale);
      }
    }
  }
  ctx.restore();
}
