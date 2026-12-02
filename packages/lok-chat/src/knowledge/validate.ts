import { DEFAULT_BANNED } from '../validate';
import type { KnowledgePack } from './types';

/** Build-time gate for a pack: banned words, length, structure, and references that go nowhere. Empty means fine. */
export function validateKnowledgePack(pack: KnowledgePack, options: { banned?: RegExp; maxFact?: number; allowNames?: readonly string[] } = {}): string[] {
  const banned = options.banned ?? DEFAULT_BANNED;
  const maxFact = options.maxFact ?? 200;
  // The app's own proper nouns (a faction that really is called that) may contain a word the filter would catch.
  const clean = (text: string): string => (options.allowNames ?? []).reduce((t, n) => t.split(n).join(' '), text);
  const problems: string[] = [];
  const ids = new Set<string>();
  for (const card of pack.cards) {
    if (ids.has(card.id)) problems.push(`duplicate card id ${card.id}`);
    ids.add(card.id);
    if (!card.name.trim()) problems.push(`${card.id}: no name`);
    if (!card.facts.what?.trim()) problems.push(`${card.id}: no "what" fact`);
    for (const text of [card.name, ...card.aliases, ...Object.values(card.facts), ...(card.terms ?? [])]) {
      if (text && banned.test(clean(text))) problems.push(`${card.id}: banned word in "${text}"`);
    }
    for (const [aspect, fact] of Object.entries(card.facts)) {
      if (fact && fact.length > maxFact) problems.push(`${card.id}.${aspect}: ${fact.length} characters (max ${maxFact})`);
      if (fact && /[<>{}|]/.test(fact)) problems.push(`${card.id}.${aspect}: contains template markup`);
    }
  }
  for (const card of pack.cards) for (const r of card.related ?? []) if (!ids.has(r)) problems.push(`${card.id}: related card ${r} does not exist`);
  // The same name on two cards of one kind cannot be told apart by a question.
  const seen = new Map<string, string>();
  for (const card of pack.cards) {
    for (const name of [card.name, ...card.aliases]) {
      const key = `${card.kind}|${name.toLowerCase()}`;
      const other = seen.get(key);
      if (other && other !== card.id) problems.push(`"${name}" names both ${other} and ${card.id}`);
      seen.set(key, card.id);
    }
  }
  return problems;
}
