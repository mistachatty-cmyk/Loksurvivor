// Pure decisions for the Lok sound system: no AudioContext, no DOM, so every
// rule here runs under plain `node --test`. The engine turns these into sound.

import { BUDGET, MIX, TIMING } from './tokens.js';

const c01 = (v) => Math.max(0, Math.min(1, v));

/** Small seeded PRNG (mulberry32) so plans are reproducible. */
export function seededRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Night is the dark quarter on each side of midnight (phase 0/1 = midnight). */
export function isNightPhase(phase) {
  const p = ((phase % 1) + 1) % 1;
  return p < 0.22 || p > 0.78;
}

/** Adds events-per-minute on top of a rate table. Returns a new table. */
export function addRates(base, extra) {
  const out = { ...base };
  for (const [k, v] of Object.entries(extra)) out[k] = (out[k] ?? 0) + v;
  return out;
}

/**
 * Accents for one window. Same seed and window in, same accents out.
 * `combat` (0..1) thins the quiet sounds so they never compete with a fight.
 */
export function planAccents(scape, seed, windowIndex, durSec, night, combat = 0) {
  const rng = seededRng(seed * 7919 + windowIndex * 104729);
  const rates = night && scape.night ? scape.night : scape.day;
  const thin = 1 - c01(combat) * 0.6;
  const out = [];
  for (const [kind, perMin] of Object.entries(rates)) {
    if (!perMin || perMin <= 0) continue;
    const perSec = (perMin / 60) * thin;
    let t = rng() / perSec;
    while (t < durSec) {
      out.push({ at: t, kind, vel: 0.45 + rng() * 0.55, pitch: rng(), pan: rng() * 2 - 1 });
      t += (0.5 + rng()) / perSec;
    }
  }
  out.sort((a, b) => a.at - b.at);
  return out.slice(0, BUDGET.maxAccentsPerWindow);
}

/** Feed distance moved each frame; true when a foot lands. Mutates `state`. */
export function advanceStride(state, dist, stride = TIMING.strideUnits) {
  if (!(dist > 0) || dist > stride * 4) {
    if (!(dist > 0)) state.travelled = Math.min(state.travelled, stride * 0.6);
    return false;
  }
  state.travelled += dist;
  if (state.travelled < stride) return false;
  state.travelled -= stride;
  state.foot = state.foot === 0 ? 1 : 0;
  return true;
}

/** Seconds until the next idle creature sound. Busier screens chatter more, never faster than the budget. */
export function nextChatterDelaySec(nearbyCount, rand) {
  if (nearbyCount <= 0) return 2.5 + rand * 2;
  const busy = Math.min(1, nearbyCount / 30);
  return BUDGET.minChatterSec + (1 - busy) * 2.2 + rand * 1.2;
}

/** Loudness and stereo place of a sound at (dx, dy) from the listener. */
export function spatialize(dx, dy, radius = BUDGET.chatterRadius) {
  const d = Math.hypot(dx, dy);
  const gain = c01(1 - d / radius) ** 1.4;
  const pan = Math.max(-0.9, Math.min(0.9, dx / (radius * 0.6)));
  return { gain, pan };
}

/* ------------------------------------------------------------------ */
/* Music coupling                                                      */
/* ------------------------------------------------------------------ */

/**
 * Bed level from what the music is doing. Not a switch: the bed breathes
 * against the music's loudness, so quiet intros, breakdowns and the gap
 * between tracks let the world back in, and a loud drop pushes it down.
 */
export function bedLevelFor(musicPlaying, energy) {
  if (!musicPlaying) return MIX.bedSolo;
  const loud = c01(energy * 1.6);
  return MIX.bedUnderMusic + (MIX.bedSolo - MIX.bedUnderMusic) * (1 - loud) * 0.6;
}

/** True when the music clock is trustworthy enough to lock sounds to it. */
export function canBeatLock(frame) {
  return !!frame && frame.bpm > 0 && frame.confidence >= TIMING.beatLockConfidence;
}

/**
 * Moves audio time `t` onto the music grid. `now` is the audio time the
 * frame was read at; `subdivision` 2 means half beats. Snaps forward only,
 * never by more than `TIMING.maxBeatWaitSec`, else `t` is returned unchanged.
 */
export function snapToGrid(t, now, frame, subdivision = 2) {
  if (!canBeatLock(frame)) return t;
  const step = 60 / frame.bpm / subdivision;
  const intoStep = ((frame.phase * subdivision) % 1) * step;
  const firstGrid = now + (step - intoStep);
  const k = Math.max(0, Math.ceil((t - firstGrid) / step - 1e-6));
  const snapped = firstGrid + k * step;
  return snapped - t <= TIMING.maxBeatWaitSec ? snapped : t;
}
