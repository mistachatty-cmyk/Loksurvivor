// VENDORED from Lok-EcoSystsem/universe-sdk -- DO NOT EDIT HERE. Edit the SDK and run sync-sdk.sh.
/**
 * Lok haptics: one shared, polite way for every Lok game and app to buzz a phone or rumble a controller.
 *
 * Games ask for a named cue ("tap", "hit", "crown"...) and never think about patterns, motors or support.
 * Players choose a strength, which devices react (phone, controller, the controller's impulse triggers) and
 * which kinds of moment react (menus, combat, getting hurt, rewards, big moments) in the game's Settings. The
 * choice is shared by every Lok app on the same site.
 *
 * Every cue is rate-limited so a busy moment never turns into a constant buzz, and "off" costs nothing.
 *
 * Devices (plain words):
 * - Android phones and tablets: `navigator.vibrate` plays the cue's on/off pattern.
 * - iPhone and iPad: Safari has no vibrate. On iOS 18 and later, tapping a hidden switch control makes the
 *   Taptic Engine click, so each pulse of a pattern becomes one crisp tick. Apple only allows it during or just
 *   after a touch, so menu taps get it reliably and mid-game moments may not.
 * - Controllers (Xbox, PlayStation, Switch Pro on Chrome, Edge and the Xbox console's Edge browser): the
 *   Gamepad vibration actuator. Each cue is an authored rumble envelope of short segments, so a heavy hit thumps
 *   on the big left motor while a pickup buzzes on the small right one.
 * - Xbox impulse triggers: where the browser lists "trigger-rumble" (Edge and Chrome 126+ on Windows with an
 *   Xbox One or Series controller), cues that feel like pressure (firing, dashing, a boss falling) also kick
 *   the triggers under your fingers. Browsers that do not list it just get the body rumble.
 *
 * Framework-free; pure helpers are exported for tests.
 */

export type HapticStrength = "off" | "light" | "normal" | "strong";

/** Kinds of moment a player can switch on or off on their own. */
export type HapticCategory = "ui" | "combat" | "damage" | "rewards" | "moments";

export interface HapticPrefs {
  strength: HapticStrength;
  /** Rumble a connected controller. */
  controller: boolean;
  /** Buzz the phone or tablet itself. */
  phone: boolean;
  /** Use a controller's impulse triggers where the browser supports them. */
  triggers: boolean;
  /** Which kinds of moment react. */
  categories: Record<HapticCategory, boolean>;
}

/** What happened, in the game's own words. Add cues here as games need them (keep them generic). */
export type HapticCue =
  | "tap" // a button or tile press
  | "tick" // a countdown beat, a menu step
  | "step" // a small repeating beat: a hop, a footstep
  | "pickup" // a coin, gem or small reward
  | "hit" // you landed a hit
  | "crit" // you landed a critical hit
  | "kill" // you finished something
  | "bump" // two things collided
  | "explode" // an explosion or a break near you
  | "dash" // a burst of speed
  | "hurt" // you took a hit
  | "heartbeat" // low health: a double thump
  | "warn" // danger is coming
  | "bank" // something was safely banked
  | "levelUp" // a level, a rank, an upgrade
  | "heavy" // something huge landed nearby
  | "ultimate" // your big move fired
  | "bigKill" // a boss or champion fell
  | "crown" // a major win moment
  | "win" // the match is won
  | "lose"; // the match is lost

/** One slice of a controller rumble: motor strengths 0..1, optional trigger kicks 0..1. */
export interface RumbleSegment {
  ms: number;
  /** Big low-frequency motor (left grip): weight. */
  strong: number;
  /** Small high-frequency motor (right grip): buzz. */
  weak: number;
  /** Left trigger impulse motor. */
  lt?: number;
  /** Right trigger impulse motor. */
  rt?: number;
}

export const HAPTIC_PREFS_KEY = "lok.haptics.v1";
export const HAPTIC_PREFS_EVENT = "lokhaptics:prefs";
export const HAPTIC_STRENGTHS: HapticStrength[] = ["off", "light", "normal", "strong"];
export const HAPTIC_CATEGORIES: HapticCategory[] = ["ui", "combat", "damage", "rewards", "moments"];
export const DEFAULT_HAPTIC_PREFS: HapticPrefs = {
  strength: "normal",
  controller: true,
  phone: true,
  triggers: true,
  categories: { ui: true, combat: true, damage: true, rewards: true, moments: true },
};

