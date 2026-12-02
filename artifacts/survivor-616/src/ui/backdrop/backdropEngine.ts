/**
 * Lok Music Backdrop -- a living, music-reactive background for menus and pages.
 *
 * Framework-free Canvas2D, no images, no network, no dependencies, so any Lok
 * app can drop it in (component-library copy: Lok-EcoSystsem
 * components/music-backdrop). Four scenes, all of 616's world after the turn:
 *
 *   skyline  Neon Skyline  -- the dead city as an equalizer: each tower's
 *                              windows light with its slice of the song, data
 *                              rain falls between the layers, a halo ring
 *                              ripples out on every bar, the wet street
 *                              reflects it all.
 *   grid     Pulse Grid    -- a perspective grid rolling toward you at the
 *                              song's tempo under a striped dead sun; each hit
 *                              sends a wave of light down the lines.
 *   aurora   Aurora Static -- slow curtains of light over the far skyline,
 *                              swelling with the mids and shimmering with the
 *                              highs. The calm one.
 *   swarm    Data Swarm    -- a flock of glowing motes stitched together by
 *                              threads; bass pulls them into a ring, hits
 *                              scatter them.
 *
 * Reactivity: the host passes `readAudio()` (in 616, `beatBus.read()`); every
 * value is smoothed here with separate attack and release so motion glides
 * instead of jittering. With no music the scenes breathe on their own, so a
 * page is never dead.
 *
 * Comfort rules: no full-screen flashes and no strobing (pulses are local and
 * capped), `reducedMotion` renders a still frame, `powerSave` caps at 30 fps
 * with fewer particles and a lower pixel ratio, and a hidden tab stops the loop.
 */

export type BackdropSceneId = 'skyline' | 'grid' | 'aurora' | 'swarm';
export const BACKDROP_SCENES: readonly BackdropSceneId[] = ['skyline', 'grid', 'aurora', 'swarm'];

/** The subset of a music clock frame the backdrop reads. 616's `AudioFrame` fits as-is. */
export interface BackdropAudio {
  energy: number;
  bands: { sub: number; bass: number; lowMid: number; mid: number; high: number };
  onset: boolean;
  downbeat: boolean;
  beatIndex: number;
  bpm: number;
  phase: number;
}

export interface BackdropOptions {
  scene: BackdropSceneId;
  /** 0 = still, 0.5 = gentle, 1 = full. How strongly the scene answers the music. */
  reactivity: number;
  reducedMotion: boolean;
  powerSave: boolean;
  /** Theme accent as [r, g, b] 0..255; the scenes are tinted from it. */
  accent?: [number, number, number];
  readAudio?: () => BackdropAudio | null;
}

export interface BackdropHandle {
  update(next: Partial<BackdropOptions>): void;
  /** Pause drawing (e.g. while a full-screen game is on top). */
  setActive(active: boolean): void;
  destroy(): void;
}

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

