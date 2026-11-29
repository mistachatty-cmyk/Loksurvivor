/**
 * floodwallArt.ts -- the look of The Thaw Floodwall (board rules in boards/floodwall.ts).
 *
 * 616 after it turned to data: an empty riverside under a scanlined sun (or a data aurora at night).
 * The Grand River is crusted with digital ice that drifts and cracks; the tide really rises over the
 * Riverwalk and falls back; the Barge sails out to the crossing at high tide and drifts back to its mooring
 * at low tide. The Blue Bridge truss on the east, the Pump Station with its tide gauge on the west, the
 * concrete Floodwall with flood marks and stencils, Phase Booths (the warps), drones and data snow.
 *
 * Touchable: ice floes crack and spin, drones dodge, booths flash, the gauge needle jumps, lamps switch,
 * billboards recolor, the river ripples. Cosmetic only, never a reward.
 */

import { P, rgba, type Mood } from './boardArt';
import { WALL_Z } from './boards/floodwall';
import {
  bakeBox,
  groundQuad,
  hash,
  prism,
  prismBox,
  shade,
  water,
  type BoardScene,
  type SceneEnt,
  type SceneLive,
} from './sceneKit';

const RIVER = { y0: 470, y1: 700 };
const WALK = { y0: 705, y1: 805 };
const WALL = { x0: -120, x1: 1920, y0: 930, y1: 990 };
const DECK = { x0: 1630, x1: 1750, y0: 400, y1: 930 };
const PUMP = { x0: 40, x1: 220, y0: 440, y1: 900 };
const TIDE_MS = 1600;
const BARGE_MS = 2600;

const CYAN = '#38f2ff';
const MAGENTA = '#ff3fd2';
const SIGN_COLS = [CYAN, MAGENTA, '#ffcb3c', '#7cff6b', '#b56cff'];

function concrete(m: Mood) {
  return m.night ? { top: '#3b3a62', front: '#2a2950', side: '#201f3e' } : { top: '#b9b2a8', front: '#9a938a', side: '#7a746c' };
}

function unproject(sx: number, sy: number, z = 0) {
  const y = (sy - 250 + z * 52) / 0.6;
  return { x: sx - 170 + y * 0.14, y };
}

// ---------------------------------------------------------------------------
// Ground (baked per mood)
// ---------------------------------------------------------------------------

