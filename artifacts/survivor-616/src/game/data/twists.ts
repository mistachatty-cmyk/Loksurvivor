/**
 * Twists: rare mid-run moments that mix up a run. Planned once per run from their own rng (seed + 0x7a11), so whether
 * and when they happen never shifts any other roll. See world.ts `updateTwists`.
 *  - Wanted: a live revenge bounty's enemy shows up as a marked, tougher elite; defeating it pays on the spot.
 *  - Gamble Gate: stand in the gate to opt in to double or nothing (tougher enemies, doubled coin drops, capped).
 *  - Rhythm Relay: tap the ring on its beat enough times for a short damage and cooldown boost. Misses cost nothing.
 */
export interface TwistPlan {
  wantedAtSec: number | null;
  gateAtSec: number | null;
  relayAtSec: number | null;
}

export const TWIST_BEAT_MS = 700;
export const TWIST_RELAY_WINDOW_MS = 150;
export const TWIST_RELAY_HITS_NEEDED = 8;
export const TWIST_GAMBLE_HP_MULT = 1.5;
/** Most extra coin value a Gamble Gate can add in one run. */
export const TWIST_GAMBLE_COIN_CAP = 250;
export const TWIST_GATE_CHANCE = 0.3;
export const TWIST_RELAY_CHANCE = 0.3;

export function planTwists(rng: () => number, spanSec: number, hasWanted: boolean, allowed: boolean): TwistPlan {
  const at = (lo: number, hi: number) => Math.round(spanSec * (lo + rng() * (hi - lo)));
  const plan: TwistPlan = { wantedAtSec: null, gateAtSec: null, relayAtSec: null };
  // Always draw in the same order so each choice stays independent of the others.
  const wanted = at(0.3, 0.55);
  const gate = at(0.2, 0.6);
  const relay = at(0.15, 0.5);
  const gateRoll = rng();
  const relayRoll = rng();
  if (!allowed) return plan;
  if (hasWanted) plan.wantedAtSec = Math.max(20, wanted);
  if (gateRoll < TWIST_GATE_CHANCE) plan.gateAtSec = Math.max(20, gate);
  if (relayRoll < TWIST_RELAY_CHANCE) plan.relayAtSec = Math.max(15, relay);
  return plan;
}
