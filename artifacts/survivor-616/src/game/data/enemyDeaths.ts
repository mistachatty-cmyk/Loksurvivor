/**
 * Which death an enemy gets. Pure and deterministic: it never touches the gameplay RNG.
 * Every style works on any enemy, because it animates the rig's own blocks (render/enemyDeaths.ts).
 */
import { EVOLUTIONS } from '@/game/data/evolutions';
import { WEAPONS_BY_ID } from '@/game/data/weapons';

export const DEATH_STYLES = {
  vaporize: 1300, burn: 1500, hole: 1300, bees: 1700, shatter: 1100, electrocute: 1200, melt: 1400, sliced: 1100,
  glitch: 1000, burst: 900, crushed: 1100, vortex: 1100, ascend: 1400, topple: 1100, petrify: 1500, deleted: 1100,
  sonic: 1100, balloon: 1100,
  /** The rare one: a moonwalk, a bow and confetti. */
  encore: 2200,
} as const;
export type DeathStyle = keyof typeof DEATH_STYLES;

/** Fancy deaths playing at once; anything past this uses the quick dissolve. */
export const MAX_STYLED_DEATHS = 14;
export const BEE_HITS_TO_SWARM = 3;
export const ENCORE_CHANCE = 1 / 80;

export const BEE_WEAPON_IDS: ReadonlySet<string> = new Set(['bee-line', 'king-bee', 'queen-swarm', 'king-crown']);

const GENERAL: DeathStyle[] = ['burst', 'topple', 'ascend', 'deleted', 'balloon'];

export function weaponDeathStyles(weaponId: string | undefined): DeathStyle[] {
  if (!weaponId) return GENERAL;
  if (BEE_WEAPON_IDS.has(weaponId)) return ['topple', 'balloon'];
  const evolution = EVOLUTIONS.find((e) => e.id === weaponId);
  const def = WEAPONS_BY_ID[weaponId] ?? evolution?.result;
  const id = evolution?.baseWeaponId ?? weaponId;
  const status = def?.statusEffectId;
  const kind = def?.kind;
  // Whole words only: "slice" and "lattice" must not count as "ice".
  const words = new Set(id.split('-'));
  const named = (...list: string[]) => list.some((w) => words.has(w));
  if (status === 'freeze' || named('cryo', 'glacier', 'frost', 'ice')) return ['shatter'];
  if (status === 'burning' || named('fire', 'firewall', 'firefly', 'emberback', 'cinder', 'magma', 'phosphor', 'solar')) return ['burn', 'burn', 'vaporize'];
  if (status === 'shock' || kind === 'arc-tether' || named('tesla', 'arc')) return ['electrocute'];
  if (status === 'acid' || named('acid')) return ['melt'];
  if (kind === 'laser' || named('plasma', 'prism', 'laser', 'singularity')) return ['vaporize', 'hole', 'sliced'];
  if (id === 'the-bus') return ['crushed'];
  if (named('rivet', 'railstaff', 'cannon', 'harpoon', 'driver', 'egg', 'cluck', 'spike')) return ['hole', 'hole', 'burst'];
  if (named('graviton', 'blink', 'allymaker')) return ['vortex'];
  if (named('llama', 'horse', 'whale', 'stampede')) return ['crushed', 'topple'];
  if (kind === 'glitch' || status === 'corrupted' || named('bsod', 'cursor', 'deprecation', 'kernel', 'inspect', 'matrix')) return ['glitch', 'deleted'];
  if (named('boombox', 'turntable', 'mic', 'cassette', 'subwoofer', 'dialup', 'rickroll', 'vinyl', 'oscilloscope')) return ['sonic', 'burst'];
  if (kind === 'melee' || kind === 'sweep' || named('blade', 'slash', 'slicer', 'cutter', 'slayer', 'chain', 'whip')) return ['sliced', 'topple'];
  if (kind === 'nova') return ['burst', 'vaporize'];
  if (kind === 'wave') return ['sonic', 'petrify'];
  return GENERAL;
}

export function pickDeathStyle(weaponId: string | undefined, beeHits: number, seed: number): DeathStyle {
  const roll = hash01(seed, 1);
  if (roll < ENCORE_CHANCE) return 'encore';
  if (beeHits >= BEE_HITS_TO_SWARM) return 'bees';
  const pool = weaponDeathStyles(weaponId);
  return pool[Math.floor(hash01(seed, 2) * pool.length)]!;
}

export function hash01(a: number, b: number): number {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
