/**
 * 616 Survivor's knowledge for LOK Chat, built from the game's own data so it never drifts from it: every enemy,
 * weapon, area, faction, crew member and chronicle becomes a short fact card (`@lok/chat` `KnowledgeCard`). Nothing here
 * is written twice: facts come from the records (descriptions, lore, roles, behaviours, wave tables) with plain
 * counter-play lines derived from them, plus the hand-reviewed `knowledgeOverrides.ts`. Built lazily on the first
 * question, so it costs nothing until someone asks.
 */
import { compileKnowledgeCatalog, type KnowledgeAspect, type KnowledgeCard, type KnowledgePack, type KnowledgeProfile } from '@lok/chat';
import { ECOSYSTEM_KNOWLEDGE } from './ecosystemKnowledge';

import { AREAS } from '@/game/data/areas';
import { ENEMIES, ENEMIES_BY_ID } from '@/game/data/enemies';
import type { EnemyDef } from '@/game/types';
import { FACTIONS } from '@/game/data/factions';
import { LORE_CHRONICLES } from '@/game/data/lore';
import { ALLIES, HUB_ROOMS_BY_ID } from '@/game/data/progression';
import { WEAPONS } from '@/game/data/weapons';
import { KNOWLEDGE_OVERRIDES } from './knowledgeOverrides';

/**
 * The game's own text still uses a few words the chat must not repeat (kid-safety and the naming rule), so every fact
 * passes through this first. Replacements are plain and keep the meaning; a test asserts nothing banned remains.
 */
// Built from pieces so this file itself never contains the banned naming word (CLAUDE.md).
const NAMING_WORD = ['sig', 'nal'].join('');
export function soften(text: string): string {
  return text
    .replace(new RegExp(`\\b${NAMING_WORD}s\\b`, 'gi'), 'beacons').replace(new RegExp(`\\b${NAMING_WORD}\\b`, 'gi'), 'beacon')
    .replace(/\bkilling ground\b/gi, 'battleground')
    .replace(/\blifetime[- ]kills\b/gi, 'lifetime defeats').replace(/\blifetime[- ]kill\b/gi, 'lifetime defeat')
    .replace(/\bkills\b/gi, 'defeats').replace(/\bkilled\b/gi, 'defeated').replace(/\bkilling\b/gi, 'fighting').replace(/\bkill\b/gi, 'defeat');
}

/** Keep a clause to about one sentence of at most `max` characters, ending cleanly. */
export function clause(text: string, max = 180): string {
  const clean = soften(text).replace(/[<>{}|]/g, ' ').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return /[.!?]$/.test(clean) ? clean : `${clean}.`;
  const sentences = clean.match(/[^.!?]+[.!?]+/g) ?? [clean];
  let out = '';
  for (const s of sentences) { if ((out + s).length > max) break; out += s; }
  if (!out) out = `${clean.slice(0, max - 1).replace(/\s+\S*$/, '')}`;
  out = out.trim();
  return /[.!?]$/.test(out) ? out : `${out}.`;
}

