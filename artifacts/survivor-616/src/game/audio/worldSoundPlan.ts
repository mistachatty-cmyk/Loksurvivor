/**
 * World sound plan -- the pure half of in-run atmosphere.
 *
 * Before this, a run with the soundtrack off was silent except for combat
 * blips: no wind, no footsteps, no birds, nothing for the enemies to say.
 * This module decides *what* a place sounds like and *when* each small sound
 * happens; `worldSound.ts` turns those decisions into Web Audio nodes.
 *
 * Pure content and logic only (no `AudioContext`) so it runs under the plain
 * `node:test` suite, mirroring the `sfxCues.ts` / `sfxEngine.ts` split.
 * Everything is procedural: no audio files ship for any of it.
 */

import type { AreaDef, EnemyDef } from '@/game/types';

/* ------------------------------------------------------------------ */
/* Soundscapes                                                         */
/* ------------------------------------------------------------------ */

/** One-shot accents scattered over the bed. */
export type WorldAccentKind =
  | 'bird' // a short chirp phrase
  | 'birdFlyby' // wings fluttering past, panned across the stereo field
  | 'crow' // a far caw
  | 'gull' // dockside cry
  | 'cricket' // night chirr
  | 'owl' // night hoot
  | 'drip' // a water drop into a puddle
  | 'leaves' // a rustle of leaves in a gust
  | 'gust' // a wind swell
  | 'creak' // wood or metal settling
  | 'clank' // distant metal, rail yards and docks
  | 'car' // a car passing a block away
  | 'siren' // a far siren, very quiet
  | 'thunder' // distant rumble
  | 'spark' // electric crackle
  | 'glitch' // a digital tick / bit-crush chirp
  | 'rat' // a squeak in the alley
  | 'murmur' // a crowd somewhere nearby
  | 'bubble'; // toxic sludge popping

/** Looping layers that make up the bed under the accents. 0 = off, 1 = full. */
export interface WorldBedLayers {
  wind: number;
  rain: number;
  water: number;
  hum: number;
  /** Electric / digital buzz for cyber and null areas. */
  buzz: number;
  /** Room tone for roofed spaces: a low, close, still air. */
  room: number;
}

export interface WorldSoundscape {
  id: string;
  bed: WorldBedLayers;
  /** Mean events per minute by accent kind, daytime. */
  day: Partial<Record<WorldAccentKind, number>>;
  /** Mean events per minute by accent kind, night. Falls back to `day` when absent. */
  night?: Partial<Record<WorldAccentKind, number>>;
  footstep: FootstepSurface;
}

export type FootstepSurface = 'concrete' | 'grass' | 'wet' | 'metal' | 'stone' | 'wood' | 'digital';

const BED_OFF: WorldBedLayers = { wind: 0, rain: 0, water: 0, hum: 0, buzz: 0, room: 0 };

/** Base soundscapes. Area keywords, sky and landmark layer on top of these. */
export const SOUNDSCAPES = {
  streets: {
    id: 'streets',
    bed: { ...BED_OFF, wind: 0.45, hum: 0.35 },
    day: { bird: 2.2, birdFlyby: 0.8, car: 1.4, gust: 0.8, siren: 0.15, murmur: 0.3 },
    night: { cricket: 3, owl: 0.3, car: 0.8, gust: 0.8, siren: 0.25 },
    footstep: 'concrete',
  },
  rooftops: {
    id: 'rooftops',
    bed: { ...BED_OFF, wind: 0.85, hum: 0.2 },
    day: { bird: 1.6, birdFlyby: 1.4, crow: 0.6, gust: 2, creak: 0.6 },
    night: { owl: 0.4, gust: 2.4, creak: 0.8, cricket: 1 },
    footstep: 'concrete',
  },
  alleys: {
    id: 'alleys',
    bed: { ...BED_OFF, wind: 0.35, hum: 0.4 },
    day: { drip: 3, rat: 0.8, creak: 0.6, car: 0.5, bird: 0.8 },
    night: { drip: 3, rat: 1.4, creak: 0.8, cricket: 1.5, siren: 0.2 },
    footstep: 'concrete',
  },
  catacombs: {
    id: 'catacombs',
    bed: { ...BED_OFF, room: 0.8, wind: 0.15 },
    day: { drip: 5, creak: 0.8, rat: 0.5 },
    footstep: 'stone',
  },
  'null-sector': {
    id: 'null-sector',
    bed: { ...BED_OFF, buzz: 0.6, hum: 0.5, wind: 0.2 },
    day: { glitch: 3, spark: 1.2, clank: 0.3 },
    footstep: 'digital',
  },
  docks: {
    id: 'docks',
    bed: { ...BED_OFF, wind: 0.55, water: 0.75 },
    day: { gull: 2.4, creak: 1.4, clank: 0.6, birdFlyby: 0.6 },
    night: { creak: 1.6, clank: 0.5, owl: 0.2, cricket: 0.8 },
    footstep: 'wood',
  },
  wasteland: {
    id: 'wasteland',
    bed: { ...BED_OFF, wind: 0.9 },
    day: { crow: 1.4, gust: 2.4, leaves: 0.8, birdFlyby: 0.4 },
    night: { cricket: 4, owl: 0.4, gust: 2 },
    footstep: 'grass',
  },
  park: {
    id: 'park',
    bed: { ...BED_OFF, wind: 0.5 },
    day: { bird: 4, birdFlyby: 1.6, leaves: 2.4, gust: 0.8, crow: 0.3 },
    night: { cricket: 5, owl: 0.6, leaves: 1.6 },
    footstep: 'grass',
  },
  indoor: {
    id: 'indoor',
    bed: { ...BED_OFF, room: 0.7, hum: 0.35 },
    day: { creak: 1, drip: 1.2, clank: 0.3 },
    footstep: 'stone',
  },
} satisfies Record<string, WorldSoundscape>;

