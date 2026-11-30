/**
 * boothPuppet.ts -- turns any character rig into a posable, stretchable puppet for the Lok Photo Booth.
 *
 * A rig is a stack of flat rectangles keyed by body part (see SpritePart). The puppet groups them into a
 * body, two arms, two legs and a head, finds a pivot for each (shoulders, hips, neck), and draws every part
 * through its group's transform: a rotation about the pivot and a stretch along the limb (rubber limbs).
 * The head is drawn through a 5 x 5 mesh so a face can be pulled and squashed like putty.
 *
 * The math (geometry, pose presets, handle positions and their inverse) is pure and tested; only drawPuppet
 * and the head bake need a canvas.
 */

import type { SpritePalette, SpritePart, SpriteRig } from '@/game/types';

export type LimbKey = 'armL' | 'armR' | 'legL' | 'legR' | 'head';
export type HandleKey = LimbKey | 'move' | 'lean';
export const LIMBS: LimbKey[] = ['armL', 'armR', 'legL', 'legR', 'head'];

export interface Limb {
  /** Rotation from rest, radians (canvas convention: positive is clockwise on screen). */
  a: number;
  /** Stretch along the limb (head: uniform size). */
  s: number;
}

export interface Pose {
  /** Torso, arms and head lean about the hips, radians. */
  lean: number;
  limbs: Record<LimbKey, Limb>;
  /** Face squash and stretch. */
  headW: number;
  headH: number;
  /** MESH_N x MESH_N face mesh offsets, [dx, dy] pairs in head pixels. */
  mesh: number[];
}

export const MESH_N = 5;
export const STRETCH_MIN = 0.35;
export const STRETCH_MAX = 3.2;
export const HEAD_MIN = 0.45;
export const HEAD_MAX = 2.8;

export function restPose(): Pose {
  return {
    lean: 0,
    limbs: { armL: { a: 0, s: 1 }, armR: { a: 0, s: 1 }, legL: { a: 0, s: 1 }, legR: { a: 0, s: 1 }, head: { a: 0, s: 1 } },
    headW: 1,
    headH: 1,
    mesh: new Array(MESH_N * MESH_N * 2).fill(0),
  };
}

export function clonePose(p: Pose): Pose {
  return { lean: p.lean, limbs: Object.fromEntries(LIMBS.map((k) => [k, { ...p.limbs[k] }])) as Pose['limbs'], headW: p.headW, headH: p.headH, mesh: [...p.mesh] };
}

// ---------------------------------------------------------------------------
// Geometry
// ---------------------------------------------------------------------------

type Group = 'body' | LimbKey;
interface Pt {
  x: number;
  y: number;
}
interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface RigGeom {
  /** Draw order: each part with the group it moves with. Local screen space (origin feet, y down). */
  parts: { part: SpritePart; group: Group; x: number; y: number; w: number; h: number }[];
  pivots: Record<LimbKey, Pt>;
  hip: Pt;
  has: Record<LimbKey, boolean>;
  /** Rest length of each limb (the head: its height). */
  lens: Record<LimbKey, number>;
  /** +1 when a limb sits on the right of the torso (raising it means turning counter-clockwise). */
  side: Record<LimbKey, 1 | -1>;
  headBox: Box;
  torsoBox: Box;
  height: number;
}

const GROUP_OF: Partial<Record<SpritePart['key'], Group>> = { armL: 'armL', armR: 'armR', legL: 'legL', legR: 'legR', head: 'head', face: 'head' };

/** Hats, hair and horns (a crest on or above the head) move with the head; a cape or tail (a crest lower down) stays with the body. */
function groupOf(part: SpritePart, headY: number | null): Group {
  if (part.key === 'crest') return headY === null || part.y >= headY - 0.5 ? 'head' : 'body';
  return GROUP_OF[part.key] ?? 'body';
}

/** The soft glow bars of an aura are drawn translucent so they read as light, not as solid blocks. */
export const AURA_ALPHA = 0.28;

