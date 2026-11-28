/**
 * What each hideout room sounds like, on the shared Lok sound design system.
 *
 * The hideout is a refuge inside 616's digital dystopia: warmer and closer
 * than the streets, but the dead city is still audible outside -- a drone
 * passing, the plaza PA far off, glitched birds on the roof. Rooms are less
 * digitized than runs (the crew keeps this place human), and each weather
 * keeps its own slow music-box line, which plays only when no music does.
 *
 * Pure, so it runs under `node:test`. Played by `ambience.ts`.
 */

import { addRates, type AccentRates, type Soundscape } from '@lok/sound';
import type { HideoutBiome, HideoutSceneDef, HideoutWeather } from '@/game/types';

const BED = { wind: 0, rain: 0, water: 0, hum: 0, buzz: 0, room: 0, data: 0 };

const BIOMES: Record<HideoutBiome, Omit<Soundscape, 'id'>> = {
  /** Home turf: still air, the building settling, the city faint through the walls. */
  sanctum: { bed: { ...BED, room: 0.5, hum: 0.25 }, day: { creak: 0.8, drip: 0.5, broadcast: 0.12, drone: 0.2 }, footstep: 'wood' },
  /** The perch: open sky, data wind, birds and drones over the skyline. */
  rooftop: {
    bed: { ...BED, wind: 0.7, data: 0.3 },
    day: { bird: 1.2, birdFlyby: 1, drone: 0.8, gust: 1.4 },
    night: { cricket: 2, drone: 1, gust: 1.2, owl: 0.3 },
    footstep: 'concrete',
  },
  /** The cellar the flavor text promises: pipe hum, slow drips, a crackle from the record grotto. */
  cellar: {
    bed: { ...BED, room: 0.6, hum: 0.45, water: 0.2 },
    day: { drip: 3.5, creak: 0.6, crackle: 6 },
    footstep: 'stone',
    melody: { notes: [220, 261.63, 293.66, 392, 440], everySec: 4.5, wave: 'triangle' },
  },
  alley: { bed: { ...BED, wind: 0.35, hum: 0.4 }, day: { drip: 2.5, rat: 0.8, glitch: 0.5, arc: 0.3 }, footstep: 'concrete' },
  /** Old machines that never fully shut off. */
  archive: { bed: { ...BED, room: 0.5, buzz: 0.15, data: 0.2 }, day: { creak: 0.6, glitch: 0.6, crackle: 1, clank: 0.2 }, footstep: 'stone' },
};

/** Each weather's music-box line (the cellar keeps its own). */
const WEATHER_MELODY: Partial<Record<HideoutWeather, Soundscape['melody']>> = {
  rain: { notes: [196, 233.08, 261.63, 311.13, 349.23], everySec: 5.5, wave: 'sine' },
  fog: { notes: [146.83, 174.61, 220, 261.63], everySec: 7, wave: 'sine' },
  heat: { notes: [220, 277.18, 329.63, 415.3], everySec: 6, wave: 'triangle' },
  clear: { notes: [174.61, 220, 261.63, 329.63], everySec: 6.5, wave: 'sine' },
};

export function hideoutSoundscape(scene: Pick<HideoutSceneDef, 'biome' | 'weather'>): Soundscape {
  const base = BIOMES[scene.biome] ?? BIOMES.sanctum;
  const bed = { ...base.bed };
  let day: AccentRates = { ...base.day };
  let night: AccentRates | undefined = base.night ? { ...base.night } : undefined;
  const indoors = scene.biome !== 'rooftop';

  switch (scene.weather) {
    case 'rain':
      // Rain on the awning: muffled indoors, full on the roof.
      bed.rain = indoors ? 0.45 : 0.8;
      day = addRates(day, { drip: 2, thunder: 0.2 });
      delete day.bird;
      if (night) night = addRates(night, { drip: 2 });
      break;
    case 'fog':
      bed.water = Math.max(bed.water, 0.3);
      bed.wind = Math.max(bed.wind, 0.2);
      day = addRates(day, { creak: 0.4, broadcast: 0.15 });
      break;
    case 'heat':
      bed.hum = Math.max(bed.hum, 0.4);
      bed.buzz = Math.max(bed.buzz, 0.25);
      day = addRates(day, { arc: 0.3 });
      break;
    case 'snow':
      // Snow swallows sound: soft wind, no birds, fewer drips.
      bed.wind = Math.max(bed.wind * 0.6, 0.25);
      delete day.bird;
      delete day.birdFlyby;
      if (day.drip) day.drip *= 0.4;
      break;
    default:
      break;
  }

  return {
    id: `hideout-${scene.biome}-${scene.weather}`,
    style: 'digital-dystopia',
    digitize: 0.25,
    ...base,
    bed,
    day,
    night,
    melody: scene.biome === 'cellar' ? base.melody : WEATHER_MELODY[scene.weather],
  };
}
