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
  curseAtSec: number | null;
  wagonAtSec: number | null;
  gravityAtSec: number | null;
  echoAtSec: number | null;
}

export type CurseKind = 'slow' | 'thin' | 'glass';
export const CURSES: Record<CurseKind, { name: string; text: string }> = {
  slow: { name: 'Heavy Boots', text: 'you move 15% slower' },
  thin: { name: 'Thin Gems', text: 'experience gems are worth half' },
  glass: { name: 'Glass Skin', text: 'you take 30% more damage' },
};
export const TWIST_CURSE_MS = 45000;
export const TWIST_CURSE_CHANCE = 0.2;
export const TWIST_CURSE_PRIZE_COINS = 120;
export const TWIST_WAGON_CHANCE = 0.15;
export const TWIST_WAGON_MS = 25000;
export const WAGON_OFFERS = [
  { id: 'heal', cost: 30, label: 'HEAL 30' },
  { id: 'level', cost: 60, label: 'LEVEL 60' },
  { id: 'gems', cost: 20, label: 'GEMS 20' },
] as const;
export type WagonOfferId = (typeof WAGON_OFFERS)[number]['id'];
export const TWIST_GRAVITY_CHANCE = 0.2;
export const TWIST_GRAVITY_MS = 8000;
export const TWIST_ECHO_CHANCE = 0.2;
export const TWIST_ECHO_MS = 15000;
export const TWIST_ECHO_DELAY_MS = 1000;
export const TWIST_ECHO_MAX_PENDING = 60;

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
  const plan: TwistPlan = { wantedAtSec: null, gateAtSec: null, relayAtSec: null, curseAtSec: null, wagonAtSec: null, gravityAtSec: null, echoAtSec: null };
  // Always draw in the same order so each choice stays independent of the others.
  const wanted = at(0.3, 0.55);
  const gate = at(0.2, 0.6);
  const relay = at(0.15, 0.5);
  const gateRoll = rng();
  const relayRoll = rng();
  // Added later: always drawn AFTER the originals so an existing seed keeps its old plan.
  const curse = at(0.25, 0.65);
  const wagon = at(0.35, 0.7);
  const gravity = at(0.2, 0.6);
  const echo = at(0.2, 0.6);
  const curseRoll = rng();
  const wagonRoll = rng();
  const gravityRoll = rng();
  const echoRoll = rng();
  if (!allowed) return plan;
  if (hasWanted) plan.wantedAtSec = Math.max(20, wanted);
  if (gateRoll < TWIST_GATE_CHANCE) plan.gateAtSec = Math.max(20, gate);
  if (relayRoll < TWIST_RELAY_CHANCE) plan.relayAtSec = Math.max(15, relay);
  if (curseRoll < TWIST_CURSE_CHANCE) plan.curseAtSec = Math.max(25, curse);
  if (wagonRoll < TWIST_WAGON_CHANCE) plan.wagonAtSec = Math.max(60, wagon);
  if (gravityRoll < TWIST_GRAVITY_CHANCE) plan.gravityAtSec = Math.max(20, gravity);
  if (echoRoll < TWIST_ECHO_CHANCE) plan.echoAtSec = Math.max(20, echo);
  return plan;
}