function boxOf(rects: { x: number; y: number; w: number; h: number }[]): Box | null {
  if (!rects.length) return null;
  return {
    x0: Math.min(...rects.map((r) => r.x)),
    y0: Math.min(...rects.map((r) => r.y)),
    x1: Math.max(...rects.map((r) => r.x + r.w)),
    y1: Math.max(...rects.map((r) => r.y + r.h)),
  };
}

const geomCache = new WeakMap<SpriteRig, RigGeom>();

export function rigGeom(rig: SpriteRig): RigGeom {
  const hit = geomCache.get(rig);
  if (hit) return hit;
  const headPart = rig.parts.find((p) => p.key === 'head');
  const headY = headPart ? headPart.y : null;
  const ordered = rig.parts
    .map((part, i) => ({ part, i }))
    .filter(({ part }) => part.key !== 'shadow')
    .sort((a, b) => (a.part.z ?? 0) - (b.part.z ?? 0) || a.i - b.i)
    .map(({ part }) => ({ part, group: groupOf(part, headY), x: part.x, y: -(part.y + part.h), w: part.w, h: part.h }));
  const of = (g: Group) => ordered.filter((p) => p.group === g);
  const all = boxOf(ordered.filter((p) => p.part.key !== 'aura')) ?? { x0: -4, y0: -16, x1: 4, y1: 0 };
  const torso = boxOf(ordered.filter((p) => p.part.key === 'torso')) ?? boxOf(of('body')) ?? all;
  const headOnly = boxOf(ordered.filter((p) => p.part.key === 'head')) ?? boxOf(of('head'));
  const headBox = boxOf(of('head')) ?? { x0: torso.x0, y0: torso.y0 - 6, x1: torso.x1, y1: torso.y0 };
  const cx = (torso.x0 + torso.x1) / 2;
  const pivots = {} as Record<LimbKey, Pt>;
  const lens = {} as Record<LimbKey, number>;
  const has = {} as Record<LimbKey, boolean>;
  const side = {} as Record<LimbKey, 1 | -1>;
  for (const k of ['armL', 'armR', 'legL', 'legR'] as const) {
    const b = boxOf(of(k));
    has[k] = !!b;
    const bb = b ?? { x0: cx - 1, y0: k.startsWith('arm') ? torso.y0 + 1 : torso.y1, x1: cx + 1, y1: k.startsWith('arm') ? torso.y1 : 0 };
    pivots[k] = { x: (bb.x0 + bb.x1) / 2, y: bb.y0 };
    lens[k] = Math.max(2, bb.y1 - bb.y0);
    side[k] = pivots[k].x >= cx ? 1 : -1;
  }
  // Mirror-symmetric pairs: if both sit on one side (an oddly built rig), split them anyway.
  if (side.armL === side.armR) side.armL = (-side.armR) as 1 | -1;
  if (side.legL === side.legR) side.legL = (-side.legR) as 1 | -1;
  has.head = of('head').length > 0;
  const hb = headOnly ?? headBox;
  pivots.head = { x: (hb.x0 + hb.x1) / 2, y: hb.y1 };
  lens.head = Math.max(2, hb.y1 - hb.y0);
  side.head = 1;
  const hip = has.legL || has.legR ? { x: (pivots.legL.x + pivots.legR.x) / 2, y: Math.min(pivots.legL.y, pivots.legR.y) } : { x: cx, y: torso.y1 };
  const g: RigGeom = { parts: ordered, pivots, hip, has, lens, side, headBox, torsoBox: torso, height: Math.max(8, all.y1 - all.y0) };
  geomCache.set(rig, g);
  return g;
}

// ---------------------------------------------------------------------------
// Transforms (local, unscaled): body lean about the hip, then each limb about its pivot.
// ---------------------------------------------------------------------------

