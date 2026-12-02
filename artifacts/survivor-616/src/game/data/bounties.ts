/**
 * Bounties: after a run, someone in the crew (or the Digi Bounty Chief) may offer a goal that turns a death into a next
 * step, "defeat N of the enemy that got you" or "clear the district you lost". Pure and deterministic like `contracts.ts`:
 * whether an offer is made, who makes it and what it asks all come from the run's key, so it is testable and the same
 * run always gives the same answer. Progress comes from `RunResult.killsByEnemy` / `cleared`, and rewards are paid by
 * `metaStore` next to the daily contracts. Nothing here stores anything a player typed.
 */
import { AREAS } from '@/game/data/areas';
import { ENEMIES_BY_ID } from '@/game/data/enemies';
import { KNOWLEDGE_PROFILES, enemyDomain } from '@/game/data/knowledgePack';
import type { AreaDef, RunResult, WaveDef } from '@/game/types';

export type BountyKind = 'revenge' | 'rerun';
export type BountyStatus = 'offered' | 'active' | 'done' | 'declined' | 'expired';

export interface Bounty {
  /** Stable id: kind, target and a hash of the run. */
  id: string;
  kind: BountyKind;
  /** Who made the offer: a crew id or the Chief's id. */
  offeredBy: string;
  targetEnemyId?: string;
  areaId?: string;
  need: number;
  progress: number;
  rewardCred: number;
  rewardTokens: number;
  offeredAt: number;
  expiresAt: number;
  status: BountyStatus;
  /** The finished run this came from, so one run offers at most once. */
  runKey: string;
  /** Whether the chat has already celebrated it being done. */
  celebrated?: boolean;
}

export interface BountyState {
  list: Bounty[];
  /** Local-day key and how many bounties paid in full that day. */
  paidDay: string;
  paidToday: number;
  /** Local-day key and how many Coin Mayhem runs were played that day. */
  mayhemDay?: string;
  mayhemPlays?: number;
}

export const BOUNTY_MAX_OPEN = 3;
export const BOUNTY_TTL_MS = 72 * 60 * 60 * 1000;
/** Bounties past this many in one local day pay a quarter of the cred, so they never flood the economy. */
export const BOUNTY_DAILY_FULL_PAYOUTS = 5;
const HISTORY = 14;

export const emptyBountyState = (): BountyState => ({ list: [], paidDay: '', paidToday: 0 });

