// Lok sound design tokens. Every Lok game mixes against these numbers so the
// family sounds like one family: change a token here, not in a game.

/** Mix levels, 0..1 gains on the shared AudioContext. */
export const MIX = Object.freeze({
  /** Ambience bed while the player's music is loud. */
  bedUnderMusic: 0.14,
  /** Ambience bed with no music: louder so a quiet game is never dead air. */
  bedSolo: 0.3,
  /** Accents (birds, drips, drones) relative to the bed. */
  accentOverBed: 2.2,
  /** Footsteps, creature voices, heavy steps. */
  action: 0.6,
  /** How far a big moment (boss kill, ultimate) dips the world for a breath. */
  duckDepth: 0.55,
});

/** Frequency rules. */
export const FREQ = Object.freeze({
  /** The bed is air, not rumble: everything under this is cut. Accents skip it. */
  bedHighpassHz: 140,
  /** Brown-noise beds sit around here; never centre a bed below 300 Hz. */
  bedCenterHz: 520,
});

/** Budgets that keep huge crowds a texture, never a wall of noise. */
export const BUDGET = Object.freeze({
  /** One-shot world voices alive at once (footsteps, creatures, thuds). */
  maxVoices: 10,
  /** Accents planned per window. */
  maxAccentsPerWindow: 10,
  /** Seconds per accent planning window. */
  windowSec: 4,
  /** Fastest idle creature chatter, seconds. */
  minChatterSec: 0.7,
  /** Creatures further than this from the listener never chatter (world units). */
  chatterRadius: 460,
});

/** Timing tokens, shared with the visual reactiveness standard. */
export const TIMING = Object.freeze({
  /** World units between footfalls at walking pace. */
  strideUnits: 26,
  /** Seconds the bed takes to follow a level change. */
  bedGlideSec: 1.2,
  /** A beat-locked sound may wait at most this long for the grid, seconds. */
  maxBeatWaitSec: 0.35,
  /** Below this music confidence nothing locks to the beat. */
  beatLockConfidence: 0.5,
});