function rot(p: Pt, c: Pt, a: number): Pt {
  const s = Math.sin(a);
  const k = Math.cos(a);
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  return { x: c.x + dx * k - dy * s, y: c.y + dx * s + dy * k };
}

const leansWithBody = (k: LimbKey) => k === 'armL' || k === 'armR' || k === 'head';

/** Where a limb's end (hand, foot, top of head) sits, in local unscaled space. */
export function limbEnd(geom: RigGeom, pose: Pose, k: LimbKey): Pt {
  const pv = geom.pivots[k];
  const L = pose.limbs[k];
  const len = geom.lens[k] * (k === 'head' ? L.s * pose.headH : L.s);
  const dir = k === 'head' ? -1 : 1;
  const end = rot({ x: pv.x, y: pv.y + dir * len }, pv, L.a);
  return leansWithBody(k) ? rot(end, geom.hip, pose.lean) : end;
}

/** Inverse of limbEnd: point a limb at a local point (angle and stretch from where the end was dragged). */
export function aimLimb(geom: RigGeom, pose: Pose, k: LimbKey, target: Pt): Limb {
  const q = leansWithBody(k) ? rot(target, geom.hip, -pose.lean) : target;
  const pv = geom.pivots[k];
  const vx = q.x - pv.x;
  const vy = q.y - pv.y;
  const restAngle = k === 'head' ? -Math.PI / 2 : Math.PI / 2;
  let a = Math.atan2(vy, vx) - restAngle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  const reach = Math.hypot(vx, vy) / (geom.lens[k] * (k === 'head' ? pose.headH : 1));
  const s = k === 'head' ? Math.min(HEAD_MAX, Math.max(HEAD_MIN, reach)) : Math.min(STRETCH_MAX, Math.max(STRETCH_MIN, reach));
  return { a, s };
}

/** The point the lean handle sits on (top of the torso). */
export function leanHandle(geom: RigGeom, pose: Pose): Pt {
  return rot({ x: (geom.torsoBox.x0 + geom.torsoBox.x1) / 2, y: geom.torsoBox.y0 }, geom.hip, pose.lean);
}

export function aimLean(geom: RigGeom, target: Pt): number {
  const a = Math.atan2(target.y - geom.hip.y, target.x - geom.hip.x) + Math.PI / 2;
  return Math.max(-1.2, Math.min(1.2, a));
}

/** Local -> stage, and back. A puppet sits at (x, y) feet, scaled, maybe mirrored. */
export interface Placement {
  x: number;
  y: number;
  scale: number;
  facing: 1 | -1;
}
export const toStage = (pl: Placement, p: Pt): Pt => ({ x: pl.x + p.x * pl.scale * pl.facing, y: pl.y + p.y * pl.scale });
export const toLocal = (pl: Placement, p: Pt): Pt => ({ x: (p.x - pl.x) / (pl.scale * pl.facing), y: (p.y - pl.y) / pl.scale });

/** Every handle of a puppet in stage space. */
export function handles(geom: RigGeom, pose: Pose, pl: Placement): { key: HandleKey; x: number; y: number }[] {
  const out: { key: HandleKey; x: number; y: number }[] = [];
  const tc = rot({ x: (geom.torsoBox.x0 + geom.torsoBox.x1) / 2, y: (geom.torsoBox.y0 + geom.torsoBox.y1) / 2 }, geom.hip, pose.lean);
  out.push({ key: 'move', ...toStage(pl, tc) });
  out.push({ key: 'lean', ...toStage(pl, leanHandle(geom, pose)) });
  for (const k of LIMBS) if (geom.has[k]) out.push({ key: k, ...toStage(pl, limbEnd(geom, pose, k)) });
  return out;
}

// ---------------------------------------------------------------------------
// Presets and dice
// ---------------------------------------------------------------------------

export type PoseId = 'rest' | 'victory' | 'flex' | 'dance' | 'panic' | 'ballet' | 'hero' | 'kick' | 'wave';
export const POSE_IDS: PoseId[] = ['victory', 'dance', 'flex', 'panic', 'ballet', 'hero', 'kick', 'wave', 'rest'];