function bakeGround(m: Mood, scale: number, W = 2000, H = 1030): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.round(W * scale);
  c.height = Math.round(H * scale);
  const ctx = c.getContext('2d')!;
  ctx.scale(scale, scale);
  // Sky: dusk over a dead city, or a data aurora.
  const sky = ctx.createLinearGradient(0, 0, 0, 380);
  sky.addColorStop(0, m.night ? '#03031a' : '#2c3d6e');
  sky.addColorStop(0.6, m.night ? '#0d1240' : '#a65a7a');
  sky.addColorStop(1, m.night ? '#1b1650' : '#f2a868');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  if (m.night) {
    for (let i = 0; i < 150; i += 1) {
      ctx.fillStyle = `rgba(200,255,255,${0.2 + hash(i) * 0.6})`;
      ctx.fillRect(hash(i + 7) * W, hash(i + 13) * 200, 1.5, 1.5);
    }
    for (let k = 0; k < 3; k += 1) {
      ctx.strokeStyle = rgba(k === 1 ? MAGENTA : CYAN, 0.12);
      ctx.lineWidth = 26 - k * 6;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 30) ctx.lineTo(x, 70 + k * 30 + Math.sin(x / 260 + k) * 30);
      ctx.stroke();
    }
  } else {
    // Scanlined sun.
    const sx = 520;
    const sy = 150;
    const g = ctx.createLinearGradient(0, sy - 90, 0, sy + 90);
    g.addColorStop(0, '#fff2b0');
    g.addColorStop(1, '#ff6a8a');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, 90, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a65a7a';
    for (let i = 0; i < 7; i += 1) ctx.fillRect(sx - 95, sy + 10 + i * 12, 190, 2 + i * 0.8);
    const halo = ctx.createRadialGradient(sx, sy, 80, sx, sy, 320);
    halo.addColorStop(0, 'rgba(255,200,150,0.35)');
    halo.addColorStop(1, 'rgba(255,200,150,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sx - 320, sy - 320, 640, 640);
  }
  // Two layers of a far, mostly dark skyline.
  for (const [layer, col, base, hmax] of [
    [0, m.night ? '#0b0d2e' : '#6a4a7a', 250, 150],
    [1, m.night ? '#080922' : '#4a3560', 290, 110],
  ] as const) {
    let x = -20;
    let i = 0;
    while (x < W) {
      const w = 40 + hash(i * 7 + layer) * 70;
      const h = 30 + hash(i * 13 + layer) * hmax;
      ctx.fillStyle = col;
      ctx.fillRect(x, base - h, w, h + 200);
      for (let wy = base - h + 8; wy < base - 4; wy += 10)
        for (let wx = x + 5; wx < x + w - 5; wx += 9)
          if (hash(wx * 0.3 + wy * 0.7 + layer) > (m.night ? 0.93 : 0.97)) {
            ctx.fillStyle = m.night ? (hash(wx + wy) > 0.5 ? CYAN : '#ffcf6e') : 'rgba(255,230,180,0.6)';
            ctx.fillRect(wx, wy, 3, 4);
            ctx.fillStyle = col;
          }
      x += w + 4;
      i += 1;
    }
  }
  // Broadcast mast.
  ctx.strokeStyle = m.night ? '#1c1f4a' : '#4a3560';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(1500, 250);
  ctx.lineTo(1520, 40);
  ctx.lineTo(1540, 250);
  ctx.moveTo(1506, 190);
  ctx.lineTo(1534, 190);
  ctx.moveTo(1512, 130);
  ctx.lineTo(1528, 130);
  ctx.stroke();
  // North bank: asphalt embankment road, sidewalk, a riprap slope down to the water.
  ctx.fillStyle = m.night ? '#15142c' : '#5a5560';
  groundQuad(ctx, -400, 110, 2400, 340);
  ctx.fill();
  ctx.strokeStyle = m.night ? rgba(CYAN, 0.25) : 'rgba(255,230,160,0.6)';
  ctx.lineWidth = 2;
  ctx.setLineDash([18, 16]);
  const la = P(-300, 222);
  const lb = P(2300, 222);
  ctx.beginPath();
  ctx.moveTo(la.x, la.y);
  ctx.lineTo(lb.x, lb.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = m.night ? '#2b2650' : '#9c948a';
  groundQuad(ctx, -400, 280, 2400, 340);
  ctx.fill();
  ctx.fillStyle = m.night ? '#1c1a38' : '#6e6a64';
  groundQuad(ctx, -400, 340, 2400, RIVER.y0);
  ctx.fill();
  for (let i = 0; i < 400; i += 1) {
    const p = P(hash(i * 1.3) * 2200 - 200, 345 + hash(i * 2.9) * 120);
    ctx.fillStyle = hash(i) > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 4 + hash(i * 5) * 5, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Data moss: glowing patches where the city turned to data.
  for (let i = 0; i < 40; i += 1) {
    const p = P(hash(i * 3.7) * 2000, 290 + hash(i * 8.1) * 160);
    ctx.fillStyle = rgba(hash(i) > 0.7 ? MAGENTA : CYAN, m.night ? 0.35 : 0.18);
    for (let k = 0; k < 6; k += 1) ctx.fillRect(p.x + hash(i + k) * 18 - 9, p.y + hash(i * k + 2) * 8 - 4, 3, 3);
  }
  // Riverbed (the water is drawn live on top).
  ctx.fillStyle = m.night ? '#0a0f26' : '#3a3d48';
  groundQuad(ctx, -400, RIVER.y0, 2400, RIVER.y1 + 6);
  ctx.fill();
  // Riverwalk: concrete slabs with a yellow safety edge.
  const cc = concrete(m);
  ctx.fillStyle = cc.top;
  groundQuad(ctx, -400, WALK.y0, 2400, WALK.y1);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = 1;
  for (let x = -380; x < 2400; x += 60) {
    const a = P(x, WALK.y0);
    const b = P(x, WALK.y1);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.fillStyle = m.night ? '#8a7a20' : '#e8c34a';
  groundQuad(ctx, -400, WALK.y0, 2400, WALK.y0 + 6);
  ctx.fill();
  // Grass embankment behind the wall, then the street in front of it.
  ctx.fillStyle = m.night ? '#16283a' : '#5f7a48';
  groundQuad(ctx, -400, WALK.y1, 2400, WALL.y0);
  ctx.fill();
  ctx.fillStyle = m.night ? '#15142c' : '#55505a';
  groundQuad(ctx, -400, WALL.y1, 2400, 1300);
  ctx.fill();
  ctx.strokeStyle = m.night ? rgba(MAGENTA, 0.25) : 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 22]);
  const sa = P(-300, 1080);
  const sb = P(2300, 1080);
  ctx.beginPath();
  ctx.moveTo(sa.x, sa.y);
  ctx.lineTo(sb.x, sb.y);
  ctx.stroke();
  ctx.setLineDash([]);
  // Puddles with sky reflections.
  for (let i = 0; i < 10; i += 1) {
    const p = P(hash(i * 4.1) * 1900, 1010 + hash(i * 6.3) * 120);
    ctx.fillStyle = m.night ? rgba(CYAN, 0.12) : 'rgba(255,190,170,0.25)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 20 + hash(i) * 26, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Wall shadow on the street.
  ctx.fillStyle = m.shadow;
  groundQuad(ctx, -400, WALL.y1, 2400, WALL.y1 + 26);
  ctx.fill();
  return c;
}

// ---------------------------------------------------------------------------
// Structures
// ---------------------------------------------------------------------------

function drawNorthBlocks(ctx: CanvasRenderingContext2D, m: Mood) {
  const blocks = [
    [20, 40, 230, 150, 3.6, '#3e4a6b'],
    [250, 60, 430, 150, 2.6, '#5a3a4a'],
    [700, 50, 900, 150, 3.2, '#3b3f74'],
    [920, 70, 1080, 150, 2.2, '#4a5a5a'],
    [1250, 40, 1460, 150, 4.2, '#2f4f6e'],
    [1480, 60, 1640, 150, 2.8, '#5a4a3a'],
    [1720, 50, 1900, 150, 3.4, '#3a4a5e'],
  ] as const;
  blocks.forEach(([x0, y0, x1, y1, z, col], i) => {
    const face = prism(ctx, x0, y0, x1, y1, 0, z, { top: shade(col, m.night ? 0.7 : 1.1), front: shade(col, m.night ? 0.6 : 0.95), side: shade(col, m.night ? 0.45 : 0.72) });
    // Dark, broken windows; a few still lit.
    for (let wy = face.y + 10; wy < face.y + face.h - 14; wy += 18)
      for (let wx = face.x + 8; wx < face.x + face.w - 12; wx += 16) {
        const v = hash(wx * 0.7 + wy * 1.3 + i);
        ctx.fillStyle = v > 0.92 ? (m.night ? '#ffcf6e' : '#ffe9b8') : v > 0.85 ? rgba(CYAN, m.night ? 0.8 : 0.4) : 'rgba(5,5,20,0.65)';
        ctx.fillRect(wx, wy, 8, 10);
        if (v < 0.2) {
          ctx.fillStyle = m.night ? '#3a2a20' : '#8a6a4a';
          ctx.fillRect(wx - 1, wy + 3, 10, 3);
        }
      }
    // Data vines running down the face.
    ctx.strokeStyle = rgba(i % 3 ? CYAN : MAGENTA, m.night ? 0.55 : 0.3);
    ctx.lineWidth = 2;
    for (let k = 0; k < 3; k += 1) {
      const vx = face.x + 12 + hash(i * 3 + k) * (face.w - 24);
      ctx.beginPath();
      ctx.moveTo(vx, face.y);
      for (let yy = face.y; yy < face.y + face.h * (0.4 + hash(i + k) * 0.5); yy += 8) ctx.lineTo(vx + Math.round(Math.sin(yy / 9 + k) * 2) * 3, yy);
      ctx.stroke();
    }
  });
  // Billboard frames on two roofs (the faces are drawn live).
  for (const [x, z] of [
    [330, 2.6],
    [1350, 4.2],
  ] as const) {
    const a = P(x - 60, 120, z);
    ctx.strokeStyle = m.night ? '#4a4a7a' : '#2a2430';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(a.x + 20, a.y);
    ctx.lineTo(a.x + 20, a.y - 20);
    ctx.moveTo(a.x + 100, a.y);
    ctx.lineTo(a.x + 100, a.y - 20);
    ctx.stroke();
  }
}

function drawFloodwall(ctx: CanvasRenderingContext2D, m: Mood) {
  const cc = concrete(m);
  const face = prism(ctx, WALL.x0, WALL.y0, WALL.x1, WALL.y1, 0, WALL_Z, cc);
  // Panels, stains and flood marks.
  ctx.save();
  ctx.beginPath();
  ctx.rect(face.x, face.y, face.w, face.h);
  ctx.clip();
  for (let x = face.x; x < face.x + face.w; x += 70) {
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, face.y);
    ctx.lineTo(x, face.y + face.h);
    ctx.stroke();
    // Rust streaks.
    for (let k = 0; k < 2; k += 1) {
      const sx = x + 10 + hash(x + k) * 50;
      const g = ctx.createLinearGradient(0, face.y, 0, face.y + face.h);
      g.addColorStop(0, m.night ? 'rgba(126,243,255,0.12)' : 'rgba(120,70,40,0.35)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(sx, face.y + 4, 3 + hash(x * k) * 4, face.h * (0.4 + hash(x - k) * 0.5));
    }
  }
  // High-water marks.
  for (const [k, col] of [
    [0.28, '#ffcb3c'],
    [0.5, '#ff6a3c'],
  ] as const) {
    ctx.fillStyle = rgba(col, 0.55);
    ctx.fillRect(face.x, face.y + face.h * k, face.w, 2);
    for (let x = face.x + 30; x < face.x + face.w; x += 240) {
      ctx.fillRect(x, face.y + face.h * k - 8, 2, 16);
      ctx.fillRect(x, face.y + face.h * k - 8, 10, 2);
    }
  }
  // Stencils and original tags.
  ctx.font = '900 22px ui-sans-serif, system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const [x, text, col] of [
    [400, '616', CYAN],
    [900, 'LOK', MAGENTA],
    [1300, 'TIDE', '#ffcb3c'],
  ] as const) {
    const p = P(x, WALL.y1, 0.75);
    ctx.fillStyle = rgba(col, m.night ? 0.8 : 0.6);
    ctx.fillText(text, p.x, p.y);
    if (m.night) {
      ctx.shadowColor = col;
      ctx.shadowBlur = 12;
      ctx.fillText(text, p.x, p.y);
      ctx.shadowBlur = 0;
    }
  }
  // Drain outlets.
  for (let x = 150; x < 1900; x += 330) {
    const p = P(x, WALL.y1, 0.25);
    ctx.fillStyle = '#0a0a14';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 9, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = cc.top;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
  // River-side railing along the back of the walkway.
  ctx.strokeStyle = m.night ? '#7e78c8' : '#4a4a52';
  ctx.lineWidth = 2;
  const a = P(WALL.x0, WALL.y0 + 6, WALL_Z + 0.42);
  const b = P(WALL.x1, WALL.y0 + 6, WALL_Z + 0.42);
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  for (let x = WALL.x0; x < WALL.x1; x += 40) {
    const p = P(x, WALL.y0 + 6, WALL_Z);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x, p.y - 22);
    ctx.stroke();
  }
  // Top coping.
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  const c0 = P(WALL.x0, WALL.y1, WALL_Z);
  const c1 = P(WALL.x1, WALL.y1, WALL_Z);
  ctx.fillRect(c0.x, c0.y - 2, c1.x - c0.x, 3);
}