export type SoundscapeId = keyof typeof SOUNDSCAPES;

const KEYWORDS: Array<{ re: RegExp; scape: SoundscapeId }> = [
  { re: /\b(dock|harbor|harbour|pier|wharf|port|marina)s?\b/i, scape: 'docks' },
  { re: /\b(catacomb|crypt|tomb|sewer|tunnel|subway|cellar|cave|cavern|vault|underground|mine|quarry|hollow|chasm|deep)s?\b/i, scape: 'catacombs' },
  { re: /\b(null|glitch|server|data|digital|grid|breach|arcade|disco)\b/i, scape: 'null-sector' },
  { re: /\b(park|garden|grove|forest|wood|woods|arbor|root|meadow|orchard|field|tree|haven)s?\b/i, scape: 'park' },
  { re: /\b(roof|rooftop|tower|spire|skyline|heights)\b/i, scape: 'rooftops' },
  { re: /\b(alley|backstreet|back-alley|lane)\b/i, scape: 'alleys' },
  { re: /\b(waste|wasteland|scrap|junk|dust|lot|yard)\b/i, scape: 'wasteland' },
  { re: /\b(mall|studio|club|warehouse|factory|lab|interior|room|hall|station)\b/i, scape: 'indoor' },
];

const WATER_RE = /\b(river|water|flood|floodgate|canal|lake|creek|stream|rapids|fountain|dam|tidal|tide|bay)\b/i;

/** Clamp 0..1. */
const c01 = (v: number) => Math.max(0, Math.min(1, v));

/** Adds `extra` events-per-minute on top of a rate table. Pure. */
function addRates(
  base: Partial<Record<WorldAccentKind, number>>,
  extra: Partial<Record<WorldAccentKind, number>>,
): Partial<Record<WorldAccentKind, number>> {
  const out = { ...base };
  for (const [k, v] of Object.entries(extra) as Array<[WorldAccentKind, number]>) out[k] = (out[k] ?? 0) + v;
  return out;
}

/**
 * What an area sounds like. Pure: derived from fields every `AreaDef` already
 * has (endless theme, sky, landmark, words in its id/name/district/
 * description), so a new area gets a fitting soundscape without authoring one.
 */
