/**
 * Bass shake: the run camera kicks with the music's low end.
 *
 * Two layers, both render-only (the simulation never sees them):
 *  - Kick: on a detected hit, a short punch whose size follows how heavy the
 *    bass is at that moment (sub weighs most), so a soft kick barely nudges
 *    and an 808 drop really lands. A tiny zoom punch and roll ride with it.
 *  - Jiggle: a smooth, low-amplitude wobble that follows the bass level
 *    between hits, so a heavy bassline keeps the frame alive.
 *
 * The player sets Amount (how far it moves) and Threshold (how heavy the bass
 * must be before a kick counts) in Settings. Reduced motion turns it off.
 * Pure math is exported for tests; tuning lives in BASS_SHAKE_TUNING so it can
 * be adjusted after playtesting without touching the logic.
 */

import { createPref } from '@/lib/devicePref';

export const BASS_SHAKE_TUNING = {
  /** Screen pixels a full-weight kick moves at Amount 100. */
  kickPx: 9,
  /** Kick decay, per second (higher = snappier). */
  kickDecay: 16,
  /** Zoom punch on a full-weight kick (0.02 = 2%). */
  zoomPunch: 0.018,
  /** Roll on a full-weight kick, radians. */
  rollRad: 0.0045,
  /** Continuous jiggle at full bass, pixels. */
  jigglePx: 1.6,
  /** Jiggle frequencies, Hz (two unrelated ones so it never looks mechanical). */
  jiggleHzA: 7.3,
  jiggleHzB: 11.9,
} as const;

/** How heavy the low end is right now, 0..1. Sub counts most: that is the part you feel. */
export function bassWeight(bands: { sub: number; bass: number; lowMid: number }): number {
  return Math.max(0, Math.min(1, bands.sub * 0.55 + bands.bass * 0.35 + bands.lowMid * 0.1));
}

/**
 * Size of a kick, 0..1, from the bass weight at the hit and the player's threshold (0..1).
 * Below the threshold nothing happens; above it the kick grows on a curve so heavy bass
 * shakes disproportionately more than medium bass.
 */
export function kickStrength(weight: number, threshold: number): number {
  const t = Math.max(0, Math.min(0.95, threshold));
  if (weight <= t) return 0;
  const x = (weight - t) / (1 - t);
  return Math.min(1, x ** 1.4 * 1.15);
}

export interface BassShakeOffset {
  x: number;
  y: number;
  zoom: number;
  roll: number;
}

const ZERO: BassShakeOffset = { x: 0, y: 0, zoom: 1, roll: 0 };

/** Stateful follower: feed it one audio frame per rendered frame. */
export class BassShaker {
  private kick = 0;
  private dirX = 0;
  private dirY = 0;
  private roll = 0;
  private level = 0;
  private lastMs = 0;
  private lastBeat = -1;

  update(
    audio: { bands: { sub: number; bass: number; lowMid: number }; onset: boolean; beatIndex: number; source: string },
    nowMs: number,
    amount: number,
    threshold: number,
  ): BassShakeOffset {
    const dt = this.lastMs ? Math.min(0.05, Math.max(0, (nowMs - this.lastMs) / 1000)) : 1 / 60;
    this.lastMs = nowMs;
    if (amount <= 0 || audio.source === 'none') {
      this.kick = 0;
      this.level = 0;
      return ZERO;
    }
    const weight = bassWeight(audio.bands);
    // Smooth the jiggle level: quick to rise, slow to fall.
    this.level += (weight - this.level) * (1 - Math.exp(-(weight > this.level ? 18 : 4) * dt));
    // One kick per detected hit (onset frames can repeat across a beat).
    if (audio.onset && (audio.beatIndex !== this.lastBeat || this.kick < 0.2)) {
      this.lastBeat = audio.beatIndex;
      const k = kickStrength(weight, threshold);
      if (k > this.kick) {
        this.kick = k;
        const a = Math.random() * Math.PI * 2;
        // Kicks favour vertical: a bass hit reads as the floor thumping.
        this.dirX = Math.cos(a) * 0.55;
        this.dirY = Math.abs(Math.sin(a)) * 0.9 + 0.35;
        this.roll = (Math.random() < 0.5 ? -1 : 1) * k;
      }
    }
    this.kick *= Math.exp(-BASS_SHAKE_TUNING.kickDecay * dt);
    const T = BASS_SHAKE_TUNING;
    const amt = amount;
    const s = nowMs / 1000;
    const jig = this.level * this.level * T.jigglePx * amt;
    // A damped bounce: the kick swings once past centre as it settles.
    const bounce = this.kick * Math.cos((1 - this.kick) * Math.PI * 1.5);
    return {
      x: bounce * this.dirX * T.kickPx * amt + Math.sin(s * T.jiggleHzA * Math.PI * 2) * jig,
      y: bounce * this.dirY * T.kickPx * amt + Math.sin(s * T.jiggleHzB * Math.PI * 2 + 1.3) * jig,
      zoom: 1 + this.kick * T.zoomPunch * amt,
      roll: this.roll * this.kick * T.rollRad * amt,
    };
  }
}

/* ------------------------------ settings ------------------------------ */

const PERCENTS = ['0', '10', '20', '30', '40', '50', '60', '70', '80', '90', '100'] as const;
type Percent = (typeof PERCENTS)[number];
const isPercent = (raw: string): raw is Percent => (PERCENTS as readonly string[]).includes(raw);

/** How far the camera moves with the bass. 0 turns bass shake off. Default 60. */
export const bassShakeAmountPref = createPref<Percent>('survivor616.bassShake.amount.v1', '60', isPercent);
/** How heavy the bass must be before a kick counts. Default 30. */
export const bassShakeThresholdPref = createPref<Percent>('survivor616.bassShake.threshold.v1', '30', isPercent);
export const BASS_SHAKE_STEPS = PERCENTS;

/** The shared shaker for the run camera. */
export const runBassShaker = new BassShaker();

/** Cached 0..1 settings for the render loop (no storage reads per frame). */
let amountCache = Number(bassShakeAmountPref.get()) / 100;
let thresholdCache = Number(bassShakeThresholdPref.get()) / 100;
bassShakeAmountPref.subscribe(() => (amountCache = Number(bassShakeAmountPref.get()) / 100));
bassShakeThresholdPref.subscribe(() => (thresholdCache = Number(bassShakeThresholdPref.get()) / 100));
export const bassShakeAmount = (): number => amountCache;
export const bassShakeThreshold = (): number => thresholdCache;