function drawBridge(ctx: CanvasRenderingContext2D, m: Mood) {
  const blue = m.night ? '#2a4fa0' : '#2f7fd0';
  const cc = concrete(m);
  // Piers in the river and the south abutment.
  for (const y of [520, 660]) prism(ctx, DECK.x0 + 20, y - 14, DECK.x1 - 20, y + 14, -0.8, 0.9, cc);
  prism(ctx, DECK.x0 - 10, 800, DECK.x1 + 10, DECK.y1, 0, WALL_Z - 0.05, cc);
  // Approach ramp from the north bank.
  for (let i = 0; i < 6; i += 1) {
    const k = i / 6;
    prism(ctx, DECK.x0, 330 + k * 70, DECK.x1, 330 + (k + 1) * 70 + 2, 0, 0.15 + k * 0.85, cc);
  }
  // Deck.
  prism(ctx, DECK.x0, DECK.y0, DECK.x1, 800, 0.85, 1, { top: m.night ? '#3a3a6a' : '#7a7a86', front: shade(blue, 0.7), side: shade(blue, 0.5) });
  ctx.strokeStyle = m.night ? rgba(CYAN, 0.3) : 'rgba(255,255,255,0.4)';
  ctx.setLineDash([10, 10]);
  ctx.lineWidth = 2;
  const d0 = P(1690, DECK.y0, 1);
  const d1 = P(1690, 800, 1);
  ctx.beginPath();
  ctx.moveTo(d0.x, d0.y);
  ctx.lineTo(d1.x, d1.y);
  ctx.stroke();
  ctx.setLineDash([]);
  // Truss girders on both sides.
  for (const x of [DECK.x0 - 2, DECK.x1 + 2]) {
    const pts = (y: number, z: number) => P(x, y, z);
    ctx.strokeStyle = blue;
    ctx.lineWidth = 5;
    ctx.beginPath();
    const top = (y: number) => 1 + 2.2 * Math.sin(((y - DECK.y0) / (800 - DECK.y0)) * Math.PI);
    for (let y = DECK.y0; y <= 800; y += 10) {
      const p = pts(y, top(y));
      if (y === DECK.y0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.lineWidth = 3;
    for (let y = DECK.y0; y < 800; y += 50) {
      const a = pts(y, 1);
      const b = pts(y + 50, top(y + 50));
      const c = pts(y + 50, 1);
      const d = pts(y, top(y));
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    // Rivet glints.
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    for (let y = DECK.y0; y <= 800; y += 50) {
      const p = pts(y, top(y));
      ctx.fillRect(p.x - 1, p.y - 1, 2, 2);
    }
  }
}

function drawPumpStation(ctx: CanvasRenderingContext2D, m: Mood) {
  const cc = concrete(m);
  // Lock gates in the river.
  for (const y of [520, 660]) {
    const r = prism(ctx, PUMP.x0, y - 12, PUMP.x1, y + 12, -0.8, 0.95, { top: '#5a4a3a', front: m.night ? '#3a2e4a' : '#6e5a44', side: '#4a3c2e' });
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 2;
    for (let x = r.x + 10; x < r.x + r.w; x += 16) {
      ctx.beginPath();
      ctx.moveTo(x, r.y);
      ctx.lineTo(x, r.y + r.h);
      ctx.stroke();
    }
  }
  // The walkway deck over the lock.
  prism(ctx, PUMP.x0, PUMP.y0, PUMP.x1, PUMP.y1, 0.85, 1, cc);
  ctx.strokeStyle = 'rgba(0,0,0,0.2)';
  ctx.lineWidth = 1;
  for (let y = PUMP.y0; y < PUMP.y1; y += 30) {
    const a = P(PUMP.x0, y, 1);
    const b = P(PUMP.x1, y, 1);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  // Handrails.
  ctx.strokeStyle = m.night ? '#ffcb3c' : '#d9a21f';
  ctx.lineWidth = 2;
  for (const x of [PUMP.x1 - 4]) {
    const a = P(x, PUMP.y0, 1.45);
    const b = P(x, PUMP.y1, 1.45);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
}

function drawPumpHouse(ctx: CanvasRenderingContext2D, m: Mood) {
  const brick = m.night ? '#4a2a3a' : '#8a4a3a';
  const face = prism(ctx, -110, 400, 40, 620, 0, 3, { top: shade(brick, 0.9), front: brick, side: shade(brick, 0.72) });
  ctx.strokeStyle = 'rgba(0,0,0,0.2)';
  ctx.lineWidth = 1;
  for (let y = face.y + 5; y < face.y + face.h; y += 7) {
    ctx.beginPath();
    ctx.moveTo(face.x, y);
    ctx.lineTo(face.x + face.w, y);
    ctx.stroke();
  }
  // Big pipes into the river.
  for (const [y, col] of [
    [470, '#5a6a7a'],
    [560, '#6a5a4a'],
  ] as const) {
    const a = P(40, y, 1.6);
    const b = P(60, y, 0.2);
    const c = P(60, y + 20, -0.4);
    ctx.strokeStyle = m.night ? shade(col, 0.6) : col;
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.stroke();
    ctx.lineCap = 'butt';
  }
  // Sign.
  const s = P(-60, 620, 2.6);
  ctx.fillStyle = '#0a0a14';
  ctx.fillRect(s.x - 4, s.y - 4, 88, 22);
  ctx.font = '900 15px ui-sans-serif, system-ui';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = m.night ? CYAN : '#ffcb3c';
  ctx.fillText('PUMP', s.x + 6, s.y + 7);
  // Gauge housing (the dial is live).
  const g = P(-35, 620, 1.6);
  ctx.fillStyle = '#e8e2d4';
  ctx.beginPath();
  ctx.arc(g.x, g.y, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3b2a20';
  ctx.lineWidth = 4;
  ctx.stroke();
}

// ---------------------------------------------------------------------------
// Live pieces
// ---------------------------------------------------------------------------

interface Floe {
  x: number;
  y: number;
  r: number;
  rot: number;
  spin: number;
  seed: number;
  crackedAt: number;
}

function drawFloe(ctx: CanvasRenderingContext2D, f: Floe, night: boolean, t: number, melt: number) {
  const p = P(f.x, f.y, -0.1);
  const r = f.r * (1 - melt * 0.35);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(1, 0.55);
  ctx.rotate(f.rot);
  ctx.fillStyle = night ? 'rgba(0,20,60,0.5)' : 'rgba(20,40,70,0.3)';
  ctx.beginPath();
  for (let k = 0; k < 7; k += 1) {
    const a = (k / 7) * Math.PI * 2;
    const rr = r * (0.75 + hash(f.seed + k) * 0.35);
    ctx.lineTo(Math.cos(a) * rr + 3, Math.sin(a) * rr + 6);
  }
  ctx.closePath();
  ctx.fill();
  const g = ctx.createLinearGradient(-r, -r, r, r);
  g.addColorStop(0, night ? '#bff3ff' : '#ffffff');
  g.addColorStop(1, night ? '#3f7fc0' : '#a8d8f0');
  ctx.fillStyle = g;
  ctx.beginPath();
  for (let k = 0; k < 7; k += 1) {
    const a = (k / 7) * Math.PI * 2;
    const rr = r * (0.75 + hash(f.seed + k) * 0.35);
    // Pixel-stepped edge: this ice is data.
    ctx.lineTo(Math.round((Math.cos(a) * rr) / 4) * 4, Math.round((Math.sin(a) * rr) / 4) * 4);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = night ? rgba(CYAN, 0.8) : 'rgba(80,140,190,0.7)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Cracks (more after a tap).
  const cracks = 1 + (t - f.crackedAt < 4000 ? 3 : 0);
  for (let k = 0; k < cracks; k += 1) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    const a = hash(f.seed * 3 + k) * Math.PI * 2;
    ctx.lineTo(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5);
    ctx.lineTo(Math.cos(a + 0.4) * r * 0.85, Math.sin(a + 0.4) * r * 0.85);
    ctx.stroke();
  }
  if (night) {
    ctx.fillStyle = rgba(CYAN, 0.5 + 0.3 * Math.sin(t / 400 + f.seed));
    ctx.fillRect(-2, -2, 4, 4);
  }
  ctx.restore();
}

function drawBarge(ctx: CanvasRenderingContext2D, x: number, y: number, night: boolean, t: number, bob: number) {
  const z = -0.12 + Math.sin(t / 700) * 0.04 * bob;
  const hull = night ? '#3a2e4a' : '#7a4a2a';
  const deck = night ? '#5a4a6e' : '#b08a5a';
  // Hull (x ±70, y ±110 board units), low prism with a darker waterline.
  prism(ctx, x - 70, y - 120, x + 70, y + 120, z - 0.3, z + 0.35, { top: deck, front: hull, side: shade(hull, 0.7) });
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 1;
  for (let yy = y - 110; yy < y + 120; yy += 24) {
    const a = P(x - 70, yy, z + 0.35);
    const b = P(x + 70, yy, z + 0.35);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  // Safety stripes and a cabin.
  ctx.fillStyle = night ? '#ffcb3c' : '#e8c34a';
  groundQuad(ctx, x - 70, y - 120, x + 70, y - 108, z + 0.36);
  ctx.fill();
  groundQuad(ctx, x - 70, y + 108, x + 70, y + 120, z + 0.36);
  ctx.fill();
  const cab = prism(ctx, x + 30, y - 40, x + 66, y + 10, z + 0.35, z + 1.3, { top: '#d8d0c4', front: night ? '#4a4a7a' : '#e8e2d4', side: night ? '#3a3a5e' : '#b9b2a8' });
  ctx.fillStyle = night ? CYAN : '#5fa3c9';
  ctx.fillRect(cab.x + 4, cab.y + 6, cab.w - 8, 8);
  // Running lights.
  const l = P(x + 66, y - 40, z + 1.35);
  ctx.fillStyle = Math.floor(t / 500) % 2 ? '#ff3f5a' : '#7cff6b';
  ctx.beginPath();
  ctx.arc(l.x, l.y, 3, 0, Math.PI * 2);
  ctx.fill();
}

function drawBooth(ctx: CanvasRenderingContext2D, x: number, y: number, z: number, night: boolean, t: number, flash: number, pulse: number) {
  const base = P(x, y, z);
  const glow = night ? 0.7 : 0.4;
  // Frame.
  const r = prism(ctx, x - 18, y - 18, x + 18, y + 18, z, z + 1.6, { top: '#2a2a40', front: '#3a3a5a', side: '#24243a' });
  // Glass with a scrolling data column.
  ctx.save();
  ctx.beginPath();
  ctx.rect(r.x + 4, r.y + 8, r.w - 8, r.h - 12);
  ctx.clip();
  ctx.fillStyle = rgba(CYAN, 0.25 + 0.2 * pulse + flash * 0.6);
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.fillStyle = rgba('#ffffff', 0.6);
  for (let k = 0; k < 8; k += 1) {
    const yy = r.y + ((t / 12 + k * 13) % r.h);
    ctx.fillRect(r.x + 6 + ((k * 7) % (r.w - 14)), yy, 2, 6);
  }
  ctx.restore();
  // Halo.
  const g = ctx.createRadialGradient(base.x, base.y - 40, 4, base.x, base.y - 40, 70);
  g.addColorStop(0, rgba(CYAN, glow * (0.4 + flash)));
  g.addColorStop(1, rgba(CYAN, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(base.x, base.y - 40, 70, 0, Math.PI * 2);
  ctx.fill();
  // Roof light.
  ctx.fillStyle = MAGENTA;
  const top = P(x, y, z + 1.6);
  ctx.fillRect(top.x - 6, top.y - 5, 12, 4);
}

function drawLamp(ctx: CanvasRenderingContext2D, x: number, y: number, z: number, on: boolean, night: boolean) {
  const b = P(x, y, z);
  const t = P(x, y, z + 2);
  ctx.strokeStyle = night ? '#4a4a7a' : '#2a2430';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(b.x, b.y);
  ctx.lineTo(t.x, t.y);
  ctx.lineTo(t.x + 12, t.y + 2);
  ctx.stroke();
  ctx.fillStyle = on ? (night ? '#bff3ff' : '#fff2b0') : '#3a3a4a';
  ctx.fillRect(t.x + 6, t.y + 1, 12, 4);
  if (on && night) {
    const g = ctx.createRadialGradient(t.x + 12, t.y + 4, 2, t.x + 12, t.y + 4, 26);
    g.addColorStop(0, 'rgba(191,243,255,0.6)');
    g.addColorStop(1, 'rgba(191,243,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(t.x + 12, t.y + 4, 26, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCar(ctx: CanvasRenderingContext2D, x: number, y: number, col: string, night: boolean, alarm: number, t: number) {
  const body = prism(ctx, x - 50, y - 22, x + 50, y + 22, 0.12, 0.6, { top: shade(col, 1.05), front: col, side: shade(col, 0.7) });
  prism(ctx, x - 26, y - 18, x + 24, y + 18, 0.6, 0.95, { top: shade(col, 0.9), front: night ? '#1b1d38' : '#8db6d6', side: shade(col, 0.6) });
  // Wheels.
  for (const dx of [-30, 30]) {
    const p = P(x + dx, y + 22, 0.12);
    ctx.fillStyle = '#0a0a10';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 8, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Data rot on the paint.
  ctx.fillStyle = rgba(CYAN, night ? 0.4 : 0.25);
  for (let k = 0; k < 6; k += 1) ctx.fillRect(body.x + hash(x + k) * body.w, body.y + hash(y + k) * body.h, 3, 3);
  if (alarm > 0 && Math.floor(t / 120) % 2) {
    ctx.fillStyle = '#ffcb3c';
    ctx.fillRect(body.x - 2, body.y + 4, 6, 4);
    ctx.fillRect(body.x + body.w - 4, body.y + 4, 6, 4);
  }
}

// ---------------------------------------------------------------------------
// The scene
// ---------------------------------------------------------------------------

const LAMPS: [number, number, number][] = [
  [180, 300, 0],
  [640, 300, 0],
  [1100, 300, 0],
  [1520, 300, 0],
  [380, 790, 0],
  [1060, 790, 0],
  [1400, 790, 0],
  [320, 1030, 0],
  [770, 1030, 0],
  [1230, 1030, 0],
  [1700, 1030, 0],
];
const CARS: [number, number, string][] = [
  [470, 1060, '#7a3a4a'],
  [1050, 1070, '#3a5a7a'],
  [1560, 1060, '#5a6a3a'],
  [780, 255, '#6a4a7a'],
];
const BOOTHS: { warp: string; x: number; y: number; z: number }[] = [
  { warp: 'T7', x: 1215, y: 168, z: 0 },
  { warp: 'B1', x: 1478, y: 938, z: WALL_Z },
];
const GAUGE = { x: -35, y: 620, z: 1.6 };

export function createFloodwallScene(): BoardScene {
  const floes: Floe[] = Array.from({ length: 14 }, (_, i) => ({
    x: hash(i * 3.3) * 2200 - 100,
    y: RIVER.y0 + 30 + hash(i * 5.1) * (RIVER.y1 - RIVER.y0 - 60),
    r: 26 + hash(i * 7.7) * 34,
    rot: hash(i) * 6,
    spin: (hash(i * 2) - 0.5) * 0.0004,
    seed: i * 17 + 3,
    crackedAt: -1e9,
  }));
  const lampsOff = new Set<number>();
  const carAlarm = new Map<number, number>();
  const boothFlash = new Map<string, number>();
  const billboard = [0, 1];
  const drones = [0, 1, 2].map((i) => ({ phase: hash(i * 9) * 1000, dodgeAt: -1e9, lane: 120 + i * 70 }));
  let gaugeAt = -1e9;
  let tideFrom = 0;
  let tideTo = 0;
  let tideAt = -1e9;
  let lastCycle = 0;
  const ease = (k: number) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
  const tide = (t: number) => tideFrom + (tideTo - tideFrom) * ease(Math.min(1, (t - tideAt) / TIDE_MS));
  const bargeK = (t: number) => tideFrom + (tideTo - tideFrom) * ease(Math.min(1, (t - tideAt) / BARGE_MS));
  const sync = (L: SceneLive) => {
    if (L.cycle === lastCycle) return;
    lastCycle = L.cycle;
    tideFrom = tide(L.t);
    tideTo = L.cycle === 1 ? 1 : 0;
    tideAt = L.t;
  };
  const bargePos = (t: number) => {
    const k = bargeK(t);
    // Moored downstream at low tide (k 0), out on the crossing at high tide (k 1).
    return { x: 1210 + (910 - 1210) * k, y: 540 + (585 - 540) * k };
  };
  const droneAt = (d: (typeof drones)[number], t: number) => {
    const x = ((t / 9 + d.phase * 2) % 2600) - 300;
    const dodge = Math.max(0, 1 - (t - d.dodgeAt) / 700);
    return { x, y: d.lane + Math.sin(t / 600 + d.phase) * 14 - Math.sin(dodge * Math.PI) * 60 };
  };

  const scene: BoardScene = {
    id: 'floodwall',
    clear: ['#4a3560', '#03031a'],
    bakeGround: (m, scale) => bakeGround(m, scale),
    structures: [
      { key: 'fw-north', sort: 150, bake: (m, s) => bakeBox(prismBox(0, 40, 1920, 150, 4.6, 30, 30), s, (c) => drawNorthBlocks(c, m)) },
      { key: 'fw-pumphouse', sort: 620, xray: true, bake: (m, s) => bakeBox(prismBox(-130, 390, 80, 640, 3.4, 30, 30), s, (c) => drawPumpHouse(c, m)) },
      { key: 'fw-pump', sort: PUMP.y0 + 1, bake: (m, s) => bakeBox(prismBox(PUMP.x0 - 10, PUMP.y0, PUMP.x1 + 10, PUMP.y1, 1.8, 30, 20), s, (c) => drawPumpStation(c, m)) },
      { key: 'fw-bridge', sort: DECK.y0 + 1, bake: (m, s) => bakeBox(prismBox(DECK.x0 - 20, 320, DECK.x1 + 20, DECK.y1, 3.6, 30, 30), s, (c) => drawBridge(c, m)) },
      { key: 'fw-wall', sort: WALL.y1, bake: (m, s) => bakeBox(prismBox(WALL.x0, WALL.y0, WALL.x1, WALL.y1, WALL_Z + 0.6, 10, 10), s, (c) => drawFloodwall(c, m)) },
    ],
    liveGround: (ctx, L) => {
      sync(L);
      const night = L.night > 0.5;
      const lvl = tide(L.t);
      const cols: [string, string] = night ? ['#123a6e', '#061230'] : ['#5f8fb8', '#2d4f76'];
      // The river, a little wider at high tide; the Riverwalk floods.
      const north = RIVER.y0 + 22 - lvl * 32;
      water(ctx, -400, north, 2400, RIVER.y1, cols, L.t * L.motion, L.night, 0.95, -0.1);
      if (lvl < 0.98) {
        // Low-tide mud flats along the north bank.
        ctx.fillStyle = night ? 'rgba(40,40,70,0.6)' : 'rgba(90,80,70,0.55)';
        groundQuad(ctx, -400, RIVER.y0, 2400, north, -0.1);
        ctx.fill();
      }
      water(ctx, -400, RIVER.y1 - 2, 2400, WALK.y1 + 4, cols, L.t * L.motion, L.night, 0.85 * lvl, -0.05 + lvl * 0.1);
      if (lvl > 0.3) {
        // Flood chevrons at the Riverwalk stairs.
        const p = P(1300, WALK.y0 + 30, 0.1);
        ctx.globalAlpha = (lvl - 0.3) / 0.7;
        ctx.fillStyle = '#ffcb3c';
        for (let k = 0; k < 4; k += 1) {
          ctx.beginPath();
          ctx.moveTo(p.x - 30 + k * 16, p.y - 8);
          ctx.lineTo(p.x - 22 + k * 16, p.y - 8);
          ctx.lineTo(p.x - 14 + k * 16, p.y);
          ctx.lineTo(p.x - 22 + k * 16, p.y + 8);
          ctx.lineTo(p.x - 30 + k * 16, p.y + 8);
          ctx.lineTo(p.x - 22 + k * 16, p.y);
          ctx.closePath();
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      // Ice floes drift east; fewer and smaller as the tide (the thaw) comes in.
      for (const f of floes) {
        const x = ((f.x + L.t * 0.018 * (L.motion || 0)) % 2400) - 200;
        const fy = Math.max(north + f.r * 0.4, f.y);
        drawFloe(ctx, { ...f, x, y: fy, rot: f.rot + L.t * f.spin * (L.motion || 0) }, night, L.t, lvl);
      }
      // Lamp pools at night.
      if (L.night > 0.05)
        LAMPS.forEach(([x, y, z], i) => {
          if (lampsOff.has(i)) return;
          const p = P(x + 12, y + 20, z);
          const g = ctx.createRadialGradient(p.x, p.y, 3, p.x, p.y, 90);
          g.addColorStop(0, `rgba(191,243,255,${0.28 * L.night})`);
          g.addColorStop(1, 'rgba(191,243,255,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, 90, 44, 0, 0, Math.PI * 2);
          ctx.fill();
        });
    },
    liveEnts: (L) => {
      const night = L.night > 0.5;
      const ents: SceneEnt[] = [];
      const bp = bargePos(L.t);
      ents.push({ sort: bp.y - 120, draw: (ctx) => drawBarge(ctx, bp.x, bp.y, night, L.t, L.motion) });
      // Mooring posts and the north and south pontoons.
      for (const [x, y] of [
        [905, 455],
        [925, 715],
      ]) {
        const p = P(x, y, 0);
        ents.push({
          sort: y,
          draw: (ctx) => {
            ctx.fillStyle = night ? '#3a3a5a' : '#6a5a4a';
            ctx.fillRect(p.x - 34, p.y - 4, 68, 8);
            ctx.fillStyle = night ? '#ffcb3c' : '#e8c34a';
            ctx.fillRect(p.x - 34, p.y - 6, 68, 2);
          },
        });
      }
      BOOTHS.forEach((b) => {
        const at = boothFlash.get(b.warp);
        const flash = at === undefined ? 0 : Math.max(0, 1 - (L.t - at) / 800);
        ents.push({ sort: b.y + b.z * 100, draw: (ctx) => drawBooth(ctx, b.x, b.y, b.z, night, L.t, flash, L.pulse) });
      });
      LAMPS.forEach(([x, y, z], i) => ents.push({ sort: y + z * 100, draw: (ctx) => drawLamp(ctx, x, y, z, !lampsOff.has(i), night) }));
      CARS.forEach(([x, y, col], i) => {
        const at = carAlarm.get(i);
        ents.push({ sort: y + 22, draw: (ctx) => drawCar(ctx, x, y, col, night, at === undefined ? 0 : Math.max(0, 1 - (L.t - at) / 2400), L.t) });
      });
      // Bollards along the Riverwalk edge.
      for (let x = -40; x < 1900; x += 120) {
        const p = P(x, WALK.y0 + 8, 0);
        ents.push({
          sort: WALK.y0 + 8,
          draw: (ctx) => {
            ctx.fillStyle = night ? '#2a2950' : '#4a4a52';
            ctx.fillRect(p.x - 4, p.y - 18, 8, 18);
            ctx.fillStyle = '#ffcb3c';
            ctx.fillRect(p.x - 4, p.y - 18, 8, 4);
          },
        });
      }
      // Tide gauge dial on the pump house.
      ents.push({
        sort: 621,
        draw: (ctx) => {
          const g = P(GAUGE.x, GAUGE.y, GAUGE.z);
          const jump = Math.max(0, 1 - (L.t - gaugeAt) / 600);
          ctx.strokeStyle = '#3f8fd0';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.arc(g.x, g.y, 18, Math.PI * 0.8, Math.PI * 1.25);
          ctx.stroke();
          ctx.strokeStyle = '#e3264a';
          ctx.beginPath();
          ctx.arc(g.x, g.y, 18, Math.PI * 1.75, Math.PI * 2.2);
          ctx.stroke();
          const a = Math.PI * (1.0 + tide(L.t) * 1.0) + Math.sin(L.t / 40) * 0.25 * jump;
          ctx.strokeStyle = '#1a1020';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(g.x, g.y);
          ctx.lineTo(g.x + Math.cos(a) * 20, g.y + Math.sin(a) * 20);
          ctx.stroke();
          ctx.fillStyle = '#1a1020';
          ctx.beginPath();
          ctx.arc(g.x, g.y, 3, 0, Math.PI * 2);
          ctx.fill();
        },
      });
      // Billboards on the north roofs.
      ([
        [330, 2.6, '616'],
        [1350, 4.2, 'LOK'],
      ] as const).forEach(([x, z, text], i) => {
        const a = P(x - 60, 120, z);
        ents.push({
          sort: 151,
          draw: (ctx) => {
            const col = SIGN_COLS[billboard[i] % SIGN_COLS.length];
            const glitch = Math.floor(L.t / 90) % 37 === i * 5 ? 4 : 0;
            ctx.fillStyle = '#0a0a14';
            ctx.fillRect(a.x + 10, a.y - 62, 100, 44);
            ctx.strokeStyle = col;
            ctx.lineWidth = 2;
            ctx.strokeRect(a.x + 10, a.y - 62, 100, 44);
            ctx.font = '900 26px ui-sans-serif, system-ui';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = col;
            if (night) {
              ctx.shadowColor = col;
              ctx.shadowBlur = 14;
            }
            ctx.fillText(text, a.x + 60 + glitch, a.y - 40);
            ctx.shadowBlur = 0;
            if (glitch) {
              ctx.fillStyle = rgba(MAGENTA, 0.6);
              ctx.fillRect(a.x + 12, a.y - 46, 96, 3);
            }
          },
        });
      });
      return ents;
    },
    liveAir: (ctx, L) => {
      const night = L.night > 0.5;
      // Mast beacon.
      if (Math.floor(L.t / 700) % 2) {
        ctx.fillStyle = '#ff3f5a';
        ctx.beginPath();
        ctx.arc(1520, 42, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      // Patrol drones crossing overhead, searchlight cones at night.
      for (const d of drones) {
        const p = droneAt(d, L.t * (L.motion || 0.15));
        if (night) {
          const g = ctx.createLinearGradient(p.x, p.y, p.x, p.y + 260);
          g.addColorStop(0, 'rgba(191,243,255,0.18)');
          g.addColorStop(1, 'rgba(191,243,255,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.moveTo(p.x - 4, p.y);
          ctx.lineTo(p.x + 4, p.y);
          ctx.lineTo(p.x + 60, p.y + 260);
          ctx.lineTo(p.x - 60, p.y + 260);
          ctx.closePath();
          ctx.fill();
        }
        ctx.fillStyle = '#1a1a2a';
        ctx.fillRect(p.x - 12, p.y - 3, 24, 6);
        ctx.fillStyle = '#2a2a40';
        for (const dx of [-14, 14]) {
          ctx.fillRect(p.x + dx - 7, p.y - 6, 14, 2);
        }
        ctx.fillStyle = Math.floor(L.t / 300 + d.phase) % 2 ? '#ff3f5a' : CYAN;
        ctx.fillRect(p.x - 2, p.y + 3, 4, 3);
      }
      if (!L.motion) return;
      // Data snow: little squares falling and flickering.
      const n = night ? 70 : 40;
      for (let i = 0; i < n; i += 1) {
        const x = (hash(i * 3.1) * 2100 + Math.sin(L.t / 1300 + i) * 30) % 2100;
        const y = (hash(i * 5.7) * 1100 + L.t * (0.02 + hash(i) * 0.03)) % 1100;
        ctx.fillStyle = hash(i * 11) > 0.8 ? rgba(MAGENTA, 0.7) : night ? rgba(CYAN, 0.7) : 'rgba(255,255,255,0.75)';
        ctx.fillRect(x, y, 2.5, 2.5);
      }
    },
    tap: (wx, wy, L) => {
      // Drones dodge.
      for (const d of drones) {
        const p = droneAt(d, L.t * (L.motion || 0.15));
        if (Math.hypot(wx - p.x, wy - p.y) < 30) {
          d.dodgeAt = L.t;
          return { sound: 'hit', colors: [CYAN, '#ff3f5a'] };
        }
      }
      // Billboards recolor.
      for (const [i, [x, z]] of ([
        [330, 2.6],
        [1350, 4.2],
      ] as const).entries()) {
        const a = P(x - 60, 120, z);
        if (wx > a.x + 10 && wx < a.x + 110 && wy > a.y - 62 && wy < a.y - 18) {
          billboard[i] += 1;
          return { sound: 'crack', colors: [SIGN_COLS[billboard[i] % SIGN_COLS.length], '#ffffff'] };
        }
      }
      // Booths flash.
      for (const b of BOOTHS) {
        const p = P(b.x, b.y, b.z);
        if (Math.abs(wx - p.x) < 24 && wy < p.y + 6 && wy > p.y - 90) {
          boothFlash.set(b.warp, L.t);
          return { sound: 'crack', colors: [CYAN, MAGENTA] };
        }
      }
      // The gauge.
      const g = P(GAUGE.x, GAUGE.y, GAUGE.z);
      if (Math.hypot(wx - g.x, wy - g.y) < 28) {
        gaugeAt = L.t;
        return { sound: 'hit', colors: ['#3f8fd0', '#e3264a'] };
      }
      // Lamps.
      for (let i = 0; i < LAMPS.length; i += 1) {
        const [x, y, z] = LAMPS[i];
        const t = P(x, y, z + 2);
        if (Math.hypot(wx - (t.x + 12), wy - (t.y + 3)) < 16) {
          if (lampsOff.has(i)) lampsOff.delete(i);
          else lampsOff.add(i);
          return { sound: 'hit', colors: ['#bff3ff', '#ffffff'] };
        }
      }
      // Parked cars: the alarm still works.
      for (let i = 0; i < CARS.length; i += 1) {
        const [x, y] = CARS[i];
        const p = P(x, y + 22, 0.12);
        if (Math.abs(wx - p.x) < 52 && wy < p.y + 4 && wy > p.y - 50) {
          carAlarm.set(i, L.t);
          return { sound: 'hit', colors: ['#ffcb3c', '#ffffff'] };
        }
      }
      // Ice floes crack and spin; otherwise the river ripples.
      const q = unproject(wx, wy, -0.1);
      if (q.y > RIVER.y0 - 20 && q.y < RIVER.y1 + (tide(L.t) > 0.5 ? 100 : 0)) {
        for (const f of floes) {
          const x = ((f.x + L.t * 0.018 * (L.motion || 0)) % 2400) - 200;
          if (Math.hypot(q.x - x, (q.y - f.y) * 1.2) < f.r) {
            f.crackedAt = L.t;
            f.spin = (hash(L.t) - 0.5) * 0.004;
            return { sound: 'crack', colors: ['#ffffff', '#bff3ff'], burst: 14 };
          }
        }
        return { sound: 'pickup', colors: ['#bfe8ff', '#ffffff'], ripple: true };
      }
      return null;
    },
    onEvent: (e, L) => {
      if (e.kind === 'warp') boothFlash.set(e.from, L.t);
      if (e.kind === 'bank-payout' || e.kind === 'bank-deposit') gaugeAt = L.t;
    },
  };
  return scene;
}
