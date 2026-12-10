import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readPendingRun, retryRun, runAdvice, recommendDistrict } from './playerJourney';
import { AREAS } from './areas';

test('reload restores exact challenge and campaign launch rather than a standard run', () => {
  const run = { areaId: 'mission', missionId: 'mission', challengeIds: ['c'], seed: 0, tutorial: true };
  assert.deepEqual(readPendingRun(JSON.stringify(run)), run);
  assert.deepEqual(readPendingRun('{"areaId":"a","challengeIds":[1],"seed":"bad"}'), { areaId: 'a' });
  assert.equal(readPendingRun('{"areaId":""}'), null);
  assert.equal(readPendingRun('broken'), null);
});

test('retry preserves mission, episode and challenge context without forcing the old random seed', () => {
  assert.deepEqual(retryRun({ areaId: 'custom-mission-map', missionId: 'm', episode: { id: 'ep' }, challenges: [{ id: 'c' }] }), {
    areaId: 'm', missionId: 'm', episodeId: 'ep', challengeIds: ['c'],
  });
});

test('next district is playable and prioritizes a first clear', () => {
  const standard = AREAS.filter(a => !a.endless && !a.id.startsWith('2x-'));
  const first = recommendDistrict(standard, []);
  assert.ok(first);
  assert.ok(standard.includes(first));
  const next = recommendDistrict(standard, [first.id]);
  assert.notEqual(next?.id, first.id);
  assert.equal(recommendDistrict([], []), undefined);
});

test('debrief advice prioritizes actual outcome and never promises rewards', () => {
  assert.equal(runAdvice({ cleared: false, level: 1, deathCause: 'lethal-pothole' }), 'pothole');
  assert.equal(runAdvice({ cleared: true, level: 5, missionId: 'm', missionComplete: false }), 'mission');
  assert.equal(runAdvice({ cleared: false, level: 1 }), 'early');
  assert.equal(runAdvice({ cleared: false, level: 10, endless: true }), 'endless');
  assert.equal(runAdvice({ cleared: true, level: 5 }), 'clear');
});

test('companion suggestions are based on actual state, not a forced daily task', async () => {
  const { hideoutAdvice } = await import('./playerJourney');
  const base = { evolutionReady: false, selected: true, tired: false, ready: true, freshDistrict: true };
  assert.equal(hideoutAdvice(base), 'district');
  assert.equal(hideoutAdvice({ ...base, evolutionReady: true }), 'evolve');
  assert.equal(hideoutAdvice({ ...base, tired: true }), 'rest');
  assert.equal(hideoutAdvice({ ...base, selected: false }), 'equip');
  assert.equal(hideoutAdvice({ ...base, freshDistrict: false }), 'explore');
});