const dayKeyOf = (now: number): string => {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** 0..1 from a string, stable across devices. */
export function unitHash(text: string, salt = 0): number {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12;
  return (h >>> 0) / 4294967296;
}

/** How many to defeat, from how tough the enemy is. */
export function bountyNeed(enemyId: string): number {
  const hp = ENEMIES_BY_ID[enemyId]?.hp ?? 30;
  return hp < 20 ? 25 : hp < 40 ? 18 : hp < 80 ? 12 : hp < 200 ? 8 : 5;
}

const rewardFor = (kind: BountyKind, need: number): { cred: number; tokens: number } =>
  kind === 'rerun' ? { cred: 120, tokens: 1 } : { cred: Math.min(360, 50 + need * 7), tokens: need >= 18 ? 1 : 0 };

export interface OfferContext {
  /** Rescued crew who could make the offer. */
  rescuedIds: readonly string[];
  /** The Chief is available once the player has finished a run. */
  chiefId?: string;
}

/** Who makes the offer: the crew member expert in the killer's subject, or the Chief for digital and boss enemies. */
export function chooseOfferer(enemyId: string | undefined, ctx: OfferContext, runKey: string): string | undefined {
  const def = enemyId ? ENEMIES_BY_ID[enemyId] : undefined;
  const domain = def ? enemyDomain(def) : 'general';
  if (ctx.chiefId && (domain === 'digital' || domain === 'bosses') && unitHash(runKey, 3) < 0.55) return ctx.chiefId;
  const experts = ctx.rescuedIds.filter((id) => KNOWLEDGE_PROFILES[id]?.expert.includes(domain));
  if (experts.length > 0) return experts[Math.floor(unitHash(runKey, 4) * experts.length)];
  if (ctx.chiefId && unitHash(runKey, 5) < 0.5) return ctx.chiefId;
  if (ctx.rescuedIds.length > 0) return ctx.rescuedIds[Math.floor(unitHash(runKey, 6) * ctx.rescuedIds.length)];
  return ctx.chiefId;
}

const open = (b: Bounty): boolean => b.status === 'offered' || b.status === 'active';

/** Decide, deterministically, whether this finished run produces an offer. */
export function planBountyOffer(input: { state: BountyState; result: RunResult; runKey: string; now: number; ctx: OfferContext }): Bounty | null {
  const { state, result, runKey, now, ctx } = input;
  if (state.list.some((b) => b.runKey === runKey)) return null;
  if (state.list.filter(open).length >= BOUNTY_MAX_OPEN) return null;
  const died = !result.cleared;
  const killer = result.killedByEnemyId && ENEMIES_BY_ID[result.killedByEnemyId] ? result.killedByEnemyId : undefined;
  const chance = died ? (killer ? 0.45 : 0.2) : 0.15;
  if (unitHash(runKey, 1) >= chance) return null;

  // What it asks: after a death by an enemy, get your own back or clear the place again; after a clear, hunt the enemy you beat most.
  let target = killer;
  if (!target) {
    const top = Object.entries(result.killsByEnemy ?? {}).filter(([id]) => ENEMIES_BY_ID[id]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
    target = top?.[0];
  }
  const area = AREAS.find((a) => a.id === result.areaId);
  const canRerun = died && !!area && !result.endless;
  const wantRerun = canRerun && (!target || unitHash(runKey, 2) < 0.4);
  const kind: BountyKind = wantRerun ? 'rerun' : 'revenge';
  if (kind === 'revenge' && !target) return null;
  if (state.list.some((b) => open(b) && b.kind === kind && (kind === 'rerun' ? b.areaId === result.areaId : b.targetEnemyId === target))) return null;

  const offeredBy = chooseOfferer(target, ctx, runKey);
  if (!offeredBy) return null;
  const need = kind === 'rerun' ? 1 : bountyNeed(target!);
  const reward = rewardFor(kind, need);
  const stamp = Math.floor(unitHash(runKey, 7) * 0xffffff).toString(36);
  return {
    id: `bounty:${kind}:${kind === 'rerun' ? result.areaId : target}:${stamp}`,
    kind, offeredBy, targetEnemyId: kind === 'revenge' ? target : undefined, areaId: kind === 'rerun' ? result.areaId : undefined,
    need, progress: 0, rewardCred: reward.cred, rewardTokens: reward.tokens, offeredAt: now, expiresAt: now + BOUNTY_TTL_MS, status: 'offered', runKey,
  };
}

const trim = (list: Bounty[]): Bounty[] => {
  const live = list.filter(open);
  const old = list.filter((b) => !open(b)).slice(-HISTORY);
  return [...old, ...live];
};

export const addBounty = (state: BountyState, bounty: Bounty): BountyState =>
  state.list.some((b) => b.id === bounty.id) ? state : { ...state, list: trim([...state.list, bounty]) };

/** Accept or decline an offered bounty. */
export function respondToBounty(state: BountyState, id: string, accept: boolean, now: number): BountyState {
  const found = state.list.find((b) => b.id === id);
  if (!found || found.status !== 'offered') return state;
  const next: Bounty = { ...found, status: accept ? 'active' : 'declined', ...(accept ? { expiresAt: Math.max(found.expiresAt, now + 24 * 60 * 60 * 1000) } : {}) };
  return { ...state, list: state.list.map((b) => (b.id === id ? next : b)) };
}

export interface BountyAdvance { state: BountyState; completed: Bounty[]; rewardCred: number; rewardTokens: number }

/** Count a finished run toward every active bounty, expire the stale ones, and work out what is paid. */
/** Coin Mayhem runs played today (resets with the local day). */
export const mayhemPlaysToday = (state: BountyState, now: number): number => (state.mayhemDay === dayKeyOf(now) ? state.mayhemPlays ?? 0 : 0);
export const todayKey = dayKeyOf;

export function advanceBounties(state: BountyState, result: Pick<RunResult, 'cleared' | 'areaId' | 'killsByEnemy'>, now: number): BountyAdvance {
  const day = dayKeyOf(now);
  const mayhemPlays = mayhemPlaysToday(state, now) + (result.areaId === 'mayhem-coin' ? 1 : 0);
  let paidToday = state.paidDay === day ? state.paidToday : 0;
  const completed: Bounty[] = [];
  let rewardCred = 0;
  let rewardTokens = 0;
  const list = state.list.map((b): Bounty => {
    if (!open(b)) return b;
    if (now > b.expiresAt) return { ...b, status: 'expired' };
    if (b.status !== 'active') return b;
    const gained = b.kind === 'revenge' ? (result.killsByEnemy?.[b.targetEnemyId ?? ''] ?? 0) : (result.cleared && result.areaId === b.areaId ? 1 : 0);
    if (gained <= 0) return b;
    const progress = Math.min(b.need, b.progress + gained);
    if (progress < b.need) return { ...b, progress };
    const full = paidToday < BOUNTY_DAILY_FULL_PAYOUTS;
    paidToday += 1;
    rewardCred += full ? b.rewardCred : Math.floor(b.rewardCred / 4);
    rewardTokens += full ? b.rewardTokens : 0;
    const done: Bounty = { ...b, progress, status: 'done' };
    completed.push(done);
    return done;
  });
  return { state: { list: trim(list), paidDay: day, paidToday, mayhemDay: day, mayhemPlays }, completed, rewardCred, rewardTokens };
}

/** Mark finished bounties as celebrated by the chat. */
export const markCelebrated = (state: BountyState, ids: readonly string[]): BountyState =>
  ids.length === 0 ? state : { ...state, list: state.list.map((b) => (ids.includes(b.id) ? { ...b, celebrated: true } : b)) };

/** Accept anything out of a save and return a valid state. */
export function normalizeBountyState(raw: unknown): BountyState {
  const out = emptyBountyState();
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  const num = (v: unknown, d = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const str = (v: unknown): string => (typeof v === 'string' ? v : '');
  out.paidDay = str(r.paidDay).slice(0, 12);
  out.paidToday = Math.max(0, Math.min(99, Math.floor(num(r.paidToday))));
  out.mayhemDay = str(r.mayhemDay).slice(0, 12);
  out.mayhemPlays = Math.max(0, Math.min(99, Math.floor(num(r.mayhemPlays))));
  if (Array.isArray(r.list)) {
    for (const item of r.list) {
      if (!item || typeof item !== 'object') continue;
      const b = item as Record<string, unknown>;
      const kind = b.kind === 'rerun' ? 'rerun' : b.kind === 'revenge' ? 'revenge' : null;
      const status = ['offered', 'active', 'done', 'declined', 'expired'].includes(str(b.status)) ? (str(b.status) as BountyStatus) : null;
      if (!kind || !status || !str(b.id) || !str(b.offeredBy)) continue;
      const target = str(b.targetEnemyId);
      const area = str(b.areaId);
      if (kind === 'revenge' && !ENEMIES_BY_ID[target]) continue;
      if (kind === 'rerun' && !AREAS.some((a) => a.id === area)) continue;
      const need = Math.max(1, Math.min(60, Math.floor(num(b.need, 1))));
      out.list.push({
        id: str(b.id).slice(0, 100), kind, offeredBy: str(b.offeredBy).slice(0, 64),
        ...(kind === 'revenge' ? { targetEnemyId: target } : { areaId: area }),
        need, progress: Math.max(0, Math.min(need, Math.floor(num(b.progress)))),
        rewardCred: Math.max(0, Math.min(500, Math.floor(num(b.rewardCred)))), rewardTokens: Math.max(0, Math.min(3, Math.floor(num(b.rewardTokens)))),
        offeredAt: num(b.offeredAt), expiresAt: num(b.expiresAt), status, runKey: str(b.runKey).slice(0, 100), celebrated: b.celebrated === true,
      });
    }
  }
  out.list = trim(out.list);
  return out;
}

export const openBounties = (state: BountyState): Bounty[] => state.list.filter(open);

// ---- Hunt maps ---------------------------------------------------------------------------------------------------------
export const HUNT_AREA_PREFIX = 'hunt-';
export const HUNT_DURATION_SEC = 90;
export const huntAreaId = (bountyId: string): string => `${HUNT_AREA_PREFIX}${bountyId}`;
export const isHuntAreaId = (areaId: string): boolean => areaId.startsWith(HUNT_AREA_PREFIX);
export const bountyIdFromHuntArea = (areaId: string): string => areaId.slice(HUNT_AREA_PREFIX.length);

/** A revenge bounty that is accepted and still alive can be hunted on its own map. */
export const canHunt = (b: Bounty, now: number): boolean => b.kind === 'revenge' && b.status === 'active' && !!b.targetEnemyId && now <= b.expiresAt;

/** The district the target lives in: the first area that spawns it, else the first area. */
function huntBase(enemyId: string): AreaDef {
  return AREAS.find((a) => !a.endless && a.waves.some((w) => w.enemyId === enemyId || w.group?.includes(enemyId))) ?? AREAS.find((a) => !a.endless) ?? AREAS[0]!;
}

/** A short finite map: a real district's look, only the target enemy, no rescue/discovery/music. Pure and deterministic. */
export function bountyHuntArea(b: Bounty): AreaDef | null {
  if (!b.targetEnemyId || !ENEMIES_BY_ID[b.targetEnemyId]) return null;
  const base = huntBase(b.targetEnemyId);
  const remaining = Math.max(1, b.need - b.progress);
  const ratePerSec = Math.min(4, Math.max(0.6, (remaining * 1.6) / (HUNT_DURATION_SEC - 15)));
  const burst = ratePerSec > 1.5 ? 2 : 1;
  const wave: WaveDef = { fromSec: 0, toSec: HUNT_DURATION_SEC - 10, enemyId: b.targetEnemyId, ratePerSec: ratePerSec / burst, burst };
  return {
    ...base,
    id: huntAreaId(b.id),
    name: `Hunt: ${ENEMIES_BY_ID[b.targetEnemyId]!.name}`,
    description: `A short hunt for ${ENEMIES_BY_ID[b.targetEnemyId]!.name} in ${base.name}.`,
    endless: undefined,
    endlessTheme: undefined,
    durationSec: HUNT_DURATION_SEC,
    waves: [wave],
    musicEvents: undefined,
    rescueAllyId: undefined,
    discoveryId: undefined,
    landmark: undefined,
    randomDrops: undefined,
    unlock: { kind: 'default' },
  };
}
