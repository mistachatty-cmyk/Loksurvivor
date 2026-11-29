import assert from 'node:assert/strict';
import { test } from 'node:test';

import { contractDayKey } from './contracts';
import {
  dailyBlockReward,
  dailyBlockScore,
  dailyBlockSeed,
  dailyBlockToday,
  emptyDailyBlock,
  liveDailyStreak,
  normalizeDailyBlock,
  pickDailyBlockArea,
  recordDailyBlock,
} from './dailyBlock';

const DAY = 86_400_000;
const noon = new Date(2026, 10, 29, 12).getTime();
const today = contractDayKey(noon);
const run = (over: Partial<{ kills: number; level: number; survivedSec: number; cleared: boolean }> = {}) => ({
  dayKey: today,
  kills: 300,
  level: 10,
  survivedSec: 120,
  cleared: false,
  ...over,
});

test('seed and block are stable for a day and change between days', () => {
  assert.equal(dailyBlockSeed(today), dailyBlockSeed(today));
  assert.notEqual(dailyBlockSeed(today), dailyBlockSeed(contractDayKey(noon + DAY)));
  assert.ok(dailyBlockSeed(today) > 0);
  const ids = ['monroe-strip', 'back-alley', 'bubble-wash', 'rooftops'];
  assert.equal(pickDailyBlockArea(today, ids), pickDailyBlockArea(today, [...ids].reverse()));
  assert.equal(pickDailyBlockArea(today, []), null);
  const days = new Set(Array.from({ length: 30 }, (_, i) => pickDailyBlockArea(contractDayKey(noon + i * DAY), ids)));
  assert.ok(days.size > 1, 'the block rotates across a month');
});

test('score rewards kills, levels and clearing', () => {
  assert.equal(dailyBlockScore({ kills: 100, level: 4, cleared: false }), 200);
  assert.ok(dailyBlockScore({ kills: 10, level: 1, cleared: true }) > dailyBlockScore({ kills: 900, level: 1, cleared: false }));
});

test('first finish of the day pays once, later attempts only chase the best', () => {
  const first = recordDailyBlock(emptyDailyBlock(), run(), noon);
  assert.ok(first.outcome?.reward);
  assert.equal(first.outcome?.newAllTimeBest, false, 'no record on the very first daily');
  assert.equal(first.outcome?.streak, 1);
  assert.equal(first.state.daysPlayed, 1);
  const second = recordDailyBlock(first.state, run({ kills: 500 }), noon + 1000);
  assert.equal(second.outcome?.reward, null);
  assert.equal(second.outcome?.newBest, true);
  assert.equal(second.state.attempts, 2);
  assert.equal(second.state.daysPlayed, 1);
  const third = recordDailyBlock(second.state, run({ kills: 1 }), noon + 2000);
  assert.equal(third.outcome?.newBest, false);
  assert.equal(third.state.bestKills, 500);
});

test('streak grows on consecutive days and resets after a missed day', () => {
  let s = recordDailyBlock(emptyDailyBlock(), run(), noon).state;
  const d2 = contractDayKey(noon + DAY);
  s = recordDailyBlock(s, { ...run(), dayKey: d2 }, noon + DAY).state;
  assert.equal(s.streak, 2);
  assert.equal(liveDailyStreak(s, noon + 2 * DAY), 2, 'still alive the next morning');
  assert.equal(liveDailyStreak(s, noon + 3 * DAY), 0, 'gone after a missed day');
  const d4 = contractDayKey(noon + 3 * DAY);
  s = recordDailyBlock(s, { ...run(), dayKey: d4 }, noon + 3 * DAY).state;
  assert.equal(s.streak, 1);
  assert.equal(s.bestStreak, 2);
});

test('a run for another day changes nothing', () => {
  const start = emptyDailyBlock();
  const stale = recordDailyBlock(start, { ...run(), dayKey: '2001-01-01' }, noon);
  assert.equal(stale.outcome, null);
  assert.equal(stale.state, start);
});

test('rewards escalate across the week and keys land on days 3 and 7', () => {
  assert.equal(dailyBlockReward(1).skeletonKeys, 0);
  assert.equal(dailyBlockReward(3).skeletonKeys, 1);
  assert.equal(dailyBlockReward(7).skeletonKeys, 1);
  assert.ok(dailyBlockReward(7).cardCredits > dailyBlockReward(6).cardCredits);
  assert.ok(dailyBlockReward(7).cred > dailyBlockReward(1).cred);
  assert.equal(dailyBlockReward(30).cred, dailyBlockReward(7).cred, 'cred bonus caps');
});

test('a new day clears yesterday’s bests but keeps the streak', () => {
  const s = recordDailyBlock(emptyDailyBlock(), run(), noon).state;
  const next = dailyBlockToday(s, noon + DAY);
  assert.equal(next.bestScore, 0);
  assert.equal(next.claimed, false);
  assert.equal(next.streak, 1);
  assert.equal(next.allTimeBestScore, s.allTimeBestScore);
});

test('normalize repairs bad saves', () => {
  assert.deepEqual(normalizeDailyBlock(null), emptyDailyBlock());
  const n = normalizeDailyBlock({ attempts: -3, bestScore: 'x', claimed: 1, dayKey: 42 });
  assert.equal(n.attempts, 0);
  assert.equal(n.bestScore, 0);
  assert.equal(n.claimed, false);
  assert.equal(n.dayKey, '');
});
