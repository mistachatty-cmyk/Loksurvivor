/**
 * Three death animations per neutral kind. Each poses the body over time and adds its own marks.
 */
export const NEUTRAL_DEATH_MS = 1400;

export interface DeathPose { dx: number; dy: number; rot: number; sx: number; sy: number; alpha: number }
export type DeathMark = 'stars' | 'splash' | 'feathers' | 'pop' | 'soul' | 'dust' | 'drops';

type Move = 'flip' | 'flat' | 'launch' | 'topple' | 'kneel' | 'spin' | 'swell' | 'sink';
const STYLES: Record<string, Array<[Move, DeathMark]>> = {
  frog: [['flip', 'stars'], ['flat', 'splash'], ['launch', 'soul']],
  civilian: [['topple', 'dust'], ['kneel', 'soul'], ['spin', 'stars']],
  cat: [['launch', 'soul'], ['spin', 'dust'], ['topple', 'stars']],
  'bubble-duck': [['spin', 'feathers'], ['flip', 'splash'], ['swell', 'feathers']],
  'drifting-bubble': [['swell', 'pop'], ['flat', 'drops'], ['sink', 'drops']],
};

export function neutralDeath(kindId: string, style: number, elapsedMs: number): DeathPose & { mark: DeathMark; t: number } {
  const t = Math.min(1, Math.max(0, elapsedMs / NEUTRAL_DEATH_MS));
  const [move, mark] = (STYLES[kindId] ?? STYLES.civilian!)[style % 3]!;
  const act = Math.min(1, t / 0.55);
  const ease = 1 - (1 - act) ** 3;
  const pose: DeathPose = { dx: 0, dy: 0, rot: 0, sx: 1, sy: 1, alpha: t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1 };
  const hop = Math.sin(act * Math.PI);
  if (move === 'flip') { pose.dy = -hop * 22; pose.rot = ease * Math.PI; }
  else if (move === 'flat') { pose.sx = 1 + ease * 0.9; pose.sy = 1 - ease * 0.82; }
  else if (move === 'launch') { pose.dx = ease * 26; pose.dy = -hop * 30; pose.rot = ease * Math.PI * 2.5; }
  else if (move === 'topple') { pose.rot = ease * ease * Math.PI / 2; pose.dx = ease * 6; }
  else if (move === 'kneel') { pose.sy = 1 - Math.min(1, ease * 2) * 0.35; pose.rot = -Math.max(0, ease - 0.5) * Math.PI; }
  else if (move === 'spin') { pose.sx = Math.cos(act * Math.PI * 4) * (1 - act * 0.3); pose.sy = 1 - ease * 0.6; }
  else if (move === 'swell') {
    const k = act < 0.8 ? 1 + act * 0.8 : Math.max(0, 1.64 - (act - 0.8) * 8.2);
    pose.sx = k; pose.sy = k; pose.dx = Math.sin(elapsedMs / 22) * 1.6 * act;
  } else { pose.dy = ease * 6; pose.sy = 1 - ease * 0.95; pose.sx = 1 + ease * 0.3; }
  return { ...pose, mark, t };
}

export function drawDeathMarks(ctx: CanvasRenderingContext2D, mark: DeathMark, t: number, x: number, y: number) {
  const fade = 1 - t;
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2 + 0.4;
    const r = 8 + t * 22;
    const px = x + Math.cos(a) * r;
    const py = y - 12 + Math.sin(a) * r * 0.6;
    if (mark === 'stars') {
      const b = a + t * 6;
      const sx = x + Math.cos(b) * 14;
      const sy = y - 26 + Math.sin(b) * 4;
      ctx.fillStyle = '#fde047';
      ctx.fillRect(sx - 3, sy - 1, 6, 2); ctx.fillRect(sx - 1, sy - 3, 2, 6);
    } else if (mark === 'feathers') {
      ctx.fillStyle = i % 2 ? '#fde68a' : '#e0f2fe';
      ctx.beginPath(); ctx.ellipse(px + Math.sin(t * 9 + i) * 4, py + t * 18, 4, 1.6, a + t * 3, 0, Math.PI * 2); ctx.fill();
    } else if (mark === 'splash' || mark === 'drops') {
      ctx.fillStyle = mark === 'splash' ? '#86efac' : '#bae6fd';
      ctx.beginPath(); ctx.arc(px, y - Math.sin(t * Math.PI) * (8 + i * 2) + Math.sin(a) * 4, 2.2 * fade + 0.6, 0, Math.PI * 2); ctx.fill();
    } else if (mark === 'dust') {
      ctx.fillStyle = '#a8a29e';
      ctx.beginPath(); ctx.arc(x + (i - 2.5) * (4 + t * 6), y - t * 4, 2 + t * 4, 0, Math.PI * 2); ctx.fill();
    } else if (mark === 'pop' && t > 0.4) {
      ctx.strokeStyle = '#e0f7ff';
      ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r * 0.6, y - 10 + Math.sin(a) * r * 0.6); ctx.lineTo(x + Math.cos(a) * r, y - 10 + Math.sin(a) * r); ctx.stroke();
    }
  }
  if (mark === 'soul') {
    const sy = y - 14 - t * 34;
    const sx = x + Math.sin(t * 10) * 4;
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath(); ctx.arc(sx, sy, 4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fde68a';
    ctx.beginPath(); ctx.ellipse(sx, sy - 7, 5, 2, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}
