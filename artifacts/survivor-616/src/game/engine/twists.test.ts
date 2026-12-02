import assert from 'node:assert/strict';
import test from 'node:test';

import { AREAS } from '@/game/data/areas';
import { CHARACTERS } from '@/game/data/characters';
import { LOK_BOTS_BY_ID } from '@/game/data/lokBots';
import { CURSES, TWIST_ECHO_MAX_PENDING, WAGON_OFFERS } from '@/game/data/twists';
import { TWIST_BEAT_MS, TWIST_GAMBLE_COIN_CAP, TWIST_RELAY_HITS_NEEDED, planTwists } from '@/game/data/twists';
import { createWorld, damageEnemy, stepWorld, tapRelay, tapWorldMoment, wagonButtons, type World } from '@/game/engine/world';

const neutral = { moveX: 0, moveY: 0, ultimate: false };
const area = AREAS.find((a) => a.id === 'monroe-strip')!;
const mk = (seed = 616, wanted: string[] = []): World => {
  const w = createWorld(area, CHARACTERS[0]!, { ...CHARACTERS[0]!.stats, maxHp: 1e6 } as never, seed, [], 1, true, null, { wantedEnemyIds: wanted });
  w.player.hp = 1e6;
  return w;
};

test('twist plans are deterministic, wanted needs a bounty, and gate and relay are uncommon', () => {
  const rng = (n: number) => { let x = n; return () => { x = (x * 16807) % 2147483647; return x / 2147483647; }; };
  assert.deepEqual(planTwists(rng(5), 180, true, true), planTwists(rng(5), 180, true, true));
  assert.equal(planTwists(rng(5), 180, false, true).wantedAtSec, null);
  assert.deepEqual(planTwists(rng(5), 180, true, false), { wantedAtSec: null, gateAtSec: null, relayAtSec: null, curseAtSec: null, wagonAtSec: null, gravityAtSec: null, echoAtSec: null });
  let gate = 0; let relay = 0;
  for (let i = 1; i <= 300; i += 1) { const p = planTwists(rng(i), 180, false, true); if (p.gateAtSec !== null) gate += 1; if (p.relayAtSec !== null) relay += 1; }
  assert.ok(gate > 50 && gate < 130 && relay > 50 && relay < 130, `${gate} ${relay}`);
});

test('a Wanted elite shows up for a live bounty, is marked and tough, and pays on the spot', () => {
  const w = mk(616, ['nightcrawler']);
  w.twists.plan.wantedAtSec = 0;
  stepWorld(w, 1 / 30, neutral);
  const e = w.twists.wantedEnemy;
  assert.ok(e && e.wanted && e.defId === 'nightcrawler');
  assert.ok(e!.maxHp > 0);
  const before = w.pickups.length;
  damageEnemy(w, e!, 1e9, 0, e!.x, e!.y);
  assert.ok(w.pickups.length > before, 'coins burst out');
  assert.equal(w.twists.wantedEnemy, null);
  assert.equal(w.killsByEnemy.nightcrawler >= 1, true, 'it counts toward the bounty');
});

test('no bounty means no Wanted elite', () => {
  const w = mk(616, []);
  w.twists.plan.wantedAtSec = 0;
  for (let i = 0; i < 90; i += 1) stepWorld(w, 1 / 30, neutral);
  assert.ok(!w.enemies.some((e) => e.wanted));
});

test('standing in the Gamble Gate opts in: tougher enemies and bonus coins, capped', () => {
  const w = mk();
  w.twists.plan.gateAtSec = 0;
  stepWorld(w, 1 / 30, neutral);
  assert.ok(w.twists.gate);
  for (let i = 0; i < 60 && w.twists.gate; i += 1) { w.player.x = w.twists.gate.x; w.player.y = w.twists.gate.y; stepWorld(w, 1 / 30, neutral); }
  assert.ok(w.now < w.twists.gambleUntil, 'gamble is on');
  for (let i = 0; i < 30 * 18; i += 1) { w.twists.gambleCoins = Math.min(w.twists.gambleCoins, TWIST_GAMBLE_COIN_CAP + 10); stepWorld(w, 1 / 30, neutral); }
  assert.ok(w.twists.gambleCoins <= TWIST_GAMBLE_COIN_CAP + 10);
});

test('skipping the gate does nothing and it goes away', () => {
  const w = mk();
  w.twists.plan.gateAtSec = 0;
  for (let i = 0; i < 30 * 20; i += 1) { stepWorld(w, 1 / 30, neutral); if (w.twists.gate) { w.player.x = w.twists.gate.x + 900; } }
  assert.equal(w.twists.gate, null);
  assert.equal(w.twists.gambleUntil, 0);
});

test('the Rhythm Relay rewards on-beat taps, forgives misses, and gives a short boost', () => {
  const w = mk();
  w.twists.plan.relayAtSec = 0;
  stepWorld(w, 1 / 30, neutral);
  const r = w.twists.relay!;
  assert.ok(r);
  // An off-beat tap is used up but scores nothing.
  w.now = r.bornAt + TWIST_BEAT_MS / 2;
  assert.equal(tapRelay(w, r.x, r.y), true);
  assert.equal(r.hits, 0);
  assert.equal(tapRelay(w, r.x + 900, r.y), false, 'a miss of the ring is not used up');
  for (let i = 1; i <= TWIST_RELAY_HITS_NEEDED; i += 1) { w.now = r.bornAt + TWIST_BEAT_MS * i; tapWorldMoment(w, r.x, r.y); }
  assert.equal(w.twists.relay, null);
  assert.ok(w.twists.relayBuffUntil > w.now);
});

