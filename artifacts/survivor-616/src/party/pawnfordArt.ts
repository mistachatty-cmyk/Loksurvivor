/**
 * pawnfordArt.ts -- the look of Pawnford Castle Circuit (board rules in boards/pawnford.ts).
 *
 * A Queens N Kings castle on a chessboard courtyard: a curtain wall with the rampart walk, round towers
 * with royal-purple cones, a moat around the Keep (two wings, a gate arch, the dais with the Royal
 * Treasury), a gatehouse and a drawbridge that really rises and falls with the board cycle, stepping
 * stones in the drained west moat, the Royal Gardens with a fountain, the Stables, the Market Gate stalls,
 * and giant chess statues (the two knights are the Knight Leap warps).
 *
 * Touchable: statues spin, banners recolor, torches go out and relight, chess tiles flip, the moat ripples,
 * the fountain splashes, the Treasury chest rattles. Cosmetic only, never a reward.
 */

import { GOLDEN, MIDNIGHT, P, type Mood } from './boardArt';
import {
  bakeBox,
  coneRoof,
  crenels,
  drum,
  flame,
  groundQuad,
  hash,
  mix,
  pennant,
  poly,
  prism,
  prismBox,
  shade,
  skyFill,
  stoneCourses,
  water,
  type BoardScene,
  type SceneEnt,
  type SceneLive,
} from './sceneKit';

const MOAT = { x0: 540, y0: 280, x1: 1280, y1: 880 };
const ISLE = { x0: 640, y0: 340, x1: 1180, y1: 800 };
const DAIS = { x0: 700, y0: 450, x1: 1120, y1: 790 };
const WALL = { x0: 180, x1: 1620, y0: 150, y1: 215 };
const COURT = { x0: 240, y0: 240, x1: 1560, y1: 940 };
const SQ = 66;
const WEST_STRIP = { x0: MOAT.x0, x1: ISLE.x0 };
const DRAIN_MS = 1400;
const BRIDGE_MS = 1200;

const ROYAL = '#6a3a9e';
const GOLD = '#ffcf3c';
const CRIMSON = '#b3263a';
const BANNER_COLORS = [ROYAL, CRIMSON, '#2f7b74', '#1f4f9e', '#d98a1f'];

function stone(m: Mood) {
  return m.night ? { top: '#5d5a8a', front: '#45426e', side: '#34315a' } : { top: '#d6cbb4', front: '#b3a58b', side: '#8f826b' };
}

