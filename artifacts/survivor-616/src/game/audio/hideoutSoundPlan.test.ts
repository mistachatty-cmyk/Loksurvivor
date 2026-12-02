import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HIDEOUT_SCENES } from '@/game/data/hideout';
import { hideoutSoundscape } from './hideoutSoundPlan';

test('every hideout room has a bed, accents and the dystopia style', () => {
  for (const scene of Object.values(HIDEOUT_SCENES)) {
    const s = hideoutSoundscape(scene);
    assert.ok(Object.values(s.bed).some((v) => v > 0), scene.biome);
    assert.ok(Object.keys(s.day).length > 0, scene.biome);
    assert.equal(s.style, 'digital-dystopia');
  }
});

test('the cellar keeps its pipes, drips, record crackle and its own melody', () => {
  const s = hideoutSoundscape({ biome: 'cellar', weather: 'heat' });
  assert.ok(s.bed.hum > 0 && (s.day.drip ?? 0) > 0 && (s.day.crackle ?? 0) > 0);
  assert.deepEqual(s.melody?.notes, [220, 261.63, 293.66, 392, 440]);
});

test('rain is muffled indoors and full on the roof; snow silences birds', () => {
  assert.ok(hideoutSoundscape({ biome: 'rooftop', weather: 'rain' }).bed.rain > hideoutSoundscape({ biome: 'sanctum', weather: 'rain' }).bed.rain);
  const snow = hideoutSoundscape({ biome: 'rooftop', weather: 'snow' });
  assert.equal(snow.day.bird, undefined);
  assert.equal(snow.melody, undefined);
});
