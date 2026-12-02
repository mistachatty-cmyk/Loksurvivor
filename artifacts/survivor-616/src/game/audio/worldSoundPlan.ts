/**
 * Survivor 616's sound content: which soundscape each map gets and which
 * voice each creature speaks with. The rules, mix and engine are the shared
 * Lok sound design system (`@lok/sound`); this file is only 616's world.
 *
 * The world: 616 has been turned digital. Few people are left. Most of what
 * moves was rebuilt from data, so nature still exists but comes back wrong --
 * birds chirp through a bit-crusher, crickets are clock-ticks, the wind
 * carries packet hiss. What's left of the city runs for nobody: the power
 * grid hums, a public-address loop chimes to empty plazas, patrol drones
 * cross overhead, transformers arc. No crowds, almost no cars.
 *
 * Pure (no AudioContext), so it runs under `node:test`.
 */

import { addRates, type AccentRates, type CreatureVoice, type FootstepSurface, type Soundscape } from '@lok/sound';
import type { AreaDef, EnemyDef } from '@/game/types';

export type { CreatureVoice as EnemyVoice, FootstepSurface } from '@lok/sound';
export {
  advanceStride,
  isNightPhase,
  nextChatterDelaySec,
  planAccents,
  spatialize,
  BUDGET,
  TIMING,
  type StrideState,
} from '@lok/sound';

/** Every 616 soundscape uses the digital-dystopia world style. */
const STYLE = 'digital-dystopia' as const;
const BED = { wind: 0, rain: 0, water: 0, hum: 0, buzz: 0, room: 0, data: 0 };

/** Base soundscapes. Area words, sky and landmark layer on top. */
export const SOUNDSCAPES = {
  /** Empty downtown: grid hum, data wind, drones, a PA loop, glitched birds. */
  streets: {
    id: 'streets',
    style: STYLE,
    digitize: 0.4,
    bed: { ...BED, wind: 0.45, hum: 0.4, data: 0.35 },
    day: { bird: 1.6, birdFlyby: 0.7, drone: 0.9, broadcast: 0.3, gust: 0.8, glitch: 0.7, arc: 0.3, siren: 0.08 },
    night: { cricket: 2.6, owl: 0.2, drone: 1.1, broadcast: 0.4, glitch: 1.1, gust: 0.8 },
    footstep: 'concrete',
  },
  rooftops: {
    id: 'rooftops',
    style: STYLE,
    digitize: 0.4,
    bed: { ...BED, wind: 0.85, hum: 0.15, data: 0.3 },
    day: { bird: 1.2, birdFlyby: 1.3, crow: 0.6, gust: 2, creak: 0.6, drone: 1.3 },
    night: { owl: 0.3, gust: 2.4, creak: 0.8, drone: 1.4, cricket: 0.8 },
    footstep: 'concrete',
  },
  alleys: {
    id: 'alleys',
    style: STYLE,
    digitize: 0.45,
    bed: { ...BED, wind: 0.35, hum: 0.45, buzz: 0.15 },
    day: { drip: 3, rat: 0.8, creak: 0.6, glitch: 0.7, arc: 0.4, broadcast: 0.15 },
    night: { drip: 3, rat: 1.3, creak: 0.8, cricket: 1.2, glitch: 1, arc: 0.5 },
    footstep: 'concrete',
  },
  catacombs: {
    id: 'catacombs',
    style: STYLE,
    digitize: 0.25,
    bed: { ...BED, room: 0.8, wind: 0.15, data: 0.15 },
    day: { drip: 5, creak: 0.8, rat: 0.4, glitch: 0.3 },
    footstep: 'stone',
  },
  'null-sector': {
    id: 'null-sector',
    style: STYLE,
    digitize: 0.9,
    bed: { ...BED, buzz: 0.6, hum: 0.5, wind: 0.2, data: 0.8 },
    day: { glitch: 3, spark: 1.2, arc: 0.8, clank: 0.3, broadcast: 0.3, drone: 0.4 },
    footstep: 'digital',
  },
  docks: {
    id: 'docks',
    style: STYLE,
    digitize: 0.35,
    bed: { ...BED, wind: 0.55, water: 0.75, data: 0.2 },
    day: { gull: 1.6, creak: 1.4, clank: 0.6, drone: 0.5, birdFlyby: 0.5, broadcast: 0.2 },
    night: { creak: 1.6, clank: 0.5, owl: 0.2, cricket: 0.8, drone: 0.6 },
    footstep: 'wood',
  },
  wasteland: {
    id: 'wasteland',
    style: STYLE,
    digitize: 0.5,
    bed: { ...BED, wind: 0.9, data: 0.3 },
    day: { crow: 1.4, gust: 2.4, leaves: 0.6, birdFlyby: 0.4, drone: 0.5, arc: 0.2 },
    night: { cricket: 3, owl: 0.4, gust: 2, drone: 0.6 },
    footstep: 'grass',
  },
  /** Data gardens: the greenest 616 gets, and still not quite real. */
  park: {
    id: 'park',
    style: STYLE,
    digitize: 0.4,
    bed: { ...BED, wind: 0.5, data: 0.25 },
    day: { bird: 3.5, birdFlyby: 1.4, leaves: 2.4, gust: 0.8, crow: 0.3, glitch: 0.5 },
    night: { cricket: 4.5, owl: 0.6, leaves: 1.6, glitch: 0.6 },
    footstep: 'grass',
  },
  /** Empty buildings still powered: fluorescent buzz, a PA for nobody. */
  indoor: {
    id: 'indoor',
    style: STYLE,
    digitize: 0.3,
    bed: { ...BED, room: 0.7, hum: 0.35, buzz: 0.2 },
    day: { creak: 1, drip: 1.2, clank: 0.3, broadcast: 0.3, arc: 0.3, glitch: 0.4 },
    footstep: 'stone',
  },
} satisfies Record<string, Soundscape>;