export function soundscapeForArea(
  area: Pick<AreaDef, 'id' | 'name' | 'district' | 'description' | 'sky' | 'endlessTheme' | 'landmark'>,
): WorldSoundscape {
  // The base is picked from the area's own names only: descriptions talk about
  // data and glitches everywhere in 616, which would pull every map digital.
  const names = `${area.id} ${area.name} ${area.district}`;
  const text = `${names} ${area.description}`;
  let baseId: SoundscapeId = 'streets';
  if (area.endlessTheme && area.endlessTheme in SOUNDSCAPES) baseId = area.endlessTheme as SoundscapeId;
  else {
    const hit = KEYWORDS.find((k) => k.re.test(names));
    if (hit) baseId = hit.scape;
  }
  if (area.sky === 'roofed' && baseId !== 'catacombs' && baseId !== 'null-sector') baseId = 'indoor';

  const base: WorldSoundscape = SOUNDSCAPES[baseId];
  const bed: WorldBedLayers = { ...base.bed };
  type Rates = Partial<Record<WorldAccentKind, number>>;
  let day: Rates = { ...base.day };
  let night: Rates | undefined = base.night ? { ...base.night } : undefined;
  let footstep: FootstepSurface = base.footstep;

  // Water: a river or floodgate nearby adds the lapping layer and drips.
  if (WATER_RE.test(text) || area.landmark?.kind === 'floodgate') {
    bed.water = Math.max(bed.water, 0.55);
    day = addRates(day, { drip: 1, birdFlyby: 0.4 });
    if (night) night = addRates(night, { drip: 1 });
  }
  if (area.landmark?.kind === 'rail-yard') {
    day = addRates(day, { clank: 1.2, creak: 0.4 });
    if (night) night = addRates(night, { clank: 1 });
  }
  if (area.landmark?.kind === 'market' || area.landmark?.kind === 'plaza') {
    day = addRates(day, { murmur: 0.8, bird: 0.8 });
  }

  switch (area.sky) {
    case 'rain':
      bed.rain = 0.8;
      bed.wind = Math.max(bed.wind, 0.5);
      day = addRates(day, { drip: 3, thunder: 0.25 });
      // Birds shelter in the rain.
      delete day.bird;
      night = addRates(night ?? {}, { drip: 3, thunder: 0.3 });
      delete night.cricket;
      footstep = footstep === 'grass' || footstep === 'concrete' ? 'wet' : footstep;
      break;
    case 'overcast':
      bed.wind = c01(bed.wind + 0.15);
      day = addRates(day, { crow: 0.4, gust: 0.6 });
      break;
    case 'fog':
      bed.wind = c01(bed.wind * 0.6 + 0.1);
      bed.water = Math.max(bed.water, 0.2);
      day = addRates(day, { drip: 1.5, crow: 0.4, creak: 0.4 });
      if (day.bird) day.bird *= 0.4;
      break;
    case 'roofed':
      bed.wind = Math.min(bed.wind, 0.15);
      bed.room = Math.max(bed.room, 0.6);
      delete day.bird;
      delete day.birdFlyby;
      delete day.crow;
      delete day.gull;
      night = undefined;
      break;
    case 'cyber-storm':
      bed.buzz = Math.max(bed.buzz, 0.5);
      bed.wind = Math.max(bed.wind, 0.6);
      day = addRates(day, { spark: 2.4, thunder: 0.8 });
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
      day = addRates(day, { spark: 0.8, crow: 0.4 });
      break;
    default:
      break;
  }

  return { id: base.id, bed, day, night, footstep };
}

/* ------------------------------------------------------------------ */
/* Accent scheduling                                                   */
/* ------------------------------------------------------------------ */

export interface PlannedAccent {
  /** Seconds after the window start. */
  at: number;
  kind: WorldAccentKind;
  /** 0..1 loudness pick. */
  vel: number;
  /** 0..1 pitch / variation pick. */
  pitch: number;
  /** -1..1 stereo position. */
  pan: number;
}

/** Small seeded PRNG (mulberry32) so plans are reproducible in tests. */
export function seededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Night is the dark quarter on each side of midnight on `World.cycle.phase` (0/1 = midnight). */
export function isNightPhase(phase: number): boolean {
  const p = ((phase % 1) + 1) % 1;
  return p < 0.22 || p > 0.78;
}

/** Hard cap so a busy soundscape can never stack accents on top of combat. */
export const MAX_ACCENTS_PER_WINDOW = 10;

/**
 * Accents for a window of `durSec` seconds. Pure: same seed and window in,
 * same accents out. `combat` (0..1, how crowded the screen is) thins the
 * quiet nature sounds so they never compete with a fight.
 */
export function planAccents(
  scape: WorldSoundscape,
  seed: number,
  windowIndex: number,
  durSec: number,
  night: boolean,
  combat = 0,
): PlannedAccent[] {
  const rng = seededRng(seed * 7919 + windowIndex * 104729);
  const rates = night && scape.night ? scape.night : scape.day;
  const thin = 1 - c01(combat) * 0.6;
  const out: PlannedAccent[] = [];
  for (const [kind, perMin] of Object.entries(rates) as Array<[WorldAccentKind, number]>) {
    if (!perMin || perMin <= 0) continue;
    const perSec = (perMin / 60) * thin;
    let t = rng() / perSec;
    while (t < durSec) {
      out.push({ at: t, kind, vel: 0.45 + rng() * 0.55, pitch: rng(), pan: rng() * 2 - 1 });
      t += (0.5 + rng()) / perSec;
    }
  }
  out.sort((a, b) => a.at - b.at);
  return out.slice(0, MAX_ACCENTS_PER_WINDOW);
}