type RGB = [number, number, number];
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const rgba = (c: RGB, a: number) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${clamp(a)})`;

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Rotate a colour's hue by `deg`, keeping its lightness: used to build a palette from one accent. */
function hueShift(c: RGB, deg: number): RGB {
  const [r, g, b] = c.map((v) => v / 255) as RGB;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  h = (h * 60 + deg + 360) % 360;
  const C = (1 - Math.abs(2 * l - 1)) * s;
  const X = C * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - C / 2;
  const [r1, g1, b1] = h < 60 ? [C, X, 0] : h < 120 ? [X, C, 0] : h < 180 ? [0, C, X] : h < 240 ? [0, X, C] : h < 300 ? [X, 0, C] : [C, 0, X];
  return [(r1 + m) * 255, (g1 + m) * 255, (b1 + m) * 255];
}

/** Smoothed music levels: fast attack, slow release. */
interface Levels {
  energy: number;
  sub: number;
  bass: number;
  mid: number;
  high: number;
  /** 0..1 envelope that jumps on a hit and decays. */
  hit: number;
  /** 0..1 envelope that jumps on a bar and decays. */
  bar: number;
  /** True for one frame when a bar starts. */
  barEdge: boolean;
  hitEdge: boolean;
  bpm: number;
  phase: number;
  live: boolean;
}

/* ------------------------------------------------------------------ */
/* Engine                                                              */
/* ------------------------------------------------------------------ */

interface Scene {
  resize(w: number, h: number): void;
  draw(ctx: CanvasRenderingContext2D, t: number, dt: number, L: Levels): void;
}

interface Palette {
  accent: RGB;
  cool: RGB;
  warm: RGB;
  deep: RGB;
  haze: RGB;
}

function paletteFrom(accent: RGB): Palette {
  return {
    accent,
    cool: hueShift(accent, -70),
    warm: hueShift(accent, 55),
    deep: [6, 5, 16],
    haze: mix(hueShift(accent, -30), [40, 14, 70], 0.55),
  };
}

export function createMusicBackdrop(canvas: HTMLCanvasElement, initial: BackdropOptions): BackdropHandle {
  const ctx = canvas.getContext('2d', { alpha: false });
  let opts: BackdropOptions = { ...initial };
  let pal = paletteFrom(opts.accent ?? [236, 72, 153]);
  let scene: Scene | null = null;
  let sceneId: BackdropSceneId | null = null;
  let raf = 0;
  let active = true;
  let destroyed = false;
  let w = 0;
  let h = 0;
  let last = 0;
  let t = 0;
  let lastBeat = -1;
  const L: Levels = { energy: 0, sub: 0, bass: 0, mid: 0, high: 0, hit: 0, bar: 0, barEdge: false, hitEdge: false, bpm: 0, phase: 0, live: false };

  const makeScene = (id: BackdropSceneId): Scene => {
    const lite = opts.powerSave;
    if (id === 'grid') return gridScene(pal, lite);
    if (id === 'aurora') return auroraScene(pal, lite);
    if (id === 'swarm') return swarmScene(pal, lite);
    return skylineScene(pal, lite);
  };

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, opts.powerSave ? 1 : 1.5);
    const rect = canvas.getBoundingClientRect();
    const cw = Math.max(1, Math.round(rect.width * dpr));
    const ch = Math.max(1, Math.round(rect.height * dpr));
    if (cw !== canvas.width || ch !== canvas.height) {
      canvas.width = cw;
      canvas.height = ch;
    }
    w = cw;
    h = ch;
    scene?.resize(w, h);
  };

  const ensureScene = () => {
    if (sceneId !== opts.scene || !scene) {
      sceneId = opts.scene;
      scene = makeScene(opts.scene);
      scene.resize(w, h);
    }
  };

  const follow = (cur: number, target: number, dt: number) => {
    const rate = target > cur ? 14 : 2.2; // per second: snappy rise, slow fall
    return cur + (target - cur) * (1 - Math.exp(-rate * dt));
  };

  const readLevels = (dt: number) => {
    const k = opts.reactivity;
    const a = k > 0 ? opts.readAudio?.() ?? null : null;
    const live = !!a && a.energy > 0.005;
    L.live = live;
    // With no music, the scene breathes on a slow synthetic swell so it never sits dead.
    const breathe = 0.16 + 0.08 * Math.sin(t * 0.45) + 0.05 * Math.sin(t * 0.13 + 1.7);
    const pick = (v: number) => (live ? v * k + breathe * (1 - k) * 0.6 : breathe * 0.8);
    L.energy = follow(L.energy, pick(a?.energy ?? 0), dt);
    L.sub = follow(L.sub, pick(a?.bands.sub ?? 0), dt);
    L.bass = follow(L.bass, pick(a?.bands.bass ?? 0), dt);
    L.mid = follow(L.mid, pick(a?.bands.mid ?? 0), dt);
    L.high = follow(L.high, pick(a?.bands.high ?? 0), dt);
    L.hitEdge = !!(live && a!.onset && k > 0);
    L.barEdge = false;
    if (live && a!.downbeat && a!.beatIndex !== lastBeat && k > 0) {
      lastBeat = a!.beatIndex;
      L.barEdge = true;
    }
    if (!live && Math.floor(t / 6) !== Math.floor((t - dt) / 6)) L.barEdge = true; // idle: a soft bar every 6 s
    L.hit = L.hitEdge ? Math.max(L.hit, 0.6 * k + 0.2) : L.hit * Math.exp(-5 * dt);
    L.bar = L.barEdge ? 1 : L.bar * Math.exp(-1.6 * dt);
    L.bpm = live ? a!.bpm : 0;
    L.phase = live ? a!.phase : (t * 0.5) % 1;
  };

  const frame = (now: number) => {
    raf = 0;
    if (destroyed || !active || !ctx) return;
    const minGap = opts.powerSave ? 1000 / 30 : 1000 / 61;
    if (last && now - last < minGap) {
      raf = requestAnimationFrame(frame);
      return;
    }
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    last = now;
    t += dt;
    if (canvas.clientWidth * (window.devicePixelRatio || 1) > w * 1.6 || w === 0) resize();
    ensureScene();
    readLevels(dt);
    scene!.draw(ctx, t, dt, L);
    if (!opts.reducedMotion) raf = requestAnimationFrame(frame);
  };

  const start = () => {
    if (raf || destroyed || !active) return;
    last = 0;
    if (opts.reducedMotion) {
      // One still, composed frame: no motion at all.
      t = 12;
      resize();
      ensureScene();
      readLevels(0);
      scene!.draw(ctx!, t, 0, L);
      return;
    }
    raf = requestAnimationFrame(frame);
  };
  const stop = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  };

  const onResize = () => {
    resize();
    if (opts.reducedMotion) start();
  };
  const onVisibility = () => (document.hidden ? stop() : start());
  window.addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', onVisibility);
  resize();
  start();

  return {
    update(next) {
      const powerChanged = next.powerSave !== undefined && next.powerSave !== opts.powerSave;
      const accentChanged = next.accent && (!opts.accent || next.accent.some((v, i) => Math.abs(v - opts.accent![i]!) > 2));
      opts = { ...opts, ...next };
      if (accentChanged) pal = paletteFrom(opts.accent!);
      if (accentChanged || powerChanged) scene = null;
      stop();
      resize();
      start();
    },
    setActive(next) {
      active = next;
      if (active) start();
      else stop();
    },
    destroy() {
      destroyed = true;
      stop();
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
    },
  };
}

/* ------------------------------------------------------------------ */
/* Shared pieces                                                       */
/* ------------------------------------------------------------------ */

interface Star {
  x: number;
  y: number;
  r: number;
  tw: number;
  sp: number;
}

function makeStars(n: number, w: number, h: number, seed: number, maxY = 0.6): Star[] {
  const r = rng(seed);
  return Array.from({ length: n }, () => ({ x: r() * w, y: r() * h * maxY, r: 0.4 + r() * 1.3, tw: r() * Math.PI * 2, sp: 0.6 + r() * 2.2 }));
}

function drawStars(ctx: CanvasRenderingContext2D, stars: Star[], t: number, high: number, scale: number, tint: RGB) {
  for (const s of stars) {
    const a = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * s.sp + s.tw)) + high * 0.4;
    ctx.fillStyle = rgba(mix([255, 255, 255], tint, 0.3), a * 0.8);
    ctx.fillRect(s.x, s.y, s.r * scale, s.r * scale);
  }
}

/** A soft round glow sprite, rendered once and stamped many times (cheap bloom). */
function glowSprite(color: RGB, size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, rgba(mix(color, [255, 255, 255], 0.6), 1));
  grad.addColorStop(0.25, rgba(color, 0.55));
  grad.addColorStop(1, rgba(color, 0));
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

/** Film grain and a vignette, drawn last so every scene sits in the same frame. */
function finish(ctx: CanvasRenderingContext2D, w: number, h: number, deep: RGB, vignette = 0.7) {
  const v = ctx.createRadialGradient(w / 2, h * 0.45, Math.min(w, h) * 0.25, w / 2, h * 0.5, Math.max(w, h) * 0.75);
  v.addColorStop(0, rgba(deep, 0));
  v.addColorStop(1, rgba(deep, vignette));
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, h);
}

/* ------------------------------------------------------------------ */
/* Scene: Neon Skyline                                                 */
/* ------------------------------------------------------------------ */

interface Tower {
  x: number;
  w: number;
  h: number;
  band: number;
  spire: number;
  beacon: boolean;
  windows: Array<{ x: number; y: number; on: boolean; seed: number }>;
}

interface SkyLayer {
  towers: Tower[];
  canvas: HTMLCanvasElement;
  width: number;
  depth: number;
  speed: number;
  base: number;
}

function skylineScene(pal: Palette, lite: boolean): Scene {
  let w = 1;
  let h = 1;
  let layers: SkyLayer[] = [];
  let stars: Star[] = [];
  let rain: Array<{ x: number; y: number; len: number; sp: number; layer: number }> = [];
  const rings: Array<{ r: number; a: number }> = [];
  const drones: Array<{ x: number; y: number; vx: number; ph: number }> = [];
  let glow: HTMLCanvasElement | null = null;
  let mirror: HTMLCanvasElement | null = null;
  let horizon = 0;
  const bandKeys: Array<'sub' | 'bass' | 'mid' | 'high'> = ['sub', 'bass', 'mid', 'high'];

  const buildLayer = (depth: number, seed: number): SkyLayer => {
    const r = rng(seed);
    const width = Math.ceil(w * 1.6);
    const towers: Tower[] = [];
    const unit = Math.max(6, w / 140);
    let x = 0;
    const maxH = h * (0.12 + depth * 0.34);
    while (x < width) {
      const tw = unit * (3 + Math.floor(r() * (depth > 0.6 ? 9 : 6)));
      const th = maxH * (0.35 + r() * 0.65) * (r() < 0.12 ? 1.35 : 1);
      const windows: Tower['windows'] = [];
      const cell = unit * (depth > 0.6 ? 1.15 : 0.9);
      for (let wy = cell * 1.5; wy < th - cell; wy += cell * 1.6) {
        for (let wx = cell * 0.8; wx < tw - cell * 0.8; wx += cell * 1.35) {
          windows.push({ x: wx, y: wy, on: r() < 0.38, seed: r() });
        }
      }
      towers.push({ x, w: tw, h: th, band: Math.floor(r() * 4), spire: r() < 0.25 ? th * (0.08 + r() * 0.18) : 0, beacon: r() < 0.3, windows });
      x += tw + unit * (r() < 0.3 ? 2 : 0.4);
    }
    // Pre-render the silhouette and its unlit windows once; only the reactive lights are drawn per frame.
    const c = document.createElement('canvas');
    c.width = width;
    c.height = Math.ceil(maxH * 1.6);
    const g = c.getContext('2d')!;
    const body = mix(mix(pal.deep, [0, 0, 0], depth * 0.35), mix(pal.haze, pal.accent, 0.2), 0.06 + (1 - depth) * 0.6);
    const edge = mix(body, pal.accent, 0.25);
    for (const tw of towers) {
      const top = c.height - tw.h;
      const grad = g.createLinearGradient(0, top, 0, c.height);
      grad.addColorStop(0, rgba(mix(body, pal.haze, 0.25), 1));
      grad.addColorStop(1, rgba(body, 1));
      g.fillStyle = grad;
      g.fillRect(tw.x, top, tw.w, tw.h);
      g.fillStyle = rgba(edge, 0.55);
      g.fillRect(tw.x, top, tw.w, Math.max(1, unit * 0.18));
      if (tw.spire) {
        g.fillStyle = rgba(body, 1);
        g.fillRect(tw.x + tw.w / 2 - unit * 0.2, top - tw.spire, unit * 0.4, tw.spire);
      }
      g.fillStyle = rgba(mix(body, [255, 255, 255], 0.05), 1);
      for (const wd of tw.windows) if (!wd.on) g.fillRect(tw.x + wd.x, top + wd.y, unit * 0.55, unit * 0.7);
    }
    return { towers, canvas: c, width, depth, speed: 4 + depth * 14, base: h * (0.7 + depth * 0.13) };
  };

  return {
    resize(nw, nh) {
      w = nw;
      h = nh;
      horizon = h * 0.62;
      layers = [buildLayer(0.25, 11), buildLayer(0.55, 23), buildLayer(0.9, 37)];
      stars = makeStars(lite ? 70 : 150, w, h, 5, 0.55);
      const r = rng(77);
      rain = Array.from({ length: lite ? 70 : 160 }, () => ({ x: r() * w, y: r() * h, len: 8 + r() * 30, sp: 0.5 + r(), layer: Math.floor(r() * 3) }));
      glow = glowSprite(pal.accent, 64);
      drones.length = 0;
    },
    draw(ctx, t, dt, L) {
      const s = Math.max(1, w / 900);
      // Sky: deep at the top, warming into a haze that breathes with the low end.
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, rgba(pal.deep, 1));
      sky.addColorStop(0.45, rgba(mix(pal.deep, pal.haze, 0.45), 1));
      sky.addColorStop(0.68, rgba(mix(pal.haze, pal.accent, 0.25 + L.bass * 0.3), 1));
      sky.addColorStop(0.86, rgba(mix(pal.deep, pal.haze, 0.3), 1));
      sky.addColorStop(1, rgba(pal.deep, 1));
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);
      drawStars(ctx, stars, t, L.high, s, pal.cool);

      // The halo: a ring around the city that sends out a ripple on every bar.
      if (L.barEdge) rings.push({ r: 0, a: 0.55 });
      const cx = w / 2;
      const cy = horizon + h * 0.04;
      const R = Math.min(w, h) * 0.32;
      ctx.lineWidth = 1.5 * s;
      ctx.strokeStyle = rgba(pal.accent, 0.18 + L.sub * 0.25);
      ctx.beginPath();
      ctx.arc(cx, cy, R * (1 + L.bass * 0.04), Math.PI, 0);
      ctx.stroke();
      for (let i = rings.length - 1; i >= 0; i -= 1) {
        const ring = rings[i]!;
        ring.r += dt * 0.55;
        ring.a *= Math.exp(-1.4 * dt);
        if (ring.a < 0.02) {
          rings.splice(i, 1);
          continue;
        }
        ctx.strokeStyle = rgba(mix(pal.accent, pal.cool, ring.r * 0.6), ring.a);
        ctx.lineWidth = (1 + 2 * ring.a) * s;
        ctx.beginPath();
        ctx.arc(cx, cy, R * (1 + ring.r), Math.PI, 0);
        ctx.stroke();
      }
      // Horizon glow band.
      const hg = ctx.createRadialGradient(cx, horizon, 0, cx, horizon, Math.max(w, h) * 0.75);
      hg.addColorStop(0, rgba(pal.accent, 0.22 + L.energy * 0.25));
      hg.addColorStop(0.5, rgba(pal.accent, 0.06 + L.energy * 0.05));
      hg.addColorStop(1, rgba(pal.accent, 0));
      ctx.fillStyle = hg;
      ctx.fillRect(0, 0, w, h);

      // Patrol drones crossing high up, blinking.
      if (drones.length < (lite ? 1 : 3) && Math.random() < dt * 0.15) {
        const left = Math.random() < 0.5;
        drones.push({ x: left ? -20 : w + 20, y: h * (0.12 + Math.random() * 0.3), vx: (left ? 1 : -1) * w * (0.02 + Math.random() * 0.03), ph: Math.random() * 6 });
      }
      for (let i = drones.length - 1; i >= 0; i -= 1) {
        const d = drones[i]!;
        d.x += d.vx * dt;
        if (d.x < -40 || d.x > w + 40) {
          drones.splice(i, 1);
          continue;
        }
        const blink = Math.sin(t * 5 + d.ph) > 0.6 ? 1 : 0.25;
        ctx.fillStyle = rgba([255, 70, 90], 0.9 * blink);
        ctx.fillRect(d.x, d.y, 2.2 * s, 2.2 * s);
        ctx.fillStyle = rgba(pal.cool, 0.7);
        ctx.fillRect(d.x + 6 * s, d.y, 1.6 * s, 1.6 * s);
      }

      // Layers, back to front, with data rain falling between them.
      const scroll = 1 + L.energy * 1.6;
      layers.forEach((layer, li) => {
        const off = (t * layer.speed * scroll * s) % layer.width;
        const top = layer.base - layer.canvas.height;
        for (const dx of [-off, layer.width - off]) {
          if (dx > w || dx + layer.width < 0) continue;
          ctx.drawImage(layer.canvas, dx, top);
          // Reactive windows: each tower lights with its slice of the song.
          ctx.globalCompositeOperation = 'lighter';
          for (const tw of layer.towers) {
            const x0 = dx + tw.x;
            if (x0 > w || x0 + tw.w < 0) continue;
            const lvl = L[bandKeys[tw.band]!];
            const tTop = top + layer.canvas.height - tw.h;
            const lit = 0.2 + lvl * 1.3;
            for (const wd of tw.windows) {
              if (!wd.on) continue;
              const flick = 0.7 + 0.3 * Math.sin(t * (0.6 + wd.seed * 2) + wd.seed * 40);
              const rowFill = 1 - wd.y / tw.h; // the louder the band, the higher the lights climb
              const a = clamp(lit * flick * (rowFill < lvl * 1.4 + 0.25 ? 1 : 0.25)) * (0.35 + layer.depth * 0.6);
              const col = wd.seed < 0.5 ? mix(pal.warm, [255, 220, 170], 0.4) : mix(pal.cool, [190, 250, 255], 0.3);
              ctx.fillStyle = rgba(col, a);
              const u = Math.max(6, w / 140);
              ctx.fillRect(x0 + wd.x, tTop + wd.y, u * 0.55, u * 0.7);
            }
            if (tw.beacon) {
              const by = tTop - tw.spire - 3 * s;
              const pulse = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2.2 + tw.x));
              if (glow) ctx.drawImage(glow, x0 + tw.w / 2 - 9 * s, by - 9 * s, 18 * s, 18 * s);
              ctx.fillStyle = rgba([255, 80, 100], pulse);
              ctx.fillRect(x0 + tw.w / 2 - s, by - s, 2 * s, 2 * s);
            }
          }
          ctx.globalCompositeOperation = 'source-over';
        }
        // Data rain behind the next layer forward.
        ctx.strokeStyle = rgba(mix(pal.cool, pal.accent, li / 2), 0.16 + li * 0.08 + L.high * 0.2);
        ctx.lineWidth = (0.6 + li * 0.4) * s;
        ctx.beginPath();
        for (const d of rain) {
          if (d.layer !== li) continue;
          d.y += d.sp * (90 + li * 70) * (1 + L.energy * 1.4) * s * dt;
          if (d.y - d.len > h) {
            d.y = -d.len;
            d.x = Math.random() * w;
          }
          ctx.moveTo(d.x, d.y);
          ctx.lineTo(d.x, d.y - d.len * s);
        }
        ctx.stroke();
      });

      // The wet street: the front layer reflected, rippling, fading down.
      const front = layers[2]!;
      const streetTop = front.base;
      // Mirror what is really on screen above the street (lit windows, beacons, glow),
      // in thin rippling bands, so the wet street shines with the city.
      const reflectH = Math.min(h - streetTop, streetTop);
      const bandH = Math.max(2, Math.round(4 * s));
      if (!mirror || mirror.width !== w || mirror.height !== Math.ceil(reflectH)) {
        mirror = document.createElement('canvas');
        mirror.width = w;
        mirror.height = Math.max(1, Math.ceil(reflectH));
      }
      const mg = mirror.getContext('2d')!;
      mg.drawImage(ctx.canvas, 0, streetTop - reflectH, w, reflectH, 0, 0, w, reflectH);
      ctx.save();
      ctx.globalAlpha = 0.42 + L.energy * 0.15;
      for (let y = 0; y < reflectH; y += bandH) {
        const wob = Math.sin(t * 2.4 + y * 0.09) * (2 + y * 0.03) * s * (0.6 + L.mid);
        const srcY = reflectH - y - bandH;
        if (srcY < 0) break;
        ctx.drawImage(mirror, 0, srcY, w, bandH, wob, streetTop + y, w, bandH);
      }
      ctx.restore();
      const fade = ctx.createLinearGradient(0, streetTop, 0, h);
      fade.addColorStop(0, rgba(pal.deep, 0.15));
      fade.addColorStop(1, rgba(pal.deep, 0.85));
      ctx.fillStyle = fade;
      ctx.fillRect(0, streetTop, w, h - streetTop);
      // A neon line where the street meets the city.
      ctx.fillStyle = rgba(pal.accent, 0.35 + L.bass * 0.4);
      ctx.fillRect(0, streetTop, w, Math.max(1, 1.5 * s));

      // Low fog drifting across the foot of the towers.
      for (let i = 0; i < 2; i += 1) {
        const fx = ((t * (12 + i * 7) * s + i * w * 0.6) % (w * 1.6)) - w * 0.3;
        const fog = ctx.createRadialGradient(fx, streetTop - h * 0.02, 0, fx, streetTop - h * 0.02, w * 0.45);
        fog.addColorStop(0, rgba(pal.haze, 0.18 + L.mid * 0.12));
        fog.addColorStop(1, rgba(pal.haze, 0));
        ctx.fillStyle = fog;
        ctx.fillRect(0, streetTop - h * 0.2, w, h * 0.3);
      }
      finish(ctx, w, h, pal.deep, 0.65);
    },
  };
}

/* ------------------------------------------------------------------ */
/* Scene: Pulse Grid                                                   */
/* ------------------------------------------------------------------ */

function gridScene(pal: Palette, lite: boolean): Scene {
  let w = 1;
  let h = 1;
  let stars: Star[] = [];
  let ridgeL: number[] = [];
  let ridgeR: number[] = [];
  let z = 0;
  const waves: number[] = [];
  let motes: Array<{ x: number; y: number; z: number }> = [];

  return {
    resize(nw, nh) {
      w = nw;
      h = nh;
      stars = makeStars(lite ? 60 : 130, w, h, 9, 0.5);
      const r = rng(41);
      const ridge = (n: number) => Array.from({ length: n }, (_, i) => 0.3 + 0.7 * Math.abs(Math.sin(i * 0.9 + r() * 2)) * (0.6 + r() * 0.4));
      ridgeL = ridge(14);
      ridgeR = ridge(14);
      motes = Array.from({ length: lite ? 30 : 70 }, () => ({ x: r() * 2 - 1, y: r(), z: r() }));
    },
    draw(ctx, t, dt, L) {
      const s = Math.max(1, w / 900);
      const hy = h * 0.56;
      const sky = ctx.createLinearGradient(0, 0, 0, hy);
      sky.addColorStop(0, rgba(pal.deep, 1));
      sky.addColorStop(0.7, rgba(mix(pal.deep, pal.haze, 0.6), 1));
      sky.addColorStop(1, rgba(mix(pal.haze, pal.accent, 0.35), 1));
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, hy);
      drawStars(ctx, stars, t, L.high, s, pal.cool);

      // The dead sun: striped, breathing with the bass, stripes sliding down.
      const sr = Math.min(w, h) * (0.2 + L.bass * 0.025);
      const scx = w / 2;
      const scy = hy - sr * 0.35;
      ctx.save();
      ctx.beginPath();
      ctx.arc(scx, scy, sr, 0, Math.PI * 2);
      ctx.clip();
      const sun = ctx.createLinearGradient(0, scy - sr, 0, scy + sr);
      sun.addColorStop(0, rgba(mix(pal.warm, [255, 230, 120], 0.5), 1));
      sun.addColorStop(1, rgba(pal.accent, 1));
      ctx.fillStyle = sun;
      ctx.fillRect(scx - sr, scy - sr, sr * 2, sr * 2);
      ctx.fillStyle = rgba(mix(pal.deep, pal.haze, 0.5), 1);
      const slide = (t * 0.25) % 1;
      for (let i = 0; i < 9; i += 1) {
        const f = (i + slide) / 9;
        const yy = scy + sr * (f * 1.1 - 0.05);
        if (yy < scy - sr * 0.1) continue;
        ctx.fillRect(scx - sr, yy, sr * 2, sr * 0.012 + f * f * sr * 0.07);
      }
      ctx.restore();
      const halo = ctx.createRadialGradient(scx, scy, sr * 0.8, scx, scy, sr * 2.2);
      halo.addColorStop(0, rgba(pal.accent, 0.25 + L.energy * 0.2));
      halo.addColorStop(1, rgba(pal.accent, 0));
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, w, hy);

      // Wireframe ridges either side.
      const ridge = (pts: number[], left: boolean) => {
        ctx.beginPath();
        const span = w * 0.42;
        pts.forEach((p, i) => {
          const x = left ? (i / (pts.length - 1)) * span : w - (i / (pts.length - 1)) * span;
          const y = hy - p * h * 0.16 * (1 - i / pts.length) * (1 + L.mid * 0.15);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.lineTo(left ? w * 0.42 : w * 0.58, hy);
        ctx.lineTo(left ? 0 : w, hy);
        ctx.closePath();
        ctx.fillStyle = rgba(pal.deep, 0.92);
        ctx.fill();
        ctx.strokeStyle = rgba(pal.cool, 0.55);
        ctx.lineWidth = 1.2 * s;
        ctx.stroke();
      };
      ridge(ridgeL, true);
      ridge(ridgeR, false);

      // The floor.
      ctx.fillStyle = rgba(pal.deep, 1);
      ctx.fillRect(0, hy, w, h - hy);
      const speed = L.bpm > 0 ? (L.bpm / 60) * 0.5 : 0.35;
      z = (z + dt * speed * (0.7 + L.energy * 0.8)) % 1;
      if (L.hitEdge) waves.push(0);
      for (let i = waves.length - 1; i >= 0; i -= 1) {
        waves[i]! += dt * 0.9;
        if (waves[i]! > 1.2) waves.splice(i, 1);
      }
      const rows = 18;
      for (let i = 0; i < rows; i += 1) {
        const d = (i + z) / rows; // 0 far, 1 near
        const p = d * d * d;
        const y = hy + p * (h - hy);
        let a = 0.08 + p * 0.6;
        for (const wv of waves) a += Math.max(0, 0.6 - Math.abs(wv - d) * 5) * 0.8;
        ctx.strokeStyle = rgba(mix(pal.accent, pal.cool, 1 - d), clamp(a));
        ctx.lineWidth = (0.6 + p * 2) * s;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      const cols = 22;
      ctx.lineWidth = 1 * s;
      for (let i = -cols; i <= cols; i += 1) {
        const xn = i / cols;
        ctx.strokeStyle = rgba(pal.accent, 0.16 + (1 - Math.abs(xn)) * 0.2 + L.bass * 0.15);
        ctx.beginPath();
        ctx.moveTo(w / 2 + xn * w * 0.06, hy);
        ctx.lineTo(w / 2 + xn * w * 1.6, h);
        ctx.stroke();
      }
      const fog = ctx.createLinearGradient(0, hy, 0, hy + h * 0.12);
      fog.addColorStop(0, rgba(mix(pal.haze, pal.accent, 0.4), 0.55));
      fog.addColorStop(1, rgba(pal.deep, 0));
      ctx.fillStyle = fog;
      ctx.fillRect(0, hy, w, h * 0.12);

      // Motes drifting over the floor toward you.
      ctx.globalCompositeOperation = 'lighter';
      for (const m of motes) {
        m.z += dt * speed * 0.6;
        if (m.z > 1) {
          m.z = 0;
          m.x = Math.random() * 2 - 1;
          m.y = Math.random();
        }
        const p = m.z * m.z;
        const x = w / 2 + m.x * w * (0.1 + p * 0.9);
        const y = hy - h * 0.05 * m.y + p * (h - hy) * 0.7;
        ctx.fillStyle = rgba(mix(pal.cool, [255, 255, 255], 0.4), 0.2 + p * 0.6 + L.high * 0.3);
        const r = (0.6 + p * 2.4) * s;
        ctx.fillRect(x - r / 2, y - r / 2, r, r);
      }
      ctx.globalCompositeOperation = 'source-over';
      // Faint scanlines, the old monitor this world is seen through.
      ctx.fillStyle = rgba([0, 0, 0], 0.12);
      for (let y = 0; y < h; y += 3 * s) ctx.fillRect(0, y, w, s);
      finish(ctx, w, h, pal.deep, 0.6);
    },
  };
}

/* ------------------------------------------------------------------ */
/* Scene: Aurora Static                                                */
/* ------------------------------------------------------------------ */

function auroraScene(pal: Palette, lite: boolean): Scene {
  let w = 1;
  let h = 1;
  let stars: Star[] = [];
  let city: HTMLCanvasElement | null = null;
  let low: HTMLCanvasElement | null = null;
  let motes: Array<{ x: number; y: number; v: number; ph: number }> = [];

  const buildCity = () => {
    const r = rng(303);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = Math.ceil(h * 0.22);
    const g = c.getContext('2d')!;
    const body = mix(pal.deep, pal.haze, 0.18);
    let x = 0;
    while (x < w) {
      const tw = w * (0.012 + r() * 0.03);
      const th = c.height * (0.2 + r() * 0.75);
      g.fillStyle = rgba(body, 1);
      g.fillRect(x, c.height - th, tw, th);
      g.fillStyle = rgba(mix(pal.warm, [255, 220, 160], 0.3), 0.55);
      for (let i = 0; i < 6; i += 1) if (r() < 0.5) g.fillRect(x + r() * (tw - 3), c.height - th + r() * th * 0.9, 1.6, 1.6);
      x += tw + r() * w * 0.004;
    }
    city = c;
  };

  return {
    resize(nw, nh) {
      w = nw;
      h = nh;
      stars = makeStars(lite ? 80 : 180, w, h, 13, 0.85);
      buildCity();
      low = document.createElement('canvas');
      low.width = Math.max(40, Math.ceil(w / 6));
      low.height = Math.max(30, Math.ceil(h / 6));
      const r = rng(91);
      motes = Array.from({ length: lite ? 25 : 60 }, () => ({ x: r() * w, y: r() * h, v: 4 + r() * 10, ph: r() * 6 }));
    },
    draw(ctx, t, dt, L) {
      const s = Math.max(1, w / 900);
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, rgba([2, 4, 12], 1));
      sky.addColorStop(0.6, rgba(mix([2, 6, 16], pal.haze, 0.2), 1));
      sky.addColorStop(1, rgba(mix(pal.deep, pal.cool, 0.18), 1));
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);
      drawStars(ctx, stars, t * 0.6, L.high * 0.6, s, pal.cool);

      // Curtains: a bright hem that wanders on layered waves, light rising and fading above it,
      // fine rays running up through it. Drawn small and scaled up, so the upscale blurs it into
      // soft light (and it costs a fraction of full resolution).
      const lw = low!.width;
      const lh = low!.height;
      const lg = low!.getContext('2d')!;
      lg.globalCompositeOperation = 'source-over';
      lg.clearRect(0, 0, lw, lh);
      lg.globalCompositeOperation = 'lighter';
      const curtains = lite ? 2 : 3;
      const green: RGB = [70, 255, 190];
      for (let c = 0; c < curtains; c += 1) {
        const col = c === 0 ? mix(green, pal.cool, 0.35) : c === 1 ? mix(pal.accent, pal.cool, 0.25) : mix(green, pal.accent, 0.5);
        const hem = lh * (0.4 + c * 0.07);
        const amp = lh * (0.05 + L.mid * 0.07);
        const drift = t * (0.12 + c * 0.04);
        for (let x = 0; x < lw; x += 1) {
          const u = x / lw;
          const n = Math.sin(u * 5.2 + drift * 1.3 + c) * 0.55 + Math.sin(u * 13 - drift * 2.1 + c * 2) * 0.3 + Math.sin(u * 29 + drift * 3.7) * 0.15;
          const y = hem + n * amp;
          const fold = 0.5 + 0.5 * Math.sin(u * 7 + drift * 0.8 + c * 1.7);
          // Two slow, unrelated waves multiplied: rays that drift and never fall into a regular pattern.
          const ray = 0.72 + 0.28 * Math.sin(x * 0.37 + t * 0.9 + c) * Math.sin(x * 0.113 - t * 1.3 + c * 3);
          const tall = lh * (0.16 + fold * 0.24 + L.energy * 0.14);
          const a = (0.1 + 0.3 * fold) * ray * (0.75 + L.high * 0.5) * (0.85 + L.bar * 0.25);
          const below = lh * 0.04;
          const g = lg.createLinearGradient(0, y - tall, 0, y + below);
          const k = tall / (tall + below);
          g.addColorStop(0, rgba(col, 0));
          g.addColorStop(k * 0.6, rgba(col, a * 0.22));
          g.addColorStop(k * 0.92, rgba(col, a * 0.8));
          g.addColorStop(k, rgba(mix(col, [255, 255, 255], 0.4), a * 1.5));
          g.addColorStop(1, rgba(col, 0));
          lg.fillStyle = g;
          lg.fillRect(x, y - tall, 1, tall + below);
        }
      }
      ctx.globalCompositeOperation = 'lighter';
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(low!, 0, 0, w, h);
      // Motes rising slowly, like dust in a projector beam.
      for (const m of motes) {
        m.y -= m.v * dt * s * (1 + L.energy);
        m.x += Math.sin(t * 0.5 + m.ph) * 4 * dt * s;
        if (m.y < -4) {
          m.y = h + 4;
          m.x = Math.random() * w;
        }
        ctx.fillStyle = rgba(pal.cool, 0.25 + 0.25 * Math.sin(t + m.ph));
        ctx.fillRect(m.x, m.y, 1.4 * s, 1.4 * s);
      }
      ctx.globalCompositeOperation = 'source-over';
      if (city) {
        ctx.drawImage(city, 0, h - city.height);
        ctx.fillStyle = rgba(pal.cool, 0.25 + L.bass * 0.3);
        ctx.fillRect(0, h - city.height * 0.02, w, Math.max(1, s));
      }
      finish(ctx, w, h, [2, 3, 10], 0.7);
    },
  };
}

/* ------------------------------------------------------------------ */
/* Scene: Data Swarm                                                   */
/* ------------------------------------------------------------------ */

function swarmScene(pal: Palette, lite: boolean): Scene {
  let w = 1;
  let h = 1;
  let n = 0;
  let px = new Float32Array(0);
  let py = new Float32Array(0);
  let vx = new Float32Array(0);
  let vy = new Float32Array(0);
  let hue = new Float32Array(0);
  let spriteA: HTMLCanvasElement | null = null;
  let spriteB: HTMLCanvasElement | null = null;
  const cellSize = 90;

  return {
    resize(nw, nh) {
      w = nw;
      h = nh;
      n = lite ? 110 : 220;
      px = new Float32Array(n);
      py = new Float32Array(n);
      vx = new Float32Array(n);
      vy = new Float32Array(n);
      hue = new Float32Array(n);
      const r = rng(55);
      for (let i = 0; i < n; i += 1) {
        px[i] = r() * w;
        py[i] = r() * h;
        hue[i] = r();
      }
      spriteA = glowSprite(pal.cool, 32);
      spriteB = glowSprite(pal.accent, 32);
    },
    draw(ctx, t, dt, L) {
      const s = Math.max(1, w / 900);
      const bg = ctx.createRadialGradient(w / 2, h * 0.48, 0, w / 2, h * 0.48, Math.max(w, h) * 0.7);
      bg.addColorStop(0, rgba(mix(pal.deep, pal.haze, 0.35 + L.bass * 0.15), 1));
      bg.addColorStop(1, rgba(pal.deep, 1));
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      // A faint hex lattice in the dark.
      ctx.strokeStyle = rgba(mix(pal.haze, pal.cool, 0.3), 0.14 + L.bar * 0.12);
      ctx.lineWidth = 1;
      const hx = 46 * s;
      ctx.beginPath();
      for (let y = 0, row = 0; y < h + hx; y += hx * 0.866, row += 1) {
        for (let x = row % 2 ? hx / 2 : 0; x < w + hx; x += hx) {
          ctx.moveTo(x + hx * 0.18, y);
          ctx.lineTo(x - hx * 0.18, y);
        }
      }
      ctx.stroke();

      const cx = w / 2;
      const cy = h * 0.48;
      const ringR = Math.min(w, h) * (0.22 + L.bass * 0.12);
      const pull = 1.1 + L.bass * 2.6;
      const kick = L.hitEdge && L.hit > 0.5 ? 70 * s : 0;
      const sp = s * 60;
      for (let i = 0; i < n; i += 1) {
        // A slow flow field keeps them wandering...
        const a = Math.sin(px[i]! * 0.003 + t * 0.3) + Math.cos(py[i]! * 0.004 - t * 0.25);
        vx[i]! += Math.cos(a * 2) * sp * dt;
        vy[i]! += Math.sin(a * 2) * sp * dt;
        // ...the bass pulls them onto a ring and spins it...
        const dx = px[i]! - cx;
        const dy = py[i]! - cy;
        const d = Math.hypot(dx, dy) || 1;
        const toRing = (ringR - d) / d;
        const swirl = Math.min(0.3, 90 * s / d);
        vx[i]! += (dx * toRing * pull - dy * swirl * pull) * dt;
        vy[i]! += (dy * toRing * pull + dx * swirl * pull) * dt;
        // ...and every hit scatters them.
        if (kick) {
          vx[i]! += (dx / d) * kick * (0.5 + Math.random());
          vy[i]! += (dy / d) * kick * (0.5 + Math.random());
        }
        vx[i]! *= Math.exp(-1.6 * dt);
        vy[i]! *= Math.exp(-1.6 * dt);
        px[i]! += vx[i]! * dt;
        py[i]! += vy[i]! * dt;
        if (px[i]! < -20) px[i] = w + 20;
        if (px[i]! > w + 20) px[i] = -20;
        if (py[i]! < -20) py[i] = h + 20;
        if (py[i]! > h + 20) py[i] = -20;
      }
      // Threads between near neighbours (bucketed, so it stays cheap).
      const grid = new Map<number, number[]>();
      const cs = cellSize * s;
      for (let i = 0; i < n; i += 1) {
        const k = Math.floor(px[i]! / cs) * 4096 + Math.floor(py[i]! / cs);
        const b = grid.get(k);
        if (b) b.push(i);
        else grid.set(k, [i]);
      }
      ctx.lineWidth = 0.8 * s;
      const maxD = cs * 0.9;
      for (let i = 0; i < n; i += 1) {
        const gx = Math.floor(px[i]! / cs);
        const gy = Math.floor(py[i]! / cs);
        for (let ox = 0; ox <= 1; ox += 1)
          for (let oy = -1; oy <= 1; oy += 1) {
            const b = grid.get((gx + ox) * 4096 + gy + oy);
            if (!b) continue;
            for (const j of b) {
              if (j <= i) continue;
              const d = Math.hypot(px[i]! - px[j]!, py[i]! - py[j]!);
              if (d > maxD) continue;
              const a = (1 - d / maxD) * (0.18 + L.mid * 0.35);
              ctx.strokeStyle = rgba(mix(pal.cool, pal.accent, hue[i]!), a);
              ctx.beginPath();
              ctx.moveTo(px[i]!, py[i]!);
              ctx.lineTo(px[j]!, py[j]!);
              ctx.stroke();
            }
          }
      }
      ctx.globalCompositeOperation = 'lighter';
      // Motion streaks: a short tail behind each mote, longer when it moves fast.
      ctx.lineCap = 'round';
      for (let i = 0; i < n; i += 1) {
        const tail = 0.09;
        ctx.strokeStyle = rgba(mix(pal.cool, pal.accent, hue[i]!), 0.35);
        ctx.lineWidth = 2 * s;
        ctx.beginPath();
        ctx.moveTo(px[i]!, py[i]!);
        ctx.lineTo(px[i]! - vx[i]! * tail, py[i]! - vy[i]! * tail);
        ctx.stroke();
      }
      for (let i = 0; i < n; i += 1) {
        const speed = Math.hypot(vx[i]!, vy[i]!) / (sp * 3);
        const r = (5 + clamp(speed) * 9 + L.high * 4) * s;
        ctx.globalAlpha = 0.5 + clamp(speed) * 0.5;
        ctx.drawImage(hue[i]! < 0.5 ? spriteA! : spriteB!, px[i]! - r, py[i]! - r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      finish(ctx, w, h, pal.deep, 0.55);
    },
  };
}