/** Which switch in Settings governs each cue. */
export const CUE_CATEGORY: Record<HapticCue, HapticCategory> = {
  tap: "ui",
  tick: "ui",
  step: "combat",
  pickup: "rewards",
  hit: "combat",
  crit: "combat",
  kill: "combat",
  bump: "combat",
  explode: "combat",
  dash: "combat",
  hurt: "damage",
  heartbeat: "damage",
  warn: "damage",
  bank: "rewards",
  levelUp: "rewards",
  heavy: "moments",
  ultimate: "moments",
  bigKill: "moments",
  crown: "moments",
  win: "moments",
  lose: "damage",
};

/** Phone pattern in milliseconds: vibrate, pause, vibrate... Vibrate steps scale with strength. */
const PHONE: Record<HapticCue, number[]> = {
  tap: [8],
  tick: [6],
  step: [5],
  pickup: [10, 30, 12],
  hit: [14],
  crit: [10, 25, 26],
  kill: [22],
  bump: [18],
  explode: [40, 30, 20],
  dash: [12, 20, 8],
  hurt: [34],
  heartbeat: [30, 90, 22],
  warn: [24, 80, 24],
  bank: [14, 40, 22],
  levelUp: [16, 40, 16, 40, 40],
  heavy: [45],
  ultimate: [20, 30, 30, 30, 70],
  bigKill: [60, 50, 40, 50, 90],
  crown: [20, 50, 20, 50, 60],
  win: [30, 60, 30, 60, 90],
  lose: [70, 70, 40],
};

/**
 * Controller envelopes at "normal" strength. Authored, not derived: weight (strong motor) for impacts,
 * buzz (weak motor) for rewards and UI, trigger kicks for pressure moments.
 */
const PAD: Record<HapticCue, RumbleSegment[]> = {
  tap: [{ ms: 22, strong: 0, weak: 0.28 }],
  tick: [{ ms: 18, strong: 0, weak: 0.2 }],
  step: [{ ms: 26, strong: 0.12, weak: 0 }],
  pickup: [{ ms: 30, strong: 0, weak: 0.4 }, { ms: 30, strong: 0, weak: 0 }, { ms: 40, strong: 0, weak: 0.55 }],
  hit: [{ ms: 45, strong: 0.32, weak: 0.18, rt: 0.25 }],
  crit: [{ ms: 30, strong: 0.2, weak: 0.6, rt: 0.5 }, { ms: 60, strong: 0.55, weak: 0.2, rt: 0.2 }],
  kill: [{ ms: 70, strong: 0.45, weak: 0.25, rt: 0.3 }],
  bump: [{ ms: 60, strong: 0.4, weak: 0.1 }],
  explode: [{ ms: 90, strong: 0.85, weak: 0.4, lt: 0.4, rt: 0.4 }, { ms: 140, strong: 0.35, weak: 0.1 }],
  dash: [{ ms: 50, strong: 0.1, weak: 0.5, lt: 0.45 }, { ms: 60, strong: 0, weak: 0.2 }],
  hurt: [{ ms: 110, strong: 0.75, weak: 0.3, lt: 0.2 }],
  heartbeat: [{ ms: 70, strong: 0.5, weak: 0 }, { ms: 110, strong: 0, weak: 0 }, { ms: 60, strong: 0.35, weak: 0 }],
  warn: [{ ms: 80, strong: 0.3, weak: 0.3 }, { ms: 90, strong: 0, weak: 0 }, { ms: 80, strong: 0.3, weak: 0.3 }],
  bank: [{ ms: 40, strong: 0, weak: 0.4 }, { ms: 40, strong: 0, weak: 0 }, { ms: 80, strong: 0.2, weak: 0.5 }],
  levelUp: [{ ms: 60, strong: 0, weak: 0.4 }, { ms: 40, strong: 0, weak: 0 }, { ms: 60, strong: 0.1, weak: 0.55 }, { ms: 40, strong: 0, weak: 0 }, { ms: 140, strong: 0.3, weak: 0.7 }],
  heavy: [{ ms: 120, strong: 0.7, weak: 0, lt: 0.15, rt: 0.15 }],
  ultimate: [{ ms: 80, strong: 0.3, weak: 0.6, lt: 0.6, rt: 0.6 }, { ms: 120, strong: 0.8, weak: 0.5, lt: 0.9, rt: 0.9 }, { ms: 200, strong: 0.4, weak: 0.2 }],
  bigKill: [{ ms: 160, strong: 1, weak: 0.6, lt: 0.8, rt: 0.8 }, { ms: 80, strong: 0, weak: 0 }, { ms: 260, strong: 0.5, weak: 0.3, rt: 0.3 }],
  crown: [{ ms: 60, strong: 0.2, weak: 0.6 }, { ms: 60, strong: 0, weak: 0 }, { ms: 60, strong: 0.2, weak: 0.6 }, { ms: 60, strong: 0, weak: 0 }, { ms: 180, strong: 0.6, weak: 0.8 }],
  win: [{ ms: 90, strong: 0.3, weak: 0.7 }, { ms: 70, strong: 0, weak: 0 }, { ms: 90, strong: 0.3, weak: 0.7 }, { ms: 70, strong: 0, weak: 0 }, { ms: 260, strong: 0.7, weak: 0.9 }],
  lose: [{ ms: 220, strong: 0.7, weak: 0.1 }, { ms: 80, strong: 0, weak: 0 }, { ms: 300, strong: 0.35, weak: 0 }],
};

