import { test } from 'node:test';
import assert from 'node:assert/strict';
import { acceptMiniReport, validMiniResult, type MiniReport } from './partyNet';
import { createLokPartyMeta, dayKey, pendingGrants, saveLokPartyMeta, loadLokPartyMeta, type BridgeGrant, type KeyValueStore } from './lokPartyMeta';
import { acknowledgePartyGrants, nextSurvivorGrant, partyGrantClaimKey } from './partyGrantBridge';
import { createInitialMeta, normalizeMeta, reducer } from '@/game/state/metaStore';
import { grantSmallReward } from '@/game/engine/hideoutRewards';

const now = new Date(2026, 11, 6, 12).getTime();
const tomorrow = new Date(2026, 11, 7, 12).getTime();
const makeGrant = (at: number): BridgeGrant => ({ id: `lokparty:first-win:survivor616:${dayKey(at)}`, game: 'survivor616', kind: 'cred', amount: 15, createdAt: at });
const party = (...grants: BridgeGrant[]) => ({ ...createLokPartyMeta(), outbox: grants });
const memory = () => {
  const values = new Map<string, string>();
  return { getItem: (k: string) => values.get(k) ?? null, setItem: (k: string, v: string) => { values.set(k, v); } };
};

test('late, invalid, duplicate and conflicting minigame reports never overwrite current scores', () => {
  const reports = new Map<number, MiniReport>();
  const guests = [1, 2];
  const accept = (m: unknown) => acceptMiniReport(reports, m, 4, guests);
  assert.equal(accept({ round: 4, seat: 1, banked: 12 }), true);
  for (const m of [null, { round: 3, seat: 1, banked: 99 }, { round: 5, seat: 1, banked: 99 }, { round: 4, seat: 0, banked: 99 }, { round: 4, seat: 3, banked: 99 }, { round: 4, seat: 2, banked: NaN }, { round: 4, seat: 2, banked: -1 }, { round: 4, seat: 2, banked: 1e12 }, { round: 4, seat: 1, banked: 44 }]) {
    assert.equal(accept(m), false);
  }
  assert.equal(accept({ round: 4, seat: 1, banked: 12 }), true);
  assert.equal(accept({ round: 4, seat: 2, banked: 0 }), true);
  assert.deepEqual([...reports.values()].map(m => m.banked), [12, 0]);
});

test('host placements must be a complete permutation for the active round', () => {
  assert.equal(validMiniResult({ round: 4, placements: [2, 1, 4, 3] }, 4, 4), true);
  for (const m of [null, { round: 3, placements: [1, 2, 3, 4] }, { round: 4, placements: [1, 1, 3, 4] }, { round: 4, placements: [1, 2, 3, 5] }, { round: 4, placements: [1, 2, 3] }]) {
    assert.equal(validMiniResult(m, 4, 4), false);
  }
});

test('durable receipt acknowledges only the intended grant; failed Party writes leave it recoverable', () => {
  const g = makeGrant(now);
  const other: BridgeGrant = { ...g, id: g.id.replace('survivor616', 'queens-n-kings'), game: 'queens-n-kings', kind: 'gold' };
  const store = memory();
  assert.equal(saveLokPartyMeta(store, party(g, other)), true);
  assert.deepEqual(acknowledgePartyGrants(store, {}), []);
  assert.equal(pendingGrants(loadLokPartyMeta(store), 'survivor616').length, 1);
  const claims = { [partyGrantClaimKey(g.id)]: now };
  const blocked: KeyValueStore = { ...store, setItem: () => { throw Error('quota'); } };
  assert.deepEqual(acknowledgePartyGrants(blocked, claims), []);
  assert.equal(pendingGrants(loadLokPartyMeta(store), 'survivor616').length, 1);
  assert.deepEqual(acknowledgePartyGrants(store, claims), [g.id]);
  assert.deepEqual(acknowledgePartyGrants(store, claims), []);
  assert.equal(pendingGrants(loadLokPartyMeta(store), 'queens-n-kings').length, 1);
});

test('capped reward remains pending, pays in full next day, and cannot be paid twice or twice per day', () => {
  const older = makeGrant(now), newer = makeGrant(tomorrow);
  const p = party(older, newer);
  let meta = createInitialMeta();
  for (let i = 0; i < 3; i++) meta = grantSmallReward(meta, { cred: 15 }, { now, elixirCap: 18 }).meta;
  meta = grantSmallReward(meta, { cred: 10 }, { now, elixirCap: 18 }).meta;
  const start = meta.cred;
  let state = { meta, lastRun: null, lastCardPackReveal: null };
  const claim = (g: BridgeGrant, at: number) => reducer(state, { type: 'claimLokPartyGrant', grantId: g.id, cred: g.amount, now: at });
  assert.equal(claim(older, now), state, 'do not consume a partially capped grant');
  const delivered = claim(older, tomorrow);
  assert.equal(delivered.meta.cred, start + 15);
  state = delivered;
  assert.equal(claim(older, tomorrow), state);
  assert.equal(claim(newer, tomorrow), state);
  assert.equal(nextSurvivorGrant(p, delivered.meta.hideoutClaims, tomorrow), undefined);
  const later = new Date(2026, 11, 8, 12).getTime();
  assert.equal(nextSurvivorGrant(p, delivered.meta.hideoutClaims, later)?.id, newer.id);
  assert.equal(claim({ ...newer, id: 'invented', amount: 15 }, later), state);
  assert.equal(claim({ ...newer, amount: 1000 }, later), state);
});


test('legacy 50-character grant receipts survive save normalization and prevent replay', () => {
  const g = makeGrant(now);
  const state = { meta: createInitialMeta(), lastRun: null, lastCardPackReveal: null };
  const paid = reducer(state, { type: 'claimLokPartyGrant', grantId: g.id, cred: g.amount, now });
  const key = partyGrantClaimKey(g.id);
  assert.equal(key.length, 50);
  const reloaded = { ...paid, meta: normalizeMeta(JSON.parse(JSON.stringify(paid.meta))) };
  assert.equal(reloaded.meta.hideoutClaims[key], now);
  assert.equal(reducer(reloaded, { type: 'claimLokPartyGrant', grantId: g.id, cred: g.amount, now: tomorrow }), reloaded);
});
