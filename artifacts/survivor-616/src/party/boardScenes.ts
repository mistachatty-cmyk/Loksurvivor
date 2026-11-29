/**
 * boardScenes.ts -- which scenery goes with which board, the overlays every new board shares (closed gates,
 * toll tags), and a baked thumbnail of a whole board for the lobby picker.
 *
 * The Monroe Loop keeps its own long-standing path in BoardScreen (sceneFor returns null for it); the boards
 * added after it are a BoardScene each.
 */

import { BUILDINGS, GOLDEN, MIDNIGHT, P, PROPS, WORLD_H, WORLD_W, bakeBuilding, bakeGantry, bakeGround, bakeSlide, createCityState, drawEdge, drawProp, drawSpace, nodeSortY, propSortY, GANTRY_SORT, SLIDE_SORT } from './boardArt';
import { createFloodwallScene } from './floodwallArt';
import type { BoardDef, BoardNode } from './lokBoard';
import { createPawnfordScene } from './pawnfordArt';
import type { BoardScene } from './sceneKit';

export function sceneFor(boardId: string): BoardScene | null {
  if (boardId === 'pawnford') return createPawnfordScene();
  if (boardId === 'floodwall') return createFloodwallScene();
  return null;
}

/** A barrier across a closed gate: striped bar, two posts, a dimmed path behind it. */
export function drawClosedGate(ctx: CanvasRenderingContext2D, a: BoardNode, b: BoardNode, t: number) {
  const pa = P(a.x, a.y, a.z);
  const pb = P(b.x, b.y, b.z);
  const mx = pa.x + (pb.x - pa.x) * 0.35;
  const my = pa.y + (pb.y - pa.y) * 0.35;
  const ang = Math.atan2(pb.y - pa.y, pb.x - pa.x) + Math.PI / 2;
  const dx = Math.cos(ang) * 22;
  const dy = Math.sin(ang) * 22 * 0.6;
  ctx.save();
  ctx.strokeStyle = 'rgba(20,10,20,0.55)';
  ctx.lineWidth = 3;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(mx + dx * s, my + dy * s);
    ctx.lineTo(mx + dx * s, my + dy * s - 20);
    ctx.stroke();
  }
  const wob = Math.sin(t / 300) * 1;
  ctx.translate(mx, my - 16 + wob);
  ctx.rotate(Math.atan2(dy, dx));
  const len = Math.hypot(dx, dy) * 2 + 8;
  ctx.fillStyle = '#f4efe6';
  ctx.fillRect(-len / 2, -4, len, 8);
  ctx.fillStyle = '#e3264a';
  for (let x = -len / 2; x < len / 2; x += 12) ctx.fillRect(x, -4, 6, 8);
  ctx.strokeStyle = '#1a1020';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-len / 2, -4, len, 8);
  ctx.restore();
}

/** A coin tag on a toll branch: what it costs to take it. */
export function drawTollTag(ctx: CanvasRenderingContext2D, a: BoardNode, b: BoardNode, cost: number, t: number) {
  const pa = P(a.x, a.y, a.z);
  const pb = P(b.x, b.y, b.z);
  const x = pa.x + (pb.x - pa.x) * 0.5;
  const y = pa.y + (pb.y - pa.y) * 0.5 - 22 + Math.sin(t / 260) * 2;
  ctx.save();
  ctx.fillStyle = '#1a1020';
  ctx.beginPath();
  ctx.roundRect(x - 22, y - 11, 44, 22, 11);
  ctx.fill();
  ctx.fillStyle = '#ffcf3c';
  ctx.beginPath();
  ctx.arc(x - 10, y, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#a5650a';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#fff6c4';
  ctx.font = '900 13px ui-sans-serif, system-ui';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(cost), x + 1, y + 1);
  ctx.restore();
}

/** The whole board, baked once at a small size: ground, buildings, paths and spaces. For the lobby picker. */
export function renderBoardThumb(board: BoardDef, w: number, night = false): HTMLCanvasElement {
  const k = w / WORLD_W;
  const h = Math.round(WORLD_H * k);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const mood = night ? MIDNIGHT : GOLDEN;
  const scene = sceneFor(board.id);
  const bakeScale = Math.max(0.35, k * 1.5);
  ctx.drawImage(scene ? scene.bakeGround(mood, bakeScale) : bakeGround(mood, bakeScale), 0, 0, w, h);
  ctx.save();
  ctx.scale(k, k);
  const L = { night: night ? 1 : 0, t: 0, pulse: 0, cycle: 0, cycleAt: -1e9, pot: board.potStart ?? 0, motion: 0 };
  scene?.liveGround?.(ctx, L);
  type Ent = { sort: number; draw: () => void };
  const ents: Ent[] = [];
  const map = Object.fromEntries(board.nodes.map((n) => [n.id, n]));
  if (scene) {
    for (const st of scene.structures) {
      const sp = st.bake(mood, bakeScale);
      ents.push({ sort: st.sort, draw: () => ctx.drawImage(sp.canvas, sp.x, sp.y, sp.w, sp.h) });
    }
    for (const e of scene.liveEnts?.(L) ?? []) ents.push({ sort: e.sort, draw: () => e.draw(ctx) });
  } else {
    const city = createCityState();
    for (const b of BUILDINGS) {
      const sp = bakeBuilding(b, mood, bakeScale, city);
      ents.push({ sort: b.y1, draw: () => ctx.drawImage(sp.canvas, sp.x, sp.y, sp.w, sp.h) });
    }
    const g = bakeGantry(mood, bakeScale);
    ents.push({ sort: GANTRY_SORT, draw: () => ctx.drawImage(g.canvas, g.x, g.y, g.w, g.h) });
    const sl = bakeSlide(mood, bakeScale);
    ents.push({ sort: SLIDE_SORT, draw: () => ctx.drawImage(sl.canvas, sl.x, sl.y, sl.w, sl.h) });
    for (const pr of PROPS) ents.push({ sort: propSortY(pr), draw: () => drawProp(ctx, pr, mood, city, 0) });
  }
  for (const n of board.nodes) {
    for (const tId of n.next) {
      const m = map[tId];
      ents.push({ sort: Math.max(nodeSortY(n), nodeSortY(m)) - 0.5, draw: () => drawEdge(ctx, n, m, n.via?.[tId] ?? 'walk', mood) });
    }
    ents.push({ sort: nodeSortY(n), draw: () => drawSpace(ctx, n, 0, { night: night ? 1 : 0 }) });
  }
  ents.sort((a, b) => a.sort - b.sort);
  for (const e of ents) e.draw();
  scene?.liveAir?.(ctx, L);
  ctx.restore();
  return c;
}