/** Screen point back to the ground plane (z = 0). */
function unproject(sx: number, sy: number) {
  const y = (sy - 250) / 0.6;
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
  skyFill(ctx, W, H, m, m.night ? '#06051c' : '#7aa7d8', m.night ? '#2a2160' : '#f7d29a', 420);
  // Far hills with a rival castle on each.
  for (const [k, col, amp, base] of [
    [0, m.night ? '#1d1a44' : '#8fae9a', 46, 250],
    [1, m.night ? '#15133a' : '#6f9180', 34, 280],
  ] as const) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 20) ctx.lineTo(x, base - amp * (0.5 + 0.5 * Math.sin(x / 210 + k * 2.3)) - 18 * Math.sin(x / 77 + k));
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();
  }
  for (const [x, y] of [
    [260, 205],
    [1810, 222],
  ]) {
    ctx.fillStyle = m.night ? '#100e2c' : '#5c7268';
    ctx.fillRect(x - 24, y - 18, 48, 18);
    for (const dx of [-22, -2, 18]) {
      ctx.fillRect(x + dx, y - 34, 6, 18);
      ctx.beginPath();
      ctx.moveTo(x + dx - 2, y - 34);
      ctx.lineTo(x + dx + 3, y - 48);
      ctx.lineTo(x + dx + 8, y - 34);
      ctx.fill();
    }
    if (m.night) {
      ctx.fillStyle = '#ffcf6e';
      ctx.fillRect(x - 6, y - 12, 2, 3);
      ctx.fillRect(x + 8, y - 10, 2, 3);
    }
  }
  // Lawn.
  ctx.fillStyle = m.night ? '#1d3346' : '#7fa650';
  groundQuad(ctx, -400, 110, 2400, 1700);
  ctx.fill();
  for (let i = 0; i < 900; i += 1) {
    const p = P(hash(i) * 2200 - 200, 120 + hash(i + 3) * 1100);
    ctx.fillStyle = hash(i + 9) > 0.5 ? (m.night ? 'rgba(120,200,255,0.06)' : 'rgba(255,255,200,0.12)') : 'rgba(0,0,0,0.08)';
    ctx.fillRect(p.x, p.y, 3, 2);
  }
  // Stables dirt track and the garden gravel.
  ctx.fillStyle = m.night ? '#3a3350' : '#b08a5a';
  groundQuad(ctx, 70, 300, 205, 980);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.15)';
  ctx.lineWidth = 2;
  for (const dx of [105, 170]) {
    const a = P(dx, 310);
    const b = P(dx, 970);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.fillStyle = m.night ? '#4a4670' : '#d8cdb3';
  groundQuad(ctx, 1625, 250, 1745, 980);
  ctx.fill();
  for (let i = 0; i < 260; i += 1) {
    const p = P(1630 + hash(i * 3.1) * 110, 260 + hash(i * 7.7) * 710);
    ctx.fillStyle = 'rgba(0,0,0,0.1)';
    ctx.fillRect(p.x, p.y, 2, 2);
  }
  // Chessboard courtyard (with a stone curb).
  ctx.fillStyle = m.night ? '#2c2a4a' : '#9c8f78';
  groundQuad(ctx, COURT.x0 - 14, COURT.y0 - 14, COURT.x1 + 14, COURT.y1 + 14);
  ctx.fill();
  const light = m.night ? '#3e3c70' : '#efe2c6';
  const dark = m.night ? '#1d1b3c' : '#7a5236';
  for (let gy = 0; COURT.y0 + gy * SQ < COURT.y1; gy += 1)
    for (let gx = 0; COURT.x0 + gx * SQ < COURT.x1; gx += 1) {
      const x0 = COURT.x0 + gx * SQ;
      const y0 = COURT.y0 + gy * SQ;
      const x1 = Math.min(COURT.x1, x0 + SQ);
      const y1 = Math.min(COURT.y1, y0 + SQ);
      const base = (gx + gy) % 2 ? dark : light;
      ctx.fillStyle = mix(base, (gx + gy) % 2 ? '#000000' : '#ffffff', hash(gx * 17 + gy * 31) * 0.08);
      groundQuad(ctx, x0, y0, x1, y1);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.12)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  // Polished sheen across the squares.
  const sheen = ctx.createLinearGradient(P(COURT.x0, COURT.y0).x, 0, P(COURT.x1, COURT.y0).x, 0);
  sheen.addColorStop(0, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.45, m.night ? 'rgba(126,243,255,0.06)' : 'rgba(255,255,255,0.13)');
  sheen.addColorStop(0.6, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  groundQuad(ctx, COURT.x0, COURT.y0, COURT.x1, COURT.y1);
  ctx.fill();
  // Market Gate cobbles.
  ctx.fillStyle = m.night ? '#2b2850' : '#9a8a7a';
  groundQuad(ctx, -300, 960, 2300, 1120);
  ctx.fill();
  ctx.strokeStyle = m.night ? 'rgba(126,243,255,0.08)' : 'rgba(59,42,32,0.18)';
  for (let y = 968, row = 0; y < 1110; y += 16, row += 1)
    for (let x = -280 + (row % 2) * 12; x < 2280; x += 24) {
      const p = P(x, y);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 10, 4.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  ctx.fillStyle = m.night ? '#5d57a3' : '#e8d8bd';
  groundQuad(ctx, -300, 952, 2300, 962);
  ctx.fill();
  // Moat basin: mud floor, the far stone face, stones in the west strip.
  const st = stone(m);
  ctx.fillStyle = m.night ? '#14152b' : '#4d4234';
  groundQuad(ctx, MOAT.x0, MOAT.y0, MOAT.x1, MOAT.y1, -0.7);
  ctx.fill();
  // Far wall of the moat (faces the camera) and the island's front wall.
  for (const [x0, x1, y] of [
    [MOAT.x0, MOAT.x1, MOAT.y0],
    [ISLE.x0, ISLE.x1, ISLE.y1],
  ] as const) {
    ctx.fillStyle = st.front;
    poly(ctx, [P(x0, y, 0), P(x1, y, 0), P(x1, y, -0.7), P(x0, y, -0.7)]);
    ctx.fill();
    stoneCourses(ctx, { x: P(x0, y, 0).x, y: P(x0, y, 0).y, w: P(x1, y, 0).x - P(x0, y, 0).x, h: 36 }, x0 + y);
  }
  // Island ground.
  ctx.fillStyle = m.night ? '#253a50' : '#86ad5a';
  groundQuad(ctx, ISLE.x0, ISLE.y0, ISLE.x1, ISLE.y1);
  ctx.fill();
  // Moat coping stones on both edges.
  ctx.strokeStyle = st.top;
  ctx.lineWidth = 6;
  groundQuad(ctx, MOAT.x0, MOAT.y0, MOAT.x1, MOAT.y1);
  ctx.stroke();
  groundQuad(ctx, ISLE.x0, ISLE.y0, ISLE.x1, ISLE.y1);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 1;
  groundQuad(ctx, MOAT.x0 + 4, MOAT.y0 + 4, MOAT.x1 - 4, MOAT.y1 - 4);
  ctx.stroke();
  // Stepping stones on the moat floor (they show when it drains).
  for (let i = 0; i < 7; i += 1) {
    const p = P(WEST_STRIP.x0 + 20 + hash(i * 5) * 60, 330 + i * 75, -0.7);
    ctx.fillStyle = st.top;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 13, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Shadows of the wall, towers and keep.
  ctx.fillStyle = m.shadow;
  groundQuad(ctx, WALL.x0, WALL.y1, WALL.x1, WALL.y1 + 40);
  ctx.fill();
  groundQuad(ctx, 650, 440, 1170, 470);
  ctx.fill();
  return c;
}

// ---------------------------------------------------------------------------
// Structures (baked sprites, depth-sorted with the players)
// ---------------------------------------------------------------------------

function drawWall(ctx: CanvasRenderingContext2D, m: Mood) {
  const st = stone(m);
  const face = prism(ctx, WALL.x0, WALL.y0, WALL.x1, WALL.y1, 0, 2, st);
  stoneCourses(ctx, face, 3);
  // Buttresses and the gate arch into the gardens.
  for (let x = WALL.x0 + 120; x < WALL.x1 - 60; x += 260) {
    const r = prism(ctx, x, WALL.y1 - 4, x + 26, WALL.y1 + 10, 0, 1.6, { top: st.top, front: shade(st.front, 0.92), side: st.side });
    stoneCourses(ctx, r, x);
  }
  // Walkway flagstones on top.
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = 1;
  for (let x = WALL.x0; x < WALL.x1; x += 30) {
    const a = P(x, WALL.y0, 2);
    const b = P(x, WALL.y1, 2);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  // Back merlons (the front stays open so the rampart pads read).
  crenels(ctx, WALL.x0, WALL.x1, WALL.y0 + 10, 2, 44, st);
  // Arrow loops in the face.
  for (let x = WALL.x0 + 60; x < WALL.x1; x += 130) {
    const p = P(x, WALL.y1, 1.05);
    ctx.fillStyle = m.night ? '#0b0a1a' : '#3b2d24';
    ctx.fillRect(p.x - 2, p.y - 10, 4, 18);
    ctx.fillRect(p.x - 6, p.y - 3, 12, 3);
  }
}

function drawTower(ctx: CanvasRenderingContext2D, m: Mood, x: number, y: number, seed: number) {
  const st = stone(m);
  drum(ctx, x, y, 68, 0, 3.6, m.night ? '#4b4870' : '#b8aa90', m, seed);
  // Machicolation ring and cone.
  const ring = P(x, y, 3.6);
  ctx.fillStyle = st.top;
  ctx.beginPath();
  ctx.ellipse(ring.x, ring.y, 76, 46, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let k = 0; k < 12; k += 1) {
    const a = (k / 12) * Math.PI;
    ctx.fillStyle = st.front;
    ctx.fillRect(ring.x + Math.cos(a) * 70 - 4, ring.y + Math.sin(a) * 42 - 10, 8, 12);
  }
  coneRoof(ctx, x, y, 3.85, 74, 2.6, ROYAL, m);
  // Gold finial.
  const tip = P(x, y, 6.45);
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.arc(tip.x, tip.y, 4, 0, Math.PI * 2);
  ctx.fill();
}

function drawStairs(ctx: CanvasRenderingContext2D, m: Mood, from: [number, number, number], to: [number, number, number]) {
  const st = stone(m);
  const steps = 9;
  for (let i = 0; i < steps; i += 1) {
    const k0 = i / steps;
    const x = from[0] + (to[0] - from[0]) * k0;
    const y = from[1] + (to[1] - from[1]) * k0;
    const z = from[2] + (to[2] - from[2]) * k0;
    const r = prism(ctx, x - 34, y - 12, x + 34, y + 12, 0, Math.max(0.12, z + 0.12), st);
    if (i % 2) stoneCourses(ctx, r, i);
  }
}

function drawKeep(ctx: CanvasRenderingContext2D, m: Mood) {
  const st = stone(m);
  const wallCol = m.night ? { top: '#64609a', front: '#4a467a', side: '#36335c' } : { top: '#ddd2bb', front: '#c2b497', side: '#998b71' };
  for (const [x0, x1, seed] of [
    [650, 860, 1],
    [950, 1170, 2],
  ] as const) {
    const face = prism(ctx, x0, 345, x1, 440, 0, 2.8, wallCol);
    stoneCourses(ctx, face, seed * 11);
    crenels(ctx, x0, x1, 440, 2.8, 30, wallCol);
    // Lancet windows (lit at night).
    for (let i = 0; i < 3; i += 1) {
      const wx = x0 + 40 + i * ((x1 - x0 - 80) / 2);
      const p = P(wx, 440, 1.2);
      const lit = m.night ? hash(seed * 9 + i) > 0.25 : false;
      ctx.fillStyle = lit ? '#ffcf6e' : m.night ? '#121030' : '#4a3a5e';
      ctx.beginPath();
      ctx.moveTo(p.x - 9, p.y + 24);
      ctx.lineTo(p.x - 9, p.y);
      ctx.quadraticCurveTo(p.x, p.y - 16, p.x + 9, p.y);
      ctx.lineTo(p.x + 9, p.y + 24);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = shade('#c2b497', m.night ? 0.5 : 0.8);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 8);
      ctx.lineTo(p.x, p.y + 24);
      ctx.stroke();
      if (lit) {
        const g = ctx.createRadialGradient(p.x, p.y + 8, 2, p.x, p.y + 8, 40);
        g.addColorStop(0, 'rgba(255,207,110,0.35)');
        g.addColorStop(1, 'rgba(255,207,110,0)');
        ctx.fillStyle = g;
        ctx.fillRect(p.x - 40, p.y - 30, 80, 80);
      }
    }
    // Rose window on the inner end of each wing.
    const rw = P(seed === 1 ? 800 : 1010, 440, 2.1);
    ctx.fillStyle = m.night ? '#ffcf6e' : '#7a4fb8';
    ctx.beginPath();
    ctx.arc(rw.x, rw.y, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2;
    ctx.stroke();
    for (let k = 0; k < 8; k += 1) {
      const a = (k / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(rw.x, rw.y);
      ctx.lineTo(rw.x + Math.cos(a) * 12, rw.y + Math.sin(a) * 12);
      ctx.stroke();
    }
    // Corner turrets.
    for (const tx of [x0 + 14, x1 - 14]) {
      drum(ctx, tx, 432, 22, 2.4, 3.3, m.night ? '#56528a' : '#cbbd9f', m, tx);
      coneRoof(ctx, tx, 432, 3.3, 26, 1.3, ROYAL, m);
    }
  }
  // Central gate arch: the walkway on top carries the path out of the keep.
  const arch = prism(ctx, 860, 360, 950, 440, 0, 2, wallCol);
  stoneCourses(ctx, arch, 77);
  const a = P(880, 440, 0);
  const b = P(930, 440, 0);
  const top = P(905, 440, 1.25);
  ctx.fillStyle = m.night ? '#08071a' : '#2a1e2a';
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(a.x, top.y + 14);
  ctx.quadraticCurveTo(top.x, top.y - 12, b.x, top.y + 14);
  ctx.lineTo(b.x, b.y);
  ctx.closePath();
  ctx.fill();
  // Portcullis.
  ctx.strokeStyle = m.night ? '#7e78c8' : '#5a4a3a';
  ctx.lineWidth = 2;
  for (let x = a.x + 6; x < b.x; x += 8) {
    ctx.beginPath();
    ctx.moveTo(x, top.y + 6);
    ctx.lineTo(x, top.y + 30);
    ctx.stroke();
  }
  for (let y = top.y + 10; y < top.y + 32; y += 8) {
    ctx.beginPath();
    ctx.moveTo(a.x + 2, y);
    ctx.lineTo(b.x - 2, y);
    ctx.stroke();
  }
  // Gate turrets with gold-tipped cones (kept low so the rampart pads stay clear).
  for (const tx of [858, 952]) {
    drum(ctx, tx, 432, 20, 2, 2.6, m.night ? '#56528a' : '#cbbd9f', m, tx * 3);
    coneRoof(ctx, tx, 432, 2.6, 24, 0.9, CRIMSON, m);
  }
  void st;
}

function drawDais(ctx: CanvasRenderingContext2D, m: Mood) {
  const st = stone(m);
  const face = prism(ctx, DAIS.x0, DAIS.y0, DAIS.x1, DAIS.y1, 0, 1, st);
  stoneCourses(ctx, face, 41);
  // Marble checker on top, gold trim, the red carpet up the middle.
  const lightM = m.night ? '#6b67a8' : '#f4ecdc';
  const darkM = m.night ? '#3b3870' : '#c9b9a0';
  const S = 42;
  for (let gy = 0; DAIS.y0 + gy * S < DAIS.y1; gy += 1)
    for (let gx = 0; DAIS.x0 + gx * S < DAIS.x1; gx += 1) {
      ctx.fillStyle = (gx + gy) % 2 ? darkM : lightM;
      groundQuad(ctx, DAIS.x0 + gx * S, DAIS.y0 + gy * S, Math.min(DAIS.x1, DAIS.x0 + (gx + 1) * S), Math.min(DAIS.y1, DAIS.y0 + (gy + 1) * S), 1);
      ctx.fill();
    }
  ctx.fillStyle = m.night ? '#7a1f3a' : CRIMSON;
  groundQuad(ctx, 878, DAIS.y0, 932, DAIS.y1, 1);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  groundQuad(ctx, 878, DAIS.y0, 932, DAIS.y1, 1);
  ctx.stroke();
  groundQuad(ctx, DAIS.x0 + 4, DAIS.y0 + 4, DAIS.x1 - 4, DAIS.y1 - 4, 1);
  ctx.stroke();
  // Front arcade: blind arches along the dais face.
  for (let x = DAIS.x0 + 30; x < DAIS.x1 - 20; x += 60) {
    if (Math.abs(x - 905) < 50) continue;
    const p = P(x, DAIS.y1, 0);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.moveTo(p.x - 12, p.y);
    ctx.lineTo(p.x - 12, p.y - 22);
    ctx.quadraticCurveTo(p.x, p.y - 38, p.x + 12, p.y - 22);
    ctx.lineTo(p.x + 12, p.y);
    ctx.closePath();
    ctx.fill();
  }
  // The throne at the back, behind K3.
  const th = P(905, DAIS.y0 + 12, 1);
  ctx.fillStyle = m.night ? '#4a2a6e' : ROYAL;
  ctx.beginPath();
  ctx.roundRect(th.x - 18, th.y - 46, 36, 40, 6);
  ctx.fill();
  ctx.fillStyle = GOLD;
  ctx.fillRect(th.x - 22, th.y - 8, 44, 8);
  for (const dx of [-14, 0, 14]) {
    ctx.beginPath();
    ctx.moveTo(th.x + dx - 5, th.y - 46);
    ctx.lineTo(th.x + dx, th.y - 58);
    ctx.lineTo(th.x + dx + 5, th.y - 46);
    ctx.fill();
  }
}

function drawBackBridge(ctx: CanvasRenderingContext2D, m: Mood) {
  const st = stone(m);
  // Two piers, then the deck at the rampart height.
  for (const y of [255, 310]) {
    const r = prism(ctx, 878, y - 10, 932, y + 10, -0.7, 1.75, st);
    stoneCourses(ctx, r, y);
  }
  prism(ctx, 870, WALL.y1 - 2, 940, 362, 1.75, 2, st);
  // Railings.
  ctx.strokeStyle = m.night ? '#9a94e0' : '#6b5a48';
  ctx.lineWidth = 2;
  for (const x of [872, 938]) {
    const a = P(x, WALL.y1, 2.35);
    const b = P(x, 362, 2.35);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    for (let y = WALL.y1; y <= 362; y += 24) {
      const p = P(x, y, 2);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x, p.y - 18);
      ctx.stroke();
    }
  }
}

function drawGatehouse(ctx: CanvasRenderingContext2D, m: Mood) {
  for (const x of [828, 972]) {
    drum(ctx, x, 905, 30, 0, 2.2, m.night ? '#4b4870' : '#b8aa90', m, x);
    coneRoof(ctx, x, 905, 2.2, 34, 1.5, ROYAL, m);
  }
}

function drawStable(ctx: CanvasRenderingContext2D, m: Mood) {
  const red = m.night ? '#5a2236' : '#a8382f';
  const face = prism(ctx, -60, 560, 80, 700, 0, 1.6, { top: shade(red, 0.9), front: red, side: shade(red, 0.7) });
  // White trim cross doors.
  const d0 = P(-20, 700, 0);
  const d1 = P(40, 700, 1.1);
  ctx.strokeStyle = m.night ? '#c9c4ff' : '#f4efe6';
  ctx.lineWidth = 3;
  ctx.strokeRect(d0.x, d1.y, d1.x - d0.x, d0.y - d1.y);
  ctx.beginPath();
  ctx.moveTo(d0.x, d1.y);
  ctx.lineTo(d1.x, d0.y);
  ctx.moveTo(d1.x, d1.y);
  ctx.lineTo(d0.x, d0.y);
  ctx.stroke();
  void face;
  // Gable roof.
  const a = P(-70, 700, 1.6);
  const b = P(90, 700, 1.6);
  const r = P(10, 630, 2.7);
  const bb = P(90, 560, 1.6);
  const rb = P(10, 560, 2.7);
  ctx.fillStyle = m.night ? '#2c2240' : '#5a3a2a';
  poly(ctx, [a, b, { x: r.x + (b.x - a.x) * 0.5, y: r.y }, { x: r.x - (b.x - a.x) * 0.5, y: r.y }]);
  ctx.fill();
  ctx.fillStyle = m.night ? '#231a33' : '#4a2e20';
  poly(ctx, [b, bb, rb, { x: r.x + (b.x - a.x) * 0.5, y: r.y }]);
  ctx.fill();
  // Hay bales.
  for (const [x, y] of [
    [60, 760],
    [30, 790],
    [70, 820],
  ]) {
    const p = P(x, y, 0);
    ctx.fillStyle = m.night ? '#7a6a3a' : '#e6c15a';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y - 8, 16, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y - 8, 9, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawStall(ctx: CanvasRenderingContext2D, m: Mood, x: number, color: string) {
  const wood = m.night ? '#3a2c40' : '#8a5b3c';
  prism(ctx, x, 935, x + 110, 975, 0, 0.55, { top: shade(wood, 1.1), front: wood, side: shade(wood, 0.75) });
  // Goods.
  for (let i = 0; i < 5; i += 1) {
    const p = P(x + 14 + i * 20, 950, 0.55);
    ctx.fillStyle = ['#ffcf3c', '#e3264a', '#5fe36f', '#ff9a2f', '#f4efe6'][(i + x) % 5];
    ctx.beginPath();
    ctx.arc(p.x, p.y - 3, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Posts and a striped awning.
  ctx.strokeStyle = shade(wood, 0.8);
  ctx.lineWidth = 3;
  for (const px of [x + 4, x + 106]) {
    const a = P(px, 975, 0);
    const b = P(px, 975, 1.5);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  const tl = P(x - 6, 930, 1.75);
  const tr = P(x + 116, 930, 1.75);
  const fl = P(x - 6, 985, 1.35);
  const fr = P(x + 116, 985, 1.35);
  for (let i = 0; i < 6; i += 1) {
    const k0 = i / 6;
    const k1 = (i + 1) / 6;
    const L = (a: { x: number; y: number }, b: { x: number; y: number }, k: number) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
    ctx.fillStyle = i % 2 ? (m.night ? '#d8d0ff' : '#f4efe6') : color;
    poly(ctx, [L(tl, tr, k0), L(tl, tr, k1), L(fl, fr, k1), L(fl, fr, k0)]);
    ctx.fill();
  }
  // Scalloped edge.
  for (let i = 0; i < 6; i += 1) {
    const p = { x: fl.x + ((fr.x - fl.x) * (i + 0.5)) / 6, y: fl.y + ((fr.y - fl.y) * (i + 0.5)) / 6 };
    ctx.fillStyle = i % 2 ? (m.night ? '#d8d0ff' : '#f4efe6') : color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, (fr.x - fl.x) / 12, 0, Math.PI);
    ctx.fill();
  }
}

// ---------------------------------------------------------------------------
// Live pieces
// ---------------------------------------------------------------------------

type Piece = 'rook' | 'bishop' | 'knight' | 'queen' | 'king' | 'pawn';

/** A chess piece statue, base at screen (x, y). Size ~ height in px. Light or dark marble. */
export function drawChessPiece(ctx: CanvasRenderingContext2D, piece: Piece, x: number, y: number, size: number, darkPiece: boolean, night: boolean, t = 0, rear = 0) {
  const k = size / 100;
  const body = darkPiece ? (night ? '#2a2650' : '#3b2a20') : night ? '#c9c4ff' : '#f4ecdc';
  const hi = darkPiece ? (night ? '#5d57a3' : '#7a5236') : '#ffffff';
  const lo = darkPiece ? '#120c08' : night ? '#7e78c8' : '#c9b9a0';
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  // Plinth.
  ctx.fillStyle = night ? '#3e3a6e' : '#a89a83';
  ctx.beginPath();
  ctx.ellipse(0, 0, 40, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(-40, -14, 80, 14);
  ctx.beginPath();
  ctx.ellipse(0, -14, 40, 14, 0, 0, Math.PI * 2);
  ctx.fillStyle = night ? '#5d5a8a' : '#d6cbb4';
  ctx.fill();
  ctx.translate(0, -16);
  ctx.rotate(rear * -0.25);
  const g = ctx.createLinearGradient(-30, 0, 30, 0);
  g.addColorStop(0, hi);
  g.addColorStop(0.45, body);
  g.addColorStop(1, lo);
  ctx.fillStyle = g;
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 2;
  // Common base and stem.
  ctx.beginPath();
  ctx.ellipse(0, -6, 30, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(-30, -16, 60, 10);
  ctx.beginPath();
  ctx.moveTo(-24, -16);
  ctx.quadraticCurveTo(-12, -40, -14, -60);
  ctx.lineTo(14, -60);
  ctx.quadraticCurveTo(12, -40, 24, -16);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, -60, 20, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  switch (piece) {
    case 'rook':
      ctx.fillRect(-18, -98, 36, 38);
      for (const dx of [-18, -4, 10]) ctx.fillRect(dx, -108, 9, 12);
      ctx.strokeRect(-18, -98, 36, 38);
      break;
    case 'bishop':
      ctx.beginPath();
      ctx.ellipse(0, -84, 14, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -110, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = lo;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-6, -92);
      ctx.lineTo(6, -80);
      ctx.stroke();
      break;
    case 'knight':
      ctx.beginPath();
      ctx.moveTo(-16, -60);
      ctx.lineTo(-18, -86);
      ctx.quadraticCurveTo(-14, -112, 6, -116);
      ctx.lineTo(10, -124);
      ctx.lineTo(14, -112);
      ctx.quadraticCurveTo(30, -104, 30, -86);
      ctx.lineTo(18, -82);
      ctx.quadraticCurveTo(6, -84, 4, -74);
      ctx.lineTo(16, -60);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = lo;
      ctx.beginPath();
      ctx.arc(10, -100, 3, 0, Math.PI * 2);
      ctx.fill();
      // Mane.
      ctx.strokeStyle = lo;
      ctx.lineWidth = 3;
      for (let i = 0; i < 4; i += 1) {
        ctx.beginPath();
        ctx.moveTo(-14 + i, -108 + i * 10);
        ctx.lineTo(-22 + i, -104 + i * 10 + Math.sin(t / 200 + i) * 2);
        ctx.stroke();
      }
      break;
    case 'queen':
      ctx.beginPath();
      ctx.moveTo(-16, -60);
      ctx.lineTo(-22, -104);
      for (let i = 0; i < 5; i += 1) {
        ctx.lineTo(-22 + i * 11 + 5.5, -92);
        ctx.lineTo(-22 + (i + 1) * 11, -106);
      }
      ctx.lineTo(16, -60);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = GOLD;
      ctx.beginPath();
      ctx.arc(0, -112, 6, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'king':
      ctx.beginPath();
      ctx.moveTo(-16, -60);
      ctx.lineTo(-20, -98);
      ctx.lineTo(20, -98);
      ctx.lineTo(16, -60);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = GOLD;
      ctx.fillRect(-3, -124, 6, 26);
      ctx.fillRect(-11, -116, 22, 6);
      break;
    case 'pawn':
      ctx.beginPath();
      ctx.arc(0, -78, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
  }
  // Specular glint.
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(-10, -56, 3, 30);
  ctx.restore();
}

interface Statue {
  id: number;
  piece: Piece;
  x: number;
  y: number;
  dark: boolean;
  size: number;
  /** Warp source this knight stands for. */
  warp?: string;
}

const STATUES: Statue[] = [
  { id: 0, piece: 'knight', x: 1770, y: 548, dark: false, size: 74, warp: 'R2' },
  { id: 1, piece: 'knight', x: 50, y: 742, dark: true, size: 74, warp: 'L1' },
  { id: 2, piece: 'rook', x: 420, y: 330, dark: true, size: 84 },
  { id: 3, piece: 'bishop', x: 1430, y: 320, dark: false, size: 80 },
  { id: 4, piece: 'queen', x: 360, y: 880, dark: false, size: 88 },
  { id: 5, piece: 'king', x: 1460, y: 880, dark: true, size: 92 },
  { id: 6, piece: 'pawn', x: 470, y: 520, dark: false, size: 56 },
  { id: 7, piece: 'pawn', x: 1360, y: 700, dark: true, size: 56 },
];

const TORCHES: [number, number][] = [
  [300, WALL.y1],
  [560, WALL.y1],
  [820, WALL.y1],
  [990, WALL.y1],
  [1250, WALL.y1],
  [1510, WALL.y1],
];

const BANNERS: { x: number; color: number }[] = [
  { x: 430, color: 0 },
  { x: 690, color: 1 },
  { x: 1120, color: 1 },
  { x: 1380, color: 0 },
];

const FOUNTAIN = { x: 1430, y: 600 };
const CHEST = { x: 1000, y: 610 };

function drawBanner(ctx: CanvasRenderingContext2D, x: number, color: string, t: number, sway: number) {
  const top = P(x, WALL.y1 + 1, 1.9);
  const w = 34;
  const h = 64;
  const s = Math.sin(t / 600 + x) * 2 + sway * Math.sin(t / 60) * 6;
  ctx.fillStyle = '#2a2018';
  ctx.fillRect(top.x - w / 2 - 4, top.y - 2, w + 8, 4);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(top.x - w / 2, top.y);
  ctx.lineTo(top.x + w / 2, top.y);
  ctx.lineTo(top.x + w / 2 + s, top.y + h);
  ctx.lineTo(top.x + s * 0.5, top.y + h - 12);
  ctx.lineTo(top.x - w / 2 + s, top.y + h);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(top.x + w / 2 - 6, top.y, 6, h - 4);
  // Gold crown emblem (original three-point crown).
  ctx.fillStyle = GOLD;
  const cy = top.y + 26;
  ctx.beginPath();
  ctx.moveTo(top.x - 10 + s * 0.4, cy + 8);
  ctx.lineTo(top.x - 10 + s * 0.4, cy - 4);
  ctx.lineTo(top.x - 4 + s * 0.4, cy + 2);
  ctx.lineTo(top.x + s * 0.4, cy - 8);
  ctx.lineTo(top.x + 4 + s * 0.4, cy + 2);
  ctx.lineTo(top.x + 10 + s * 0.4, cy - 4);
  ctx.lineTo(top.x + 10 + s * 0.4, cy + 8);
  ctx.closePath();
  ctx.fill();
}

function drawDrawbridge(ctx: CanvasRenderingContext2D, m: Mood, down: number) {
  // Hinge at the dais front edge (y 790, z 1); the deck reaches the gatehouse (y 880, z 0) when down.
  const len = 92;
  const ang = (1 - down) * (Math.PI / 2) * 0.96;
  const reachY = 790 + Math.cos(ang) * len;
  const reachZ = 1 - Math.cos(ang) * 1 + Math.sin(ang) * (len / 52);
  const wood = m.night ? '#4a3a5a' : '#8a5b3c';
  const hl = P(866, 790, 1);
  const hr = P(944, 790, 1);
  const el = P(866, reachY, reachZ);
  const er = P(944, reachY, reachZ);
  ctx.fillStyle = shade(wood, 0.65);
  poly(ctx, [hl, hr, { x: er.x, y: er.y + 6 }, { x: el.x, y: el.y + 6 }]);
  ctx.fill();
  ctx.fillStyle = wood;
  poly(ctx, [hl, hr, er, el]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 8; i += 1) {
    const k = i / 8;
    ctx.beginPath();
    ctx.moveTo(hl.x + (hr.x - hl.x) * k, hl.y + (hr.y - hl.y) * k);
    ctx.lineTo(el.x + (er.x - el.x) * k, el.y + (er.y - el.y) * k);
    ctx.stroke();
  }
  // Iron bands.
  ctx.strokeStyle = m.night ? '#9a94e0' : '#3b2a20';
  ctx.lineWidth = 2;
  for (const k of [0.3, 0.75]) {
    ctx.beginPath();
    ctx.moveTo(hl.x + (el.x - hl.x) * k, hl.y + (el.y - hl.y) * k);
    ctx.lineTo(hr.x + (er.x - hr.x) * k, hr.y + (er.y - hr.y) * k);
    ctx.stroke();
  }
  // Chains up to the dais.
  ctx.strokeStyle = m.night ? '#c9c4ff' : '#4a4038';
  ctx.setLineDash([3, 2]);
  for (const [e, x] of [
    [el, 866],
    [er, 944],
  ] as const) {
    const anchor = P(x, 790, 2.2);
    ctx.beginPath();
    ctx.moveTo(anchor.x, anchor.y);
    ctx.lineTo(e.x, e.y);
    ctx.stroke();
  }
  ctx.setLineDash([]);
}

function drawChest(ctx: CanvasRenderingContext2D, m: Mood, pot: number, t: number, rattle: number) {
  const p = P(CHEST.x, CHEST.y, 1);
  const shake = rattle > 0 ? Math.sin(t / 25) * 3 * rattle : 0;
  const x = p.x + shake;
  const y = p.y;
  // Coin pile grows with the pot.
  const pile = Math.min(1, pot / 60);
  for (let i = 0; i < 6 + Math.round(pile * 18); i += 1) {
    const a = hash(i * 3.3) * Math.PI;
    const r = 10 + hash(i * 1.7) * (18 + 16 * pile);
    const cx = x + Math.cos(a + Math.PI) * r;
    const cy = y + 4 - Math.sin(a) * r * 0.25;
    ctx.fillStyle = hash(i) > 0.5 ? '#ffcf3c' : '#e8a91c';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 6, 3, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const wood = m.night ? '#5a3a6e' : '#7a4a2a';
  ctx.fillStyle = wood;
  ctx.fillRect(x - 22, y - 26, 44, 26);
  ctx.fillStyle = shade(wood, 1.2);
  ctx.beginPath();
  ctx.moveTo(x - 22, y - 26);
  ctx.quadraticCurveTo(x, y - 46, x + 22, y - 26);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = GOLD;
  ctx.fillRect(x - 22, y - 28, 44, 4);
  ctx.fillRect(x - 3, y - 26, 6, 12);
  ctx.fillRect(x - 22, y - 26, 4, 26);
  ctx.fillRect(x + 18, y - 26, 4, 26);
  // Glow when there is something worth taking.
  if (pot > 0) {
    const g = ctx.createRadialGradient(x, y - 30, 2, x, y - 30, 40 + pile * 30);
    g.addColorStop(0, `rgba(255,207,60,${0.25 + 0.2 * pile})`);
    g.addColorStop(1, 'rgba(255,207,60,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y - 30, 40 + pile * 30, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFountain(ctx: CanvasRenderingContext2D, m: Mood, t: number, splash: number) {
  const p = P(FOUNTAIN.x, FOUNTAIN.y, 0);
  const st = stone(m);
  ctx.fillStyle = st.front;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, 54, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(p.x - 54, p.y - 14, 108, 14);
  ctx.fillStyle = st.top;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y - 14, 54, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = m.night ? '#1d4a8a' : '#5fb3e0';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y - 14, 46, 21, 0, 0, Math.PI * 2);
  ctx.fill();
  // Center column and the rising jets.
  ctx.fillStyle = st.front;
  ctx.fillRect(p.x - 5, p.y - 52, 10, 40);
  ctx.fillStyle = st.top;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y - 52, 16, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  const h = 46 + splash * 40;
  ctx.strokeStyle = m.night ? 'rgba(170,220,255,0.8)' : 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  for (let k = 0; k < 6; k += 1) {
    const a = (k / 6) * Math.PI * 2 + t / 900;
    const ex = p.x + Math.cos(a) * 36;
    const ey = p.y - 16 + Math.sin(a) * 15;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 56);
    ctx.quadraticCurveTo(p.x + Math.cos(a) * 18, p.y - 56 - h * 0.5, ex, ey);
    ctx.stroke();
  }
  for (let k = 0; k < 10; k += 1) {
    const ph = ((t / 700 + k / 10) % 1) * Math.PI * 2;
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillRect(p.x + Math.cos(ph * 3 + k) * 30, p.y - 18 + Math.sin(ph) * 4, 2, 2);
  }
}

function drawKnightPlinthGlow(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, pulse: number) {
  const g = ctx.createRadialGradient(x, y, 4, x, y, 60);
  g.addColorStop(0, `rgba(232,240,255,${0.25 + 0.2 * pulse})`);
  g.addColorStop(1, 'rgba(232,240,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(x, y, 60, 30, 0, 0, Math.PI * 2);
  ctx.fill();
  // An L of light: the knight's move.
  ctx.strokeStyle = `rgba(255,255,255,${0.5 + 0.3 * Math.sin(t / 300)})`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - 14, y - 2);
  ctx.lineTo(x - 14, y + 8);
  ctx.lineTo(x + 12, y + 8);
  ctx.stroke();
}

// ---------------------------------------------------------------------------
// The scene
// ---------------------------------------------------------------------------

export function createPawnfordScene(): BoardScene {
  const statueReact = new Map<number, number>();
  const torchesOff = new Set<number>();
  const bannerColor = BANNERS.map((b) => b.color);
  const bannerReact = new Map<number, number>();
  const flipped = new Set<string>();
  let fountainAt = -1e9;
  let chestAt = -1e9;
  let drainFrom = 0;
  let drainTo = 0;
  let drainAt = -1e9;
  let bridgeFrom = 1;
  let bridgeTo = 1;
  let bridgeAt = -1e9;
  let lastCycle = 0;
  let now = 0;
  const petals = Array.from({ length: 26 }, (_, i) => ({ x: hash(i * 3) * 2000, y: hash(i * 7) * 900, s: 0.5 + hash(i * 11) }));

  const syncCycle = (L: SceneLive) => {
    if (L.cycle === lastCycle) return;
    lastCycle = L.cycle;
    const drainedNow = drainLevel(L.t);
    const downNow = bridgeLevel(L.t);
    drainFrom = drainedNow;
    drainTo = L.cycle === 1 ? 1 : 0;
    drainAt = L.t;
    bridgeFrom = downNow;
    bridgeTo = L.cycle === 0 ? 1 : 0;
    bridgeAt = L.t;
  };
  const ease = (k: number) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
  const drainLevel = (t: number) => drainFrom + (drainTo - drainFrom) * ease(Math.min(1, (t - drainAt) / DRAIN_MS));
  const bridgeLevel = (t: number) => {
    const k = Math.min(1, (t - bridgeAt) / BRIDGE_MS);
    // A little bounce when it slams down.
    const e = ease(k);
    const bounce = bridgeTo > bridgeFrom && k > 0.8 ? Math.sin(((k - 0.8) / 0.2) * Math.PI) * 0.05 : 0;
    return bridgeFrom + (bridgeTo - bridgeFrom) * e - bounce;
  };

  const scene: BoardScene = {
    id: 'pawnford',
    clear: ['#6f9180', '#0b0a24'],
    bakeGround: (m, scale) => bakeGround(m, scale),
    structures: [
      { key: 'pf-wall', sort: WALL.y1, bake: (m, s) => bakeBox(prismBox(WALL.x0, WALL.y0, WALL.x1, WALL.y1, 2.4, 20, 10), s, (c) => drawWall(c, m)) },
      { key: 'pf-tower-w', sort: 245, xray: true, bake: (m, s) => bakeBox(prismBox(40, 100, 200, 250, 6.6, 20, 30), s, (c) => drawTower(c, m, 120, 175, 1)) },
      { key: 'pf-tower-e', sort: 245, xray: true, bake: (m, s) => bakeBox(prismBox(1610, 100, 1770, 250, 6.6, 20, 30), s, (c) => drawTower(c, m, 1690, 175, 2)) },
      { key: 'pf-stairs-w', sort: 335, bake: (m, s) => bakeBox(prismBox(110, 200, 290, 370, 2.3, 20, 20), s, (c) => drawStairs(c, m, [160, 352, 0], [238, 222, 2])) },
      { key: 'pf-stairs-e', sort: 300, bake: (m, s) => bakeBox(prismBox(1510, 200, 1700, 330, 2.3, 20, 20), s, (c) => drawStairs(c, m, [1564, 222, 2], [1652, 306, 0])) },
      { key: 'pf-back-bridge', sort: 346, bake: (m, s) => bakeBox(prismBox(860, WALL.y1 - 4, 950, 362, 2.5, 20, 16), s, (c) => drawBackBridge(c, m)) },
      { key: 'pf-keep', sort: 441, xray: true, bake: (m, s) => bakeBox(prismBox(630, 330, 1190, 445, 4.8, 30, 30), s, (c) => drawKeep(c, m)) },
      { key: 'pf-dais', sort: DAIS.y0 + 2, bake: (m, s) => bakeBox(prismBox(DAIS.x0, DAIS.y0, DAIS.x1, DAIS.y1, 2.4, 40, 10), s, (c) => drawDais(c, m)) },
      { key: 'pf-stable', sort: 700, bake: (m, s) => bakeBox(prismBox(-80, 550, 100, 830, 3, 30, 30), s, (c) => drawStable(c, m)) },
      { key: 'pf-gatehouse', sort: 936, xray: true, bake: (m, s) => bakeBox(prismBox(780, 860, 1020, 940, 4.2, 20, 30), s, (c) => drawGatehouse(c, m)) },
      ...[
        [290, CRIMSON],
        [530, '#2f7b74'],
        [1240, ROYAL],
        [1450, '#d98a1f'],
      ].map(([x, col], i) => ({
        key: `pf-stall-${i}`,
        sort: 976,
        bake: (m: Mood, s: number) => bakeBox(prismBox((x as number) - 20, 925, (x as number) + 130, 990, 2.4, 20, 20), s, (c) => drawStall(c, m, x as number, col as string)),
      })),
    ],
    liveGround: (ctx, L) => {
      now = L.t;
      syncCycle(L);
      const m = L.night > 0.5;
      const cols: [string, string] = m ? ['#16376b', '#071431'] : ['#4f97c4', '#2d5b86'];
      const drained = drainLevel(L.t);
      // Main moat ring (everything but the west strip), then the west strip that drains.
      water(ctx, ISLE.x1, MOAT.y0, MOAT.x1, MOAT.y1, cols, L.t * L.motion, L.night, 0.92, -0.15);
      water(ctx, ISLE.x0, MOAT.y0, ISLE.x1, ISLE.y0, cols, L.t * L.motion, L.night, 0.92, -0.15);
      water(ctx, ISLE.x0, ISLE.y1, ISLE.x1, MOAT.y1, cols, L.t * L.motion, L.night, 0.92, -0.15);
      water(ctx, WEST_STRIP.x0, MOAT.y0, WEST_STRIP.x1, MOAT.y1, cols, L.t * L.motion, L.night, 0.92 * (1 - drained), -0.15 - drained * 0.5);
      if (drained > 0.05) {
        // Wet stones and puddles where the water was.
        ctx.globalAlpha = drained;
        for (let i = 0; i < 8; i += 1) {
          const p = P(WEST_STRIP.x0 + 18 + hash(i * 9) * 64, 300 + i * 72, -0.68);
          ctx.fillStyle = 'rgba(120,180,220,0.35)';
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, 18, 6, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        // The stepping-stone pillar under the middle pad.
        const top = P(590, 628, 0);
        const bot = P(590, 628, -0.7);
        ctx.fillStyle = m ? '#5d5a8a' : '#a89a83';
        ctx.fillRect(top.x - 22, top.y, 44, bot.y - top.y);
        ctx.globalAlpha = 1;
      }
      // Flipped chess tiles (taps).
      for (const key of flipped) {
        const [gx, gy] = key.split(',').map(Number);
        const x0 = COURT.x0 + gx * SQ;
        const y0 = COURT.y0 + gy * SQ;
        ctx.fillStyle = (gx + gy) % 2 ? (m ? '#3e3c70' : '#efe2c6') : m ? '#1d1b3c' : '#7a5236';
        groundQuad(ctx, x0, y0, Math.min(COURT.x1, x0 + SQ), Math.min(COURT.y1, y0 + SQ));
        ctx.fill();
      }
      // Torch light pools at night.
      if (L.night > 0.05)
        TORCHES.forEach(([x, y], i) => {
          if (torchesOff.has(i)) return;
          const p = P(x, y + 30, 0);
          const g = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, 110);
          g.addColorStop(0, `rgba(255,170,80,${0.32 * L.night})`);
          g.addColorStop(1, 'rgba(255,170,80,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, 110, 55, 0, 0, Math.PI * 2);
          ctx.fill();
        });
    },
    liveEnts: (L) => {
      const mood: Mood = L.night > 0.5 ? MIDNIGHT : GOLDEN;
      const ents: SceneEnt[] = [];
      for (const s of STATUES) {
        const p = P(s.x, s.y, 0);
        const at = statueReact.get(s.id);
        const k = at === undefined ? 0 : Math.max(0, 1 - (L.t - at) / 900);
        ents.push({
          sort: s.y,
          draw: (ctx) => {
            if (s.warp) drawKnightPlinthGlow(ctx, p.x, p.y, L.t, L.pulse);
            const hop = Math.sin(k * Math.PI) * 26;
            ctx.save();
            ctx.translate(p.x, p.y - hop);
            ctx.scale(1 + Math.sin(k * Math.PI * 3) * 0.06 * k, 1);
            drawChessPiece(ctx, s.piece, 0, 0, s.size, s.dark, mood.night, L.t, s.piece === 'knight' ? Math.sin(k * Math.PI) : 0);
            ctx.restore();
          },
        });
      }
      TORCHES.forEach(([x, y], i) => {
        const p = P(x, y + 1, 1.45);
        ents.push({
          sort: y + 0.5,
          draw: (ctx) => {
            ctx.fillStyle = '#2a2018';
            ctx.fillRect(p.x - 2, p.y, 4, 14);
            ctx.fillRect(p.x - 6, p.y - 2, 12, 4);
            if (!torchesOff.has(i)) flame(ctx, p.x, p.y - 1, 6, L.t * (L.motion || 0.2), i);
          },
        });
      });
      BANNERS.forEach((b, i) => {
        const at = bannerReact.get(i);
        const sway = at === undefined ? 0 : Math.max(0, 1 - (L.t - at) / 700);
        ents.push({ sort: WALL.y1 + 0.4, draw: (ctx) => drawBanner(ctx, b.x, BANNER_COLORS[bannerColor[i] % BANNER_COLORS.length], L.t * L.motion, sway) });
      });
      ents.push({ sort: 800, draw: (ctx) => drawDrawbridge(ctx, mood, bridgeLevel(L.t)) });
      ents.push({ sort: CHEST.y + 101, draw: (ctx) => drawChest(ctx, mood, L.pot, L.t, Math.max(0, 1 - (L.t - chestAt) / 600)) });
      ents.push({ sort: FOUNTAIN.y, draw: (ctx) => drawFountain(ctx, mood, L.t * (L.motion || 0.3), Math.max(0, 1 - (L.t - fountainAt) / 900)) });
      // Garden hedges and topiary down the east path (live so they sort with the players).
      for (let i = 0; i < 7; i += 1) {
        const y = 300 + i * 105;
        for (const x of [1612, 1772]) {
          const p = P(x, y, 0);
          ents.push({
            sort: y + 30,
            draw: (ctx) => {
              const col = mood.night ? '#1f4a3a' : '#3f7a35';
              ctx.fillStyle = shade(col, 0.75);
              ctx.beginPath();
              ctx.ellipse(p.x, p.y, 22, 9, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = col;
              ctx.beginPath();
              ctx.arc(p.x, p.y - 16, 16, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = mood.night ? '#2c6a52' : '#5fa04a';
              ctx.beginPath();
              ctx.arc(p.x - 4, p.y - 20, 8, 0, Math.PI * 2);
              ctx.fill();
              if (i % 2 === 0) {
                ctx.fillStyle = ['#ff6fae', '#ffd23f', '#f4efe6'][(i + (x > 1700 ? 1 : 0)) % 3];
                for (let k = 0; k < 4; k += 1) ctx.fillRect(p.x - 10 + k * 6, p.y - 24 + (k % 2) * 8, 3, 3);
              }
            },
          });
        }
      }
      return ents;
    },
    liveAir: (ctx, L) => {
      const night = L.night > 0.5;
      // Flags on the towers and the keep turrets.
      const flags: [number, number, number, string][] = [
        [120, 175, 6.45, ROYAL],
        [1690, 175, 6.45, ROYAL],
        [664, 432, 4.6, CRIMSON],
        [1156, 432, 4.6, CRIMSON],
      ];
      flags.forEach(([x, y, z, col], i) => pennant(ctx, P(x, y, z).x, P(x, y, z).y, 30, col, L.t * (L.motion || 0.2), i));
      if (!L.motion) return;
      if (night) {
        for (let i = 0; i < 26; i += 1) {
          const x = (hash(i * 5) * 2000 + Math.sin(L.t / 1700 + i) * 40) % 2000;
          const y = 300 + hash(i * 9) * 700 + Math.sin(L.t / 900 + i * 2) * 20;
          const a = 0.4 + 0.4 * Math.sin(L.t / 300 + i);
          ctx.fillStyle = `rgba(220,255,140,${a})`;
          ctx.beginPath();
          ctx.arc(x, y, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        for (const p of petals) {
          const x = (p.x + L.t / (14 / p.s)) % 2100 - 50;
          const y = (p.y + L.t / (40 / p.s)) % 1000;
          ctx.fillStyle = p.s > 1 ? 'rgba(255,170,200,0.8)' : 'rgba(255,255,255,0.75)';
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(L.t / 400 + p.x);
          ctx.fillRect(-3, -1.5, 6, 3);
          ctx.restore();
        }
        // A pair of birds over the wall.
        for (let i = 0; i < 2; i += 1) {
          const x = ((L.t / 12 + i * 900) % 2400) - 200;
          const y = 120 + i * 40 + Math.sin(L.t / 500 + i) * 10;
          const w = Math.sin(L.t / 90 + i) * 5;
          ctx.strokeStyle = 'rgba(40,30,40,0.7)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x - 8, y - w);
          ctx.lineTo(x, y);
          ctx.lineTo(x + 8, y - w);
          ctx.stroke();
        }
      }
      void now;
    },
    tap: (wx, wy, L) => {
      // Statues first (they stand up), front-most first.
      for (const s of [...STATUES].sort((a, b) => b.y - a.y)) {
        const p = P(s.x, s.y, 0);
        if (Math.abs(wx - p.x) < s.size * 0.4 && wy < p.y + 8 && wy > p.y - s.size * 1.25) {
          statueReact.set(s.id, L.t);
          return { sound: 'crack', colors: s.dark ? ['#7a5236', '#ffcf3c'] : ['#f4ecdc', '#ffcf3c'], at: { x: p.x, y: p.y - s.size * 0.8 }, burst: 16 };
        }
      }
      // Treasury chest.
      const cp = P(CHEST.x, CHEST.y, 1);
      if (Math.abs(wx - cp.x) < 30 && wy > cp.y - 50 && wy < cp.y + 6) {
        chestAt = L.t;
        return { sound: 'bank', colors: ['#ffcf3c', '#fff6c4'], at: { x: cp.x, y: cp.y - 30 }, burst: 18 };
      }
      // Banners.
      for (let i = 0; i < BANNERS.length; i += 1) {
        const top = P(BANNERS[i].x, WALL.y1 + 1, 1.9);
        if (Math.abs(wx - top.x) < 20 && wy > top.y && wy < top.y + 64) {
          bannerColor[i] = (bannerColor[i] + 1) % BANNER_COLORS.length;
          bannerReact.set(i, L.t);
          return { sound: 'crack', colors: [BANNER_COLORS[bannerColor[i]], GOLD] };
        }
      }
      // Torches.
      for (let i = 0; i < TORCHES.length; i += 1) {
        const p = P(TORCHES[i][0], TORCHES[i][1] + 1, 1.45);
        if (Math.hypot(wx - p.x, wy - (p.y - 6)) < 18) {
          if (torchesOff.has(i)) torchesOff.delete(i);
          else torchesOff.add(i);
          return { sound: 'hit', colors: ['#ffb43a', '#fff2b0'] };
        }
      }
      // Fountain.
      const fp = P(FOUNTAIN.x, FOUNTAIN.y, 0);
      if (((wx - fp.x) / 56) ** 2 + ((wy - fp.y + 20) / 40) ** 2 < 1) {
        fountainAt = L.t;
        return { sound: 'pickup', colors: ['#bfe8ff', '#ffffff'], burst: 14 };
      }
      // Moat water.
      const g = unproject(wx, wy + 0.15 * 52);
      const inMoat = g.x > MOAT.x0 && g.x < MOAT.x1 && g.y > MOAT.y0 && g.y < MOAT.y1 && !(g.x > ISLE.x0 && g.x < ISLE.x1 && g.y > ISLE.y0 && g.y < ISLE.y1);
      if (inMoat) return { sound: 'pickup', colors: ['#bfe8ff', '#ffffff'], ripple: true };
      // Chess tiles flip.
      const q = unproject(wx, wy);
      if (q.x > COURT.x0 && q.x < COURT.x1 && q.y > COURT.y0 && q.y < COURT.y1) {
        const key = `${Math.floor((q.x - COURT.x0) / SQ)},${Math.floor((q.y - COURT.y0) / SQ)}`;
        if (flipped.has(key)) flipped.delete(key);
        else flipped.add(key);
        if (flipped.size > 64) flipped.delete(flipped.values().next().value as string);
        return { sound: 'pickup', colors: ['#efe2c6', '#7a5236'], burst: 6 };
      }
      return null;
    },
    onEvent: (e, L) => {
      if (e.kind === 'warp') {
        const s = STATUES.find((st) => st.warp === e.from);
        if (s) statueReact.set(s.id, L.t);
      } else if (e.kind === 'bank-payout' || e.kind === 'bank-deposit') chestAt = L.t;
    },
  };
  return scene;
}
