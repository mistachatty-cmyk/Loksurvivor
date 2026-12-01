/**
 * BoothScreen -- the Lok Photo Booth. Pick a character (or two), pose every limb by dragging its handle,
 * pull the face like putty, scribble on top, stick stickers on, choose a backdrop and save the picture.
 *
 * Everything is procedural: the puppets are the game's own rigs (boothPuppet.ts), the backdrops and stickers
 * are painted in code (boothArt.ts). The album lives on the device (boothAlbum.ts); nothing is uploaded.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CHARACTERS, CHARACTERS_BY_ID } from '@/game/data/characters';
import { useT } from '@/lib/i18n';
import type { MessageKey } from '@/lib/i18n';
import { useMeta } from '@/game/state/metaStore';
import { activeSeason } from '@/game/data/seasonalPalette';
import { BG_IDS, BRUSH_COLORS, BRUSH_SIZES, STAGE_H, STAGE_W, STICKER_IDS, TEXT_STICKERS, backdrop, drawSticker, type BgId, type StickerId } from './boothArt';
import { ALBUM_MAX, addToAlbum, loadAlbum, loadLook, promptOfDay, saveLook, removeFromAlbum, type AlbumShot } from './boothAlbum';
import {
  FACE_IDS,
  POSE_IDS,
  aimLean,
  aimLimb,
  applyFace,
  clonePose,
  drawPuppet,
  handles,
  headToLocal,
  localToHead,
  meshPoints,
  presetPose,
  pullMesh,
  randomPose,
  restPose,
  rigGeom,
  toLocal,
  toStage,
  MESH_N,
  type FaceId,
  type HandleKey,
  type LimbKey,
  type Placement,
  type Pose,
  type PoseId,
  type RigGeom,
} from './boothPuppet';
import { lokPad } from '../../../../lib/lok-universe/src/gamepad';
import { CREAM, ESPRESSO, prefersReducedMotion } from './dropShared';
import { CreamCard } from './LobbyScreens';
import { press } from './press';

type Tool = 'pose' | 'face' | 'draw' | 'stickers' | 'scene' | 'album';
const TOOLS: Tool[] = ['pose', 'face', 'draw', 'stickers', 'scene', 'album'];
const MAX_ACTORS = 3;
const TARGET_HEIGHT = 380;

interface Actor {
  id: number;
  charId: string;
  pose: Pose;
  pl: Placement;
  base: number;
}

interface StickerItem {
  id: number;
  kind: StickerId;
  x: number;
  y: number;
  size: number;
  rot: number;
  text: string;
}

type Drag =
  | { kind: 'handle'; actor: number; key: HandleKey; dx: number; dy: number }
  | { kind: 'mesh'; actor: number; i: number; j: number }
  | { kind: 'stroke' }
  | { kind: 'sticker'; id: number; dx: number; dy: number }
  | null;

const geomCache = new Map<string, RigGeom>();
function geomOf(charId: string): RigGeom | null {
  const hit = geomCache.get(charId);
  if (hit) return hit;
  const def = CHARACTERS_BY_ID[charId];
  if (!def) return null;
  try {
    const g = rigGeom(def.rig);
    geomCache.set(charId, g);
    return g;
  } catch {
    return null;
  }
}

function newActor(id: number, charId: string, x: number): Actor {
  const g = geomOf(charId);
  const base = g ? TARGET_HEIGHT / Math.max(40, g.height) : 4;
  return { id, charId, pose: restPose(), pl: { x, y: 560, scale: base, facing: 1 }, base };
}

const DEFAULT_TEXT: Partial<Record<StickerId, MessageKey>> = { bubble: 'lokParty.booth.textBubble', burst: 'lokParty.booth.textBurst' };

// ---------------------------------------------------------------------------------------------- thumbs

function CharThumb({ charId }: { charId: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    const def = CHARACTERS_BY_ID[charId];
    const g = geomOf(charId);
    const ctx = c?.getContext('2d');
    if (!c || !ctx || !def || !g) return;
    ctx.clearRect(0, 0, c.width, c.height);
    drawPuppet(ctx, def.rig, def.palette, restPose(), { x: c.width / 2, y: c.height - 6, scale: (c.height - 14) / Math.max(40, g.height), facing: 1 }, { shadow: false });
  }, [charId]);
  return <canvas ref={ref} width={52} height={64} style={{ width: 52, height: 64 }} />;
}

function StickerThumb({ kind }: { kind: StickerId }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.save();
    ctx.translate(c.width / 2, c.height / 2);
    drawSticker(ctx, kind, 44, '', 0);
    ctx.restore();
  }, [kind]);
  return <canvas ref={ref} width={56} height={56} style={{ width: 56, height: 56 }} />;
}

function BgThumb({ bg, night }: { bg: BgId; night: boolean }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    ctx.drawImage(backdrop(bg, night), 0, 0, c.width, c.height);
  }, [bg, night]);
  return <canvas ref={ref} width={96} height={64} style={{ width: 96, height: 64, borderRadius: 6 }} />;
}

// ---------------------------------------------------------------------------------------------- screen

const chip = (on: boolean): React.CSSProperties => ({ background: on ? '#ffcf3c' : '#efe5d0', borderColor: ESPRESSO, color: ESPRESSO, boxShadow: on ? 'none' : `0 2px 0 ${ESPRESSO}` });
const CHIP = 'rounded-lg border-2 px-2.5 py-1.5 text-xs font-black active:translate-y-[2px]';

export function BoothScreen({ onBack, initialCharacter }: { onBack: () => void; initialCharacter: string }) {
  const t = useT();
  const tt = useCallback((k: string, v?: Record<string, unknown>) => t(k as MessageKey, v), [t]);
  const stageRef = useRef<HTMLCanvasElement | null>(null);
  const inkRef = useRef<HTMLCanvasElement | null>(null);
  const idRef = useRef(1);
  const dragRef = useRef<Drag>(null);
  const undoRef = useRef<ImageData[]>([]);
  const strokeRef = useRef<{ x: number; y: number } | null>(null);

  const [tool, setTool] = useState<Tool>('pose');
  const [actors, setActors] = useState<Actor[]>(() => [newActor(idRef.current++, initialCharacter, STAGE_W / 2)]);
  const [sel, setSel] = useState<number>(() => 1);
  const [stickers, setStickers] = useState<StickerItem[]>([]);
  const [selSticker, setSelSticker] = useState<number | null>(null);
  const { meta } = useMeta();
  // First visit: open on the season's backdrop (winter or autumn) when the Season overlay is on.
  const [look0] = useState(() => {
    const season = activeSeason(meta.seasonMode, new Date().getMonth() + 1);
    return loadLook(safeStore(), BG_IDS, season === 'winter' ? 'snow' : season === 'autumn' ? 'harvest' : 'studio');
  });
  const [bg, setBg] = useState<BgId>(look0.bg as BgId);
  const [night, setNight] = useState(look0.night);
  useEffect(() => saveLook(safeStore(), { bg, night }), [bg, night]);
  const [brush, setBrush] = useState(2);
  const [brushSize, setBrushSize] = useState(1);
  const [eraser, setEraser] = useState(false);
  const [album, setAlbum] = useState<AlbumShot[]>(() => loadAlbum(safeStore()));
  const [flash, setFlash] = useState(0);
  const [toast, setToast] = useState('');

  const actorsRef = useRef(actors);
  const stickersRef = useRef(stickers);
  const stateRef = useRef({ tool, sel, selSticker, bg, night });
  actorsRef.current = actors;
  stickersRef.current = stickers;
  stateRef.current = { tool, sel, selSticker, bg, night };

  const reduced = useMemo(() => prefersReducedMotion(), []);
  const prompt = useMemo(() => promptOfDay(new Date()), []);
  const characters = useMemo(() => CHARACTERS.filter((c) => geomOf(c.id)), []);

  // The ink layer is its own canvas so strokes, undo and clear never touch the scene.
  if (!inkRef.current && typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = STAGE_W;
    c.height = STAGE_H;
    inkRef.current = c;
  }

  const selActor = actors.find((a) => a.id === sel) ?? actors[0];
  const selStickerItem = stickers.find((s) => s.id === selSticker) ?? null;

  const patchActor = useCallback((id: number, fn: (a: Actor) => Actor) => setActors((list) => list.map((a) => (a.id === id ? fn(a) : a))), []);
  const say = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((m) => (m === msg ? '' : m)), 2200);
  }, []);

  // ---------------------------------------------------------------- drawing

  const paintStage = useCallback((ctx: CanvasRenderingContext2D, time: number, overlay: boolean, ratio: number) => {
    const st = stateRef.current;
    ctx.clearRect(0, 0, STAGE_W, STAGE_H);
    ctx.drawImage(backdrop(st.bg, st.night), 0, 0);
    const list = [...actorsRef.current].sort((a, b) => a.pl.y - b.pl.y);
    for (const a of list) {
      const def = CHARACTERS_BY_ID[a.charId];
      if (def) drawPuppet(ctx, def.rig, def.palette, a.pose, a.pl);
    }
    if (inkRef.current) ctx.drawImage(inkRef.current, 0, 0);
    for (const s of stickersRef.current) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      drawSticker(ctx, s.kind, s.size, s.text, time);
      if (overlay && s.id === st.selSticker) {
        ctx.strokeStyle = '#ffcf3c';
        ctx.lineWidth = 2 / ratio;
        ctx.setLineDash([6 / ratio, 5 / ratio]);
        ctx.strokeRect(-s.size / 2 - 4, -s.size / 2 - 4, s.size + 8, s.size + 8);
      }
      ctx.restore();
    }
    if (!overlay) return;
    const r = Math.max(9, 13 / ratio);
    if (st.tool === 'pose') {
      for (const a of actorsRef.current) {
        const g = geomOf(a.charId);
        if (!g) continue;
        const own = a.id === st.sel;
        for (const h of handles(g, a.pose, a.pl)) {
          ctx.beginPath();
          if (h.key === 'move') ctx.rect(h.x - r * 0.8, h.y - r * 0.8, r * 1.6, r * 1.6);
          else ctx.arc(h.x, h.y, h.key === 'lean' ? r * 0.8 : r, 0, Math.PI * 2);
          ctx.fillStyle = own ? (h.key === 'move' ? '#38f2ff' : h.key === 'lean' ? '#7cff6b' : '#ffcf3c') : 'rgba(255,255,255,0.45)';
          ctx.fill();
          ctx.lineWidth = 3 / ratio;
          ctx.strokeStyle = '#1a1020';
          ctx.stroke();
        }
      }
    } else if (st.tool === 'face') {
      const a = actorsRef.current.find((x) => x.id === st.sel);
      const g = a && geomOf(a.charId);
      if (a && g) {
        const pts = meshPoints(g, a.pose);
        pts.forEach((p) => {
          const q = toStage(a.pl, headToLocal(g, a.pose, p));
          ctx.beginPath();
          ctx.arc(q.x, q.y, r * 0.6, 0, Math.PI * 2);
          ctx.fillStyle = '#ff3fd2';
          ctx.fill();
          ctx.lineWidth = 2 / ratio;
          ctx.strokeStyle = '#1a1020';
          ctx.stroke();
        });
      }
    }
  }, []);

  useEffect(() => {
    const c = stageRef.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    let raf = 0;
    const t0 = performance.now();
    const loop = (now: number) => {
      const ratio = c.clientWidth > 0 ? c.clientWidth / STAGE_W : 1;
      paintStage(ctx, reduced ? 0 : (now - t0) / 1000, true, ratio);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [paintStage, reduced]);

  // Controller: the right stick slides the selected character, LB and RB switch character, Y is Surprise me.
  // (The left stick and A still move through the buttons, as on every Lok Party menu.)
  const padRef = useRef({ sel, order: [] as number[], surprise: () => {} });
  useEffect(() => {
    const off = lokPad.subscribe((f) => {
      const p = padRef.current;
      if (f.pressed.has('lb') || f.pressed.has('rb')) {
        const i = p.order.indexOf(p.sel);
        const step = f.pressed.has('rb') ? 1 : -1;
        const next = p.order[(i + step + p.order.length) % p.order.length];
        if (next !== undefined) setSel(next);
      }
      if (f.pressed.has('y')) p.surprise();
      if (Math.abs(f.rx) > 0.2 || Math.abs(f.ry) > 0.2) {
        patchActor(p.sel, (a) => ({ ...a, pl: { ...a.pl, x: Math.min(STAGE_W - 20, Math.max(20, a.pl.x + f.rx * 9)), y: Math.min(STAGE_H - 4, Math.max(120, a.pl.y + f.ry * 9)) } }));
      }
    });
    return off;
  }, [patchActor]);

  // ---------------------------------------------------------------- pointer

  const stagePoint = (e: React.PointerEvent) => {
    const c = stageRef.current!;
    const r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * STAGE_W) / r.width, y: ((e.clientY - r.top) * STAGE_H) / r.height, ratio: r.width / STAGE_W };
  };

  const inkCtx = () => inkRef.current!.getContext('2d')!;
  const drawStroke = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const ctx = inkCtx();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = BRUSH_SIZES[brushSize];
    ctx.globalCompositeOperation = eraser ? 'destination-out' : 'source-over';
    ctx.strokeStyle = BRUSH_COLORS[brush];
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x + 0.01, to.y + 0.01);
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
  };

  const onDown = (e: React.PointerEvent) => {
    const p = stagePoint(e);
    const reach = Math.max(22, 30 / p.ratio);
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    if (tool === 'pose') {
      const order = [...actors].sort((a, b) => (a.id === sel ? -1 : b.id === sel ? 1 : 0));
      let best: { actor: Actor; key: HandleKey; hx: number; hy: number; d: number } | null = null;
      for (const a of order) {
        const g = geomOf(a.charId);
        if (!g) continue;
        for (const h of handles(g, a.pose, a.pl)) {
          const d = Math.hypot(h.x - p.x, h.y - p.y) - (a.id === sel ? 6 : 0);
          if (d < reach && (!best || d < best.d)) best = { actor: a, key: h.key, hx: h.x, hy: h.y, d };
        }
      }
      if (best) {
        setSel(best.actor.id);
        dragRef.current = { kind: 'handle', actor: best.actor.id, key: best.key, dx: best.actor.pl.x - p.x, dy: best.actor.pl.y - p.y };
        return;
      }
      for (const a of order) {
        const g = geomOf(a.charId);
        if (g && Math.abs(p.x - a.pl.x) < g.height * a.pl.scale * 0.3 && p.y < a.pl.y + 10 && p.y > a.pl.y - g.height * a.pl.scale) {
          setSel(a.id);
          return;
        }
      }
    } else if (tool === 'face' && selActor) {
      const g = geomOf(selActor.charId);
      if (!g) return;
      let best = -1;
      let bd = reach * 1.1;
      meshPoints(g, selActor.pose).forEach((m, idx) => {
        const q = toStage(selActor.pl, headToLocal(g, selActor.pose, m));
        const d = Math.hypot(q.x - p.x, q.y - p.y);
        if (d < bd) {
          bd = d;
          best = idx;
        }
      });
      if (best >= 0) dragRef.current = { kind: 'mesh', actor: selActor.id, i: best % MESH_N, j: Math.floor(best / MESH_N) };
    } else if (tool === 'draw') {
      const ink = inkCtx();
      undoRef.current.push(ink.getImageData(0, 0, STAGE_W, STAGE_H));
      if (undoRef.current.length > 8) undoRef.current.shift();
      dragRef.current = { kind: 'stroke' };
      strokeRef.current = { x: p.x, y: p.y };
      drawStroke(p, p);
    } else if (tool === 'stickers') {
      for (let i = stickers.length - 1; i >= 0; i -= 1) {
        const s = stickers[i];
        if (Math.hypot(p.x - s.x, p.y - s.y) < s.size * 0.55) {
          setSelSticker(s.id);
          dragRef.current = { kind: 'sticker', id: s.id, dx: s.x - p.x, dy: s.y - p.y };
          return;
        }
      }
      setSelSticker(null);
    }
  };

  const onMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const p = stagePoint(e);
    if (d.kind === 'stroke') {
      if (strokeRef.current) drawStroke(strokeRef.current, p);
      strokeRef.current = { x: p.x, y: p.y };
    } else if (d.kind === 'sticker') {
      setStickers((list) => list.map((s) => (s.id === d.id ? { ...s, x: Math.min(STAGE_W, Math.max(0, p.x + d.dx)), y: Math.min(STAGE_H, Math.max(0, p.y + d.dy)) } : s)));
    } else if (d.kind === 'handle') {
      patchActor(d.actor, (a) => {
        const g = geomOf(a.charId);
        if (!g) return a;
        if (d.key === 'move') return { ...a, pl: { ...a.pl, x: Math.min(STAGE_W - 20, Math.max(20, p.x + d.dx)), y: Math.min(STAGE_H - 4, Math.max(120, p.y + d.dy)) } };
        const local = toLocal(a.pl, p);
        const pose = clonePose(a.pose);
        if (d.key === 'lean') pose.lean = aimLean(g, local);
        else pose.limbs[d.key as LimbKey] = aimLimb(g, a.pose, d.key as LimbKey, local);
        return { ...a, pose };
      });
    } else if (d.kind === 'mesh') {
      patchActor(d.actor, (a) => {
        const g = geomOf(a.charId);
        if (!g) return a;
        const cur = meshPoints(g, a.pose)[d.j * MESH_N + d.i];
        const target = localToHead(g, a.pose, toLocal(a.pl, p));
        const pose = clonePose(a.pose);
        pose.mesh = pullMesh(a.pose.mesh, d.i, d.j, target.x - cur.x, target.y - cur.y);
        return { ...a, pose };
      });
    }
  };

  const onUp = () => {
    dragRef.current = null;
    strokeRef.current = null;
  };

  // ---------------------------------------------------------------- actions

  const setPoseFor = (fn: (g: RigGeom, a: Actor) => Pose) => {
    if (!selActor) return;
    const g = geomOf(selActor.charId);
    if (!g) return;
    patchActor(selActor.id, (a) => ({ ...a, pose: fn(g, a) }));
  };

  const addSticker = (kind: StickerId) => {
    const id = idRef.current++;
    const k = DEFAULT_TEXT[kind];
    setStickers((list) => [...list, { id, kind, x: STAGE_W / 2 + (Math.random() - 0.5) * 160, y: 150 + Math.random() * 80, size: kind === 'bubble' || kind === 'burst' ? 200 : 110, rot: (Math.random() - 0.5) * 0.4, text: k ? tt(k) : '' }]);
    setSelSticker(id);
  };

  const changeCharacter = (charId: string) => {
    if (!selActor) return;
    patchActor(selActor.id, (a) => {
      const fresh = newActor(a.id, charId, a.pl.x);
      return { ...fresh, pl: { ...fresh.pl, y: a.pl.y, facing: a.pl.facing } };
    });
  };

  const addActor = () => {
    if (actors.length >= MAX_ACTORS) return;
    const id = idRef.current++;
    const x = [STAGE_W * 0.3, STAGE_W * 0.7, STAGE_W * 0.5][actors.length] ?? STAGE_W / 2;
    const pick = characters[Math.floor(Math.random() * characters.length)]?.id ?? initialCharacter;
    setActors((list) => [...list, newActor(id, pick, x)]);
    setSel(id);
  };

  const removeActor = () => {
    if (actors.length <= 1 || !selActor) return;
    const rest = actors.filter((a) => a.id !== selActor.id);
    setActors(rest);
    setSel(rest[0].id);
  };

  const undo = () => {
    const snap = undoRef.current.pop();
    if (snap) inkCtx().putImageData(snap, 0, 0);
  };
  const clearInk = () => {
    const ink = inkCtx();
    undoRef.current.push(ink.getImageData(0, 0, STAGE_W, STAGE_H));
    ink.clearRect(0, 0, STAGE_W, STAGE_H);
  };

  /** The finished picture: the scene without handles, plus a small stamp. */
  const snapshot = (): HTMLCanvasElement => {
    const out = document.createElement('canvas');
    out.width = STAGE_W;
    out.height = STAGE_H;
    const ctx = out.getContext('2d')!;
    paintStage(ctx, 0, false, 1);
    ctx.save();
    ctx.font = '900 20px system-ui, sans-serif';
    ctx.textAlign = 'right';
    const label = tt('lokParty.booth.stamp');
    const w = ctx.measureText(label).width + 22;
    ctx.fillStyle = 'rgba(26,16,32,0.72)';
    ctx.beginPath();
    ctx.roundRect(STAGE_W - w - 14, STAGE_H - 46, w, 32, 8);
    ctx.fill();
    ctx.fillStyle = '#ffcf3c';
    ctx.fillText(label, STAGE_W - 25, STAGE_H - 23);
    ctx.restore();
    return out;
  };

  const saveShot = () => {
    const full = snapshot();
    const small = document.createElement('canvas');
    small.width = 480;
    small.height = 320;
    small.getContext('2d')!.drawImage(full, 0, 0, 480, 320);
    const shot: AlbumShot = { id: `${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`, at: Date.now(), src: small.toDataURL('image/jpeg', 0.78) };
    setAlbum((a) => addToAlbum(safeStore(), a, shot));
    setFlash((n) => n + 1);
    say(tt('lokParty.booth.saved'));
  };

  const download = (src?: string) => {
    const a = document.createElement('a');
    a.href = src ?? snapshot().toDataURL('image/png');
    a.download = `lok-photo-booth-${Date.now()}.${src ? 'jpg' : 'png'}`;
    a.click();
  };

  const share = () => {
    const full = snapshot();
    full.toBlob(async (blob) => {
      if (!blob) return;
      const file = new File([blob], 'lok-photo-booth.png', { type: 'image/png' });
      try {
        if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: tt('lokParty.booth.title') });
        else download();
      } catch {
        /* the person closed the share sheet */
      }
    }, 'image/png');
  };

  const surprise = () => {
    const rnd = Math.random;
    setActors((list) =>
      list.map((a) => {
        const g = geomOf(a.charId);
        return g ? { ...a, pose: randomPose(g, rnd) } : a;
      }),
    );
    setBg(BG_IDS[Math.floor(rnd() * BG_IDS.length)]);
    setNight(rnd() < 0.3);
  };

  padRef.current = { sel, order: actors.map((a) => a.id), surprise };

  // ---------------------------------------------------------------- ui

  const tabLabel = (k: Tool) => tt(`lokParty.booth.tab.${k}`);

  return (
    <div className="absolute inset-0 overflow-y-auto" style={{ background: 'radial-gradient(ellipse at 50% 10%, #2a1d5c 0%, #07061a 72%)' }}>
      <div className="mx-auto flex min-h-full max-w-6xl flex-col gap-3 p-3">
        <div className="flex items-center justify-between gap-2">
          <button type="button" {...press(onBack)} className="rounded-lg border border-white/30 px-4 py-2 text-sm font-bold">
            {tt('lokParty.drop.back')}
          </button>
          <div className="text-center">
            <div className="font-mono text-[10px] uppercase tracking-[.3em] text-cyan-300">{tt('lokParty.title')}</div>
            <h1 className="text-xl font-black tracking-tight">{tt('lokParty.booth.title')}</h1>
          </div>
          <button type="button" {...press(surprise)} className="rounded-lg border-2 px-3 py-2 text-sm font-black active:translate-y-[2px]" style={{ background: '#ff3fd2', borderColor: ESPRESSO, color: ESPRESSO, boxShadow: `0 2px 0 ${ESPRESSO}` }}>
            {tt('lokParty.booth.surprise')}
          </button>
        </div>

        <div className="rounded-xl border border-amber-300/50 px-3 py-2 text-center text-sm" style={{ background: '#1a1238' }}>
          <span className="font-black text-amber-200">{tt('lokParty.booth.promptLabel')}</span> <span className="text-white/90">{tt(`lokParty.booth.prompt.${prompt}`)}</span>
        </div>

        <div className="flex flex-1 flex-col gap-3 lg:flex-row">
          <div className="relative w-full lg:flex-1">
            <canvas
              ref={stageRef}
              width={STAGE_W}
              height={STAGE_H}
              role="img"
              aria-label={tt('lokParty.booth.stageLabel')}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              className="w-full rounded-xl border-[3px]"
              style={{ aspectRatio: `${STAGE_W} / ${STAGE_H}`, borderColor: ESPRESSO, touchAction: 'none', cursor: tool === 'draw' ? 'crosshair' : 'grab', boxShadow: '0 6px 0 rgba(0,0,0,0.5)' }}
            />
            {flash ? <div key={flash} className="pointer-events-none absolute inset-0 rounded-xl bg-white" style={{ animation: reduced ? 'none' : 'lokBoothFlash 380ms ease-out forwards' }} /> : null}
            {toast ? <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/80 px-4 py-1.5 text-sm font-bold text-amber-200">{toast}</div> : null}
            <style>{'@keyframes lokBoothFlash{from{opacity:.9}to{opacity:0}}'}</style>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" {...press(saveShot)} className="rounded-xl border-[3px] px-4 py-2 text-sm font-black active:translate-y-[3px]" style={{ background: '#7cff6b', borderColor: ESPRESSO, color: ESPRESSO, boxShadow: `0 3px 0 ${ESPRESSO}` }}>
                {tt('lokParty.booth.save')}
              </button>
              <button type="button" {...press(share)} className="rounded-xl border-[3px] px-4 py-2 text-sm font-black active:translate-y-[3px]" style={{ background: '#38f2ff', borderColor: ESPRESSO, color: ESPRESSO, boxShadow: `0 3px 0 ${ESPRESSO}` }}>
                {tt('lokParty.booth.share')}
              </button>
              <button type="button" {...press(() => download())} className="rounded-xl border-[3px] px-4 py-2 text-sm font-black active:translate-y-[3px]" style={{ background: '#ffcf3c', borderColor: ESPRESSO, color: ESPRESSO, boxShadow: `0 3px 0 ${ESPRESSO}` }}>
                {tt('lokParty.booth.download')}
              </button>
            </div>
          </div>

          <div className="w-full lg:w-[22rem]">
            <div className="mb-2 flex flex-wrap gap-1.5">
              {TOOLS.map((k) => (
                <button key={k} type="button" {...press(() => setTool(k))} aria-pressed={tool === k} className={CHIP} style={chip(tool === k)}>
                  {tabLabel(k)}
                </button>
              ))}
            </div>
            <CreamCard>
              {tool === 'pose' ? (
                <div className="flex flex-col gap-3">
                  <p className="text-xs opacity-80">{tt('lokParty.booth.poseHint')}</p>
                  <p className="text-xs opacity-80">{tt('lokParty.booth.padHint')}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {POSE_IDS.map((id: PoseId) => (
                      <button key={id} type="button" {...press(() => setPoseFor((g, a) => presetPose(g, id, a.pose)))} className={CHIP} style={chip(false)}>
                        {tt(`lokParty.booth.pose.${id}`)}
                      </button>
                    ))}
                    <button type="button" {...press(() => setPoseFor((g) => randomPose(g, Math.random)))} className={CHIP} style={{ ...chip(false), background: '#ff9a2f' }}>
                      {tt('lokParty.booth.dice')}
                    </button>
                  </div>
                  {selActor ? (
                    <label className="text-xs font-bold">
                      {tt('lokParty.booth.size')}
                      <input type="range" min={0.5} max={2} step={0.05} value={selActor.pl.scale / selActor.base} onChange={(e) => patchActor(selActor.id, (a) => ({ ...a, pl: { ...a.pl, scale: a.base * Number(e.target.value) } }))} className="mt-1 w-full" />
                    </label>
                  ) : null}
                  <div className="flex flex-wrap gap-1.5">
                    <button type="button" {...press(() => selActor && patchActor(selActor.id, (a) => ({ ...a, pl: { ...a.pl, facing: a.pl.facing === 1 ? -1 : 1 } })))} className={CHIP} style={chip(false)}>
                      {tt('lokParty.booth.flip')}
                    </button>
                    <button type="button" {...press(() => selActor && patchActor(selActor.id, (a) => ({ ...a, pose: restPose() })))} className={CHIP} style={chip(false)}>
                      {tt('lokParty.booth.resetPose')}
                    </button>
                  </div>
                </div>
              ) : null}

              {tool === 'face' ? (
                <div className="flex flex-col gap-3">
                  <p className="text-xs opacity-80">{tt('lokParty.booth.faceHint')}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {FACE_IDS.map((id: FaceId) => (
                      <button key={id} type="button" {...press(() => setPoseFor((g, a) => applyFace(g, a.pose, id)))} className={CHIP} style={chip(false)}>
                        {tt(`lokParty.booth.face.${id}`)}
                      </button>
                    ))}
                  </div>
                  {selActor ? (
                    <>
                      <label className="text-xs font-bold">
                        {tt('lokParty.booth.faceWidth')}
                        <input type="range" min={0.5} max={2.4} step={0.05} value={selActor.pose.headW} onChange={(e) => patchActor(selActor.id, (a) => ({ ...a, pose: { ...clonePose(a.pose), headW: Number(e.target.value) } }))} className="mt-1 w-full" />
                      </label>
                      <label className="text-xs font-bold">
                        {tt('lokParty.booth.faceHeight')}
                        <input type="range" min={0.5} max={2.4} step={0.05} value={selActor.pose.headH} onChange={(e) => patchActor(selActor.id, (a) => ({ ...a, pose: { ...clonePose(a.pose), headH: Number(e.target.value) } }))} className="mt-1 w-full" />
                      </label>
                    </>
                  ) : null}
                </div>
              ) : null}

              {tool === 'draw' ? (
                <div className="flex flex-col gap-3">
                  <p className="text-xs opacity-80">{tt('lokParty.booth.drawHint')}</p>
                  <div className="flex flex-wrap gap-2">
                    {BRUSH_COLORS.map((c, i) => (
                      <button key={c} type="button" {...press(() => { setBrush(i); setEraser(false); })} aria-label={tt('lokParty.booth.color', { n: i + 1 })} aria-pressed={!eraser && brush === i} className="h-8 w-8 rounded-full border-[3px]" style={{ background: c, borderColor: !eraser && brush === i ? '#ff3fd2' : ESPRESSO }} />
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {BRUSH_SIZES.map((s, i) => (
                      <button key={s} type="button" {...press(() => setBrushSize(i))} aria-label={tt('lokParty.booth.brushSize', { n: i + 1 })} aria-pressed={brushSize === i} className="flex h-9 w-9 items-center justify-center rounded-lg border-2" style={chip(brushSize === i)}>
                        <span className="rounded-full" style={{ width: Math.min(24, s + 2), height: Math.min(24, s + 2), background: ESPRESSO }} />
                      </button>
                    ))}
                    <button type="button" {...press(() => setEraser((v) => !v))} aria-pressed={eraser} className={CHIP} style={chip(eraser)}>
                      {tt('lokParty.booth.eraser')}
                    </button>
                    <button type="button" {...press(undo)} className={CHIP} style={chip(false)}>
                      {tt('lokParty.booth.undo')}
                    </button>
                    <button type="button" {...press(clearInk)} className={CHIP} style={chip(false)}>
                      {tt('lokParty.booth.clear')}
                    </button>
                  </div>
                </div>
              ) : null}

              {tool === 'stickers' ? (
                <div className="flex flex-col gap-3">
                  <p className="text-xs opacity-80">{tt('lokParty.booth.stickerHint')}</p>
                  <div className="grid grid-cols-4 gap-1.5">
                    {STICKER_IDS.map((k) => (
                      <button key={k} type="button" {...press(() => addSticker(k))} aria-label={tt(`lokParty.booth.sticker.${k}`)} title={tt(`lokParty.booth.sticker.${k}`)} className="flex items-center justify-center rounded-lg border-2 active:scale-95" style={{ background: '#efe5d0', borderColor: ESPRESSO }}>
                        <StickerThumb kind={k} />
                      </button>
                    ))}
                  </div>
                  {selStickerItem ? (
                    <div className="flex flex-col gap-2 rounded-lg border-2 p-2" style={{ borderColor: ESPRESSO, background: '#efe5d0' }}>
                      {TEXT_STICKERS.includes(selStickerItem.kind) ? (
                        <input
                          type="text"
                          maxLength={24}
                          value={selStickerItem.text}
                          aria-label={tt('lokParty.booth.textLabel')}
                          onChange={(e) => setStickers((list) => list.map((s) => (s.id === selStickerItem.id ? { ...s, text: e.target.value } : s)))}
                          className="w-full rounded-md border-2 px-2 py-1 text-sm font-bold"
                          style={{ borderColor: ESPRESSO, background: CREAM, color: ESPRESSO }}
                        />
                      ) : null}
                      <div className="flex flex-wrap gap-1.5">
                        <button type="button" {...press(() => setStickers((l) => l.map((s) => (s.id === selStickerItem.id ? { ...s, size: Math.min(420, s.size * 1.2) } : s))))} className={CHIP} style={chip(false)}>
                          {tt('lokParty.booth.bigger')}
                        </button>
                        <button type="button" {...press(() => setStickers((l) => l.map((s) => (s.id === selStickerItem.id ? { ...s, size: Math.max(40, s.size / 1.2) } : s))))} className={CHIP} style={chip(false)}>
                          {tt('lokParty.booth.smaller')}
                        </button>
                        <button type="button" {...press(() => setStickers((l) => l.map((s) => (s.id === selStickerItem.id ? { ...s, rot: s.rot + 0.3 } : s))))} className={CHIP} style={chip(false)}>
                          {tt('lokParty.booth.turn')}
                        </button>
                        <button type="button" {...press(() => { setStickers((l) => l.filter((s) => s.id !== selStickerItem.id)); setSelSticker(null); })} className={CHIP} style={{ ...chip(false), background: '#ff7a7a' }}>
                          {tt('lokParty.booth.remove')}
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {tool === 'scene' ? (
                <div className="flex flex-col gap-3">
                  <div>
                    <div className="mb-1 text-xs font-black uppercase tracking-widest">{tt('lokParty.booth.backdrop')}</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {BG_IDS.map((id) => (
                        <button key={id} type="button" {...press(() => setBg(id))} aria-pressed={bg === id} aria-label={tt(`lokParty.booth.bg.${id}`)} className="flex flex-col items-center rounded-lg border-2 p-1 active:scale-95" style={{ borderColor: bg === id ? '#ff3fd2' : ESPRESSO, background: '#efe5d0' }}>
                          <BgThumb bg={id} night={night} />
                          <span className="mt-0.5 text-[10px] font-bold leading-tight">{tt(`lokParty.booth.bg.${id}`)}</span>
                        </button>
                      ))}
                    </div>
                    <div className="mt-2 flex gap-1.5">
                      <button type="button" {...press(() => setNight(false))} aria-pressed={!night} className={CHIP} style={chip(!night)}>
                        {tt('lokParty.booth.day')}
                      </button>
                      <button type="button" {...press(() => setNight(true))} aria-pressed={night} className={CHIP} style={chip(night)}>
                        {tt('lokParty.booth.night')}
                      </button>
                    </div>
                  </div>
                  <div>
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <div className="text-xs font-black uppercase tracking-widest">{tt('lokParty.booth.cast', { n: actors.length, max: MAX_ACTORS })}</div>
                      <div className="flex gap-1.5">
                        <button type="button" {...press(addActor)} disabled={actors.length >= MAX_ACTORS} className={CHIP} style={{ ...chip(false), opacity: actors.length >= MAX_ACTORS ? 0.4 : 1 }}>
                          {tt('lokParty.booth.addBuddy')}
                        </button>
                        <button type="button" {...press(removeActor)} disabled={actors.length <= 1} className={CHIP} style={{ ...chip(false), opacity: actors.length <= 1 ? 0.4 : 1 }}>
                          {tt('lokParty.booth.removeActor')}
                        </button>
                      </div>
                    </div>
                    <div className="mb-1 flex gap-1.5">
                      {actors.map((a, i) => (
                        <button key={a.id} type="button" {...press(() => setSel(a.id))} aria-pressed={a.id === selActor?.id} className={CHIP} style={chip(a.id === selActor?.id)}>
                          {tt('lokParty.booth.actorN', { n: i + 1 })}
                        </button>
                      ))}
                    </div>
                    <div className="grid max-h-56 grid-cols-4 gap-1 overflow-y-auto rounded-lg border-2 p-1" style={{ borderColor: ESPRESSO, background: '#efe5d0' }}>
                      {characters.map((c) => (
                        <button key={c.id} type="button" {...press(() => changeCharacter(c.id))} aria-label={c.name} aria-pressed={selActor?.charId === c.id} title={c.name} className="flex items-center justify-center rounded-md border-2 active:scale-95" style={{ borderColor: selActor?.charId === c.id ? '#ff3fd2' : 'transparent' }}>
                          <CharThumb charId={c.id} />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : null}

              {tool === 'album' ? (
                <div className="flex flex-col gap-2">
                  <div className="text-xs font-black uppercase tracking-widest">{tt('lokParty.booth.album', { n: album.length, max: ALBUM_MAX })}</div>
                  {album.length === 0 ? <p className="text-sm opacity-80">{tt('lokParty.booth.albumEmpty')}</p> : null}
                  <div className="grid grid-cols-2 gap-2">
                    {album.map((s) => (
                      <div key={s.id} className="rounded-lg border-2 p-1" style={{ borderColor: ESPRESSO, background: '#efe5d0' }}>
                        <img src={s.src} alt={tt('lokParty.booth.albumShot')} className="w-full rounded" />
                        <div className="mt-1 flex gap-1">
                          <button type="button" {...press(() => download(s.src))} className={CHIP} style={chip(false)}>
                            {tt('lokParty.booth.download')}
                          </button>
                          <button type="button" {...press(() => setAlbum((a) => removeFromAlbum(safeStore(), a, s.id)))} className={CHIP} style={{ ...chip(false), background: '#ff7a7a' }}>
                            {tt('lokParty.booth.remove')}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                  <p className="text-[11px] opacity-70">{tt('lokParty.booth.albumNote')}</p>
                </div>
              ) : null}
            </CreamCard>
          </div>
        </div>
      </div>
    </div>
  );
}

function safeStore(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}
