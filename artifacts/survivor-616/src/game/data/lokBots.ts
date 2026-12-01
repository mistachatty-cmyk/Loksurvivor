/**
 * Lok Bots: rare runners that cross the arena and are played by TAPPING, not shooting. They are not enemies (never in
 * `w.enemies`, never targeted or damaged). The first is the Coin Piñata: every tap bursts more coins than the last, and
 * the final tap rains hundreds. The other variants drop hazards or throw buffs at enemies as they run past.
 * Placeholder procedural art (a small bot rig recolored per variant); the real Lok Bot design replaces `rig`/`palette`.
 * Records only: add a variant by adding a `LokBotDef`, not by editing the loop.
 */
import { palette } from '@/game/data/authoring';
import { blobRig } from '@/game/sprites/rigs';
import type { SpritePalette, SpriteRig } from '@/game/types';

export type LokBotBehavior = 'pinata' | 'thief' | 'bomb' | 'poison-coin' | 'splash';
export type LokBotHazard = 'blast' | 'shock';
export type LokBotBuff = 'haste' | 'big' | 'power' | 'invisible';

export interface LokBotDef {
  id: string;
  name: string;
  behavior: LokBotBehavior;
  /** Seconds the bot takes to run across the screen. */
  crossSec: number;
  /** Pinata / thief: taps needed is rolled in this range. */
  tapsNeeded?: [number, number];
  /** Coins and gems the last tap rains (defaults to the Pinata's). */
  finalCoins?: number;
  finalGems?: number;
  /** Bomb: what the drops are, how many, and the fuse. */
  hazard?: LokBotHazard;
  drops?: number;
  fuseMs?: number;
  /** Splash: radius form hits everything in the radius; otherwise random enemies are picked. */
  radiusForm?: boolean;
  buffs?: LokBotBuff[];
  rig: SpriteRig;
  palette: SpritePalette;
  /** Relative chance when a bot is picked. */
  weight: number;
}

const botRig = blobRig({ height: 14, width: 10, spikes: true, tendrils: true });

export const LOK_BOTS: LokBotDef[] = [
  { id: 'heist-bot', name: 'Heist Bot', behavior: 'thief', crossSec: 4.5, tapsNeeded: [3, 4], finalCoins: 70, finalGems: 2, rig: botRig, weight: 2.5,
    palette: palette({ ink: '#1a1a1a', body: '#94a3b8', bodyDark: '#475569', accent: '#fde047' }) },
  { id: 'coin-pinata', name: 'Coin Pinata Bot', behavior: 'pinata', crossSec: 9, tapsNeeded: [15, 25], rig: botRig, weight: 5,
    palette: palette({ ink: '#2b1d05', body: '#f5c542', bodyDark: '#b8860b', accent: '#fff3b0' }) },
  { id: 'bomb-runner', name: 'Fuse Bot', behavior: 'bomb', crossSec: 6, hazard: 'blast', drops: 7, fuseMs: 1300, rig: botRig, weight: 2,
    palette: palette({ ink: '#2a0a0a', body: '#ef4444', bodyDark: '#991b1b', accent: '#fecaca' }) },
  { id: 'shock-runner', name: 'Zap Bot', behavior: 'bomb', crossSec: 6, hazard: 'shock', drops: 6, fuseMs: 1100, rig: botRig, weight: 1.5,
    palette: palette({ ink: '#0a1a2a', body: '#38bdf8', bodyDark: '#0369a1', accent: '#e0f2fe' }) },
  { id: 'poison-runner', name: 'Sour Coin Bot', behavior: 'poison-coin', crossSec: 7, drops: 9, rig: botRig, weight: 2,
    palette: palette({ ink: '#0a1f0a', body: '#84cc16', bodyDark: '#3f6212', accent: '#ecfccb' }) },
  { id: 'brew-runner', name: 'Brew Bot', behavior: 'splash', crossSec: 7, drops: 4, radiusForm: false, buffs: ['haste', 'big', 'power', 'invisible'], rig: botRig, weight: 1.5,
    palette: palette({ ink: '#1a0a2a', body: '#a855f7', bodyDark: '#6b21a8', accent: '#f3e8ff' }) },
  { id: 'splash-runner', name: 'Splash Bot', behavior: 'splash', crossSec: 7, drops: 3, radiusForm: true, buffs: ['haste', 'big', 'power', 'invisible'], rig: botRig, weight: 1.5,
    palette: palette({ ink: '#2a1a0a', body: '#fb923c', bodyDark: '#9a3412', accent: '#ffedd5' }) },
];

export const LOK_BOTS_BY_ID: Record<string, LokBotDef> = Object.fromEntries(LOK_BOTS.map((b) => [b.id, b]));

/** About one run in 2-3 has a bot. */
export const LOK_BOT_RUN_CHANCE = 0.4;
/** The most cred the Coin Pinata can pay in one run. */
export const LOK_BOT_RUN_CRED_CAP = 400;
/** Coins per tap, growing; the last tap is the rain. */
export const TAP_COIN_LADDER = [2, 3, 5, 6, 7, 8, 9, 10, 12, 15, 18, 22, 25, 30];
export const lokBotTapCoins = (tapIndex: number): number => TAP_COIN_LADDER[Math.min(TAP_COIN_LADDER.length - 1, Math.max(0, tapIndex))]!;
/** The final explosion. */
export const LOK_BOT_RAIN_COINS = 160;
export const LOK_BOT_RAIN_GEMS = 3;

export function pickLokBot(rng: () => number): LokBotDef {
  const total = LOK_BOTS.reduce((s, b) => s + b.weight, 0);
  let r = rng() * total;
  for (const b of LOK_BOTS) { r -= b.weight; if (r <= 0) return b; }
  return LOK_BOTS[0]!;
}
