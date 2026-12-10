import { useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '@/lib/i18n';
import { GameIcon } from './GameIcon';
import { CLIPS, DIRECTIONS, REQUIRED_FRAMES, RIG_FAMILIES, STYLE_FAMILIES, STUDIO_SIZE, approvalCount, approveStudioClip, approveStudioFrame, copyStudioClipToDirections, copyStudioFrameToClip, editStudioAppearance, editStudioFrame, emptyStudioFrameCount, generateBlankStudioProject, generateStudioProject, paintStudioBrush, paintStudioLine, projectFromForgedOperator, seedEmptyStudioFrames, studioErrors, transformStudioPixel, type ClipName, type Direction, type StudioProject } from '@/game/studio/v3Project';
import type { ForgedOperator } from '@/game/data/operatorForge';
import { listStudioDrafts, saveStudioDraft } from '@/game/studio/v3Store';
import { lokClient } from '@/lib/lokClient';
import { useAuth } from '@/state/authStore';
import { CommunityGalleryV3 } from './CommunityGalleryV3';
import { StudioJourney } from './StudioJourney';

type Tool = 'pen' | 'erase' | 'fill' | 'select';
const CONTROL = 'min-h-10 rounded-lg border border-white/20 bg-[#111d2b] px-3 py-2 text-xs font-semibold text-slate-100 transition-colors hover:border-cyan-300/60 hover:bg-[#1a2b3b] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-200 disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none';
const PRIMARY = 'min-h-10 rounded-lg border border-cyan-300/50 bg-cyan-300 px-4 py-2 text-xs font-black text-slate-950 transition-colors hover:bg-cyan-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-200 disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none';
const PIXEL_SCALE = 14;
let queuedDeviceWrite: Promise<void> = Promise.resolve();
function queueDeviceWrite(project: StudioProject): Promise<void> {
  const write = queuedDeviceWrite.then(() => saveStudioDraft(project));
  queuedDeviceWrite = write.catch(() => {});
  return write;
}
interface ActiveStroke {
  pointerId: number;
  working: StudioProject;
  last: [number, number];
  direction: Direction;
  clip: ClipName;
  frameIndex: number;
  layerId: string;
  color: number;
  size: number;
  erase: boolean;
}

function paint(canvas: HTMLCanvasElement, project: StudioProject, direction: Direction, clip: ClipName, frameIndex: number, onion: boolean, grid: boolean) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  canvas.width = STUDIO_SIZE * PIXEL_SCALE;
  canvas.height = STUDIO_SIZE * PIXEL_SCALE;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const frames = project.views[direction][clip];
  const draw = (index: number, alpha: number) => {
    const frame = frames[index];
    if (!frame) return;
    ctx.globalAlpha = alpha;
    for (const layer of [...project.layers].sort((a, b) => a.order - b.order)) {
      if (!layer.visible) continue;
      for (const [x, y, color] of frame.layers[layer.id] ?? []) {
        ctx.fillStyle = project.palette[color] ?? '#ffffff';
        const [px, py] = transformStudioPixel(frame, layer, x, y);
        ctx.fillRect(px * PIXEL_SCALE, py * PIXEL_SCALE, PIXEL_SCALE, PIXEL_SCALE);
      }
    }
  };
  if (onion && frameIndex > 0) draw(frameIndex - 1, 0.2);
  draw(frameIndex, 1);
  if (grid) {
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let index = 0; index <= STUDIO_SIZE; index++) {
      const position = index * PIXEL_SCALE + 0.5;
      ctx.moveTo(position, 0); ctx.lineTo(position, canvas.height);
      ctx.moveTo(0, position); ctx.lineTo(canvas.width, position);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

export function CharacterStudioV3({ operatorSources, enemySources, v2Operators, initialProject }: { operatorSources: { id: string; name: string }[]; enemySources: { id: string; name: string }[]; v2Operators: ForgedOperator[]; initialProject?: StudioProject | null }) {
  const t = useT();
  const { session } = useAuth();
  const [project, setProject] = useState<StudioProject | null>(initialProject ?? null);
  const [drafts, setDrafts] = useState<StudioProject[]>([]);
  const [cloudDrafts, setCloudDrafts] = useState<{ project: StudioProject; revision: number }[]>([]);
  const [kind, setKind] = useState<'operator' | 'enemy'>('operator');
  const [sourceId, setSourceId] = useState(initialProject?.sourceId ?? operatorSources[0]?.id ?? '');
  const [seed, setSeed] = useState('616');
  const [prompt, setPrompt] = useState('');
  const [rigFamily, setRigFamily] = useState<(typeof RIG_FAMILIES)[number]>('humanoid');
  const [styleFamily, setStyleFamily] = useState<(typeof STYLE_FAMILIES)[number]>('creepy');
  const [direction, setDirection] = useState<Direction>('S');
  const [clip, setClip] = useState<ClipName>('idle');
  const [frameIndex, setFrameIndex] = useState(0);
  const [layerId, setLayerId] = useState(initialProject?.layers[0]?.id ?? 'layer-0');
  const [color, setColor] = useState(3);
  const [brushSize, setBrushSize] = useState(1);
  const [pixelX, setPixelX] = useState(0);
  const [pixelY, setPixelY] = useState(0);
  const [grid, setGrid] = useState(true);
  const [tool, setTool] = useState<Tool>('pen');
  const [selection, setSelection] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const [onion, setOnion] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [message, setMessage] = useState('');
  const [deviceSave, setDeviceSave] = useState<'pending' | 'saving' | 'saved' | 'error'>('pending');
  const [showGuide, setShowGuide] = useState(true);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [layerNameDraft, setLayerNameDraft] = useState('');
  const [past, setPast] = useState<StudioProject[]>([]);
  const [future, setFuture] = useState<StudioProject[]>([]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const activeStroke = useRef<ActiveStroke | null>(null);
  const selectionPointer = useRef<number | null>(null);
  const latestProject = useRef<StudioProject | null>(null);
  const autoSaveTimer = useRef<number | null>(null);
  const sources = kind === 'operator' ? operatorSources : enemySources;
  const selectedLayerName = project?.layers.find((layer) => layer.id === layerId)?.name ?? '';
  const errors = useMemo(() => project ? studioErrors(project) : [], [project]);
  const approvedFrames = useMemo(() => project ? approvalCount(project) : 0, [project]);
  const emptyFrames = useMemo(() => project ? emptyStudioFrameCount(project) : 0, [project]);
  const firstPoseHasArt = useMemo(() => project ? Object.values(project.views.S.idle[0]?.layers ?? {}).some((pixels) => pixels.length > 0) : false, [project]);
  const recentDraft = useMemo(() => [...drafts].sort((a, b) => b.updatedAt - a.updatedAt)[0], [drafts]);
  const reviewFrames = useMemo(() => project ? DIRECTIONS.flatMap((view) => (Object.keys(CLIPS) as ClipName[]).flatMap((animation) =>
    project.views[view][animation].map((frame, index) => ({ direction: view, clip: animation, index, approved: frame.approved })).filter((frame) => !frame.approved))) : [], [project]);
  const complete = errors.length === 0 && approvedFrames === REQUIRED_FRAMES;

  useEffect(() => { setLayerNameDraft(selectedLayerName); }, [layerId, selectedLayerName]);

  useEffect(() => { queuedDeviceWrite.then(() => listStudioDrafts()).then(setDrafts).catch(() => setMessage('IndexedDB is unavailable on this device.')); }, []);
  useEffect(() => {
    latestProject.current = project;
    if (!project) return;
    setDeviceSave('pending');
    autoSaveTimer.current = window.setTimeout(() => { autoSaveTimer.current = null; void persistDeviceDraft(project).catch(() => {}); }, 700);
    return () => { if (autoSaveTimer.current !== null) window.clearTimeout(autoSaveTimer.current); autoSaveTimer.current = null; };
  }, [project]);
  useEffect(() => {
    const saveWhenHidden = () => {
      const latest = activeStroke.current?.working ?? latestProject.current;
      if (!document.hidden || !latest) return;
      if (autoSaveTimer.current !== null) window.clearTimeout(autoSaveTimer.current);
      autoSaveTimer.current = null;
      void persistDeviceDraft(latest).catch(() => {});
    };
    document.addEventListener('visibilitychange', saveWhenHidden);
    return () => document.removeEventListener('visibilitychange', saveWhenHidden);
  }, []);
  useEffect(() => () => {
    const latest = activeStroke.current?.working ?? latestProject.current;
    if (latest) void queueDeviceWrite(latest).catch(() => {});
  }, []);
  useEffect(() => {
    if (!lokClient || !session) { setCloudDrafts([]); return; }
    void lokClient.from('gsix_studio_drafts').select('project,revision').eq('owner_id', session.user.id).then(({ data }) => {
      if (data) setCloudDrafts(data as { project: StudioProject; revision: number }[]);
    });
  }, [session?.user.id]);
  useEffect(() => {
    if (!canvas.current || !project) return;
    paint(canvas.current, project, direction, clip, frameIndex, onion, grid);
    if (selection) {
      const ctx = canvas.current.getContext('2d');
      if (ctx) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.setLineDash([4, 4]); ctx.strokeRect(Math.min(selection.x0, selection.x1) * PIXEL_SCALE + 1, Math.min(selection.y0, selection.y1) * PIXEL_SCALE + 1, (Math.abs(selection.x1 - selection.x0) + 1) * PIXEL_SCALE - 2, (Math.abs(selection.y1 - selection.y0) + 1) * PIXEL_SCALE - 2); ctx.setLineDash([]); }
    }
  }, [project, direction, clip, frameIndex, onion, grid, selection]);
  useEffect(() => {
    if (!playing || !project || document.hidden) return;
    const ms = project.views[direction][clip][frameIndex]?.ms ?? 130;
    const timer = window.setTimeout(() => setFrameIndex((index) => (index + 1) % CLIPS[clip]), ms);
    return () => window.clearTimeout(timer);
  }, [playing, project, direction, clip, frameIndex]);

  function persistDeviceDraft(next: StudioProject): Promise<void> {
    setDeviceSave('saving');
    const write = queueDeviceWrite(next);
    return write.then(() => {
      setDrafts((items) => [next, ...items.filter((item) => item.id !== next.id)].sort((a, b) => b.updatedAt - a.updatedAt));
      if (latestProject.current === next) setDeviceSave('saved');
    }, (error: unknown) => {
      if (latestProject.current?.id === next.id) setDeviceSave('error');
      throw error;
    });
  }
  function flushDeviceDraft(next: StudioProject): Promise<void> {
    if (autoSaveTimer.current !== null) window.clearTimeout(autoSaveTimer.current);
    autoSaveTimer.current = null;
    return persistDeviceDraft(next);
  }
  function change(next: StudioProject) { if (project) setPast((items) => [...items.slice(-19), project]); setFuture([]); setProject(next); }
  function openProject(next: StudioProject, note?: string) {
    activeStroke.current = null; selectionPointer.current = null; setPlaying(false);
    setProject(next); setPast([]); setFuture([]); setSelection(null);
    setShowGuide(true); setDeviceSave('pending');
    setDirection('S'); setClip('idle'); setFrameIndex(0); setLayerId(next.layers[0]?.id ?? 'layer-0');
    if (note) setMessage(note);
  }
  function openAccountProject(accountDraft: StudioProject) {
    const deviceDraft = drafts.find((item) => item.id === accountDraft.id);
    const newerDeviceDraft = deviceDraft && (deviceDraft.revision > accountDraft.revision || deviceDraft.updatedAt >= accountDraft.updatedAt);
    const selected = newerDeviceDraft ? deviceDraft : accountDraft;
    openProject(selected, newerDeviceDraft ? 'Opened the newer device draft. Your account copy remains available until you choose Save draft to account.' : 'Account draft opened and saved on this device.');
    setKind(selected.kind); setSourceId(selected.sourceId);
  }
  function create(blank = false) {
    if (!sourceId) { setMessage('Choose an unlocked source first.'); return; }
    const options = { id: crypto.randomUUID(), kind, sourceId, seed, prompt, rigFamily, styleFamily };
    const next = blank ? generateBlankStudioProject(options) : generateStudioProject(options);
    openProject(next, blank ? 'Blank 48 × 48 project ready. Draw one pose, then copy it into the other frames and directions.' : 'Generated frames are editable. Review and approve every frame before use.');
  }
  async function save(): Promise<boolean> {
    if (!project) return false;
    setSaving(true);
    try {
      try { await flushDeviceDraft(project); }
      catch { setMessage('Could not save this draft on this device.'); return false; }
      if (lokClient && session) {
        const existing = cloudDrafts.find((draft) => draft.project.id === project.id);
        const { data, error } = await lokClient.rpc('gsix_save_studio_draft', { p_project: project, p_expected_revision: existing?.revision ?? null });
        if (error) { setMessage(`Saved on this device. Account sync: ${error.message}`); return false; }
        const revision = Number((data as { revision?: number })?.revision ?? 1);
        setCloudDrafts((items) => [...items.filter((draft) => draft.project.id !== project.id), { project, revision }]);
        setMessage(complete ? 'Saved to your account. Creator badge and mailbox message are ready.' : 'Saved on this device and your account.');
      } else setMessage(session ? 'Draft saved on this device. Account sync is waiting for the shared connection.' : 'Draft saved on this device. Sign in to sync it.');
      return true;
    } catch (error) {
      setMessage(`Saved on this device. Account sync: ${error instanceof Error ? error.message : 'Connection failed'}`);
      return false;
    } finally { setSaving(false); }
  }
  async function leaveEditor() {
    if (!project) return;
    try { await flushDeviceDraft(activeStroke.current?.working ?? project); }
    catch { setMessage('Could not save this draft on this device. Stay in the editor and try again.'); return; }
    activeStroke.current = null; selectionPointer.current = null; setProject(null); setPast([]); setFuture([]); setSelection(null); setPlaying(false);
  }
  function nextUnreviewedFrame() {
    if (!reviewFrames.length) return;
    const currentPosition = DIRECTIONS.indexOf(direction) * REQUIRED_FRAMES / DIRECTIONS.length
      + (Object.keys(CLIPS) as ClipName[]).slice(0, (Object.keys(CLIPS) as ClipName[]).indexOf(clip)).reduce((sum, name) => sum + CLIPS[name], 0) + frameIndex;
    const positionOf = (frame: (typeof reviewFrames)[number]) => DIRECTIONS.indexOf(frame.direction) * REQUIRED_FRAMES / DIRECTIONS.length
      + (Object.keys(CLIPS) as ClipName[]).slice(0, (Object.keys(CLIPS) as ClipName[]).indexOf(frame.clip)).reduce((sum, name) => sum + CLIPS[name], 0) + frame.index;
    const next = reviewFrames.find((frame) => positionOf(frame) > currentPosition) ?? reviewFrames[0]!;
    setPlaying(false); setDirection(next.direction); setClip(next.clip); setFrameIndex(next.index);
  }
  async function submit() {
    if (!project || !complete || !lokClient || !session || submitting) return;
    setSubmitting(true);
    try {
      if (!await save()) return;
      const { error } = await lokClient.rpc('gsix_submit_creation', { p_draft_id: project.id, p_description: project.prompt });
      setMessage(error ? `Submission failed: ${error.message}` : 'Submitted for staff review. After approval, this creation can appear in the Survivor 616 and GSix community galleries.');
    } catch (error) { setMessage(`Submission failed: ${error instanceof Error ? error.message : 'Connection failed'}`); }
    finally { setSubmitting(false); }
  }
  function rotate(step: number) { setDirection(DIRECTIONS[(DIRECTIONS.indexOf(direction) + step + 8) % 8]!); }
  function moveLayer(dx: number, dy: number) { if (!project) return; change(editStudioFrame(project, direction, clip, frameIndex, (frame) => { const [x, y] = frame.offsets[layerId] ?? [0, 0]; frame.offsets[layerId] = [x + dx, y + dy]; })); }
  function rotateLayer(degrees: number) { if (!project) return; change(editStudioFrame(project, direction, clip, frameIndex, (frame) => { frame.rotations ??= {}; frame.rotations[layerId] = (frame.rotations[layerId] ?? 0) + degrees; })); }
  function changePivot(axis: 0 | 1, value: number) {
    if (!project || !Number.isFinite(value)) return;
    change(editStudioAppearance(project, (draft) => {
      const layer = draft.layers.find((item) => item.id === layerId);
      if (layer) layer.pivot[axis] = Math.max(0, Math.min(STUDIO_SIZE - 1, Math.round(value)));
    }));
  }
  function addLayer() {
    if (!project || project.layers.length >= 16) return;
    const id = `layer-${crypto.randomUUID()}`;
    change(editStudioAppearance(project, (draft) => {
      draft.layers.push({ id, name: `Layer ${draft.layers.length + 1}`, pivot: [24, 24], order: draft.layers.length, visible: true });
      for (const view of DIRECTIONS) for (const animation of Object.keys(CLIPS) as ClipName[]) for (const frame of draft.views[view][animation]) frame.layers[id] = [];
    }));
    setLayerId(id);
  }
  function renameLayer() {
    if (!project) return;
    const name = layerNameDraft.trim().slice(0, 32);
    if (!name || name === selectedLayerName) { setLayerNameDraft(selectedLayerName); return; }
    change(editStudioAppearance(project, (draft) => { const layer = draft.layers.find((item) => item.id === layerId); if (layer) layer.name = name; }));
  }
  function reorderLayer(step: number) {
    if (!project) return;
    const sorted = [...project.layers].sort((a, b) => a.order - b.order);
    const index = sorted.findIndex((layer) => layer.id === layerId);
    const neighbor = sorted[index + step];
    if (!neighbor) return;
    change(editStudioAppearance(project, (draft) => {
      const first = draft.layers.find((layer) => layer.id === layerId)!;
      const second = draft.layers.find((layer) => layer.id === neighbor.id)!;
      [first.order, second.order] = [second.order, first.order];
    }));
  }
  function removeLayer() {
    if (!project || project.layers.length <= 1) return;
    change(editStudioAppearance(project, (draft) => {
      draft.layers = draft.layers.filter((layer) => layer.id !== layerId);
      for (const view of DIRECTIONS) for (const animation of Object.keys(CLIPS) as ClipName[]) for (const frame of draft.views[view][animation]) {
        delete frame.layers[layerId]; delete frame.offsets[layerId];
        if (frame.rotations) delete frame.rotations[layerId];
      }
    }));
    setLayerId(project.layers.find((layer) => layer.id !== layerId)!.id);
  }
  function pointAt(target: HTMLCanvasElement, clientX: number, clientY: number): [number, number] | null {
    const bounds = target.getBoundingClientRect();
    const x = clientX - bounds.left; const y = clientY - bounds.top;
    if (x < 0 || y < 0 || x >= bounds.width || y >= bounds.height) return null;
    return [Math.floor(x * STUDIO_SIZE / bounds.width), Math.floor(y * STUDIO_SIZE / bounds.height)];
  }
  function brushOrigin(position: [number, number], size = brushSize): [number, number] {
    const maxOrigin = STUDIO_SIZE - size;
    return [
      Math.max(0, Math.min(maxOrigin, position[0] - Math.floor(size / 2))),
      Math.max(0, Math.min(maxOrigin, position[1] - Math.floor(size / 2))),
    ];
  }
  function beginStroke(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!project || activeStroke.current || selectionPointer.current !== null) return;
    const position = pointAt(event.currentTarget, event.clientX, event.clientY);
    if (!position) return;
    const actualTool = event.button === 2 || (event.pointerType === 'pen' && (event.button === 5 || (event.buttons & 32) !== 0)) ? 'erase' : tool;
    if (actualTool === 'select') {
      selectionPointer.current = event.pointerId;
      event.currentTarget.setPointerCapture(event.pointerId);
      setSelection({ x0: position[0], y0: position[1], x1: position[0], y1: position[1] });
      return;
    }
    const [left, top] = brushOrigin(position);
    setPixelX(left); setPixelY(top);
    if (actualTool === 'fill') { applyAt(position[0], position[1]); return; }
    if (!project.layers.find((layer) => layer.id === layerId)?.visible) { setMessage('Show this layer before drawing on it.'); return; }
    setPlaying(false);
    const working = editStudioFrame(project, direction, clip, frameIndex, (frame) => paintStudioBrush(frame, layerId, left, top, color, brushSize, actualTool === 'erase'));
    activeStroke.current = { pointerId: event.pointerId, working, last: [left, top], direction, clip, frameIndex, layerId, color, size: brushSize, erase: actualTool === 'erase' };
    event.currentTarget.setPointerCapture(event.pointerId);
    paint(event.currentTarget, working, direction, clip, frameIndex, onion, grid);
  }
  function extendStroke(event: React.PointerEvent<HTMLCanvasElement>) {
    const stroke = activeStroke.current;
    if (!stroke || stroke.pointerId !== event.pointerId) return;
    const coalesced = event.nativeEvent.getCoalescedEvents?.();
    const samples = coalesced?.length ? coalesced : [event.nativeEvent];
    let changed = false;
    for (const sample of samples) {
      const position = pointAt(event.currentTarget, sample.clientX, sample.clientY);
      if (!position) continue;
      const [left, top] = brushOrigin(position, stroke.size);
      if (left === stroke.last[0] && top === stroke.last[1]) continue;
      paintStudioLine(stroke.working.views[stroke.direction][stroke.clip][stroke.frameIndex]!, stroke.layerId, stroke.last[0], stroke.last[1], left, top, stroke.color, stroke.size, stroke.erase);
      stroke.last = [left, top]; changed = true;
    }
    if (changed) {
      setPixelX(stroke.last[0]); setPixelY(stroke.last[1]);
      paint(event.currentTarget, stroke.working, stroke.direction, stroke.clip, stroke.frameIndex, onion, grid);
    }
  }
  function finishStroke(event: React.PointerEvent<HTMLCanvasElement>) {
    if (selectionPointer.current === event.pointerId) { selectionPointer.current = null; return; }
    const stroke = activeStroke.current;
    if (!stroke || stroke.pointerId !== event.pointerId) return;
    extendStroke(event);
    activeStroke.current = null;
    change(stroke.working);
  }
  function moveSelection(dx: number, dy: number) {
    if (!project || !selection) return;
    const x0 = Math.min(selection.x0, selection.x1); const x1 = Math.max(selection.x0, selection.x1);
    const y0 = Math.min(selection.y0, selection.y1); const y1 = Math.max(selection.y0, selection.y1);
    change(editStudioFrame(project, direction, clip, frameIndex, (frame) => {
      frame.layers[layerId] = (frame.layers[layerId] ?? []).map(([x, y, color]) => x >= x0 && x <= x1 && y >= y0 && y <= y1 ? [Math.max(0, Math.min(47, x + dx)), Math.max(0, Math.min(47, y + dy)), color] : [x, y, color]);
    }));
    setSelection({ x0: x0 + dx, x1: x1 + dx, y0: y0 + dy, y1: y1 + dy });
  }
  function applyAt(x: number, y: number) {
    if (!project) return;
    if (tool === 'select') return;
    const current = project.views[direction][clip][frameIndex]?.layers[layerId] ?? [];
    if (tool === 'pen' || tool === 'erase') {
      const size = tool === 'pen' || tool === 'erase' ? brushSize : 1;
      const touched: [number, number][] = [];
      for (let py = y; py < y + size && py < STUDIO_SIZE; py++) for (let px = x; px < x + size && px < STUDIO_SIZE; px++) if (px >= 0 && py >= 0) touched.push([px, py]);
      if (touched.length && touched.every(([px, py]) => tool === 'pen'
        ? current.some((pixel) => pixel[0] === px && pixel[1] === py && pixel[2] === color)
        : !current.some((pixel) => pixel[0] === px && pixel[1] === py))) return;
    }
    change(editStudioFrame(project, direction, clip, frameIndex, (frame) => {
      const pixels = frame.layers[layerId] ?? [];
      if (tool === 'fill') {
        const map = new Map(pixels.map((pixel) => [`${pixel[0]},${pixel[1]}`, pixel[2]]));
        const target = map.get(`${x},${y}`) ?? -1;
        const queue: [number, number][] = [[x, y]];
        const visited = new Set<string>();
        while (queue.length && visited.size < 2304) {
          const [px, py] = queue.pop()!; const key = `${px},${py}`;
          if (px < 0 || py < 0 || px >= 48 || py >= 48 || visited.has(key) || (map.get(key) ?? -1) !== target) continue;
          visited.add(key); map.set(key, color);
          queue.push([px - 1, py], [px + 1, py], [px, py - 1], [px, py + 1]);
        }
        frame.layers[layerId] = [...map.entries()].map(([key, value]) => { const [px, py] = key.split(',').map(Number); return [px!, py!, value]; });
      } else paintStudioBrush(frame, layerId, x, y, color, brushSize, tool === 'erase');
    }));
  }
  if (!project) return <section className="mt-4 space-y-5 rounded-2xl border border-white/10 bg-[linear-gradient(155deg,#152637,#0c1420)] p-4 text-slate-100 shadow-[0_16px_50px_rgba(0,0,0,0.2)] sm:p-6" data-testid="studio-v3">
    <div><p className="text-[10px] font-black uppercase tracking-[0.25em] text-cyan-200">{t('studioV3.creatorLabStudioV3')}</p><h2 className="mt-1 text-2xl font-black sm:text-3xl">{t('studioV3.makeSomeoneOnlyYouCould')}</h2><p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300">{t('studioV3.sketchOnA4848')}</p><a className="mt-3 inline-block text-xs font-bold text-cyan-200 underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-200" href="#lok-originals">{t('studioV3.exploreThreeLokOriginalStarting')} <GameIcon name="arrowD" /></a></div>
    {recentDraft && <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-300/35 bg-cyan-300/10 p-4"><div><p className="text-[10px] font-black uppercase tracking-widest text-cyan-200">{t('studioV3.pickUpYourStory')}</p><h3 className="mt-1 font-black">{t('studioV3.continueYourLastCharacter')}</h3><p className="text-xs text-slate-300">{recentDraft.name} · {approvalCount(recentDraft)}/{REQUIRED_FRAMES} frames reviewed · saved on this device</p></div><button type="button" className={PRIMARY} onClick={() => { openProject(recentDraft); setKind(recentDraft.kind); setSourceId(recentDraft.sourceId); }}>{t('studioV3.continueEditing')}</button></div>}
    <div className="space-y-4 rounded-2xl border border-white/10 bg-[#0c1724]/80 p-4"><div><h3 className="text-lg font-black">{t('studioV3.startANewCharacter')}</h3><p className="text-xs text-slate-400">{t('studioV3.chooseAStartingKitAnd')}</p></div><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4"><label className="text-[11px] font-bold text-slate-300">{t('studioV3.kind')}<select aria-label={t('studioV3.kind')} className={`${CONTROL} mt-1 w-full`} value={kind} onChange={(event) => { const next = event.target.value as typeof kind; setKind(next); setSourceId((next === 'operator' ? operatorSources : enemySources)[0]?.id ?? ''); }}><option value="operator">{t('studioV3.operator')}</option><option value="enemy">{t('studioV3.enemyAppearance')}</option></select></label><label className="text-[11px] font-bold text-slate-300">{t('studioV3.sourceKit')}<select aria-label={t('studioV3.source')} className={`${CONTROL} mt-1 w-full`} value={sourceId} onChange={(event) => setSourceId(event.target.value)}>{sources.map((source) => <option key={source.id} value={source.id}>{source.name}</option>)}</select></label><label className="text-[11px] font-bold text-slate-300">{t('studioV3.bodyShape')}<select aria-label={t('studioV3.rigFamily')} className={`${CONTROL} mt-1 w-full`} value={rigFamily} onChange={(event) => setRigFamily(event.target.value as typeof rigFamily)}>{RIG_FAMILIES.map((family) => <option key={family}>{family}</option>)}</select></label><label className="text-[11px] font-bold text-slate-300">{t('studioV3.mood')}<select aria-label={t('studioV3.styleFamily')} className={`${CONTROL} mt-1 w-full`} value={styleFamily} onChange={(event) => setStyleFamily(event.target.value as typeof styleFamily)}>{STYLE_FAMILIES.map((style) => <option key={style}>{style}</option>)}</select></label></div><details className="text-xs text-slate-300"><summary className="cursor-pointer font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-200">{t('studioV3.optionalInspiration')}</summary><div className="mt-2 flex flex-wrap gap-2"><input aria-label={t('studioV3.seed')} className={CONTROL} value={seed} onChange={(event) => setSeed(event.target.value)} /><input aria-label={t('studioV3.promptChoices')} placeholder={t('studioV3.aFewDescriptiveWords')} className={`${CONTROL} min-w-0 flex-1`} value={prompt} onChange={(event) => setPrompt(event.target.value)} /></div></details><div className="grid gap-2 sm:grid-cols-2"><button type="button" aria-label={t('studioV3.generateEditableProject')} className="group min-h-28 rounded-xl border border-cyan-300/40 bg-cyan-300/10 p-4 text-left transition-colors hover:bg-cyan-300/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-200 motion-reduce:transition-none" onClick={() => create()}><span className="text-[10px] font-black uppercase tracking-widest text-cyan-200">{t('studioV3.01JumpIn')}</span><strong className="mt-2 block text-base">{t('studioV3.generateEditableProject')}</strong><span className="mt-1 block text-xs text-slate-300">{t('studioV3.beginWithPosesInEvery')}</span></button><button type="button" aria-label={t('studioV3.startWithBlankCanvas')} className="min-h-28 rounded-xl border border-violet-300/35 bg-violet-300/10 p-4 text-left transition-colors hover:bg-violet-300/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-200 motion-reduce:transition-none" onClick={() => create(true)}><span className="text-[10px] font-black uppercase tracking-widest text-violet-200">{t('studioV3.02FromScratch')}</span><strong className="mt-2 block text-base">{t('studioV3.startWithBlankCanvas')}</strong><span className="mt-1 block text-xs text-slate-300">{t('studioV3.placeTheFirstPixelAnd')}</span></button></div></div>
    {drafts.length > 0 && <div className="space-y-2"><h3 className="font-black">{t('studioV3.deviceDrafts')}</h3><div className="flex flex-wrap gap-2">{[...drafts].sort((a, b) => b.updatedAt - a.updatedAt).map((draft) => <button key={draft.id} type="button" className={CONTROL} onClick={() => { openProject(draft); setKind(draft.kind); setSourceId(draft.sourceId); }}>{draft.name} · {approvalCount(draft)}/{REQUIRED_FRAMES}</button>)}</div></div>}
    {v2Operators.length > 0 && <details className="rounded-xl border border-white/10 bg-white/[0.03] p-3"><summary className="cursor-pointer text-sm font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-200">{t('studioV3.bringAForgeV1v2Operator')}</summary><div className="mt-3 flex flex-wrap gap-2">{v2Operators.map((operator) => <button key={operator.id} type="button" className={CONTROL} onClick={() => { openProject(projectFromForgedOperator(operator, crypto.randomUUID()), 'Copied into a new v3 draft. Your original Forge design stays saved.'); }}>{operator.name}</button>)}</div></details>}
    {cloudDrafts.length > 0 && <div className="space-y-2"><h3 className="font-black">{t('studioV3.accountDrafts')}</h3><div className="flex flex-wrap gap-2">{cloudDrafts.map(({ project: draft }) => <button key={draft.id} type="button" className={CONTROL} onClick={() => openAccountProject(draft)}>{draft.name} · {approvalCount(draft)}/{REQUIRED_FRAMES}</button>)}</div></div>}
    <CommunityGalleryV3 operatorSourceId={operatorSources[0]?.id} enemySourceId={enemySources[0]?.id} onRemix={(draft) => { openProject(draft, 'Studio draft opened. Review all 192 frames before publishing.'); setKind(draft.kind); setSourceId(draft.sourceId); }} />
    {message && <p role="status">{message}</p>}
  </section>;
  const current = project.views[direction][clip][frameIndex]!;
  return <section className="mt-4 space-y-4 rounded-2xl border border-white/10 bg-[linear-gradient(160deg,#111b29,#0c1420)] p-3 text-slate-100 shadow-[0_16px_50px_rgba(0,0,0,0.2)] sm:p-5" data-testid="studio-v3-editor">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[10px] font-black uppercase tracking-[0.25em] text-cyan-200">{t('studioV3.creatorLabStudioV3')}</p><h2 className="mt-1 text-xl font-black sm:text-2xl">{t('studioV3.makeYourCharacter')}</h2></div><button type="button" className={CONTROL} onClick={() => { void leaveEditor(); }}>{t('studioV3.allDrafts')}</button></div>
    <div className="flex flex-wrap items-end gap-3"><label className="min-w-0 flex-1 text-[11px] font-bold uppercase tracking-wider text-slate-300">{t('studioV3.characterName')}<input aria-label={t('studioV3.creationName')} className={`${CONTROL} mt-1 block w-full min-w-0 text-sm normal-case tracking-normal sm:max-w-sm`} value={project.name} onChange={(event) => change({ ...project, name: event.target.value, approvalState: 'draft', updatedAt: Date.now() })} /></label><p role="status" className={`rounded-full border px-3 py-2 text-[11px] font-bold ${deviceSave === 'error' ? 'border-rose-400/50 bg-rose-400/10 text-rose-200' : 'border-emerald-300/30 bg-emerald-300/10 text-emerald-100'}`}>{deviceSave === 'saved' ? 'Saved on this device' : deviceSave === 'saving' ? 'Saving on this device…' : deviceSave === 'error' ? 'Device save failed. Use Save now to retry.' : 'Device save pending…'}</p></div>
    <div className="space-y-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-3"><div className="flex items-center justify-between gap-2"><p className="text-xs font-bold">{approvedFrames}/{REQUIRED_FRAMES} frames approved. {complete ? 'Ready to submit for staff review.' : 'Private draft.'}</p><span className="text-[10px] font-black uppercase tracking-wider text-cyan-200">{Math.round(approvedFrames / REQUIRED_FRAMES * 100)}%</span></div><div className="h-2 overflow-hidden rounded-full bg-[#07101b]" role="progressbar" aria-label={t('studioV3.frameReviewProgress')} aria-valuenow={approvedFrames} aria-valuemin={0} aria-valuemax={REQUIRED_FRAMES}><div className="h-full rounded-full bg-cyan-300 motion-reduce:transition-none" style={{ width: `${approvedFrames / REQUIRED_FRAMES * 100}%` }} /></div></div>
    <div className="flex flex-wrap items-center gap-2"><button type="button" className={CONTROL} onClick={() => rotate(-1)} aria-label={t('studioV3.previousDirection')}><GameIcon name="arrowL" /></button><strong className="min-w-16 text-center text-sm">Facing {direction}</strong><button type="button" className={CONTROL} onClick={() => rotate(1)} aria-label={t('studioV3.nextDirection')}><GameIcon name="arrowR" /></button><select aria-label={t('studioV3.animation')} className={CONTROL} value={clip} onChange={(event) => { setClip(event.target.value as ClipName); setFrameIndex(0); }}>{Object.keys(CLIPS).map((name) => <option key={name}>{name}</option>)}</select><button type="button" className={CONTROL} onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Play preview'}</button><label className="flex items-center gap-2 text-xs text-slate-300"><input type="checkbox" checked={onion} onChange={(event) => setOnion(event.target.checked)} /> {t('studioV3.onionSkin')}</label></div>
    <div className="grid gap-4 xl:grid-cols-[minmax(0,620px)_minmax(0,1fr)]"><div className="min-w-0 self-start rounded-2xl border border-cyan-300/25 bg-[#08121d] p-2 shadow-[inset_0_0_35px_rgba(23,93,114,0.12)] sm:p-3"><div className="mb-2 flex items-center justify-between gap-2"><p className="text-xs font-black uppercase tracking-wider text-cyan-100">{t('studioV3.pixelStage4848')}</p><span className={`rounded-full px-2 py-1 text-[10px] font-bold ${current.approved ? 'bg-emerald-300/15 text-emerald-100' : 'bg-amber-300/15 text-amber-100'}`}>{current.approved ? 'Reviewed' : 'Needs review'}</span></div><div className="flex justify-between text-[10px] text-slate-400"><span>Y <GameIcon name="arrowD" /></span><span>X <GameIcon name="arrowR" /> 0 · 8 · 16 · 24 · 32 · 40 · 47</span></div><canvas ref={canvas} className="aspect-square w-full rounded-lg border border-cyan-200/25 bg-[#161622] [image-rendering:pixelated] touch-none cursor-crosshair" onContextMenu={(event) => event.preventDefault()} onPointerDown={beginStroke} onPointerMove={(event) => { if (activeStroke.current?.pointerId === event.pointerId) { extendStroke(event); return; } const position = pointAt(event.currentTarget, event.clientX, event.clientY); if (selectionPointer.current === event.pointerId && position) setSelection((current) => current ? { ...current, x1: position[0], y1: position[1] } : null); else if (position) { const [left, top] = brushOrigin(position); setPixelX(left); setPixelY(top); } }} onPointerUp={finishStroke} onPointerCancel={finishStroke} onLostPointerCapture={finishStroke} aria-label={t('studioV3.48By48PixelArt')} role="application" /><p className="mt-2 text-[11px] leading-relaxed text-slate-400">{t('studioV3.drawWithAFingerMouse')}</p></div>
      <div className="min-w-0 space-y-4"><StudioJourney approvedFrames={approvedFrames} emptyFrames={emptyFrames} firstPoseHasArt={firstPoseHasArt} complete={complete} visible={showGuide} onToggle={() => setShowGuide((value) => !value)} onFirstPose={() => { setPlaying(false); setDirection('S'); setClip('idle'); setFrameIndex(0); }} onSeed={() => { const next = seedEmptyStudioFrames(project, 'S', 'idle', 0); if (next !== project) change(next); }} onNextReview={nextUnreviewedFrame} />
        <section aria-label={t('studioV3.directionAndAnimationProgress')} className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3"><div><h3 className="text-sm font-black">{t('studioV3.exploreEveryAngle')}</h3><p className="text-[11px] text-slate-400">{t('studioV3.chooseADirectionThenAn')}</p></div><div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8 lg:grid-cols-4 xl:grid-cols-8">{DIRECTIONS.map((view) => <button key={view} type="button" aria-label={`View ${view} direction`} aria-pressed={direction === view} onClick={() => { setPlaying(false); setDirection(view); setFrameIndex(0); }} className={`min-h-12 rounded-lg border px-1 py-1 text-center transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-200 motion-reduce:transition-none ${direction === view ? 'border-cyan-200 bg-cyan-300/20 text-cyan-100' : 'border-white/10 bg-[#0e1926] text-slate-300 hover:border-cyan-300/40'}`}><span className="block text-xs font-black">{view}</span><span className="block text-[10px]">{(Object.keys(CLIPS) as ClipName[]).reduce((count, name) => count + project.views[view][name].filter((frame) => frame.approved).length, 0)}/24</span></button>)}</div><div className="flex flex-wrap gap-1.5">{(Object.keys(CLIPS) as ClipName[]).map((name) => <button key={name} type="button" aria-pressed={clip === name} onClick={() => { setPlaying(false); setClip(name); setFrameIndex(0); }} className={`min-h-10 rounded-lg border px-2 py-1 text-xs font-bold capitalize transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-200 motion-reduce:transition-none ${clip === name ? 'border-cyan-200 bg-cyan-300/20 text-cyan-100' : 'border-white/10 bg-[#0e1926] text-slate-300 hover:border-cyan-300/40'}`}>{name} <span className="text-[10px] opacity-75">{project.views[direction][name].filter((frame) => frame.approved).length}/{CLIPS[name]}</span></button>)}</div></section>
        <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3"><h3 className="text-sm font-black">Draw & color</h3><div className="flex flex-wrap gap-1.5">{(['pen', 'erase', 'fill', 'select'] as Tool[]).map((name) => <button key={name} type="button" aria-pressed={tool === name} className={`${CONTROL} capitalize ${tool === name ? 'border-cyan-200 bg-cyan-300/20 text-cyan-100' : ''}`} onClick={() => setTool(name)}>{name}</button>)}</div>
        <div className="space-y-2 border border-border p-2"><p className="text-xs font-bold">{t('studioV3.pixelMap4848')}</p><p className="text-[10px] text-muted-foreground">{t('studioV3.topleftOriginXAcrossY')}</p><label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={grid} onChange={(event) => setGrid(event.target.checked)} />{t('studioV3.showPixelGrid')}</label><div className="flex gap-2"><label className="text-xs">X<input aria-label={t('studioV3.pixelX')} type="number" min={0} max={47} className={`${CONTROL} w-20`} value={pixelX} onChange={(event) => setPixelX(Math.max(0, Math.min(47, Number(event.target.value) || 0)))} /></label><label className="text-xs">Y<input aria-label={t('studioV3.pixelY')} type="number" min={0} max={47} className={`${CONTROL} w-20`} value={pixelY} onChange={(event) => setPixelY(Math.max(0, Math.min(47, Number(event.target.value) || 0)))} /></label><button type="button" className={CONTROL} onClick={() => applyAt(pixelX, pixelY)}>{t('studioV3.placeAtXy')}</button></div><label className="block text-xs">Brush size · {brushSize}px<input aria-label={t('studioV3.brushSize')} type="range" min={1} max={8} value={brushSize} onChange={(event) => setBrushSize(Number(event.target.value))} className="block w-full" /><span className="text-muted-foreground">{t('studioV3.1PxDetail4Px')}</span></label></div>
        <div className="space-y-2"><p className="text-xs font-bold">{t('studioV3.16colorPalette')}</p><div className="grid grid-cols-8 gap-1">{project.palette.map((value, index) => <button key={index} type="button" aria-label={`Color ${index + 1}`} aria-pressed={color === index} onClick={() => setColor(index)} style={{ background: value }} className="h-8 w-8 border-2 border-white/30 aria-pressed:border-white" />)}</div><label className="flex items-center gap-2 text-xs">Edit color {color + 1}<input aria-label={t('studioV3.editSelectedColor')} type="color" value={project.palette[color]} onChange={(event) => change(editStudioAppearance(project, (draft) => { draft.palette[color] = event.target.value; }))} /></label><p className="text-[10px] text-muted-foreground">{t('studioV3.changingAColorUpdatesEvery')}</p></div>
        <details className="rounded-xl border border-white/10 bg-[#0d1825] p-3"><summary className="cursor-pointer text-xs font-black text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-200">Layers & transforms · {project.layers.length}/16</summary><div className="mt-3 space-y-1"><div className="flex items-center gap-2"><p className="sr-only">Layers · {project.layers.length}/16</p><button type="button" className={CONTROL} disabled={project.layers.length >= 16} onClick={addLayer}>{t('studioV3.addLayer')}</button></div>{[...project.layers].sort((a, b) => b.order - a.order).map((layer) => <div key={layer.id} className="flex items-center gap-1"><button type="button" className={CONTROL} aria-pressed={layerId === layer.id} onClick={() => setLayerId(layer.id)}>{layer.name}</button><button type="button" className={CONTROL} aria-label={`${layer.visible ? 'Hide' : 'Show'} ${layer.name}`} onClick={() => change(editStudioAppearance(project, (draft) => { draft.layers.find((item) => item.id === layer.id)!.visible = !layer.visible; }))}>{layer.visible ? 'Hide' : 'Show'}</button></div>)}<label className="block text-xs">{t('studioV3.selectedLayerName')}<input aria-label={t('studioV3.selectedLayerName')} className={CONTROL} maxLength={32} value={layerNameDraft} onChange={(event) => setLayerNameDraft(event.target.value)} onBlur={renameLayer} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} /></label><div className="flex flex-wrap gap-1"><button type="button" className={CONTROL} onClick={() => reorderLayer(1)}>{t('studioV3.moveLayerUp')}</button><button type="button" className={CONTROL} onClick={() => reorderLayer(-1)}>{t('studioV3.moveLayerDown')}</button><button type="button" className={CONTROL} onClick={() => change(editStudioFrame(project, direction, clip, frameIndex, (frame) => { frame.layers[layerId] = []; }))}>{t('studioV3.clearLayerInFrame')}</button><button type="button" className={CONTROL} disabled={project.layers.length <= 1} onClick={removeLayer}>{t('studioV3.removeLayer')}</button></div><div><button type="button" className={CONTROL} onClick={() => moveLayer(-1, 0)}>{t('studioV3.layer')} <GameIcon name="arrowL" /></button><button type="button" className={CONTROL} onClick={() => moveLayer(1, 0)}>{t('studioV3.layer')} <GameIcon name="arrowR" /></button><button type="button" className={CONTROL} onClick={() => moveLayer(0, -1)}>{t('studioV3.layer')} <GameIcon name="arrowU" /></button><button type="button" className={CONTROL} onClick={() => moveLayer(0, 1)}>{t('studioV3.layer')} <GameIcon name="arrowD" /></button><button type="button" className={CONTROL} onClick={() => rotateLayer(-15)}>{t('studioV3.rotate')} <GameIcon name="rotateL" /></button><button type="button" className={CONTROL} onClick={() => rotateLayer(15)}>{t('studioV3.rotate')} <GameIcon name="rotateR" /></button></div>
          <div className="flex gap-2">{([0, 1] as const).map((axis) => <label key={axis} className="text-xs">Pivot {axis ? 'Y' : 'X'}<input type="number" className={CONTROL} value={project.layers.find((layer) => layer.id === layerId)?.pivot[axis] ?? 24} onChange={(event) => changePivot(axis, Number(event.target.value))} /></label>)}</div>
          {selection && <div><p className="text-xs">Selection {Math.abs(selection.x1 - selection.x0) + 1} × {Math.abs(selection.y1 - selection.y0) + 1}</p><button type="button" className={CONTROL} onClick={() => moveSelection(-1, 0)} aria-label={t('studioV3.moveSelectionLeft')}><GameIcon name="arrowL" /></button><button type="button" className={CONTROL} onClick={() => moveSelection(1, 0)} aria-label={t('studioV3.moveSelectionRight')}><GameIcon name="arrowR" /></button><button type="button" className={CONTROL} onClick={() => moveSelection(0, -1)} aria-label={t('studioV3.moveSelectionUp')}><GameIcon name="arrowU" /></button><button type="button" className={CONTROL} onClick={() => moveSelection(0, 1)} aria-label={t('studioV3.moveSelectionDown')}><GameIcon name="arrowD" /></button></div>}
        </div></details>
       </div></div></div>
    <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3"><div><h3 className="text-sm font-black">{t('studioV3.reviewThisAnimation')}</h3><p className="text-[11px] text-slate-400">Frame {frameIndex + 1} of {CLIPS[clip]} · {direction} {clip}. Editing a reviewed frame sends it back for review.</p></div><div className="flex flex-wrap items-center gap-1.5" aria-label={t('studioV3.frameTimeline')}>{project.views[direction][clip].map((frame, index) => <button key={index} type="button" className={`${CONTROL} ${frameIndex === index ? 'border-cyan-200 bg-cyan-300/20 text-cyan-100' : frame.approved ? 'border-emerald-300/35 text-emerald-100' : ''}`} aria-pressed={frameIndex === index} onClick={() => setFrameIndex(index)}>{index + 1}{frame.approved ? <GameIcon name="check" style={{ marginLeft: '0.3em' }} /> : null}</button>)}</div><div className="flex flex-wrap gap-2"><button type="button" className={CONTROL} title={`Replace the other ${CLIPS[clip] - 1} frames in this ${clip} clip with frame ${frameIndex + 1}. Their timing stays the same and they need review.`} onClick={() => change(copyStudioFrameToClip(project, direction, clip, frameIndex))}>Copy frame to {clip}</button><button type="button" className={CONTROL} title={`Replace the ${clip} clip in the other seven directions with this ${direction} clip. Copied frames need review.`} onClick={() => change(copyStudioClipToDirections(project, direction, clip))}>Copy {clip} to all directions</button></div>
    <div className="flex flex-wrap items-end gap-2"><label className="text-xs text-slate-300">{t('studioV3.frameMilliseconds')} <input type="number" min={30} max={1000} className={`${CONTROL} ml-2 w-24`} value={current.ms} onChange={(event) => change(editStudioFrame(project, direction, clip, frameIndex, (frame) => { frame.ms = Number(event.target.value); }))} /></label>
      <button type="button" className={PRIMARY} onClick={() => change(approveStudioFrame(project, direction, clip, frameIndex))}>{t('studioV3.approveThisFrame')}</button><button type="button" className={CONTROL} onClick={() => change(approveStudioClip(project, direction, clip))}>Approve {direction} {clip} clip</button>
      <button type="button" className={CONTROL} disabled={!past.length} onClick={() => { const previous = past.at(-1)!; setPast(past.slice(0, -1)); setFuture([...future, project]); setProject({ ...previous, updatedAt: Date.now() }); }}>{t('studioV3.undo')}</button>
      <button type="button" className={CONTROL} disabled={!future.length} onClick={() => { const next = future.at(-1)!; setFuture(future.slice(0, -1)); setPast([...past, project]); setProject({ ...next, updatedAt: Date.now() }); }}>{t('studioV3.redo')}</button>
      <button type="button" className={CONTROL} disabled={saving || submitting} onClick={() => { void save(); }}>{saving ? 'Saving…' : session ? 'Save draft to account' : 'Save now'}</button>
      <button type="button" className={complete ? PRIMARY : CONTROL} disabled={!complete || !session || !lokClient || saving || submitting} onClick={() => { void submit(); }}>{submitting ? 'Submitting…' : 'Submit for review'}</button></div></div>
    <div className="space-y-2 rounded-xl border border-white/10 bg-white/[0.02] p-3"><label className="flex items-start gap-2 text-xs text-slate-300"><input type="checkbox" checked={project.remixAllowed} onChange={(event) => change({ ...project, remixAllowed: event.target.checked, updatedAt: Date.now() })} />{t('studioV3.allowAdoptersToRemixThis')}</label>{project.parentRevisionId && <p className="text-xs text-slate-400">Remix of reviewed revision {project.parentRevisionId.slice(0, 8)}. The original creator will be credited.</p>}<p className="text-[11px] text-slate-400">{t('studioV3.deviceChangesSaveAutomaticallyAccount')}</p></div>
    {!session && <p className="text-xs text-muted-foreground">{t('studioV3.signInToSyncA')}</p>}
    {errors.map((error) => <p key={error} className="text-xs text-red-300">{error}</p>)}{message && <p role="status" className="text-xs">{message}</p>}
  </section>;
}
