import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { validateCast } from '@lok/chat';

import { SURVIVOR_CAST } from '@/game/chat/cast';
import {
  BOUNTY_DAILY_FULL_PAYOUTS, bountyHuntArea, canHunt, huntAreaId, isHuntAreaId, bountyIdFromHuntArea, HUNT_DURATION_SEC, BOUNTY_MAX_OPEN, BOUNTY_TTL_MS, addBounty, advanceBounties, bountyNeed, chooseOfferer, emptyBountyState,
  normalizeBountyState, openBounties, planBountyOffer, respondToBounty, unitHash, type Bounty, type BountyState,
} from '@/game/data/bounties';
import { BOUNTY_LINE_STRINGS, bountyText } from '@/game/data/bountyLines';
import { CONTACTS, DIGI_BOUNTY_CHIEF_ID, DIGI_FACTION, chiefAvailable } from '@/game/data/digiBounty';
import { ENEMIES_BY_ID } from '@/game/data/enemies';
import { AREAS } from '@/game/data/areas';
import type { RunResult } from '@/game/types';

const BANNED = /\b(damn\w*|hell|crap\w*|shit\w*|fuck\w*|bitch\w*|bastard\w*|ass|piss\w*|sex\w*|kill\w*|murder\w*|blood\w*|gore|drunk|drugs?|weed|beer|whiskey)\b/i;
const NAMING = new RegExp(['sig', 'nal'].join(''), 'i');
const NOW = Date.UTC(2026, 10, 29, 12);
const ctx = { rescuedIds: ['vee', 'otis', 'cinder', 'nyx'], chiefId: DIGI_BOUNTY_CHIEF_ID };
const run = (extra: Partial<RunResult> = {}): RunResult => ({ areaId: 'monroe-strip', characterId: 'x', cleared: false, survivedSec: 100, kills: 30, level: 3, cred: 10, killsByEnemy: { nightcrawler: 20 }, killedByEnemyId: 'nightcrawler', ...extra } as RunResult);
const keys = (n: number) => Array.from({ length: n }, (_, i) => `monroe-strip|${100 + i}|${i * 7}`);

function firstOffer(extra: Partial<RunResult> = {}, state: BountyState = emptyBountyState()): { offer: Bounty; key: string } {
  for (const key of keys(400)) { const offer = planBountyOffer({ state, result: run(extra), runKey: key, now: NOW, ctx }); if (offer) return { offer, key }; }
  throw new Error('no offer in 400 runs');
}

describe('bounty offers', () => {
  it('are deterministic per run, made after a death about as often as intended, and less after a clear', () => {
    const rate = (extra: Partial<RunResult>) => keys(600).filter((k) => planBountyOffer({ state: emptyBountyState(), result: run(extra), runKey: k, now: NOW, ctx })).length / 600;
    assert.equal(JSON.stringify(planBountyOffer({ state: emptyBountyState(), result: run(), runKey: keys(1)[0]!, now: NOW, ctx })), JSON.stringify(planBountyOffer({ state: emptyBountyState(), result: run(), runKey: keys(1)[0]!, now: NOW, ctx })));
    const died = rate({});
    const cleared = rate({ cleared: true, killedByEnemyId: undefined });
    assert.ok(died > 0.3 && died < 0.6, `death offer rate ${died}`);
    assert.ok(cleared > 0.05 && cleared < 0.28 && cleared < died, `clear offer rate ${cleared}`);
  });

  it('ask for something real: defeats of the enemy that beat you, or the district you lost', () => {
    const kinds = new Set<string>();
    for (const key of keys(300)) {
      const o = planBountyOffer({ state: emptyBountyState(), result: run(), runKey: key, now: NOW, ctx });
      if (!o) continue;
      kinds.add(o.kind);
      if (o.kind === 'revenge') { assert.equal(o.targetEnemyId, 'nightcrawler'); assert.equal(o.need, bountyNeed('nightcrawler')); }
      else assert.ok(AREAS.some((a) => a.id === o.areaId) && o.need === 1);
      assert.ok(o.rewardCred > 0 && o.rewardCred <= 500 && o.rewardTokens <= 3);
      assert.equal(o.expiresAt - o.offeredAt, BOUNTY_TTL_MS);
      assert.ok(o.status === 'offered' && o.progress === 0);
    }
    assert.deepEqual([...kinds].sort(), ['rerun', 'revenge']);
  });

  it('never offers twice for one run, never beyond the open limit, and never duplicates an open target', () => {
    const { offer, key } = firstOffer();
    const s1 = addBounty(emptyBountyState(), offer);
    assert.equal(planBountyOffer({ state: s1, result: run(), runKey: key, now: NOW, ctx }), null, 'same run');
    let state = emptyBountyState();
    for (let i = 0; i < 6; i += 1) {
      const o = { ...offer, id: `bounty:revenge:x${i}`, targetEnemyId: i % 2 ? 'neon-leech' : 'bloodhound', runKey: `r${i}`, status: 'active' as const };
      state = addBounty(state, o);
    }
    assert.ok(openBounties(state).length >= BOUNTY_MAX_OPEN);
    for (const k of keys(200)) assert.equal(planBountyOffer({ state, result: run(), runKey: k, now: NOW, ctx }), null, 'open limit');
  });

  it('come from someone who knows the subject, the Chief for digital enemies, and always someone real', () => {
    const digital = Object.values(ENEMIES_BY_ID).find((e) => e.family === 'Data Goblins' || e.faction === 'Data Goblins')!;
    const byChief = keys(100).filter((k) => chooseOfferer(digital.id, ctx, k) === DIGI_BOUNTY_CHIEF_ID).length;
    assert.ok(byChief > 20, `the Chief offered ${byChief}/100 digital bounties`);
    for (const k of keys(100)) {
      const who = chooseOfferer('nightcrawler', ctx, k)!;
      assert.ok([...ctx.rescuedIds, DIGI_BOUNTY_CHIEF_ID].includes(who));
      assert.equal(chooseOfferer('nightcrawler', { rescuedIds: [] }, k), undefined, 'nobody to offer');
    }
  });
});