export type SoundscapeId = keyof typeof SOUNDSCAPES;

const KEYWORDS: Array<{ re: RegExp; scape: SoundscapeId }> = [
  { re: /\b(dock|harbor|harbour|pier|wharf|port|marina)s?\b/i, scape: 'docks' },
  { re: /\b(catacomb|crypt|tomb|sewer|tunnel|subway|cellar|cave|cavern|vault|underground|mine|quarry|hollow|chasm|deep)s?\b/i, scape: 'catacombs' },
  { re: /\b(null|glitch|server|data|digital|grid|breach|arcade|disco)\b/i, scape: 'null-sector' },
  { re: /\b(park|garden|grove|forest|wood|woods|arbor|root|meadow|orchard|field|tree|haven)s?\b/i, scape: 'park' },
  { re: /\b(roof|rooftop|tower|spire|skyline|heights)s?\b/i, scape: 'rooftops' },
  { re: /\b(alley|backstreet|back-alley|lane)s?\b/i, scape: 'alleys' },
  { re: /\b(waste|wasteland|scrap|junk|dust|lot|yard)s?\b/i, scape: 'wasteland' },
  { re: /\b(mall|studio|club|warehouse|factory|lab|interior|room|hall|station)s?\b/i, scape: 'indoor' },
];

const WATER_RE = /\b(river|water|flood|floodgate|canal|lake|creek|stream|rapids|fountain|dam|tidal|tide|bay)\b/i;

/** The extra layer a soundscape gets for one area. */
export interface WorldSoundscape extends Soundscape {
  footstep: FootstepSurface;
}

/**
 * What an area sounds like. Derived from fields every `AreaDef` already has,
 * so a new map gets a fitting soundscape without authoring one.
 */