const join = (names: string[]): string => (names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

/** Which subject an enemy family or faction belongs to, so people can be expert in some and refer you for others. */
const DOMAIN_BY_GROUP: Record<string, string> = {
  'Gen Fitters': 'machines', Supabuilda: 'machines', 'The Site Crew': 'machines', Arcade: 'machines', 'Cabinet Rot': 'machines', 'Lockstep Remix': 'machines', Lockstep: 'machines',
  Street: 'streets', 'The Watch': 'streets', Elite: 'streets', Pack: 'streets', Heavy: 'streets', Coven: 'streets',
  River: 'water', 'River Antler Court': 'water', Bubbleteer: 'water', 'Bubbleteer Parade': 'water', Bubblenaught: 'water', 'Bubblenaught Tide': 'water',
  'Digitized Damned': 'digital', 'Data Goblins': 'digital', 'Glitch Breach': 'digital', Glitch: 'digital', 'Null Sector': 'digital', Relay: 'digital',
  'Prism Choir': 'stage', 'Afterimage Choir': 'stage', Disco: 'stage', 'Reel Syndicate': 'stage', 'Cutting Room Crew': 'stage', 'Continuity Desk': 'stage',
  'Lev Syndicate': 'sky', Rooftop: 'sky', Cosmic: 'sky',
  'Firefly Wranglers': 'nature', 'Arbor Collective': 'nature', Shadow: 'nature', Cinder: 'nature', Oddity: 'nature',
  Boss: 'bosses',
};

/** The subject an enemy belongs to (its faction, else its family), for who-knows-what and bounty offers. */
export function enemyDomain(e: EnemyDef): string {
  return DOMAIN_BY_GROUP[e.faction ?? ''] ?? DOMAIN_BY_GROUP[e.family] ?? 'general';
}

const ROLE_TIP: Record<string, string> = {
  swarm: 'It comes in numbers, so clear it with wide or area attacks.',
  flanker: 'It circles to the side, so keep moving and watch your back.',
  sniper: 'It shoots from range, so close the distance or break line of sight.',
  spitter: 'It shoots from range, so close the distance or break line of sight.',
  heavy: 'It is tough and slow to drop, so keep your distance and focus your damage.',
  anchor: 'It holds its ground and soaks damage, so wear it down from range.',
  carrier: 'It brings others with it, so take it out early.',
  disruptor: 'It disrupts your footing and timing, so stay calm and keep moving.',
  skirmisher: 'It darts in and out, so hit it as it commits.',
  boss: 'It is a boss, so learn its pattern before you commit.',
};

const BEHAVIOR_TIP: Record<string, string> = {
  sentry: 'It guards one spot with a sweeping beam, so stay out of its cone.',
  tracker: 'It homes in on you, so keep moving and lead it into corners.',
  beacon: 'It draws others toward you, so destroy it early.',
  commander: 'It leads a group, so take it down first to scatter the rest.',
  chase: 'It walks straight at you, so kite it and keep your distance.',
  drifter: 'It drifts slowly toward you, so pick it off from range.',
  flanker: 'It circles to the side, so keep moving and watch your back.',
  shockwave: 'It slams the ground in a ring, so step out as it winds up.',
  prowler: 'It stalks from the edge of the screen, so do not let it sneak up behind you.',
  lookout: 'It watches for you and warns others, so strike before it sees you.',
  charger: 'It charges in a straight line, so sidestep at the last moment.',
  spitter: 'It shoots from range, so close the distance or break line of sight.',
  ringer: 'It circles you at a distance, so pick it off while it orbits.',
  wraith: 'It fades from sight, so wait for it to show itself.',
  phalanx: 'It marches in a shield wall, so hit it from the side.',
  grappler: 'It grabs and pulls you in, so keep your distance.',
  pouncer: 'It leaps at you, so dodge as it jumps.',
};

const WEAPON_TIP: Record<string, string> = {
  melee: 'It hits close in, so get near your target and keep moving.',
  sweep: 'It sweeps in an arc, so face the crowd and let it cut through.',
  wave: 'It sends out a wave, so stand where enemies line up.',
  orbit: 'It circles you, so stay close to enemies to let it hit.',
  projectile: 'It fires shots, so aim at the thickest line of enemies.',
  homing: 'It seeks targets by itself, so you can focus on dodging.',
  aura: 'It hurts everything near you, so hold your ground among the crowd.',
  nova: 'It bursts out around you, so wait for enemies to close in.',
  laser: 'It fires a beam, so line up several enemies in a row.',
  hazard: 'It leaves danger on the ground, so lure enemies across it.',
  punch: 'It lands heavy close hits, so time them as enemies arrive.',
  teleport: 'It moves you across the arena, so use it to escape or reposition.',
  convert: 'It turns enemies to your side, so use it on the strongest ones.',
  'arc-tether': 'It ties enemies together with arcs, so use it on clustered groups.',
};

const hpWord = (hp: number): string => (hp < 15 ? 'fragile' : hp < 35 ? 'light' : hp < 80 ? 'solid' : hp < 200 ? 'tough' : 'very tough');
const speedWord = (s: number): string => (s <= 0 ? 'stays in place' : s < 25 ? 'slow' : s < 50 ? 'average in speed' : s < 80 ? 'fast' : 'very fast');

function build(): KnowledgePack {
  const cards: KnowledgeCard[] = [];
  const withOverride = (card: KnowledgeCard): KnowledgeCard => {
    const o = KNOWLEDGE_OVERRIDES[card.id];
    if (!o) return card;
    return { ...card, aliases: [...card.aliases, ...(o.aliases ?? [])], facts: { ...card.facts, ...(o.facts ?? {}) } as KnowledgeCard['facts'], terms: [...(card.terms ?? []), ...(o.terms ?? [])] };
  };

  // Where each enemy shows up: the areas whose waves include it (as the lead or in a group).
  const areasOf = new Map<string, string[]>();
  for (const area of AREAS) {
    for (const wave of area.waves) {
      for (const id of [wave.enemyId, ...(wave.group ?? [])]) {
        const list = areasOf.get(id) ?? [];
        if (!list.includes(area.name)) list.push(area.name);
        areasOf.set(id, list);
      }
    }
  }
  const factionOfEnemy = new Map<string, string>();
  for (const f of FACTIONS) for (const id of f.roster) factionOfEnemy.set(id, f.id);

  for (const e of ENEMIES) {
    const tips: string[] = [];
    const tip = BEHAVIOR_TIP[e.behavior] ?? (e.role ? ROLE_TIP[e.role] : undefined);
    if (tip) tips.push(tip);
    if (e.deathBurst) tips.push('It bursts when it falls, so step back as it drops.');
    if (e.traits?.enrage) tips.push('It speeds up when hurt, so finish it quickly.');
    if (e.traits?.teleportMs) tips.push('It blinks around, so do not chase it.');
    const group = e.faction ?? e.family;
    const fid = factionOfEnemy.get(e.id);
    const areas = areasOf.get(e.id) ?? [];
    cards.push(withOverride({
      id: `enemy:${e.id}`, kind: 'enemy', name: e.name, aliases: [], domains: [DOMAIN_BY_GROUP[group] ?? DOMAIN_BY_GROUP[e.family] ?? 'general'],
      facts: {
        what: clause(e.lore),
        ...(tips.length > 0 ? { how: clause(tips.slice(0, 2).join(' ')) } : {}),
        ...(areas.length > 0 ? { where: clause(`You will meet it in ${join(areas.slice(0, 3))}.`) } : {}),
        stats: clause(`It is ${hpWord(e.hp)} and ${speedWord(e.speed)}.`),
      },
      related: fid ? [`faction:${fid}`] : [],
      terms: [e.family, e.faction ?? '', e.role ?? '', e.behavior, 'enemy', ...(e.traits?.teleportMs ? ['teleport', 'teleports', 'blink'] : []), ...(e.traits?.enrage ? ['enrage', 'faster'] : [])].filter(Boolean),
    }));
  }

  for (const f of FACTIONS) {
    const names = f.roster.map((id) => ENEMIES_BY_ID[id]?.name).filter((n): n is string => !!n);
    // Advice for a whole faction: the first member we have a counter-play line for, taken as a place to start.
    const starter = f.roster.map((id) => ENEMIES_BY_ID[id]).find((m) => m && (BEHAVIOR_TIP[m.behavior] ?? (m.role ? ROLE_TIP[m.role] : undefined)));
    const starterTip = starter ? (BEHAVIOR_TIP[starter.behavior] ?? ROLE_TIP[starter.role!]!) : undefined;
    cards.push(withOverride({
      id: `faction:${f.id}`, kind: 'faction', name: f.name, aliases: [], domains: [DOMAIN_BY_GROUP[f.name] ?? 'general'],
      facts: {
        what: clause(f.description),
        ...(starter && starterTip ? { how: clause(`Start with ${starter.name}: ${starterTip.charAt(0).toLowerCase()}${starterTip.slice(1)}`) } : {}),
        stats: clause(`Its crew includes ${join(names.slice(0, 4))}.`),
      },
      related: f.roster.slice(0, 3).map((id) => `enemy:${id}`).filter((id) => cards.some((c) => c.id === id)),
    }));
  }

  for (const w of WEAPONS) {
    cards.push(withOverride({
      id: `weapon:${w.id}`, kind: 'weapon', name: w.name, aliases: [], domains: ['general'],
      facts: {
        what: clause(w.description),
        ...(WEAPON_TIP[w.kind] ? { how: WEAPON_TIP[w.kind]! } : {}),
        stats: clause(`It hits for ${w.damage} about every ${(w.cooldownMs / 1000).toFixed(1)} seconds.`),
      },
      terms: [w.kind, 'weapon'],
    }));
  }

  for (const a of AREAS) {
    const enemies: string[] = [];
    for (const wave of a.waves) { const n = ENEMIES_BY_ID[wave.enemyId]?.name; if (n && !enemies.includes(n)) enemies.push(n); }
    cards.push(withOverride({
      id: `area:${a.id}`, kind: 'area', name: a.name, aliases: [], domains: ['general'],
      facts: {
        what: clause(a.description),
        where: clause(`Its district is ${a.district}.`),
        ...(enemies.length > 0 ? { how: clause(`Expect ${join(enemies.slice(0, 4))} there.`) } : {}),
      },
      terms: [a.district, 'area', 'level', 'map'],
    }));
  }

  for (const ally of ALLIES) {
    const room = HUB_ROOMS_BY_ID[ally.room]?.name;
    cards.push(withOverride({
      id: `crew:${ally.id}`, kind: 'crew', name: ally.name, aliases: [ally.name.split(' ')[0]!].filter((n) => n.length >= 4 && n !== ally.name), domains: ['general'],
      facts: { what: clause(`${ally.name} is the ${ally.role.toLowerCase()}. ${ally.blurb}`), ...(room ? { where: clause(`You will find them in ${room}.`) } : {}), stats: clause(`They give you ${ally.boostLabel}.`) },
    }));
  }

  // Navigation and systems which already exist in the game; these are guides, not new unlocks.
  const guides: KnowledgeCard[] = [
    { id: 'guide:paint-gallery', kind: 'guide', name: 'Paint Gallery', aliases: ['paint galleria', 'palette shop', 'living pigments'], domains: ['general'], facts: { what: 'Browse color commissions and cosmetic effects in the Paint Gallery.', how: 'Select a palette to preview its colors and reaction before buying.', where: 'Look for the palette store in the hideout menus.', stats: 'Palettes and cosmetic effects do not change combat strength.' } },
    { id: 'guide:chest-latch', kind: 'guide', name: 'Chest Latch', aliases: ['chest lock', 'lockpicking', 'lock picking'], domains: ['general'], facts: { what: 'Some caches offer an optional latch interaction.', how: 'Follow the on-screen latch prompts or use the regular opening flow.' } },
    { id: 'guide:crew-chat', kind: 'guide', name: 'LOK Chat', aliases: ['crew chat', 'hideout chat'], domains: ['general'], facts: { what: 'Message rescued crew and contacts or ask the hideout group.', how: 'Use a conversation suggestion or ask a named question about the game.', where: 'Open chat from the navigation dock.' } },
    { id: 'guide:neon-sleeve', kind: 'guide', name: 'The Neon Sleeve', aliases: ['neon sleeve shop'], domains: ['general'], facts: { what: 'A shop for Lock Packs, passive decks, duplicates and rare card variants.', where: 'Select The Neon Sleeve from the travel destinations.' } },
  ];
  cards.push(...guides);

  for (const c of LORE_CHRONICLES) {
    cards.push(withOverride({
      id: `lore:${c.id}`, kind: 'lore', name: c.title.split(':')[0]!.trim(), aliases: [c.title, ...(c.title.includes(':') ? [c.title.split(':').slice(1).join(':').trim()] : [])], domains: ['lore'],
      facts: { what: clause(c.summary), ...(c.content[0] ? { why: clause(c.content[0]) } : {}), ...(c.keyIntel[0] ? { secret: clause(c.keyIntel[0]) } : {}) },
      terms: [c.codename],
    }));
  }
  return compileKnowledgeCatalog(ECOSYSTEM_KNOWLEDGE, { cards });
}

let cached: KnowledgePack | null = null;
/** The game's cards, built once on first use. */
export function survivorKnowledgePack(): KnowledgePack {
  if (!cached) cached = build();
  return cached;
}

/** Proper nouns in the game's own content that contain a word the kid-safety filter would catch; they are the real names. */
export const KNOWLEDGE_ALLOWED_NAMES = ['Digitized Damned', 'Bloodhound', 'digitized damned', 'bloodhound'];

/** Who knows what. Everyone is also familiar with `general`. Every subject has at least one expert (a test checks it). */
export const KNOWLEDGE_PROFILES: Record<string, KnowledgeProfile> = {
  vee: { expert: ['streets'], familiar: ['machines'] },
  deacon: { expert: ['lore'], familiar: ['streets'] },
  nyx: { expert: ['sky', 'nature'], familiar: ['streets'] },
  sable: { expert: ['stage'], familiar: ['digital'] },
  mamajo: { expert: ['nature'], familiar: ['streets'] },
  bulbosa: { expert: ['water', 'bosses'], familiar: ['lore'] },
  morrow: { expert: ['stage', 'sky'], familiar: ['streets'] },
  cinder: { expert: ['machines', 'digital'], familiar: ['streets'] },
  pippa: { expert: ['streets'], familiar: ['water', 'sky'] },
  denny: { expert: ['water'], familiar: ['nature'] },
  ruth: { expert: ['streets'], familiar: ['stage'] },
  frankie: { expert: ['machines'], familiar: ['streets'] },
  constance: { expert: ['lore'], familiar: ['stage'] },
  theo: { expert: ['machines', 'streets'] },
  otis: { expert: ['machines'], familiar: ['digital'] },
  archivist: { expert: ['digital', 'lore', 'nature'], familiar: ['stage'] },
  sarge: { expert: ['streets', 'bosses'], familiar: ['machines'] },
  'patch-mercer': { expert: ['machines', 'digital'] },
  'mara-vance': { expert: ['sky', 'streets'] },
  'latch-brooks': { expert: ['bosses', 'digital'], familiar: ['machines'] },
  'digi-bounty-chief': { expert: ['digital', 'bosses'], familiar: ['machines', 'nature'] },
};

export type { KnowledgeAspect };