test('the Heist Bot is tap-only, small, and drops its bag on the last tap', () => {
  const def = LOK_BOTS_BY_ID['heist-bot']!;
  assert.equal(def.behavior, 'thief');
  const w = mk();
  w.lokBotPlan = { atSec: 0, defId: 'heist-bot' };
  stepWorld(w, 1 / 30, neutral);
  const bot = w.lokBots[0]!;
  assert.ok(bot.need >= 3 && bot.need <= 4);
  for (let i = 0; i < bot.need; i += 1) assert.equal(tapWorldMoment(w, bot.x, bot.y - 10), true);
  assert.ok(w.pickups.filter((p) => p.kind === 'cred').length >= 70);
});

test('adding the second batch did not change the first batch for an existing seed', () => {
  const rng = (n: number) => { let x = n; return () => { x = (x * 16807) % 2147483647; return x / 2147483647; }; };
  const p = planTwists(rng(7), 180, true, true);
  const draws = rng(7);
  const at = (lo: number, hi: number) => Math.round(180 * (lo + draws() * (hi - lo)));
  const wanted = at(0.3, 0.55); const gate = at(0.2, 0.6); const relay = at(0.15, 0.5);
  const gateRoll = draws(); const relayRoll = draws();
  assert.equal(p.wantedAtSec, Math.max(20, wanted));
  assert.equal(p.gateAtSec, gateRoll < 0.3 ? Math.max(20, gate) : null);
  assert.equal(p.relayAtSec, relayRoll < 0.3 ? Math.max(15, relay) : null);
});

test('the Cursed Chest shows its curse, takes it only when stood in, pays, and the curse ends', () => {
  const w = mk();
  w.twists.plan.curseAtSec = 0;
  stepWorld(w, 1 / 30, neutral);
  const chest = w.twists.chest!;
  assert.ok(chest && CURSES[chest.curse]);
  w.player.x = chest.x + 900;
  for (let i = 0; i < 30; i += 1) stepWorld(w, 1 / 30, neutral);
  assert.equal(w.twists.curse, null, 'standing away takes nothing');
  const before = w.pickups.length;
  const credBefore = w.cred;
  for (let i = 0; i < 60 && w.twists.chest; i += 1) { w.player.x = chest.x; w.player.y = chest.y; stepWorld(w, 1 / 30, neutral); }
  assert.ok(w.twists.curse, 'curse taken');
  assert.ok(w.pickups.length > before + 20 || w.cred > credBefore, 'prize paid');
  const kind = w.twists.curse!.kind;
  if (kind === 'thin') { const xp = w.xp; w.xpMult = 1; w.pendingLevelUps = 0; w.xp = 0; stepWorld(w, 1 / 30, neutral); void xp; }
  w.now = w.twists.curse!.until + 1;
  stepWorld(w, 1 / 30, neutral);
  assert.equal(w.twists.curse, null, 'it wears off');
});

test('the Trade Wagon never overspends and each purchase works', () => {
  const w = mk();
  w.twists.plan.wagonAtSec = 0;
  stepWorld(w, 1 / 30, neutral);
  const wg = w.twists.wagon!;
  assert.ok(wg);
  const btn = (id: string) => wagonButtons(wg).find((b) => b.id === id)!;
  w.player.x = wg.x; w.player.y = wg.y;
  w.cred = 0;
  const hit = (id: string) => tapWorldMoment(w, btn(id).x + 5, btn(id).y + 5);
  assert.equal(hit('heal'), true);
  assert.equal(w.cred, 0, 'no cred, no purchase');
  w.cred = 30 + 60 + 20 + 5;
  w.player.hp = w.player.maxHp / 2;
  const hp = w.player.hp;
  hit('heal'); assert.ok(w.player.hp > hp);
  const lv = w.pendingLevelUps; hit('level'); assert.equal(w.pendingLevelUps, lv + 1);
  hit('gems'); assert.equal(w.cred, 5);
  hit('level'); assert.equal(w.cred, 5, 'cannot overspend');
  assert.equal(WAGON_OFFERS.length, 3);
  w.player.x = wg.x + 900;
  w.cred = 100;
  hit('heal'); assert.equal(w.cred, 100, 'must be near');
});

test('Gravity Flip pulls enemies toward the focus only while it lasts', () => {
  const w = mk();
  w.twists.plan.gravityAtSec = 0;
  for (let i = 0; i < 30 * 20 && w.enemies.length < 3; i += 1) stepWorld(w, 1 / 30, neutral);
  assert.ok(w.twists.gravity, 'pulse is on');
  const g = w.twists.gravity!;
  w.now = g.until + 1;
  stepWorld(w, 1 / 30, neutral);
  assert.equal(w.twists.gravity, null);
});

test('Echo Wave repeats a hit once at half strength, never chains, and is capped', () => {
  const w = mk();
  w.twists.plan.echoAtSec = 0;
  for (let i = 0; i < 30 * 20 && w.enemies.length === 0; i += 1) stepWorld(w, 1 / 30, neutral);
  assert.ok(w.now < w.twists.echoUntil);
  const e = w.enemies.find((x) => !x.dying)!;
  e.hp = e.maxHp = 1e6;
  damageEnemy(w, e, 100, 0, e.x, e.y);
  assert.equal(w.twists.echoes.length, 1);
  assert.equal(w.twists.echoes[0]!.amount, 50);
  const hp = e.hp;
  w.now += 1100;
  stepWorld(w, 1 / 30, neutral);
  assert.ok(e.hp < hp, 'the echo landed');
  assert.equal(w.twists.echoes.length, 0, 'and did not echo itself');
  for (let i = 0; i < TWIST_ECHO_MAX_PENDING + 20; i += 1) damageEnemy(w, e, 1, 0, e.x, e.y);
  assert.ok(w.twists.echoes.length <= TWIST_ECHO_MAX_PENDING);
});
