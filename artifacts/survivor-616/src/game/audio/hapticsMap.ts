/**
 * Every gameplay sound has a matching feel. This is the one table that says
 * which Lok haptic cue each SFX cue fires and how hard, so the whole game
 * (runs, menus, shop, encounters) gets phone buzz and controller rumble from
 * the single place sounds already flow through (`useSfxPlayer`).
 *
 * Pure. The shared SDK (`lib/lok-universe/src/haptics.ts`) does the buzzing,
 * the rate limits and the player's settings.
 */

import type { HapticCue } from '../../../../../lib/lok-universe/src/haptics';
import type { SfxCueId } from './sfxCues';

export interface HapticForSfx {
  cue: HapticCue;
  /** 0..1, how hard this sound's moment should feel. */
  intensity: number;
}

/** `null` = no feel for this sound (too frequent, or purely cosmetic). */
export const SFX_HAPTICS: Record<SfxCueId, HapticForSfx | null> = {
  // Combat you deal. Plain hits are light on purpose: a swarm lands dozens a second.
  hit: { cue: 'hit', intensity: 0.35 },
  critHit: { cue: 'crit', intensity: 0.8 },
  kill: { cue: 'kill', intensity: 0.5 },
  stomp: { cue: 'explode', intensity: 0.7 },
  obstacleBreak: { cue: 'bump', intensity: 0.6 },
  blockCrack: { cue: 'tick', intensity: 0.5 },
  glassShatter: { cue: 'explode', intensity: 0.5 },
  iceShatter: { cue: 'explode', intensity: 0.55 },
  dash: { cue: 'dash', intensity: 1 },
  tokenBlast: { cue: 'explode', intensity: 0.9 },
  // Damage you take.
  playerHurt: { cue: 'hurt', intensity: 1 },
  playerDown: { cue: 'lose', intensity: 1 },
  lowHealth: { cue: 'heartbeat', intensity: 0.9 },
  bossWarning: { cue: 'warn', intensity: 1 },
  // Rewards.
  gemPickup: { cue: 'pickup', intensity: 0.6 },
  pickupXp: { cue: 'pickup', intensity: 0.35 },
  pickupCred: { cue: 'pickup', intensity: 0.6 },
  pickupHealth: { cue: 'pickup', intensity: 0.8 },
  pickupKey: { cue: 'bank', intensity: 0.8 },
  heal: { cue: 'pickup', intensity: 0.7 },
  tokenGet: { cue: 'pickup', intensity: 0.5 },
  speedTally: null,
  levelUp: { cue: 'levelUp', intensity: 1 },
  lootBox: { cue: 'bank', intensity: 1 },
  cardPack: { cue: 'bank', intensity: 0.9 },
  purchase: { cue: 'bank', intensity: 0.8 },
  extraLifeSave: { cue: 'crown', intensity: 0.9 },
  ringPass: { cue: 'tick', intensity: 0.6 },
  ringPassHigh: { cue: 'tick', intensity: 0.9 },
  ringFinish: { cue: 'crown', intensity: 0.8 },
  // Big moments.
  ultimate: { cue: 'ultimate', intensity: 1 },
  bossKill: { cue: 'bigKill', intensity: 1 },
  waveStart: { cue: 'warn', intensity: 0.5 },
  lokPetEntrance: { cue: 'levelUp', intensity: 0.6 },
  // Menus.
  uiClick: { cue: 'tap', intensity: 1 },
  uiNav: { cue: 'tick', intensity: 0.7 },
  purchaseFail: { cue: 'warn', intensity: 0.6 },
  meow: null,
};

/** The feel for a sound; on-beat moments land a little harder, matching the on-beat sound bonus. */
export function hapticForSfx(cueId: SfxCueId, onBeat = false): HapticForSfx | null {
  const h = SFX_HAPTICS[cueId];
  if (!h) return null;
  return onBeat ? { cue: h.cue, intensity: Math.min(1, h.intensity * 1.15) } : h;
}
