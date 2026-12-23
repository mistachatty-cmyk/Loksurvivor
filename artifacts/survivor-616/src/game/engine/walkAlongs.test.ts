import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyNeutralRun, emptyWalkState, normalizeWalkState, type NeutralRunReport } from './walkAlongs';

const report = (over: Partial<NeutralRunReport> = {}): NeutralRunReport =>
  ({ survivedKindIds: ['frog'], present: 7, died: 2, walkAlongKindId: null, safeHaven: false, ...over });
const clear = { areaId: 'a', cleared: true, clearedBefore: false };

test('a clear with a survivor unlocks it and marks the first', () => {
  const s = applyNeutralRun(emptyWalkState(), { ...clear, report: report() });
  assert.deepEqual(s.unlockedKindIds, ['frog']);
  assert.equal(s.firstKindId, 'frog');
  assert.equal(s.empowerReady, false);
});

test('a lost run unlocks nothing', () => {
  const s = applyNeutralRun(emptyWalkState(), { ...clear, cleared: false, report: report() });
  assert.deepEqual(s.unlockedKindIds, []);
});

test('a Safe Haven needs a repeat clear with a walk-along', () => {
  const first = applyNeutralRun(emptyWalkState(), { ...clear, report: report({ walkAlongKindId: 'frog' }) });
  assert.deepEqual(first.safeHavenAreaIds, []);
  const again = applyNeutralRun(first, { ...clear, clearedBefore: true, report: report({ walkAlongKindId: 'frog' }) });
  assert.deepEqual(again.safeHavenAreaIds, ['a']);
});

test('nobody dying earns the glow once; a haven never does', () => {
  const s = applyNeutralRun(emptyWalkState(), { ...clear, report: report({ died: 0 }) });
  assert.equal(s.empowerReady, true);
  const spent = applyNeutralRun(s, { ...clear, report: report({ walkAlongKindId: 'frog', died: 1 }) });
  assert.equal(spent.empowerReady, false);
  const haven = applyNeutralRun(emptyWalkState(), { ...clear, report: report({ died: 0, safeHaven: true }) });
  assert.equal(haven.empowerReady, false);
});

test('a save cannot equip what it has not unlocked', () => {
  const s = normalizeWalkState({ equippedKindId: 'cat', unlockedKindIds: ['frog', 'nope'] }, new Set(['frog', 'cat']), new Set());
  assert.deepEqual(s.unlockedKindIds, ['frog']);
  assert.equal(s.equippedKindId, null);
});

test('Keeper needs protection off, the same friend and no losses', () => {
  const made = applyNeutralRun(emptyWalkState(), { ...clear, clearedBefore: true, report: report({ walkAlongKindId: 'frog' }) });
  const keep = (over: Partial<NeutralRunReport>) =>
    applyNeutralRun(made, { ...clear, clearedBefore: true, report: report({ walkAlongKindId: 'frog', died: 0, ...over }) }).guardedAreaIds;
  assert.deepEqual(keep({ safeHaven: true }), []);
  assert.deepEqual(keep({ walkAlongKindId: 'cat' }), []);
  assert.deepEqual(keep({ died: 1 }), []);
  assert.deepEqual(keep({}), ['a']);
});
