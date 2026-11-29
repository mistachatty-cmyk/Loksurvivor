import type { KnowledgeCard } from './types';

const STOP = new Set(['the', 'a', 'an', 'is', 'are', 'was', 'what', 'whats', 'who', 'how', 'do', 'does', 'did', 'i', 'you', 'me', 'my', 'it', 'of', 'to', 'in', 'on', 'for', 'and', 'or', 'with', 'about', 'tell', 'can', 'will', 'this', 'that', 'there', 'where', 'why', 'when', 'which', 'any', 'some', 'get', 'have', 'has', 'be', 'so', 'if', 'at', 'as', 'by', 'from', 'your', 'they', 'them', 'than', 'then', 'just', 'like', 'know', 'want', 'need']);

export const tokens = (text: string): string[] => text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length >= 3 && !STOP.has(w)).map((w) => (w.length > 4 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w));

/** A small BM25 over the cards' names, aliases, search terms and facts, built once. */
export class CardSearch {
  private readonly docs: Array<{ card: KnowledgeCard; tf: Map<string, number>; len: number }> = [];
  private readonly df = new Map<string, number>();
  private avg = 1;

  constructor(cards: readonly KnowledgeCard[]) {
    let total = 0;
    for (const card of cards) {
      const tf = new Map<string, number>();
      const add = (words: string[], weight: number): void => { for (const w of words) tf.set(w, (tf.get(w) ?? 0) + weight); };
      add(tokens(card.name), 3);
      for (const a of card.aliases) add(tokens(a), 3);
      add(card.terms?.flatMap(tokens) ?? [], 2);
      for (const fact of Object.values(card.facts)) if (fact) add(tokens(fact), 1);
      let len = 0;
      for (const v of tf.values()) len += v;
      total += len;
      this.docs.push({ card, tf, len });
      for (const w of tf.keys()) this.df.set(w, (this.df.get(w) ?? 0) + 1);
    }
    this.avg = this.docs.length > 0 ? total / this.docs.length : 1;
  }

  /** Best matches, highest first. Empty unless something in the query is actually in the cards. */
  search(query: string, limit = 3): Array<{ card: KnowledgeCard; score: number; matched: number; asked: number }> {
    const q = tokens(query).slice(0, 30);
    if (q.length === 0) return [];
    const n = this.docs.length;
    const k1 = 1.2; const b = 0.75;
    const scored: Array<{ card: KnowledgeCard; score: number; matched: number; asked: number }> = [];
    for (const doc of this.docs) {
      let score = 0;
      let matched = 0;
      for (const w of q) {
        const f = doc.tf.get(w);
        if (!f) continue;
        matched += 1;
        const df = this.df.get(w) ?? 0;
        const idf = Math.log(1 + (n - df + 0.5) / (df + 0.5));
        score += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + b * (doc.len / this.avg))));
      }
      if (score > 0) scored.push({ card: doc.card, score, matched, asked: q.length });
    }
    return scored.sort((a, c) => c.score - a.score || (a.card.id < c.card.id ? -1 : 1)).slice(0, limit);
  }
}