/** Raise (0 down .. PI up, outward) per limb, stretch, lean, head tilt and size. */
const PRESETS: Record<PoseId, { arms: [number, number, number?, number?]; legs: [number, number, number?, number?]; lean?: number; head?: [number, number] }> = {
  rest: { arms: [0, 0], legs: [0, 0] },
  victory: { arms: [2.6, 2.6], legs: [0.3, 0.3], head: [0, 1.05] },
  flex: { arms: [1.65, 1.65, 0.85, 0.85], legs: [0.35, 0.35], head: [0, 1.12] },
  dance: { arms: [2.8, 0.9], legs: [0.55, -0.15], lean: 0.2, head: [-0.22, 1] },
  panic: { arms: [2.95, 2.95, 1.35, 1.35], legs: [0.65, 0.65], head: [0.1, 1.3] },
  ballet: { arms: [2.9, 2.9, 1.1, 1.1], legs: [0, 1.65, 1, 1.1], lean: -0.15, head: [0.15, 1] },
  hero: { arms: [0.25, 3.05, 1, 1.15], legs: [0.38, 0.38], lean: 0.08, head: [-0.12, 1.05] },
  kick: { arms: [1.25, 0.8], legs: [0.1, 1.75, 1, 1.25], lean: -0.22, head: [0.2, 1] },
  wave: { arms: [0.12, 2.4], legs: [0.05, 0.05], head: [0.18, 1] },
};

export function presetPose(geom: RigGeom, id: PoseId, base: Pose = restPose()): Pose {
  const pr = PRESETS[id];
  const p = clonePose(base);
  const raise = (k: LimbKey, r: number) => -geom.side[k] * r;
  // Left in the preset is whichever limb sits on screen-left, so presets read the same on every rig.
  const armLeft: LimbKey = geom.side.armL < 0 ? 'armL' : 'armR';
  const armRight: LimbKey = armLeft === 'armL' ? 'armR' : 'armL';
  const legLeft: LimbKey = geom.side.legL < 0 ? 'legL' : 'legR';
  const legRight: LimbKey = legLeft === 'legL' ? 'legR' : 'legL';
  p.limbs[armLeft] = { a: raise(armLeft, pr.arms[0]), s: pr.arms[2] ?? 1 };
  p.limbs[armRight] = { a: raise(armRight, pr.arms[1]), s: pr.arms[3] ?? 1 };
  p.limbs[legLeft] = { a: raise(legLeft, pr.legs[0]), s: pr.legs[2] ?? 1 };
  p.limbs[legRight] = { a: raise(legRight, pr.legs[1]), s: pr.legs[3] ?? 1 };
  p.lean = pr.lean ?? 0;
  p.limbs.head = { a: pr.head?.[0] ?? 0, s: pr.head?.[1] ?? 1 };
  return p;
}

/** The funny-picture dice: a random pose, sometimes rubbery, sometimes with a pulled face. */
export function randomPose(geom: RigGeom, rng: () => number): Pose {
  const p = restPose();
  const big = () => (rng() < 0.3 ? 1.4 + rng() * 1.2 : 0.8 + rng() * 0.45);
  for (const k of ['armL', 'armR'] as const) p.limbs[k] = { a: -geom.side[k] * rng() * 3.1, s: big() };
  for (const k of ['legL', 'legR'] as const) p.limbs[k] = { a: -geom.side[k] * (rng() * 2.1 - 0.4), s: rng() < 0.2 ? 1.3 + rng() * 0.9 : 0.85 + rng() * 0.35 };
  p.lean = (rng() - 0.5) * 0.8;
  p.limbs.head = { a: (rng() - 0.5) * 1, s: rng() < 0.35 ? 1.3 + rng() * 0.9 : 0.8 + rng() * 0.4 };
  p.headW = 0.7 + rng() * 0.9;
  p.headH = 0.7 + rng() * 0.9;
  if (rng() < 0.5) p.mesh = faceMesh(geom, rng() < 0.5 ? 'bulge' : 'melt');
  return p;
}

