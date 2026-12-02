import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BassShaker, bassWeight, kickStrength } from './bassShake';

const frame = (sub: number, bass: number, onset: boolean, beatIndex = 1) => ({ bands: { sub, bass, lowMid: 0.2 }, onset, beatIndex, source: 'detected' });

test('heavier bass weighs more, sub most of all', () => {
  assert.ok(bassWeight({ sub: 0.9, bass: 0.1, lowMid: 0 }) > bassWeight({ sub: 0.1, bass: 0.9, lowMid: 0 }));
});

test('kicks below the threshold do nothing; heavy kicks grow faster than medium ones', () => {
  assert.equal(kickStrength(0.2, 0.3), 0);
  const medium = kickStrength(0.55, 0.3);
  const heavy = kickStrength(0.9, 0.3);
  assert.ok(heavy > medium * 2);
  assert.ok(heavy <= 1);
});

test('a heavy hit moves the camera more than a light one, and it settles', () => {
  const light = new BassShaker();
  const heavy = new BassShaker();
  const l = light.update(frame(0.35, 0.35, true), 1000, 1, 0.3);
  const h = heavy.update(frame(0.95, 0.9, true), 1000, 1, 0.3);
  assert.ok(Math.abs(h.y) + Math.abs(h.x) > Math.abs(l.y) + Math.abs(l.x));
  assert.ok(h.zoom > 1);
  let o = h;
  for (let t = 1016; t < 2000; t += 16) o = heavy.update(frame(0, 0, false), t, 1, 0.3);
  assert.ok(Math.abs(o.x) < 0.05 && Math.abs(o.y) < 0.05 && Math.abs(o.zoom - 1) < 0.001);
});

test('amount 0 or no music means no movement', () => {
  const s = new BassShaker();
  assert.deepEqual(s.update(frame(1, 1, true), 1000, 0, 0), { x: 0, y: 0, zoom: 1, roll: 0 });
  assert.deepEqual(s.update({ ...frame(1, 1, true), source: 'none' }, 1016, 1, 0), { x: 0, y: 0, zoom: 1, roll: 0 });
});