/** Minimum gap between two uses of the same cue, so nothing becomes a constant buzz. */
const MIN_GAP_MS: Record<HapticCue, number> = {
  tap: 40, tick: 120, step: 90, pickup: 70, hit: 110, crit: 120, kill: 90, bump: 120, explode: 160, dash: 150,
  hurt: 140, heartbeat: 900, warn: 600, bank: 150, levelUp: 500, heavy: 220, ultimate: 600, bigKill: 900, crown: 400,
  win: 800, lose: 800,
};

/** A cue may interrupt a rumble already playing only if it is at least this important. */
const PRIORITY: Record<HapticCue, number> = {
  tap: 1, tick: 1, step: 0, pickup: 1, hit: 1, crit: 2, kill: 2, bump: 2, explode: 3, dash: 2, hurt: 3, heartbeat: 2,
  warn: 3, bank: 2, levelUp: 3, heavy: 3, ultimate: 4, bigKill: 5, crown: 5, win: 5, lose: 5,
};

const SCALE: Record<HapticStrength, number> = { off: 0, light: 0.6, normal: 1, strong: 1.5 };
const MAX_RUMBLE_MS = 900;

export function normalizeHapticPrefs(raw: unknown): HapticPrefs {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<HapticPrefs>;
  const cats = (r.categories && typeof r.categories === "object" ? r.categories : {}) as Partial<Record<HapticCategory, unknown>>;
  const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
  return {
    strength: HAPTIC_STRENGTHS.includes(r.strength as HapticStrength) ? (r.strength as HapticStrength) : DEFAULT_HAPTIC_PREFS.strength,
    controller: bool(r.controller, DEFAULT_HAPTIC_PREFS.controller),
    phone: bool(r.phone, DEFAULT_HAPTIC_PREFS.phone),
    triggers: bool(r.triggers, DEFAULT_HAPTIC_PREFS.triggers),
    categories: Object.fromEntries(HAPTIC_CATEGORIES.map((c) => [c, bool(cats[c], true)])) as Record<HapticCategory, boolean>,
  };
}

/** The scaled phone pattern for a cue; empty when strength is off. Vibrate steps scale, pauses stay the same. */
export function hapticPattern(cue: HapticCue, strength: HapticStrength, intensity = 1): number[] {
  const k = SCALE[strength] * clamp01(intensity);
  if (k === 0) return [];
  return PHONE[cue].map((ms, i) => (i % 2 === 0 ? Math.max(1, Math.round(ms * k)) : ms));
}

/** The scaled controller envelope for a cue; empty when strength is off. Motors clamp to 0..1. */
export function rumbleSegments(cue: HapticCue, strength: HapticStrength, intensity = 1): RumbleSegment[] {
  const k = SCALE[strength] * clamp01(intensity);
  if (k === 0) return [];
  let total = 0;
  const out: RumbleSegment[] = [];
  for (const s of PAD[cue]) {
    if (total >= MAX_RUMBLE_MS) break;
    const ms = Math.min(s.ms, MAX_RUMBLE_MS - total);
    total += ms;
    const seg: RumbleSegment = { ms, strong: clamp01(s.strong * k), weak: clamp01(s.weak * k) };
    if (s.lt !== undefined) seg.lt = clamp01(s.lt * k);
    if (s.rt !== undefined) seg.rt = clamp01(s.rt * k);
    out.push(seg);
  }
  return out;
}

