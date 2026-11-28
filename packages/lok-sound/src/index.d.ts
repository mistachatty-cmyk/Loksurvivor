/* ------------------------------ tokens ------------------------------ */
export const MIX: Readonly<{ bedUnderMusic: number; bedSolo: number; accentOverBed: number; action: number; duckDepth: number }>;
export const FREQ: Readonly<{ bedHighpassHz: number; bedCenterHz: number }>;
export const BUDGET: Readonly<{ maxVoices: number; maxAccentsPerWindow: number; windowSec: number; minChatterSec: number; chatterRadius: number }>;
export const TIMING: Readonly<{ strideUnits: number; bedGlideSec: number; maxBeatWaitSec: number; beatLockConfidence: number }>;

/* ------------------------------ styles ------------------------------ */
export type WorldStyleId = 'digital-dystopia' | 'medieval-realm' | 'neutral';
export interface WorldStyle {
  id: WorldStyleId;
  /** 0..1 how much of the world's nature is rebuilt from data (bit-crushed, robotic). */
  digitize: number;
  creatureDigitize: number;
  humanDigitize: number;
  signature: readonly AccentKind[];
  /** Fire a soft `gridPulse` on loud downbeats. */
  pulseWithMusic: boolean;
}
export const WORLD_STYLES: Readonly<Record<WorldStyleId, Readonly<WorldStyle>>>;

/* ---------------------------- soundscapes --------------------------- */
export type AccentKind =
  | 'bird' | 'birdFlyby' | 'crow' | 'gull' | 'cricket' | 'owl' | 'rat'
  | 'drip' | 'leaves' | 'gust' | 'creak' | 'clank' | 'car' | 'siren' | 'thunder' | 'murmur' | 'bubble'
  | 'spark' | 'glitch' | 'drone' | 'broadcast' | 'arc' | 'gridPulse'
  | 'bell' | 'crackle';

export interface BedLayers {
  wind: number;
  rain: number;
  water: number;
  /** Power grid hum and far machinery. */
  hum: number;
  /** Electric buzz. */
  buzz: number;
  /** Room tone for roofed spaces. */
  room: number;
  /** Data wind: the air ticking with packets. */
  data: number;
}

export type AccentRates = Partial<Record<AccentKind, number>>;
export type FootstepSurface = 'concrete' | 'grass' | 'wet' | 'metal' | 'stone' | 'wood' | 'digital';
export type CreatureVoice = 'growl' | 'screech' | 'servo' | 'gurgle' | 'glitch' | 'moan' | 'buzz' | 'grunt' | 'roar';

export interface Soundscape {
  id: string;
  style?: WorldStyleId;
  /** Overrides the style's digitize for this place. */
  digitize?: number;
  bed: BedLayers;
  /** Events per minute, by day. */
  day: AccentRates;
  /** Events per minute at night; falls back to `day`. */
  night?: AccentRates;
  footstep: FootstepSurface;
  /** A sparse music-box line the place hums to itself. Plays only while no music does. */
  melody?: { notes: readonly number[]; everySec: number; wave?: OscillatorType };
}

/* ------------------------------- plan ------------------------------- */
export interface PlannedAccent { at: number; kind: AccentKind; vel: number; pitch: number; pan: number }
export interface StrideState { travelled: number; foot: 0 | 1 }
/** The subset of a music clock frame the sound system reads (616's `AudioFrame` fits). */
export interface MusicClock { playing?: boolean; energy?: number; bpm: number; phase: number; confidence: number }

export function seededRng(seed: number): () => number;
export function isNightPhase(phase: number): boolean;
export function addRates(base: AccentRates, extra: AccentRates): AccentRates;
export function planAccents(scape: Soundscape, seed: number, windowIndex: number, durSec: number, night: boolean, combat?: number): PlannedAccent[];
export function advanceStride(state: StrideState, dist: number, stride?: number): boolean;
export function nextChatterDelaySec(nearbyCount: number, rand: number): number;
export function spatialize(dx: number, dy: number, radius?: number): { gain: number; pan: number };
export function bedLevelFor(musicPlaying: boolean, energy: number): number;
export function canBeatLock(frame: MusicClock | null | undefined): boolean;
export function snapToGrid(t: number, now: number, frame: MusicClock, subdivision?: number): number;

/* ------------------------------ engine ------------------------------ */
export interface SoundscapeEngineOptions {
  seed?: number;
  style?: WorldStyleId;
  /** Player's ambience volume, 0..1, read live. */
  ambienceGain?: () => number;
  /** Player's effects volume, 0..1, read live. */
  actionGain?: () => number;
}

export interface SoundscapeEngine {
  /** Every rendered frame. Plans accents a window ahead. */
  tick(night: boolean, combat: number): void;
  /** Every rendered frame: what the music is doing (from the game's beat clock). */
  setMusic(clock: MusicClock & { playing: boolean; energy: number }): void;
  footstep(surface: FootstepSurface, foot: 0 | 1, speedMult?: number): void;
  /** A creature sound. `digitize` defaults to the style's creature amount; beat-locked by default. */
  voice(kind: CreatureVoice, gain: number, pan: number, pitch?: number, digitize?: number, beatLock?: boolean): void;
  heavyStep(gain: number, pan: number): void;
  /** Fire one accent now (e.g. `gridPulse` on a downbeat). */
  accentNow(kind: AccentKind, vel?: number, pan?: number): void;
  /** Dip the whole world for a breath on a big moment. */
  duck(amount?: number, seconds?: number): void;
  setAmbienceEnabled(enabled: boolean): void;
  setActionEnabled(enabled: boolean): void;
  dispose(): void;
}

export function createSoundscapeEngine(context: AudioContext | BaseAudioContext | null, scape: Soundscape, options?: SoundscapeEngineOptions): SoundscapeEngine;
