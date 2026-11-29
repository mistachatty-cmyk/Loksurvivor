/**
 * The Digi Bounty Chief and the faction behind them: groundwork only. A new group from the digital world that hunts the
 * bad digitals and looks after the good ones and the creatures that live there. There are many chiefs across that world
 * (this is the first and a key one), and the villages and towns that follow them come later, designed with the V2 art.
 * Until then the Chief is a LOK Chat contact: they are not in `ALLIES` (no hideout room, rescue or stat boost), they use the
 * procedural rig with a placeholder palette, and `placeholderArt` marks them for the redesign. Lore stays here and in docs
 * until that design exists, so nothing about them is added to the player-facing lore yet.
 */
import type { AllyDef } from '@/game/types';

export const DIGI_BOUNTY_CHIEF_ID = 'digi-bounty-chief';

export interface DigiFactionDef {
  id: string;
  /** A working name until the faction is designed. */
  workingName: string;
  summary: string;
  /** Chiefs we know about; more will follow. The first is a contact in LOK Chat. */
  chiefs: string[];
  /** Art and lore are placeholders until the V2 designs. */
  placeholderArt: boolean;
}

export const DIGI_FACTION: DigiFactionDef = {
  id: 'digi-bounty-guild',
  workingName: 'Digi Bounty Guild',
  summary: 'Native to the digital world. They hunt the bad digitals, protect the good ones and the creatures that live among them, and answer to chiefs spread across that world.',
  chiefs: [DIGI_BOUNTY_CHIEF_ID],
  placeholderArt: true,
};

/** A chat contact: AllyDef-shaped so the chat window and portraits work, but never part of the crew or the hideout. */
export const DIGI_BOUNTY_CHIEF: AllyDef = {
  id: DIGI_BOUNTY_CHIEF_ID,
  name: 'Digi Bounty Chief',
  role: 'Bounty Chief',
  blurb: 'Leads a guild of digital natives who hunt the bad digitals and protect the good. Posts bounties for anyone with a grudge to settle.',
  room: 'contacts',
  boost: {},
  boostLabel: 'none',
  preferredActivityIds: [],
  palette: {
    ink: '#020617', body: '#0b1f3a', bodyDark: '#06142a', accent: '#22d3ee',
    accentBright: '#a5f3fc', skin: '#12304f', glow: '#e879f9',
  },
  rigHint: 'halo',
};

/** People you can message who are not rescued crew. */
export const CONTACTS: AllyDef[] = [DIGI_BOUNTY_CHIEF];
export const CONTACT_IDS: readonly string[] = CONTACTS.map((c) => c.id);

/** The Chief appears in chat once the player has finished a run. */
export const chiefAvailable = (totalRuns: number): boolean => totalRuns >= 1;
