import type { KnowledgeCard, KnowledgePack } from './types';

const norm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9\s'-]/g, ' ').replace(/['-]/g, '').replace(/\s+/g, ' ').trim();

export interface EntityIndex {
  byId: Map<string, KnowledgeCard>;
  /** Normalised name or alias -> the cards that go by it (more than one means the name is shared). */
  phrases: Map<string, KnowledgeCard[]>;
  maxWords: number;
  /** Single words (4+ letters) of every name, so typo repair can reach game nouns ("cabnet" -> "cabinet"). */
  vocabulary: Set<string>;
}

export function buildEntityIndex(pack: KnowledgePack): EntityIndex {
  const byId = new Map<string, KnowledgeCard>();
  const phrases = new Map<string, KnowledgeCard[]>();
  const vocabulary = new Set<string>();
  let maxWords = 1;
  const add = (phrase: string, card: KnowledgeCard): void => {
    // A leading "the" is not part of a name: "the digifrog lance" and "digifrog lance" are one phrase.
    const key = norm(phrase).replace(/^(the|a|an) /, '');
    if (key.length < 3) return;
    const list = phrases.get(key) ?? [];
    if (!list.includes(card)) list.push(card);
    phrases.set(key, list);
    maxWords = Math.max(maxWords, key.split(' ').length);
  };
  for (const card of pack.cards) {
    byId.set(card.id, card);
    add(card.name, card);
    for (const alias of card.aliases) add(alias, card);
    for (const word of norm(card.name).split(' ')) if (word.length >= 4) vocabulary.add(word);
    for (const alias of card.aliases) for (const word of norm(alias).split(' ')) if (word.length >= 4) vocabulary.add(word);
  }
  return { byId, phrases, maxWords: Math.min(maxWords, 5), vocabulary };
}

export interface EntityMatch { phrase: string; cards: KnowledgeCard[] }

/** Longest name first, left to right, no overlaps: "monroe strip" before "monroe". */
export function findEntities(index: EntityIndex, flat: string): EntityMatch[] {
  const words = norm(flat).split(' ').filter(Boolean);
  const found: EntityMatch[] = [];
  let i = 0;
  while (i < words.length) {
    let hit: EntityMatch | undefined;
    for (let n = Math.min(index.maxWords, words.length - i); n >= 1; n -= 1) {
      const phrase = words.slice(i, i + n).join(' ');
      const cards = index.phrases.get(phrase);
      // Explicit, unambiguous three-letter aliases (e.g. an app acronym) are valid; shorter words are never indexed.
      if (cards && (n > 1 || phrase.length >= 4 || (phrase.length === 3 && cards.length === 1))) { hit = { phrase, cards }; i += n; break; }
    }
    if (hit) found.push(hit); else i += 1;
  }
  return found;
}

/** Aliases that point at more than one card, for the build-time check. */
export function ambiguousPhrases(index: EntityIndex): Array<{ phrase: string; ids: string[] }> {
  const out: Array<{ phrase: string; ids: string[] }> = [];
  for (const [phrase, cards] of index.phrases) if (cards.length > 1) out.push({ phrase, ids: cards.map((c) => c.id) });
  return out;
}
