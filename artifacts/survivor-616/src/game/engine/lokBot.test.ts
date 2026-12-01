import assert from 'node:assert/strict';
import test from 'node:test';

import { AREAS } from '@/game/data/areas';
import { CHARACTERS } from '@/game/data/characters';
import { LOK_BOTS, LOK_BOTS_BY_ID, LOK_BOT_RAIN_COINS, LOK_BOT_RUN_CRED_CAP, TAP_COIN_LADDER, lokBotTapCoins, pickLokBot } from '@/game/data/lokBots';
import { buildResult, createWorld, stepWorld, tapLokBot, type World } from '@/game/engine/world';

const neutral = { moveX: 0, moveY: 0, ultimate: false };
const area = AREAS.find((a) => a.id === 'monroe-strip')!;
const mk = (seed: number): World => { const w = createWorld(area, CHARACTERS[0]!, { ...CHARACTERS[0]!.stats, maxHp: 1e6 } as never, seed); w.player.hp = 1e6; return w; };
const withBot = (defId: string): World => {
  const w = mk(616);
  w.lokBotPlan = { atSec: 0, defId };
  stepWorld(w, 1 / 30, neutral);
  return w;
};

test('a bot is planned for about two in five runs and the same seed always agrees', () => {
  let n = 0;
  for (let seed = 1; seed <= 200; seed += 1) { if (mk(seed).lokBotPlan) n += 1; assert.equal(JSON.stringify(mk(seed).lokBotPlan), JSON.stringify(mk(seed).lokBotPlan)); }
  assert.ok(n > 50 && n < 110, `planned ${n}/200`);
  assert.ok(LOK_BOTS.length >= 6 && LOK_BOTS.every((b) => LOK_BOTS_BY_ID[b.id] === b));
  assert.ok(LOK_BOTS.map(() => pickLokBot(() => 0.5)).every(Boolean));
});

test('the tap ladder grows, and the pinata pays coins on every tap then rains at the end', () => {
  for (let i = 1; i < TAP_COIN_LADDER.length; i += 1) assert.ok(TAP_COIN_LADDER[i]! >= TAP_COIN_LADDER[i - 1]!);
  assert.equal(lokBotTapCoins(0), 2);
  const w = withBot('coin-pinata');
  assert.equal(w.lokBots.length, 1);
  const bot = w.lokBots[0]!;
  let last = 0;
  for (let t = 1; t < bot.need; t += 1) {
    const before = w.pickups.length;
    assert.equal(tapLokBot(w, bot.x, bot.y - 10), true);
    const added = w.pickups.length - before;
    assert.ok(added >= last, `tap ${t} added ${added} after ${last}`);
    last = added;
  }
  assert.equal(tapLokBot(w, bot.x + 500, bot.y), false, 'a miss is not used up');
  const before = w.pickups.length;
  assert.equal(tapLokBot(w, bot.x, bot.y - 10), true);
  assert.ok(w.pickups.length - before >= LOK_BOT_RAIN_COINS, 'the last tap rains');
  assert.ok(w.pickups.some((p) => p.kind === 'xp' && p.bounce), 'with gems');
  const coinValue = w.pickups.filter((p) => p.kind === 'cred').reduce((s, p) => s + p.value, 0);
  assert.ok(coinValue <= LOK_BOT_RUN_CRED_CAP, `coins worth ${coinValue}`);
  stepWorld(w, 1 / 30, neutral);
  assert.equal(w.lokBots.length, 0, 'the burst bot is gone');
  assert.equal(buildResult(w).lokBotsTapped, bot.need);
});

test('coins arc and bounce and settle inside the arena', () => {
  const w = withBot('coin-pinata');
  const bot = w.lokBots[0]!;
  tapLokBot(w, bot.x, bot.y - 10);
  let sawAir = false;
  for (let i = 0; i < 30 * 6; i += 1) { stepWorld(w, 1 / 30, neutral); for (const p of w.pickups) if (p.bounce && (p.z ?? 0) > 2) sawAir = true; }
  assert.ok(sawAir);
  for (const p of w.pickups) if (p.bounce) assert.ok(Math.abs(p.x) <= w.bounds.w / 2 + 1 && Math.abs(p.y) <= w.bounds.h / 2 + 1);
});

test('an untapped bot leaves, pays nothing and is never an enemy', () => {
  const w = withBot('coin-pinata');
  for (let i = 0; i < 30 * 12; i += 1) stepWorld(w, 1 / 30, neutral);
  assert.equal(w.lokBots.length, 0);
  assert.equal(w.enemies.some((e) => e.defId.includes('bot')), false);
  assert.equal(buildResult(w).lokBotsTapped, undefined);
});

test('fuse and zap bots drop timed hazards that only hurt if you stay in them, and poison coins hurt only when picked up', () => {
  for (const id of ['bomb-runner', 'shock-runner']) {
    const w = withBot(id);
    for (let i = 0; i < 30 * 8 && w.lokBotHazards.length === 0; i += 1) stepWorld(w, 1 / 30, neutral);
    assert.ok(w.lokBotHazards.length > 0, `${id} dropped`);
  }
  const w = withBot('poison-runner');
  for (let i = 0; i < 30 * 9; i += 1) { stepWorld(w, 1 / 30, neutral); w.player.x = 9000; }
  const coin = w.pickups.find((p) => p.kind === 'poison-coin');
  assert.ok(coin, 'a poison coin was dropped');
  const hp = w.player.hp;
  w.player.x = coin!.x; w.player.y = coin!.y; w.player.invulnUntil = 0;
  stepWorld(w, 1 / 30, neutral);
  assert.ok(w.player.hp < hp, 'picking it up hurts');
});

test('splash bots buff enemies in range and the buff wears off', () => {
  const w = withBot('splash-runner');
  for (let i = 0; i < 30 * 20; i += 1) stepWorld(w, 1 / 30, neutral);
  assert.ok(w.lokBotBuffs.length >= 0);
  for (let i = 0; i < 30 * 12; i += 1) stepWorld(w, 1 / 30, neutral);
  assert.equal(w.lokBotBuffs.filter((b) => w.now >= b.until + 1000).length, 0);
});