export type FaceId = 'reset' | 'wide' | 'tall' | 'bulge' | 'melt' | 'pinch';
export const FACE_IDS: FaceId[] = ['wide', 'tall', 'bulge', 'melt', 'pinch', 'reset'];

/** A mesh for a face preset (offsets only; wide/tall change headW/headH instead, see applyFace). */
export function faceMesh(geom: RigGeom, id: FaceId): number[] {
  const m = new Array(MESH_N * MESH_N * 2).fill(0);
  const w = geom.headBox.x1 - geom.headBox.x0;
  const h = geom.headBox.y1 - geom.headBox.y0;
  for (let j = 0; j < MESH_N; j += 1)
    for (let i = 0; i < MESH_N; i += 1) {
      const u = i / (MESH_N - 1) - 0.5;
      const v = j / (MESH_N - 1) - 0.5;
      const k = (j * MESH_N + i) * 2;
      if (id === 'bulge') {
        const f = Math.max(0, 0.5 - Math.hypot(u, v)) * 1.4;
        m[k] = u * w * f;
        m[k + 1] = v * h * f;
      } else if (id === 'melt') {
        const f = Math.max(0, v + 0.1);
        m[k] = u * w * f * 0.8;
        m[k + 1] = h * f * f * 1.3;
      } else if (id === 'pinch') {
        const f = Math.max(0, 0.55 - Math.hypot(u, v));
        m[k] = -u * w * f;
        m[k + 1] = -v * h * f * 0.6;
      }
    }
  return m;
}

export function applyFace(geom: RigGeom, pose: Pose, id: FaceId): Pose {
  const p = clonePose(pose);
  if (id === 'reset') {
    p.headW = 1;
    p.headH = 1;
    p.mesh = new Array(MESH_N * MESH_N * 2).fill(0);
  } else if (id === 'wide') {
    p.headW = Math.min(2.4, p.headW * 1.35);
    p.headH = Math.max(0.5, p.headH * 0.85);
  } else if (id === 'tall') {
    p.headH = Math.min(2.4, p.headH * 1.35);
    p.headW = Math.max(0.5, p.headW * 0.85);
  } else p.mesh = faceMesh(geom, id);
  return p;
}

/**
 * Pull one face mesh point by (dx, dy) head pixels; neighbours follow with a soft falloff so a pull
 * reads like rubber, not a single spike. Returns new offsets.
 */
export function pullMesh(mesh: number[], i: number, j: number, dx: number, dy: number): number[] {
  const out = [...mesh];
  for (let jj = 0; jj < MESH_N; jj += 1)
    for (let ii = 0; ii < MESH_N; ii += 1) {
      const d = Math.hypot(ii - i, jj - j);
      const f = d === 0 ? 1 : d < 1.5 ? 0.45 : d < 2.3 ? 0.15 : 0;
      if (!f) continue;
      const k = (jj * MESH_N + ii) * 2;
      out[k] += dx * f;
      out[k + 1] += dy * f;
    }
  return out;
}

/** Face mesh point positions in local unscaled space (before the head transform), for hit tests. */
export function meshPoints(geom: RigGeom, pose: Pose): Pt[] {
  const hb = geom.headBox;
  const pts: Pt[] = [];
  for (let j = 0; j < MESH_N; j += 1)
    for (let i = 0; i < MESH_N; i += 1) {
      const k = (j * MESH_N + i) * 2;
      pts.push({ x: hb.x0 + (i / (MESH_N - 1)) * (hb.x1 - hb.x0) + pose.mesh[k], y: hb.y0 + (j / (MESH_N - 1)) * (hb.y1 - hb.y0) + pose.mesh[k + 1] });
    }
  return pts;
}