/** Back-compatible single-shot rumble summary (total length and peak motor strengths). */
export function padRumble(cue: HapticCue, strength: HapticStrength): { duration: number; weak: number; strong: number } | null {
  const segs = rumbleSegments(cue, strength);
  if (segs.length === 0) return null;
  return {
    duration: Math.min(500, segs.reduce((n, s) => n + s.ms, 0)),
    weak: Math.max(...segs.map((s) => s.weak)),
    strong: Math.max(...segs.map((s) => s.strong)),
  };
}

/** Which settings switch a cue belongs to. */
export function cueCategory(cue: HapticCue): HapticCategory {
  return CUE_CATEGORY[cue];
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
}

type StorageLike = Pick<Storage, "getItem" | "setItem">;
const store = (): StorageLike | null => {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
};

export function readHapticPrefs(storage: StorageLike | null = store()): HapticPrefs {
  try {
    return normalizeHapticPrefs(JSON.parse(storage?.getItem(HAPTIC_PREFS_KEY) ?? "null"));
  } catch {
    return normalizeHapticPrefs(null);
  }
}

export function writeHapticPrefs(next: Partial<HapticPrefs>, storage: StorageLike | null = store()): HapticPrefs {
  const current = readHapticPrefs(storage);
  const merged = normalizeHapticPrefs({ ...current, ...next, categories: { ...current.categories, ...(next.categories ?? {}) } });
  try {
    storage?.setItem(HAPTIC_PREFS_KEY, JSON.stringify(merged));
  } catch {
    /* private mode: the choice just will not persist */
  }
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(HAPTIC_PREFS_EVENT, { detail: merged }));
  cached = merged;
  return merged;
}

type Actuator = {
  effects?: string[];
  playEffect?: (type: string, params: object) => Promise<unknown>;
  reset?: () => Promise<unknown>;
};
const actuatorOf = (p: Gamepad | null): Actuator | undefined =>
  (p as (Gamepad & { vibrationActuator?: Actuator }) | null)?.vibrationActuator ?? undefined;

/** True on iPhone/iPad Safari, where only the hidden-switch Taptic click is available. */
function isAppleTouch(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints ?? 0) > 1);
}

export interface HapticSupport {
  /** The phone or tablet can buzz (Android vibrate, or the iOS 18+ Taptic click). */
  phone: boolean;
  /** Which way the phone buzzes. */
  phoneKind: "vibrate" | "taptic" | "none";
  /** A connected controller can rumble. */
  controller: boolean;
  /** A connected controller's impulse triggers can be used here. */
  triggers: boolean;
  /** The controller's name as the browser reports it, for the settings page. */
  padName: string | null;
}

