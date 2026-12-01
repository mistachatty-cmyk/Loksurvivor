/**
 * Coin Mayhem: a short bonus run offered by the Digi Bounty Chief. Experience gems turn into showers of coins that fly
 * out of every defeated enemy and still level you up when grabbed, but the cred it pays is capped per run and the
 * offer is limited per day, so it is a party and not a faucet. The map is a synthesized `AreaDef` (like hunt maps), so
 * the simulation only needs the `coinMayhem` flag.
 */
import { AREAS } from '@/game/data/areas';
import type { AreaDef } from '@/game/types';

export const MAYHEM_AREA_ID = 'mayhem-coin';
export const MAYHEM_DURATION_SEC = 75;
/** The most cred one Coin Mayhem run can pay. */
export const MAYHEM_RUN_CRED_CAP = 300;
/** Plays that pay per local day. */
export const MAYHEM_DAILY_PLAYS = 2;

export const isMayhemAreaId = (areaId: string): boolean => areaId === MAYHEM_AREA_ID;
export const mayhemOfferId = (dayKey: string): string => `mayhem:${dayKey}`;
export const isMayhemOfferId = (id: string): boolean => id.startsWith('mayhem:');

export function mayhemArea(): AreaDef {
  const base = AREAS.find((a) => !a.endless && a.id === 'monroe-strip') ?? AREAS.find((a) => !a.endless) ?? AREAS[0]!;
  return {
    ...base,
    id: MAYHEM_AREA_ID,
    name: 'Coin Mayhem',
    description: 'A bonus run where every defeat bursts into coins. Fast, loud and capped.',
    endless: undefined,
    endlessTheme: undefined,
    durationSec: MAYHEM_DURATION_SEC,
    waves: base.waves
      .filter((w) => w.fromSec < MAYHEM_DURATION_SEC - 10)
      .map((w) => ({ ...w, toSec: Math.min(w.toSec, MAYHEM_DURATION_SEC - 5), ratePerSec: w.ratePerSec * 1.4 })),
    musicEvents: undefined,
    rescueAllyId: undefined,
    discoveryId: undefined,
    landmark: undefined,
    randomDrops: undefined,
    coinMayhem: true,
    unlock: { kind: 'default' },
  };
}
