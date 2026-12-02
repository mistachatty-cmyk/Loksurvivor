import assert from 'node:assert/strict';
import test from 'node:test';

import { advanceBounties, emptyBountyState, mayhemPlaysToday } from '@/game/data/bounties';
import { MAYHEM_AREA_ID, MAYHEM_DAILY_PLAYS, MAYHEM_RUN_CRED_CAP, isMayhemAreaId, mayhemArea } from '@/game/data/coinMayhem';
import { CHARACTERS } from '@/game/data/characters';
import { buildResult, createWorld, stepWorld } from '@/game/engine/world';

const neutral = { moveX: 0, moveY: 0, ultimate: false };

test('Coin Mayhem is a finite bonus map', () => {
  const a = mayhemArea();
  assert.ok(isMayhemAreaId(a.id) && a.id === MAYHEM_AREA_ID && a.coinMayhem && !a.endless && a.waves.length > 0 && !a.rescueAllyId && !a.discoveryId);
});

test('defeats burst into coins and the run payout never passes the cap', () => {
  const w = createWorld(mayhemArea(), CHARACTERS[0]!, { ...CHARACTERS[0]!.stats, maxHp: 1e6 } as never, 616);
  w.player.hp = 1e6;
  let sawCoin = false;
  for (let i = 0; i < 30 * 80 && w.outcome === 'running'; i += 1) {
    stepWorld(w, 1 / 30, neutral);
    if (i % 3 === 0 && w.enemies.length) { w.enemies[0]!.hp = 0; }
    for (const p of w.pickups) { if (p.kind === 'cred') sawCoin = true; }
    for (const p of w.pickups) if (p.kind === 'cred') { p.x = w.player.x; p.y = w.player.y; }
  }
  assert.ok(w.cred <= MAYHEM_RUN_CRED_CAP, `cred ${w.cred}`);
  assert.ok(buildResult(w).cred <= MAYHEM_RUN_CRED_CAP);
  assert.ok(w.kills > 0 && sawCoin, 'defeats dropped coins');
});

test('plays are counted per day', () => {
  const now = Date.UTC(2026, 11, 1, 12);
  let s = emptyBountyState();
  for (let i = 0; i < MAYHEM_DAILY_PLAYS; i += 1) s = advanceBounties(s, { cleared: true, areaId: MAYHEM_AREA_ID, killsByEnemy: {} }, now).state;
  assert.equal(mayhemPlaysToday(s, now), MAYHEM_DAILY_PLAYS);
  assert.equal(mayhemPlaysToday(s, now + 36 * 3600 * 1000), 0);
});
