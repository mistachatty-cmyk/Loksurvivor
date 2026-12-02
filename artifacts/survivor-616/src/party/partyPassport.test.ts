import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DAILY_ROUNDS, MASTER_WINS, PASSPORT_KEY, dailyBoardIndex, dailyDone, dailySeed, emptyPassport, liveStreak, loadPassport, previousDay, recordMatch, savePassport, stampCount, stampsOf } from './partyPassport';

const memory = () => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const play = (p = emptyPassport(), over: Partial<Parameters<typeof recordMatch>[1]> = {}) => recordMatch(p, { boardId: 'pawnford', won: false, crowns: 1, day: '2026-11-30', daily: false, ...over });

test('a first match earns the visit stamp, a first win the win stamp, three wins the master stamp', () => {
  let u = play();
  assert.deepEqual(u.newStamps, ['visit']);
  u = play(u.passport, { won: true });
  assert.deepEqual(u.newStamps, ['win']);
  u = play(u.passport, { won: true });
  assert.deepEqual(u.newStamps, []);
  u = play(u.passport, { won: true });
  assert.deepEqual(u.newStamps, ['master']);
  assert.equal(u.passport.boards.pawnford.wins, MASTER_WINS);
  assert.equal(stampCount(u.passport), 3);
});

test('boards keep separate records and the best crown count only goes up', () => {
  let u = play(emptyPassport(), { boardId: 'floodwall', crowns: 4 });
  u = play(u.passport, { boardId: 'floodwall', crowns: 2 });
  u = play(u.passport, { boardId: 'monroe-loop', crowns: 1 });
  assert.equal(u.passport.boards.floodwall.bestCrowns, 4);
  assert.equal(u.passport.boards.floodwall.played, 2);
  assert.equal(u.passport.boards['monroe-loop'].played, 1);
  assert.deepEqual(stampsOf(undefined), { visit: false, win: false, master: false });
});

test('the daily streak grows on consecutive days, resets after a gap and counts once a day', () => {
  let u = play(emptyPassport(), { daily: true, day: '2026-11-28' });
  assert.equal(u.streakNow, 1);
  u = play(u.passport, { daily: true, day: '2026-11-29' });
  assert.equal(u.streakNow, 2);
  const again = play(u.passport, { daily: true, day: '2026-11-29' });
  assert.equal(again.streakNow, null);
  assert.equal(again.passport.daily.streak, 2);
  assert.equal(again.passport.daily.total, 2);
  u = play(again.passport, { daily: true, day: '2026-12-02' });
  assert.equal(u.streakNow, 1);
  assert.equal(u.passport.daily.best, 2);
});

test('an ordinary match never moves the streak', () => {
  const u = play(emptyPassport(), { daily: false });
  assert.equal(u.passport.daily.streak, 0);
  assert.equal(u.streakNow, null);
});

test('previousDay handles month and year edges', () => {
  assert.equal(previousDay('2026-12-01'), '2026-11-30');
  assert.equal(previousDay('2027-01-01'), '2026-12-31');
  assert.equal(previousDay('2028-03-01'), '2028-02-29');
});

test('a streak stays alive through today and yesterday, then lapses', () => {
  const u = play(emptyPassport(), { daily: true, day: '2026-11-29' });
  assert.equal(liveStreak(u.passport, '2026-11-29'), 1);
  assert.equal(liveStreak(u.passport, '2026-11-30'), 1);
  assert.equal(liveStreak(u.passport, '2026-12-01'), 0);
  assert.ok(dailyDone(u.passport, '2026-11-29') && !dailyDone(u.passport, '2026-11-30'));
});

test('the daily seed and board are the same for everyone on a day and change from day to day', () => {
  assert.equal(dailySeed('2026-11-30'), dailySeed('2026-11-30'));
  assert.notEqual(dailySeed('2026-11-30'), dailySeed('2026-12-01'));
  const boards = new Set<number>();
  for (let d = 1; d <= 28; d += 1) boards.add(dailyBoardIndex(`2026-11-${String(d).padStart(2, '0')}`, 3));
  assert.equal(boards.size, 3);
  for (const b of boards) assert.ok(b >= 0 && b < 3);
  assert.equal(dailyBoardIndex('2026-11-30', 0), 0);
  assert.ok(DAILY_ROUNDS >= 3);
});

test('save and load round-trip, and damaged saves start fresh', () => {
  const st = memory();
  const u = play(emptyPassport(), { daily: true, won: true });
  savePassport(st, u.passport);
  assert.deepEqual(loadPassport(st), u.passport);
  st.m.set(PASSPORT_KEY, '{not json');
  assert.deepEqual(loadPassport(st), emptyPassport());
  st.m.set(PASSPORT_KEY, JSON.stringify({ boards: { x: { played: -3, wins: 'a', bestCrowns: 2.7 } }, daily: { doneDay: 'tomorrow', streak: 5 } }));
  const l = loadPassport(st);
  assert.deepEqual(l.boards.x, { played: 0, wins: 0, bestCrowns: 2 });
  assert.equal(l.daily.doneDay, '');
  assert.equal(l.daily.best, 5);
  assert.deepEqual(loadPassport(null), emptyPassport());
});
