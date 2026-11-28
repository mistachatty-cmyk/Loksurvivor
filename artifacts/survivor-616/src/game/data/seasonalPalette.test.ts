import test from 'node:test';
import assert from 'node:assert/strict';
import { activeSeason, seasonalOverlay } from './seasonalPalette';

test('auto follows the calendar; off never overlays; winter and autumn pin the season', () => {
  assert.equal(activeSeason('auto', 1), 'winter');
  assert.equal(activeSeason('auto', 10), 'autumn');
  assert.equal(activeSeason('auto', 6), null);
  assert.equal(activeSeason('off', 12), null);
  assert.equal(activeSeason('winter', 7), 'winter');
});

test('only base registry themes take an overlay, and the overlay changes the colors', () => {
  const winter = seasonalOverlay('gr-03', 'winter', 6);
  assert.ok(winter);
  assert.notEqual(winter!.body, seasonalOverlay('gr-03', 'autumn', 6)!.body);
  assert.equal(seasonalOverlay('gr-03', 'off', 12), undefined);
  assert.equal(seasonalOverlay('gr-03', 'auto', 6), undefined);
  assert.equal(seasonalOverlay('default', 'winter', 1), undefined);
  assert.equal(seasonalOverlay('gr-03_midnight', 'winter', 1), undefined);
  assert.equal(seasonalOverlay('pool-001', 'winter', 1), undefined);
});