describe('bounty progress and payout', () => {
  const accepted = (): { state: BountyState; b: Bounty } => {
    const { offer } = firstOffer({}, emptyBountyState());
    const rev = { ...offer, kind: 'revenge' as const, targetEnemyId: 'nightcrawler', areaId: undefined, need: 10, rewardCred: 100, rewardTokens: 1 };
    return { state: respondToBounty(addBounty(emptyBountyState(), rev), rev.id, true, NOW), b: rev };
  };

  it('counts defeats across runs, pays once when it is done, and then stops counting', () => {
    const { state, b } = accepted();
    const a1 = advanceBounties(state, { cleared: false, areaId: 'monroe-strip', killsByEnemy: { nightcrawler: 4 } }, NOW + 1000);
    assert.equal(a1.state.list[0]!.progress, 4);
    assert.equal(a1.rewardCred, 0);
    const a2 = advanceBounties(a1.state, { cleared: false, areaId: 'monroe-strip', killsByEnemy: { nightcrawler: 9, other: 50 } }, NOW + 2000);
    assert.deepEqual([a2.rewardCred, a2.rewardTokens, a2.completed.length, a2.state.list[0]!.status], [100, 1, 1, 'done']);
    const a3 = advanceBounties(a2.state, { cleared: true, areaId: 'monroe-strip', killsByEnemy: { nightcrawler: 50 } }, NOW + 3000);
    assert.equal(a3.rewardCred, 0);
    assert.equal(a3.completed.length, 0);
    assert.equal(b.id, a3.state.list[0]!.id);
  });

  it('a rerun needs the clear of that district, and an offer that was never accepted earns nothing', () => {
    const rerun: Bounty = { id: 'bounty:rerun:monroe-strip:abc', kind: 'rerun', offeredBy: 'vee', areaId: 'monroe-strip', need: 1, progress: 0, rewardCred: 120, rewardTokens: 1, offeredAt: NOW, expiresAt: NOW + BOUNTY_TTL_MS, status: 'offered', runKey: 'r' };
    const s0 = addBounty(emptyBountyState(), rerun);
    assert.equal(advanceBounties(s0, { cleared: true, areaId: 'monroe-strip', killsByEnemy: {} }, NOW + 5).rewardCred, 0, 'not accepted');
    const s1 = respondToBounty(s0, rerun.id, true, NOW);
    assert.equal(advanceBounties(s1, { cleared: false, areaId: 'monroe-strip', killsByEnemy: {} }, NOW + 5).rewardCred, 0);
    assert.equal(advanceBounties(s1, { cleared: true, areaId: 'back-alley', killsByEnemy: {} }, NOW + 5).rewardCred, 0);
    assert.equal(advanceBounties(s1, { cleared: true, areaId: 'monroe-strip', killsByEnemy: {} }, NOW + 5).rewardCred, 120);
    assert.equal(respondToBounty(s0, rerun.id, false, NOW).list[0]!.status, 'declined');
  });

  it('expires after its time, and pays a quarter once the day\'s full payouts are used', () => {
    const { state } = accepted();
    const late = advanceBounties(state, { cleared: false, areaId: 'monroe-strip', killsByEnemy: { nightcrawler: 50 } }, NOW + BOUNTY_TTL_MS * 3);
    assert.equal(late.state.list[0]!.status, 'expired');
    assert.equal(late.rewardCred, 0);
    let s = { ...emptyBountyState(), paidDay: '2026-11-29', paidToday: BOUNTY_DAILY_FULL_PAYOUTS };
    s = addBounty(s, accepted().state.list[0]!);
    const capped = advanceBounties(s, { cleared: false, areaId: 'monroe-strip', killsByEnemy: { nightcrawler: 50 } }, NOW + 10);
    assert.equal(capped.rewardCred, 25, 'a quarter of 100');
    assert.equal(capped.rewardTokens, 0);
  });

  it('a saved state survives junk and old saves', () => {
    for (const junk of [undefined, null, 5, 'x', [], {}, { list: 'nope' }, { list: [null, 1, {}, { id: 'a' }, { id: 'b', kind: 'revenge', status: 'active', offeredBy: 'vee', targetEnemyId: 'no-such-enemy' }] }]) {
      assert.deepEqual(normalizeBountyState(junk).list, []);
    }
    const { state } = accepted();
    const round = normalizeBountyState(JSON.parse(JSON.stringify(state)));
    assert.deepEqual(JSON.parse(JSON.stringify(round.list)), JSON.parse(JSON.stringify(state.list.map((b) => ({ ...b, celebrated: false })))));
    assert.equal(unitHash('a') >= 0 && unitHash('a') < 1, true);
  });
});

