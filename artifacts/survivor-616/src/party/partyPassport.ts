/**
 * partyPassport.ts -- Lok Party's Board Passport and Daily Party streak (save key `lokparty.passport.v1`).
 *
 * Kept apart from lokPartyMeta on purpose: nothing here pays currency or touches ranks, so it cannot
 * disturb the economy. It only remembers what you have done (stamps per board) and whether you showed
 * up (a daily party everyone plays on the same board and the same dice seed, with a day streak).
 * Pure functions over a plain object so node:test covers it; storage is passed in.
 *
 * Ideas that need a server (a daily leaderboard of finishes, friends' streaks, shared Booth photos) are
 * written up in docs/LOK_PARTY_RETENTION.md rather than faked here.
 */

export const PASSPORT_KEY = 'lokparty.passport.v1';

export const STAMPS = ['visit', 'win', 'master'] as const;
export type StampId = (typeof STAMPS)[number];
/** Wins needed on one board for its last stamp. */
export const MASTER_WINS = 3;
/** The Daily Party is a short, fixed-length party so it fits a coffee break. */
export const DAILY_ROUNDS = 5;

export interface BoardRecord {
  played: number;
  wins: number;
  bestCrowns: number;
}

export interface Passport {
  v: 1;
  boards: Record<string, BoardRecord>;
  daily: { doneDay: string; streak: number; best: number; total: number };
}

interface Store {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

export function emptyPassport(): Passport {
  return { v: 1, boards: {}, daily: { doneDay: '', streak: 0, best: 0, total: 0 } };
}

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);

export function loadPassport(store: Store | null): Passport {
  const out = emptyPassport();
  if (!store) return out;
  try {
    const raw = JSON.parse(store.getItem(PASSPORT_KEY) ?? 'null');
    if (!raw || typeof raw !== 'object') return out;
    for (const [id, r] of Object.entries(raw.boards ?? {})) {
      const rec = r as Partial<BoardRecord>;
      out.boards[id] = { played: num(rec.played), wins: num(rec.wins), bestCrowns: num(rec.bestCrowns) };
    }
    const d = raw.daily ?? {};
    out.daily = { doneDay: typeof d.doneDay === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.doneDay) ? d.doneDay : '', streak: num(d.streak), best: num(d.best), total: num(d.total) };
    out.daily.best = Math.max(out.daily.best, out.daily.streak);
  } catch {
    /* a damaged save starts a fresh passport */
  }
  return out;
}

export function savePassport(store: Store | null, p: Passport): void {
  try {
    store?.setItem(PASSPORT_KEY, JSON.stringify(p));
  } catch {
    /* storage full or blocked: the passport just is not remembered */
  }
}

// ------------------------------------------------------------------ stamps

export function stampsOf(r: BoardRecord | undefined): Record<StampId, boolean> {
  return { visit: !!r && r.played >= 1, win: !!r && r.wins >= 1, master: !!r && r.wins >= MASTER_WINS };
}

export function stampCount(p: Passport): number {
  return Object.values(p.boards).reduce((n, r) => n + STAMPS.filter((s) => stampsOf(r)[s]).length, 0);
}

export interface MatchOutcome {
  boardId: string;
  won: boolean;
  crowns: number;
  /** The local day (YYYY-MM-DD) the match finished. */
  day: string;
  /** True for the Daily Party run, which feeds the streak. */
  daily: boolean;
}

export interface PassportUpdate {
  passport: Passport;
  /** Stamps earned by this match, for the results line. */
  newStamps: StampId[];
  /** The streak after this match when it was the first Daily Party of the day, else null. */
  streakNow: number | null;
}

export function recordMatch(p: Passport, m: MatchOutcome): PassportUpdate {
  const before = p.boards[m.boardId] ?? { played: 0, wins: 0, bestCrowns: 0 };
  const after: BoardRecord = { played: before.played + 1, wins: before.wins + (m.won ? 1 : 0), bestCrowns: Math.max(before.bestCrowns, num(m.crowns)) };
  const was = stampsOf(before);
  const now = stampsOf(after);
  const next: Passport = { ...p, boards: { ...p.boards, [m.boardId]: after }, daily: { ...p.daily } };
  let streakNow: number | null = null;
  if (m.daily && next.daily.doneDay !== m.day) {
    next.daily.streak = next.daily.doneDay === previousDay(m.day) ? next.daily.streak + 1 : 1;
    next.daily.best = Math.max(next.daily.best, next.daily.streak);
    next.daily.total += 1;
    next.daily.doneDay = m.day;
    streakNow = next.daily.streak;
  }
  return { passport: next, newStamps: STAMPS.filter((s) => now[s] && !was[s]), streakNow };
}

// ------------------------------------------------------------------ the daily party

/** The day before a YYYY-MM-DD key, in local calendar terms. */
export function previousDay(day: string): string {
  const [y, mo, d] = day.split('-').map(Number);
  const prev = new Date(y, mo - 1, d - 1);
  return `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}-${String(prev.getDate()).padStart(2, '0')}`;
}

/** The streak as shown today: alive if you played today or yesterday, otherwise it has lapsed to 0. */
export function liveStreak(p: Passport, today: string): number {
  return p.daily.doneDay === today || p.daily.doneDay === previousDay(today) ? p.daily.streak : 0;
}

export const dailyDone = (p: Passport, today: string): boolean => p.daily.doneDay === today;

function hashDay(day: string): number {
  let h = 2166136261;
  for (let i = 0; i < day.length; i += 1) h = Math.imul(h ^ day.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Everyone gets the same seed and the same board on the same day. */
export const dailySeed = (day: string): number => hashDay(`lok-daily:${day}`);
export const dailyBoardIndex = (day: string, boardCount: number): number => (boardCount > 0 ? hashDay(`lok-board:${day}`) % boardCount : 0);