/** What this device can do, for the settings page and config checks. */
export function hapticSupport(): HapticSupport {
  const nav = typeof navigator === "undefined" ? undefined : navigator;
  const vibrate = !!nav && typeof nav.vibrate === "function";
  const taptic = !vibrate && isAppleTouch();
  let controller = false;
  let triggers = false;
  let padName: string | null = null;
  try {
    for (const p of Array.from(nav?.getGamepads?.() ?? [])) {
      const act = actuatorOf(p);
      if (!p || !act) continue;
      controller = true;
      padName ??= p.id.replace(/\s*\(.*$/, "").trim() || p.id;
      if (act.effects?.includes("trigger-rumble")) triggers = true;
    }
  } catch {
    /* some browsers throw before a user gesture */
  }
  return { phone: vibrate || taptic, phoneKind: vibrate ? "vibrate" : taptic ? "taptic" : "none", controller, triggers, padName };
}

const lastAt = new Map<HapticCue, number>();
let cached: HapticPrefs | null = null;
if (typeof window !== "undefined") window.addEventListener(HAPTIC_PREFS_EVENT, (e) => (cached = normalizeHapticPrefs((e as CustomEvent).detail)));

/** Decide whether a cue may fire now (strength on, its kind switched on, and its gap passed). Exported for tests. */
export function hapticAllowed(
  cue: HapticCue,
  strength: HapticStrength,
  now: number,
  last: Map<HapticCue, number> = lastAt,
  categories: Record<HapticCategory, boolean> = DEFAULT_HAPTIC_PREFS.categories,
): boolean {
  if (strength === "off") return false;
  if (!categories[CUE_CATEGORY[cue]]) return false;
  const prev = last.get(cue);
  if (prev !== undefined && now - prev < MIN_GAP_MS[cue]) return false;
  last.set(cue, now);
  return true;
}

/* ---------------------------- controller player ---------------------------- */

interface PadPlayback {
  until: number;
  priority: number;
  timers: ReturnType<typeof setTimeout>[];
}
const playing = new Map<number, PadPlayback>();

/** Plays an envelope on one pad, segment by segment. A more important cue interrupts a lesser one. */
function playOnPad(index: number, act: Actuator, segs: RumbleSegment[], priority: number, useTriggers: boolean, now: number): void {
  const current = playing.get(index);
  if (current && now < current.until && priority < current.priority) return;
  if (current) for (const t of current.timers) clearTimeout(t);
  const triggerOk = useTriggers && !!act.effects?.includes("trigger-rumble");
  const timers: ReturnType<typeof setTimeout>[] = [];
  let at = 0;
  for (const s of segs) {
    const fire = () => {
      const params = { startDelay: 0, duration: s.ms, strongMagnitude: s.strong, weakMagnitude: s.weak };
      const kick = triggerOk && ((s.lt ?? 0) > 0 || (s.rt ?? 0) > 0);
      void act
        .playEffect?.(kick ? "trigger-rumble" : "dual-rumble", kick ? { ...params, leftTrigger: s.lt ?? 0, rightTrigger: s.rt ?? 0 } : params)
        ?.catch?.(() => undefined);
    };
    if (at === 0) fire();
    else timers.push(setTimeout(fire, at));
    at += s.ms;
  }
  playing.set(index, { until: now + at, priority, timers });
}

/* ------------------------------ iPhone Taptic ------------------------------ */

let tapticLabel: HTMLLabelElement | null = null;
function tapticClick(): void {
  if (typeof document === "undefined" || !document.body) return;
  if (!tapticLabel) {
    const id = "lok-taptic-switch";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.id = id;
    input.setAttribute("switch", "");
    input.tabIndex = -1;
    input.setAttribute("aria-hidden", "true");
    const label = document.createElement("label");
    label.htmlFor = id;
    label.setAttribute("aria-hidden", "true");
    const hide = "position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;";
    input.style.cssText = hide;
    label.style.cssText = hide;
    document.body.append(input, label);
    tapticLabel = label;
  }
  tapticLabel.click();
}

/** Each vibrate step of a pattern becomes one Taptic click (only ticks are available on iPhone). */
function playTaptic(pattern: number[]): void {
  let at = 0;
  for (let i = 0; i < pattern.length; i += 1) {
    if (i % 2 === 0) {
      if (at === 0) tapticClick();
      else setTimeout(tapticClick, at);
    }
    at += pattern[i]!;
  }
}

/* --------------------------------- public ---------------------------------- */

export interface HapticOptions {
  /** 0..1, scales this one firing (a small hit lighter than a big one). Default 1. */
  intensity?: number;
  /** Fire even when the cue's own kind is switched off (only for the Settings "Try" buttons). */
  preview?: boolean;
}

/** Fire a cue. Safe to call anywhere, any time: it does nothing when unsupported, off, or too soon. */
export function haptic(cue: HapticCue, options: HapticOptions = {}): void {
  if (typeof navigator === "undefined") return;
  const prefs = (cached ??= readHapticPrefs());
  const now = typeof performance !== "undefined" ? performance.now() : Date.now();
  const categories = options.preview ? DEFAULT_HAPTIC_PREFS.categories : prefs.categories;
  if (!hapticAllowed(cue, prefs.strength, now, lastAt, categories)) return;
  const intensity = options.intensity ?? 1;
  try {
    if (prefs.phone) {
      const pattern = hapticPattern(cue, prefs.strength, intensity);
      if (pattern.length) {
        if (typeof navigator.vibrate === "function") navigator.vibrate(pattern);
        else if (isAppleTouch()) playTaptic(pattern);
      }
    }
    if (prefs.controller) {
      const segs = rumbleSegments(cue, prefs.strength, intensity);
      if (!segs.length) return;
      const pads = Array.from(navigator.getGamepads?.() ?? []);
      for (const p of pads) {
        const act = actuatorOf(p);
        if (p && act) playOnPad(p.index, act, segs, PRIORITY[cue], prefs.triggers, now);
      }
    }
  } catch {
    /* haptics are a nicety: never let one break a game */
  }
}

/** Stop every controller rumble now (pause menus, leaving a game). */
export function stopHaptics(): void {
  for (const p of playing.values()) for (const t of p.timers) clearTimeout(t);
  playing.clear();
  try {
    for (const p of Array.from(navigator.getGamepads?.() ?? [])) void actuatorOf(p)?.reset?.()?.catch?.(() => undefined);
    if (typeof navigator.vibrate === "function") navigator.vibrate(0);
  } catch {
    /* nothing to stop */
  }
}