/** Apply the head transform (rotation + size about the neck, then the body lean) to a head-space point. */
export function headToLocal(geom: RigGeom, pose: Pose, p: Pt): Pt {
  const pv = geom.pivots.head;
  const L = pose.limbs.head;
  const scaled = { x: pv.x + (p.x - pv.x) * pose.headW * L.s, y: pv.y + (p.y - pv.y) * pose.headH * L.s };
  return rot(rot(scaled, pv, L.a), geom.hip, pose.lean);
}

export function localToHead(geom: RigGeom, pose: Pose, p: Pt): Pt {
  const pv = geom.pivots.head;
  const L = pose.limbs.head;
  const r = rot(rot(p, geom.hip, -pose.lean), pv, -L.a);
  return { x: pv.x + (r.x - pv.x) / (pose.headW * L.s), y: pv.y + (r.y - pv.y) / (pose.headH * L.s) };
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------

const HEAD_K = 8;
const headBakes = new WeakMap<SpriteRig, WeakMap<SpritePalette, HTMLCanvasElement>>();

function headBake(rig: SpriteRig, palette: SpritePalette, geom: RigGeom): HTMLCanvasElement {
  let byPal = headBakes.get(rig);
  if (!byPal) {
    byPal = new WeakMap();
    headBakes.set(rig, byPal);
  }
  const hit = byPal.get(palette);
  if (hit) return hit;
  const hb = geom.headBox;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil((hb.x1 - hb.x0) * HEAD_K));
  c.height = Math.max(1, Math.ceil((hb.y1 - hb.y0) * HEAD_K));
  const ctx = c.getContext('2d')!;
  for (const p of geom.parts) {
    if (p.group !== 'head') continue;
    ctx.fillStyle = palette[p.part.color];
    ctx.fillRect((p.x - hb.x0) * HEAD_K, (p.y - hb.y0) * HEAD_K, p.w * HEAD_K, p.h * HEAD_K);
  }
  byPal.set(palette, c);
  return c;
}

/** Affine-map one source triangle of `img` onto a destination triangle. */
function texTri(ctx: CanvasRenderingContext2D, img: HTMLCanvasElement, s: [Pt, Pt, Pt], d: [Pt, Pt, Pt]) {
  const [s0, s1, s2] = s;
  const [d0, d1, d2] = d;
  const den = (s1.x - s0.x) * (s2.y - s0.y) - (s2.x - s0.x) * (s1.y - s0.y);
  if (Math.abs(den) < 1e-6) return;
  const a = ((d1.x - d0.x) * (s2.y - s0.y) - (d2.x - d0.x) * (s1.y - s0.y)) / den;
  const b = ((d1.y - d0.y) * (s2.y - s0.y) - (d2.y - d0.y) * (s1.y - s0.y)) / den;
  const c = ((d2.x - d0.x) * (s1.x - s0.x) - (d1.x - d0.x) * (s2.x - s0.x)) / den;
  const dd = ((d2.y - d0.y) * (s1.x - s0.x) - (d1.y - d0.y) * (s2.x - s0.x)) / den;
  const e = d0.x - a * s0.x - c * s0.y;
  const f = d0.y - b * s0.x - dd * s0.y;
  // Grow the clip a hair so neighbouring triangles leave no hairline seams.
  const cx = (d0.x + d1.x + d2.x) / 3;
  const cy = (d0.y + d1.y + d2.y) / 3;
  const g = (p: Pt) => ({ x: p.x + Math.sign(p.x - cx) * 0.35, y: p.y + Math.sign(p.y - cy) * 0.35 });
  ctx.save();
  ctx.beginPath();
  const [g0, g1, g2] = [g(d0), g(d1), g(d2)];
  ctx.moveTo(g0.x, g0.y);
  ctx.lineTo(g1.x, g1.y);
  ctx.lineTo(g2.x, g2.y);
  ctx.closePath();
  ctx.clip();
  ctx.transform(a, b, c, dd, e, f);
  ctx.drawImage(img, 0, 0);
  ctx.restore();
}