describe('the Digi Bounty Chief and the words', () => {
  it('is a contact, not a crew member, available after the first run, in a faction that can grow', () => {
    assert.deepEqual(CONTACTS.map((c) => c.id), [DIGI_BOUNTY_CHIEF_ID]);
    assert.equal(chiefAvailable(0), false);
    assert.equal(chiefAvailable(1), true);
    assert.ok(DIGI_FACTION.placeholderArt && DIGI_FACTION.chiefs.includes(DIGI_BOUNTY_CHIEF_ID));
  });

  it('is in the chat cast and passes the shared gate', () => {
    assert.deepEqual(validateCast(SURVIVOR_CAST, { minTopicsPerPerson: 8 }), []);
    assert.ok(SURVIVOR_CAST.voices[DIGI_BOUNTY_CHIEF_ID] && (SURVIVOR_CAST.topicsByPerson[DIGI_BOUNTY_CHIEF_ID]?.length ?? 0) >= 2);
  });

  it('every bounty line is clean, and the filled-in text has no markup left', () => {
    for (const line of BOUNTY_LINE_STRINGS) assert.ok(!BANNED.test(line) && !NAMING.test(line), line);
    const { offer } = firstOffer();
    for (const kind of ['offer', 'accept', 'decline', 'done'] as const) {
      for (const who of ['vee', DIGI_BOUNTY_CHIEF_ID]) {
        for (const b of [offer, { ...offer, kind: 'rerun' as const, areaId: 'monroe-strip', targetEnemyId: undefined }]) {
          const text = bountyText({ ...b, offeredBy: who }, kind);
          assert.ok(text.length > 10 && !/[<>{}|]/.test(text) && !BANNED.test(text), text);
        }
      }
    }
    const text = bountyText({ ...offer, kind: 'revenge', targetEnemyId: 'nightcrawler', rewardTokens: 1 }, 'offer');
    assert.match(text, /Nightcrawler/);
    assert.match(text, /loot token/);
  });
});

describe('hunt maps', () => {
  const rev = (): Bounty => {
    const { offer } = firstOffer();
    return { ...offer, kind: 'revenge', targetEnemyId: 'nightcrawler', areaId: undefined, need: 12, progress: 0, status: 'active' };
  };
  it('is a finite map with only the target, no rescue or discovery, and is deterministic', () => {
    const a = bountyHuntArea(rev())!;
    assert.equal(JSON.stringify(a), JSON.stringify(bountyHuntArea(rev())));
    assert.ok(isHuntAreaId(a.id) && bountyIdFromHuntArea(a.id) === rev().id && a.id === huntAreaId(rev().id));
    assert.ok(!a.endless && a.durationSec === HUNT_DURATION_SEC);
    assert.ok(a.waves.length === 1 && a.waves.every((w) => w.enemyId === 'nightcrawler' && !w.group?.length && w.ratePerSec * w.burst > 0));
    assert.ok(!a.rescueAllyId && !a.discoveryId && !a.musicEvents);
    assert.equal(bountyHuntArea({ ...rev(), targetEnemyId: 'no-such' }), null);
  });
  it('only an accepted, live revenge bounty can be hunted', () => {
    assert.equal(canHunt(rev(), NOW), true);
    assert.equal(canHunt({ ...rev(), status: 'offered' }, NOW), false);
    assert.equal(canHunt({ ...rev(), kind: 'rerun' }, NOW), false);
    assert.equal(canHunt(rev(), rev().expiresAt + 1), false);
  });
});
