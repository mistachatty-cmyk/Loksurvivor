/**
 * Daily Block: one seeded block a day. Same map, same waves, same loot rolls for every
 * player at the same point in the story, a personal best for today, and a streak for
 * coming back. No server: the seed comes from the local calendar day, and everything is
 * kept in the save. The first finished attempt each day pays; later attempts only chase
 * the best score.
 *
 * Pure: no React, no storage, no clock (callers pass `now`).
 */

import { contractDayKey } from '@/game/data/contracts';

const DAY_MS = 86_400_000;

export interface DailyBlockState {
  /** Local day the fields below describe (YYYY-MM-DD from contractDayKey). '' before the first daily. */
  dayKey: string;
  attempts: number;
  /** Today's best score (see dailyBlockScore). */
  bestScore: number;
  bestKills: number;
  bestLevel: number;
  bestSurvivedSec: number;
  bestCleared: boolean;
  /** Today's first-finish reward was paid. */
  claimed: boolean;
  /** Days in a row with at least one finished Daily Block, counting today once played. */
  streak: number;
  bestStreak: number;
  /** Last day a Daily Block was finished, for the streak. */
  lastPlayedDayKey: string;
  /** Highest score on any day. */
  allTimeBestScore: number;
  /** Total Daily Blocks finished (one per day). */
  daysPlayed: number;
}

export interface DailyBlockReward {
  cred: number;
  cardCredits: number;
  skeletonKeys: number;
}

/** What one finished Daily Block attempt did, shown on the run report. */
export interface DailyBlockOutcome {
  dayKey: string;
  score: number;
  attempt: number;
  bestScore: number;
  newBest: boolean;
  newAllTimeBest: boolean;
  streak: number;
  /** Present only on the day's first finish. */
  reward: DailyBlockReward | null;
}

export function emptyDailyBlock(): DailyBlockState {
  return {
    dayKey: '',
    attempts: 0,
    bestScore: 0,
    bestKills: 0,
    bestLevel: 0,
    bestSurvivedSec: 0,
    bestCleared: false,
    claimed: false,
    streak: 0,
    bestStreak: 0,
    lastPlayedDayKey: '',
    allTimeBestScore: 0,
    daysPlayed: 0,
  };
}

const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);
const text = (v: unknown) => (typeof v === 'string' && v.length <= 20 ? v : '');

/** Reads a saved Daily Block record, repairing anything missing or malformed. */
export function normalizeDailyBlock(raw: unknown): DailyBlockState {
  if (!raw || typeof raw !== 'object') return emptyDailyBlock();
  const r = raw as Record<string, unknown>;
  return {
    dayKey: text(r.dayKey),
    attempts: count(r.attempts),
    bestScore: count(r.bestScore),
    bestKills: count(r.bestKills),
    bestLevel: count(r.bestLevel),
    bestSurvivedSec: count(r.bestSurvivedSec),
    bestCleared: r.bestCleared === true,
    claimed: r.claimed === true,
    streak: count(r.streak),
    bestStreak: count(r.bestStreak),
    lastPlayedDayKey: text(r.lastPlayedDayKey),
    allTimeBestScore: count(r.allTimeBestScore),
    daysPlayed: count(r.daysPlayed),
  };
}

/** FNV-1a over the day key: stable on every device, no randomness. */
function hashDay(dayKey: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < dayKey.length; i += 1) {
    h ^= dayKey.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** The run seed for a day. Never 0, so it always counts as a seeded run. */
export function dailyBlockSeed(dayKey: string): number {
  return (hashDay(`616-daily:${dayKey}`) % 2_000_000_000) + 1;
}

/**
 * The block for a day, chosen from the maps the player can play. The pool is sorted
 * first so the pick never depends on the order maps were unlocked in, and two players
 * with the same maps open get the same block.
 */
export function pickDailyBlockArea(dayKey: string, areaIds: readonly string[]): string | null {
  if (areaIds.length === 0) return null;
  const pool = [...new Set(areaIds)].sort();
  return pool[hashDay(`616-daily-area:${dayKey}`) % pool.length] ?? null;
}

/** One number to beat: kills, plus levels, plus a big bonus for clearing. */
export function dailyBlockScore(run: { kills: number; level: number; cleared: boolean }): number {
  return Math.max(0, Math.floor(run.kills)) + Math.max(0, Math.floor(run.level)) * 25 + (run.cleared ? 1000 : 0);
}

/** First finish of the day. Streak days 3 and 7 (and every 7th after) pay a key. */
export function dailyBlockReward(streak: number): DailyBlockReward {
  const cycleDay = ((Math.max(1, streak) - 1) % 7) + 1;
  return {
    cred: 150 + Math.min(6, Math.max(0, streak - 1)) * 25,
    cardCredits: cycleDay === 7 ? 6 : 3,
    skeletonKeys: cycleDay === 3 || cycleDay === 7 ? 1 : 0,
  };
}

/** The streak shown before today's run: still alive if the last finish was today or yesterday. */
export function liveDailyStreak(state: DailyBlockState, now = Date.now()): number {
  const today = contractDayKey(now);
  const yesterday = contractDayKey(now - DAY_MS);
  return state.lastPlayedDayKey === today || state.lastPlayedDayKey === yesterday ? state.streak : 0;
}

/** Today's view of the record: yesterday's bests are cleared once the day rolls over. */
export function dailyBlockToday(state: DailyBlockState, now = Date.now()): DailyBlockState {
  const today = contractDayKey(now);
  if (state.dayKey === today) return state;
  return {
    ...state,
    dayKey: today,
    attempts: 0,
    bestScore: 0,
    bestKills: 0,
    bestLevel: 0,
    bestSurvivedSec: 0,
    bestCleared: false,
    claimed: false,
    streak: liveDailyStreak(state, now),
  };
}

/** Records a finished Daily Block run. The run must be for today's day key, or nothing changes. */
export function recordDailyBlock(
  previous: DailyBlockState,
  run: { dayKey: string; kills: number; level: number; survivedSec: number; cleared: boolean },
  now = Date.now(),
): { state: DailyBlockState; outcome: DailyBlockOutcome | null } {
  const state = dailyBlockToday(previous, now);
  if (run.dayKey !== state.dayKey) return { state: previous, outcome: null };
  const score = dailyBlockScore(run);
  const firstToday = !state.claimed;
  const streak = firstToday ? (state.lastPlayedDayKey === contractDayKey(now - DAY_MS) ? state.streak + 1 : 1) : state.streak;
  const reward = firstToday ? dailyBlockReward(streak) : null;
  const newBest = score > state.bestScore;
  // Only a real record once there is an earlier day to beat.
  const newAllTimeBest = state.allTimeBestScore > 0 && score > state.allTimeBestScore;
  const next: DailyBlockState = {
    ...state,
    attempts: state.attempts + 1,
    claimed: true,
    streak,
    bestStreak: Math.max(state.bestStreak, streak),
    lastPlayedDayKey: state.dayKey,
    daysPlayed: state.daysPlayed + (firstToday ? 1 : 0),
    allTimeBestScore: Math.max(state.allTimeBestScore, score),
    ...(newBest
      ? {
          bestScore: score,
          bestKills: Math.floor(run.kills),
          bestLevel: Math.floor(run.level),
          bestSurvivedSec: Math.floor(run.survivedSec),
          bestCleared: run.cleared,
        }
      : {}),
  };
  return {
    state: next,
    outcome: {
      dayKey: state.dayKey,
      score,
      attempt: next.attempts,
      bestScore: next.bestScore,
      newBest,
      newAllTimeBest,
      streak,
      reward,
    },
  };
}