function drawHead(ctx: CanvasRenderingContext2D, rig: SpriteRig, palette: SpritePalette, geom: RigGeom, pose: Pose) {
  const img = headBake(rig, palette, geom);
  const hb = geom.headBox;
  const W = hb.x1 - hb.x0;
  const H = hb.y1 - hb.y0;
  const dst = meshPoints(geom, pose);
  const src: Pt[] = [];
  for (let j = 0; j < MESH_N; j += 1) for (let i = 0; i < MESH_N; i += 1) src.push({ x: (i / (MESH_N - 1)) * W * HEAD_K, y: (j / (MESH_N - 1)) * H * HEAD_K });
  // Head space -> local: the dst points are in head space; apply the head transform on the context.
  const pv = geom.pivots.head;
  const L = pose.limbs.head;
  ctx.save();
  ctx.translate(geom.hip.x, geom.hip.y);
  ctx.rotate(pose.lean);
  ctx.translate(-geom.hip.x, -geom.hip.y);
  ctx.translate(pv.x, pv.y);
  ctx.rotate(L.a);
  ctx.scale(pose.headW * L.s, pose.headH * L.s);
  ctx.translate(-pv.x, -pv.y);
  for (let j = 0; j < MESH_N - 1; j += 1)
    for (let i = 0; i < MESH_N - 1; i += 1) {
      const a = j * MESH_N + i;
      const b = a + 1;
      const c = a + MESH_N;
      const d = c + 1;
      texTri(ctx, img, [src[a], src[b], src[d]], [dst[a], dst[b], dst[d]]);
      texTri(ctx, img, [src[a], src[d], src[c]], [dst[a], dst[d], dst[c]]);
    }
  ctx.restore();
}

/** Draw a posed puppet with its feet at (pl.x, pl.y). */
export function drawPuppet(ctx: CanvasRenderingContext2D, rig: SpriteRig, palette: SpritePalette, pose: Pose, pl: Placement, opts: { shadow?: boolean; outline?: string } = {}) {
  const geom = rigGeom(rig);
  ctx.save();
  ctx.translate(pl.x, pl.y);
  if (opts.shadow !== false) {
    const g = ctx.createRadialGradient(0, 0, 1, 0, 0, geom.height * pl.scale * 0.32);
    g.addColorStop(0, 'rgba(0,0,0,0.38)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, geom.height * pl.scale * 0.32, geom.height * pl.scale * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.scale(pl.scale * pl.facing, pl.scale);
  let headDone = false;
  const drawPart = (p: RigGeom['parts'][number]) => {
    ctx.fillStyle = palette[p.part.color];
    if (p.part.key === 'aura') ctx.globalAlpha = AURA_ALPHA;
    // Overlap each rect by a fraction of a pixel so rotated parts never show cracks.
    ctx.fillRect(p.x - 0.06, p.y - 0.06, p.w + 0.12, p.h + 0.12);
  };
  for (const p of geom.parts) {
    if (p.group === 'head') {
      if (!headDone) {
        drawHead(ctx, rig, palette, geom, pose);
        headDone = true;
      }
      continue;
    }
    ctx.save();
    if (p.group === 'body' || p.group === 'armL' || p.group === 'armR') {
      ctx.translate(geom.hip.x, geom.hip.y);
      ctx.rotate(pose.lean);
      ctx.translate(-geom.hip.x, -geom.hip.y);
    }
    if (p.group !== 'body') {
      const pv = geom.pivots[p.group];
      const L = pose.limbs[p.group];
      ctx.translate(pv.x, pv.y);
      ctx.rotate(L.a);
      ctx.scale(1, L.s);
      ctx.translate(-pv.x, -pv.y);
    }
    drawPart(p);
    ctx.restore();
  }
  ctx.restore();
}