/* ------------------------------------------------------------------ */
/* Footsteps                                                           */
/* ------------------------------------------------------------------ */

/** World units travelled between two footfalls at walking pace. */
export const STRIDE_UNITS = 26;

/**
 * Tracks distance walked and reports when a foot lands. Pure state machine:
 * feed it the player's movement each frame and it says whether to play a step.
 */
export interface StrideState {
  travelled: number;
  foot: 0 | 1;
}

export function advanceStride(state: StrideState, dist: number, stride = STRIDE_UNITS): boolean {
  if (!(dist > 0) || dist > stride * 4) {
    // Standing still or teleporting (dash, room transition) -- no step.
    if (!(dist > 0)) state.travelled = Math.min(state.travelled, stride * 0.6);
    return false;
  }
  state.travelled += dist;
  if (state.travelled < stride) return false;
  state.travelled -= stride;
  state.foot = state.foot === 0 ? 1 : 0;
  return true;
}

/* ------------------------------------------------------------------ */
/* Enemy voices                                                        */
/* ------------------------------------------------------------------ */

export type EnemyVoice =
  | 'growl' // animals, beasts
  | 'screech' // bats, fliers
  | 'servo' // machines, drones, relays
  | 'gurgle' // blobs, slimes, bubbles
  | 'glitch' // digital, null, breach
  | 'moan' // ghouls, the damned, shadows
  | 'buzz' // motes, insects, swarms
  | 'grunt' // street humans, crews
  | 'roar'; // bosses

const VOICE_RULES: Array<{ re: RegExp; voice: EnemyVoice }> = [
  { re: /\bboss\b/i, voice: 'roar' },
  { re: /\b(bat|moth|bird|crow|wing|flier|flyer)\b/i, voice: 'screech' },
  { re: /\b(blob|slime|bubble|bubbleteer|bubblenaught|ooze|sludge|river)\b/i, voice: 'gurgle' },
  { re: /\b(mote|bee|buzz|fly|swarm|gnat|firefly|insect)\b/i, voice: 'buzz' },
  { re: /\b(ghoul|damned|shadow|wraith|ghost|coven|zombie|afterimage)\b/i, voice: 'moan' },
  { re: /\b(null|glitch|breach|data|goblin|digit|pixel|arcade|disco|reel|cutting)\b/i, voice: 'glitch' },
  { re: /\b(mechanical|relay|drone|bot|robot|mech|turret|servo|builda|lev|syndicate|gen fitters)\b/i, voice: 'servo' },
  { re: /\b(animal|dog|hound|rat|wolf|cat|beast|boar|arbor)\b/i, voice: 'growl' },
];

/** Which voice an enemy speaks with. Pure: family first, then name, else a street grunt. */
export function voiceForEnemy(def: Pick<EnemyDef, 'family' | 'name' | 'role' | 'sizeClass'>): EnemyVoice {
  if (def.family === 'Boss' || def.role === 'boss' || def.sizeClass === 'boss') return 'roar';
  for (const rule of VOICE_RULES) if (rule.re.test(def.family)) return rule.voice;
  for (const rule of VOICE_RULES) if (rule.re.test(def.name)) return rule.voice;
  return 'grunt';
}

/** Enemies further than this from the player never chatter. */
export const CHATTER_RADIUS = 460;

/**
 * Seconds until the next idle enemy sound. Busier screens chatter more, but
 * the gap never drops below ~0.7 s, so a 1000-enemy swarm stays a texture,
 * not a wall of noise.
 */
export function nextChatterDelaySec(nearbyCount: number, rand: number): number {
  if (nearbyCount <= 0) return 2.5 + rand * 2;
  const busy = Math.min(1, nearbyCount / 30);
  return 0.7 + (1 - busy) * 2.2 + rand * 1.2;
}

/** How loud and where a sound at (dx, dy) from the player sits. Pure. */
export function spatialize(dx: number, dy: number, radius = CHATTER_RADIUS): { gain: number; pan: number } {
  const d = Math.hypot(dx, dy);
  const gain = c01(1 - d / radius) ** 1.4;
  const pan = Math.max(-0.9, Math.min(0.9, dx / (radius * 0.6)));
  return { gain, pan };
}
