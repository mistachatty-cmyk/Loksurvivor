/**
 * Knowledge for LOK Chat: facts about the app's world (enemies, weapons, places, crew, lore) as flat cards, found by
 * name or by search, and phrased in each person's voice. Closed world: a character only ever says what a card (or a
 * live fact) says, never anything generated, and never anything the player typed. Switched by the `knowledge` feature.
 */
import type { Tone } from '../template';

export type KnowledgeAspect = 'what' | 'how' | 'where' | 'why' | 'stats' | 'secret';
export const ASPECT_ORDER: readonly KnowledgeAspect[] = ['what', 'how', 'where', 'why', 'stats', 'secret'];

export interface KnowledgeCard {
  /** Stable id, e.g. `enemy:cabinet-rot`. */
  id: string;
  /** Free-form kind (`enemy`, `weapon`, `area`, `faction`, `crew`, `lore`...), used to break ties between cards that share a name. */
  kind: string;
  /** The canonical display name; the only way a card is ever named in a reply. */
  name: string;
  /** Other names players type (nicknames, short forms). The name itself is always matched. */
  aliases: string[];
  /** Subjects the card belongs to, matched against a person's `KnowledgeProfile`. */
  domains: string[];
  /** Plain clauses, kid-safe, one sentence each, at most ~180 characters. `what` is required. */
  facts: Partial<Record<KnowledgeAspect, string>> & { what: string };
  /** Cards worth offering next. */
  related?: string[];
  /** Extra search words (they are searched, never shown). */
  terms?: string[];
}

export interface KnowledgePack { cards: KnowledgeCard[] }

/** What a person knows. Everyone is also familiar with `general` and `basics`. */
export interface KnowledgeProfile {
  /** Full access: what, how, where, why, and the secret for friends. */
  expert: readonly string[];
  /** Basic access: what and where; deeper questions are referred to an expert. */
  familiar?: readonly string[];
}

/** Frames around a fact, per tone. Slots: `<entity>`, `<fact>`, `<expert>`, `<entityB>`, `<factB>`. Keep facts out of the frames. */
export interface KnowledgeVoice {
  leadOwn: Record<Tone, readonly string[]>;
  leadGeneral: Record<Tone, readonly string[]>;
  leadRumor: Record<Tone, readonly string[]>;
  refer: Record<Tone, readonly string[]>;
  /** Familiar but not expert, and an expert exists: "I know what it is, but <expert> knows how to deal with it." */
  referDeeper: Record<Tone, readonly string[]>;
  compare: Record<Tone, readonly string[]>;
  closer: Record<Tone, readonly string[]>;
}

export interface KnowledgeConfig {
  /** The cards, or a function building them on first use (so an app pays nothing until someone asks a question). */
  pack: KnowledgePack | (() => KnowledgePack);
  /** Who knows what, by person id. Missing people are generalists. */
  profiles?: Record<string, KnowledgeProfile>;
  voice?: KnowledgeVoice;
  /** Minimum search score for a match without a name in the question. Default 3.2. */
  searchThreshold?: number;
}

export type QuestionType = 'compare' | 'how_beat' | 'how_use' | 'where' | 'why' | 'who' | 'what' | 'stats';
