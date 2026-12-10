/** Reviewed offline ecosystem catalog. Entries describe established product concepts, not live availability. */
import type { KnowledgeCatalogEntry, KnowledgeCard } from '@lok/chat';
import { SURVIVOR_DIRECTORY_ROWS } from '@/lib/crewDirectory';
import { INVITE_GAMES } from '../../../../../lib/lok-universe/src/invite';

const review = '2026-12-09';
const owner = 'Eric project descriptions, 2026-12-09; live status not checked';
const sdk = 'docs/LOK_ECOSYSTEM.md and lib/lok-universe/src';
const entry = (id: string, name: string, aliases: string[], facts: KnowledgeCard['facts'], related: string[], source = owner): KnowledgeCatalogEntry => ({
  card: { id: `ecosystem:${id}`, kind: 'ecosystem', name, aliases, domains: ['general'], facts, related: related.map(x => `ecosystem:${x}`) },
  source, reviewedOn: review,
});
const partyRows = SURVIVOR_DIRECTORY_ROWS.filter(row => row.app === 'party');
const partyMin = Math.min(...partyRows.map(row => row.minPlayers));
const partyMax = Math.max(...partyRows.map(row => row.maxPlayers));

export const ECOSYSTEM_KNOWLEDGE: readonly KnowledgeCatalogEntry[] = [
  entry('gsix', 'GSix Arcade', ['gsix online', 'lok ecosystem', 'g6 online', 'other lok games', 'what games can i play', 'what games are there'], {
    what: 'GSix Arcade is the hub for discovering connected Lok games, experiences and services.',
    where: 'Visit gsix.online to explore the arcade and its game pages.',
    how: 'Choose a game from the arcade; each title has its own rules and available features.',
    stats: 'Explore Survivor 616, Queens N Kings, Lok Mech Arena, Lok Party and other connected projects.',
  }, ['queens', 'mech', 'party', 'shoes', 'wavy', 'intrusive', 'theft'], sdk),
  entry('queens', 'Loks Queens N Kings', ['queens and kings', 'queens n kings', 'qnk', 'lok queens kings'], {
    what: 'Queens N Kings is a strategy game centered on royal armies and tactical decisions.',
    where: `Look for Queens N Kings at ${new URL(INVITE_GAMES.qnk.host).hostname}.`,
    how: 'Consider positioning, threats and the choices available in the current match.',
  }, ['crew', 'gsix', 'mech'], 'lib/lok-universe/src/invite.ts; owner game description'),
  entry('mech', 'Lok Mech Arena', ['robo mech arena', 'robo arena', 'mecha arena', 'lock mech arena'], {
    what: 'Lok Mech Arena is an arena combat game about customizable mechs, weapon choices and movement.',
    how: 'Experiment with different weapons and learn their ranges before committing to a fight.',
    where: 'Look for Lok Mech Arena in GSix Arcade.',
  }, ['gsix', 'queens', 'looks']),
  entry('party', 'Lok Party', ['lock party', 'lok party board'], {
    what: 'Lok Party is a board and minigame experience with shared and couch play modes.',
    stats: `The local game directory lists ${partyMin} to ${partyMax} players for its party board modes.`,
    how: 'Open the Crew Games directory and choose the party board or couch play.',
  }, ['crew', 'gsix'], 'artifacts/survivor-616/src/lib/crewDirectory.ts'),
  entry('shoes', "Shoei's Arcade", ['shoei arcade', 'shoey arcade', 'poster run', 'pixel run'], {
    what: 'Shoei’s Arcade is a character-driven arcade project with running and expressive movement.',
    how: 'Look for the current runner controls and obstacle prompts when you enter a run.',
  }, ['wavy', 'gsix', 'looks']),
  entry('wavy', "Sadie's Wavy", ['sadie is wavy', 'sadies wavy'], {
    what: 'Sadie’s Wavy is a playful character and customization experience within the ecosystem.',
    how: 'Explore its available character creation choices and interactions.',
  }, ['shoes', 'looks', 'gsix']),
  entry('intrusive', 'Intrusive Hands', ['all my intrusive hands', 'intrusive hand'], {
    what: 'Intrusive Hands is a playful interaction experience built around touching and manipulating objects.',
    how: 'Explore the interactive objects and see how each responds.',
  }, ['wavy', 'gsix']),
  entry('theft', 'Lok Theft Auto Map', ['lock theft auto', 'lok theft auto', 'lta map'], {
    what: 'Lok Theft Auto is an unofficial map companion for exploring locations and tracking discoveries.',
    how: 'Use the available map filters and discovery progress tools to organize exploration.',
  }, ['gsix']),
  entry('pets', 'LokPet', ['lok pets', 'lock pet', 'lokpet companions'], {
    what: 'LokPets are collectible companions with their own appearances and uses in supported experiences.',
    how: 'In Survivor 616, visit your companion collection to see the pets you have and select companions.',
  }, ['dex', 'looks', 'gsix'], 'docs/LOK_ECOSYSTEM.md; Survivor companion systems'),
  entry('dex', 'LokDex', ['lok dex', 'lock dex'], {
    what: 'LokDex is part of the shared collection ecosystem for supported collectible experiences.',
    how: 'Check the collection interface for the items and records available to your account.',
  }, ['pets', 'wallet', 'gsix'], sdk),
  entry('wallet', 'LokTokens', ['lok token', 'lok tokens', 'lok wallet', 'lock tokens'], {
    what: 'LokTokens are the shared ecosystem token currency used by supported stores.',
    how: 'Check the wallet and the listed price before confirming a purchase.',
    why: 'Supported apps share wallet and store contracts rather than inventing a separate account for each purchase.',
  }, ['dex', 'account', 'gsix'], sdk),
  entry('account', 'Lok Account', ['lok account', 'gsix account', 'shared account'], {
    what: 'Compatible Lok apps use shared account services for features such as sign-in and collections.',
    how: 'Use the account controls in the app; availability depends on the title and your account.',
  }, ['wallet', 'crew', 'playtime'], sdk),
  entry('crew', 'Crew Link', ['lok crew', 'crew hub', 'crew games', 'lok invites'], {
    what: 'Crew Link brings supported shared games and invitations together.',
    how: 'Choose a supported game in Crew Games or use a valid invitation from someone you know.',
  }, ['party', 'queens', 'account'], 'lib/lok-universe/src/gameDirectory.ts and invite.ts'),
  entry('playtime', 'Lok Playtime', ['global playtime', 'playtime tracking', 'lok activity'], {
    what: 'Lok Playtime is a shared tracking contract for time spent in participating games.',
    how: 'Check the activity view for recorded time; not every title necessarily reports the same metrics.',
  }, ['account', 'gsix'], sdk),
  entry('music', 'Lok Music Universal', ['lok music', 'lock music', 'universal mp3'], {
    what: 'The shared music catalog connects supported music players to tracks from across the ecosystem.',
    how: 'Use the available music controls to choose tracks and adjust playback.',
    where: 'Survivor 616 has a music player and Sound Booth.',
  }, ['gsix', 'shoes'], 'artifacts/survivor-616/src/lib/lok-music/catalog.ts; owner project description'),
  entry('looks', 'Lok Forge', ['lock forge', 'pixel library', 'lok character creator'], {
    what: 'Lok Forge is the ecosystem asset and character creation project, including reusable pixel art and customization.',
    how: 'Use the available creator tools to explore compatible assets, layers and character looks.',
  }, ['shoes', 'wavy', 'pets']),
];
