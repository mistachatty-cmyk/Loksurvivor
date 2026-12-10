import type { KnowledgeCard, KnowledgePack } from './types';

/** Authoring record, not player data. Source references remain outside the conversational facts. */
export interface KnowledgeCatalogEntry {
  card: KnowledgeCard;
  source: string;
  reviewedOn: string;
}

/** Compile reviewed records; reject duplicate ids rather than silently overriding another pack. */
export function compileKnowledgeCatalog(entries: readonly KnowledgeCatalogEntry[], ...packs: KnowledgePack[]): KnowledgePack {
  const cards = packs.flatMap(pack => pack.cards);
  const ids = new Set(cards.map(card => card.id));
  if (ids.size !== cards.length) throw new Error('Duplicate knowledge card in input packs');
  for (const entry of entries) {
    if (!entry.source.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(entry.reviewedOn)) throw new Error(`Missing review metadata: ${entry.card.id}`);
    if (ids.has(entry.card.id)) throw new Error(`Duplicate knowledge card: ${entry.card.id}`);
    ids.add(entry.card.id);
    cards.push(entry.card);
  }
  return { cards };
}

/** Suggest canonical names, never arbitrary player text; skip missing/self/duplicate references. */
export function relatedKnowledgeQuestions(pack: KnowledgePack, currentId: string, limit = 2): { id: string; label: string; text: string }[] {
  const current = pack.cards.find(card => card.id === currentId);
  if (!current || limit <= 0) return [];
  const byId = new Map(pack.cards.map(card => [card.id, card]));
  return [...new Set(current.related ?? [])].filter(id => id !== currentId && byId.has(id)).slice(0, limit).map(id => {
    const card = byId.get(id)!;
    return { id: `related:${id}`, label: card.name, text: `what is ${card.name}` };
  });
}