export function soundscapeForArea(
  area: Pick<AreaDef, 'id' | 'name' | 'district' | 'description' | 'sky' | 'endlessTheme' | 'landmark'>,
): WorldSoundscape {
  // The base comes from the area's own names: 616 descriptions mention data
  // and glitches everywhere, which would pull every map into the Null Sector.
  const names = `${area.id} ${area.name} ${area.district}`;
  const text = `${names} ${area.description}`;
  let baseId: SoundscapeId = 'streets';
  if (area.endlessTheme && area.endlessTheme in SOUNDSCAPES) baseId = area.endlessTheme as SoundscapeId;
  else {
    const hit = KEYWORDS.find((k) => k.re.test(names));
    if (hit) baseId = hit.scape;
  }
  if (area.sky === 'roofed' && baseId !== 'catacombs' && baseId !== 'null-sector') baseId = 'indoor';

  const base: Soundscape = SOUNDSCAPES[baseId];
  const bed = { ...base.bed };
  let day: AccentRates = { ...base.day };
  let night: AccentRates | undefined = base.night ? { ...base.night } : undefined;
  let footstep: FootstepSurface = base.footstep;

  if (WATER_RE.test(text) || area.landmark?.kind === 'floodgate') {
    bed.water = Math.max(bed.water, 0.55);
    day = addRates(day, { drip: 1, birdFlyby: 0.3 });
    if (night) night = addRates(night, { drip: 1 });
  }
  if (area.landmark?.kind === 'rail-yard') {
    day = addRates(day, { clank: 1.2, creak: 0.4 });
    if (night) night = addRates(night, { clank: 1 });
  }
  // Plazas and markets: no crowd left, just the announcement loop.
  if (area.landmark?.kind === 'market' || area.landmark?.kind === 'plaza') {
    day = addRates(day, { broadcast: 0.6, bird: 0.6 });
    if (night) night = addRates(night, { broadcast: 0.5 });
  }

  switch (area.sky) {
    case 'rain':
      bed.rain = 0.8;
      bed.wind = Math.max(bed.wind, 0.5);
      day = addRates(day, { drip: 3, thunder: 0.25 });
      delete day.bird;
      night = addRates(night ?? {}, { drip: 3, thunder: 0.3 });
      delete night.cricket;
      footstep = footstep === 'grass' || footstep === 'concrete' ? 'wet' : footstep;
      break;
    case 'overcast':
      bed.wind = Math.min(1, bed.wind + 0.15);
      day = addRates(day, { crow: 0.4, gust: 0.6 });
      break;
    case 'fog':
      bed.wind = Math.min(1, bed.wind * 0.6 + 0.1);
      bed.water = Math.max(bed.water, 0.2);
      day = addRates(day, { drip: 1.5, crow: 0.4, creak: 0.4, broadcast: 0.2 });
      if (day.bird) day.bird *= 0.4;
      break;
    case 'roofed':
      bed.wind = Math.min(bed.wind, 0.15);
      bed.room = Math.max(bed.room, 0.6);
      delete day.bird;
      delete day.birdFlyby;
      delete day.crow;
      delete day.gull;
      delete day.drone;
      night = undefined;
      break;
    case 'cyber-storm':
      bed.buzz = Math.max(bed.buzz, 0.5);
      bed.wind = Math.max(bed.wind, 0.6);
      bed.data = Math.max(bed.data, 0.6);
      day = addRates(day, { spark: 2.4, thunder: 0.8, arc: 0.8 });
      night = addRates(night ?? day, { spark: 2.4, thunder: 0.8 });
      break;
    case 'toxic-haze':
      bed.hum = Math.max(bed.hum, 0.5);
      day = addRates(day, { bubble: 3 });
      delete day.bird;
      break;
    case 'solar-flare':
      bed.wind = Math.max(bed.wind, 0.7);
      bed.buzz = Math.max(bed.buzz, 0.3);
      day = addRates(day, { spark: 0.8, crow: 0.4, arc: 0.4 });
      break;
    default:
      break;
  }

  return { ...base, bed, day, night, footstep };
}

/* ------------------------------------------------------------------ */
/* Creature voices                                                     */
/* ------------------------------------------------------------------ */

const VOICE_RULES: Array<{ re: RegExp; voice: CreatureVoice }> = [
  { re: /\bboss\b/i, voice: 'roar' },
  { re: /\b(bat|moth|bird|crow|wing|flier|flyer)\b/i, voice: 'screech' },
  { re: /\b(blob|slime|bubble|bubbleteer|bubblenaught|ooze|sludge|river)\b/i, voice: 'gurgle' },
  { re: /\b(mote|bee|buzz|fly|swarm|gnat|firefly|insect)\b/i, voice: 'buzz' },
  { re: /\b(ghoul|damned|shadow|wraith|ghost|coven|zombie|afterimage)\b/i, voice: 'moan' },
  { re: /\b(null|glitch|breach|data|goblin|digit|pixel|arcade|disco|reel|cutting)\b/i, voice: 'glitch' },
  { re: /\b(mechanical|relay|drone|bot|robot|mech|turret|servo|builda|lev|syndicate|gen fitters)\b/i, voice: 'servo' },
  { re: /\b(animal|dog|hound|rat|wolf|cat|beast|boar|arbor)\b/i, voice: 'growl' },
];

/** Which voice an enemy speaks with: family first, then name, else a street grunt. */
export function voiceForEnemy(def: Pick<EnemyDef, 'family' | 'name' | 'role' | 'sizeClass'>): CreatureVoice {
  if (def.family === 'Boss' || def.role === 'boss' || def.sizeClass === 'boss') return 'roar';
  for (const rule of VOICE_RULES) if (rule.re.test(def.family)) return rule.voice;
  for (const rule of VOICE_RULES) if (rule.re.test(def.name)) return rule.voice;
  return 'grunt';
}

/**
 * How much of each creature's voice comes back as data. Almost everything in
 * 616 is digitized; the few people left (street crews) are the least, and
 * glitch-born things are already pure data so their recipe carries it.
 */
export const VOICE_DIGITIZE: Record<CreatureVoice, number> = {
  growl: 0.6,
  screech: 0.55,
  servo: 0.35,
  gurgle: 0.5,
  glitch: 0,
  moan: 0.65,
  buzz: 0.5,
  grunt: 0.2,
  roar: 0.45,
};
