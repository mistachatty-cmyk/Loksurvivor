import type { KnowledgeAspect, QuestionType } from './types';

/** What the player is asking about the thing they named. Ordered: the first match wins. */
export function detectQuestionType(flat: string, entityCount: number): QuestionType {
  if (entityCount >= 2 || /\b(vs|versus|better than|compared? to|difference between|or the)\b/.test(flat)) return entityCount >= 2 ? 'compare' : 'what';
  if (/\b(how many|how much damage|player count|maximum players|minimum players|damage stat|health stat|cooldown|stats)\b/.test(flat)) return 'stats';
  if (/\b(beat|defeat|counter|survive|fight|weakness|weak to|deal with|handle|stop|get past|take down|win against|beating)\b/.test(flat)) return 'how_beat';
  if (/\b(where|find|finding|spawn|spawns|unlock|unlocked|located|location|how do i get|how can i get)\b/.test(flat)) return 'where';
  if (/\b(why|lore|history|origin|backstory|came from|story behind)\b/.test(flat)) return 'why';
  if (/\b(how (do|does|can|to|would)|use|using|work|works|build|tip|tips|advice)\b/.test(flat)) return 'how_use';
  if (/^who\b|\bwho (is|are|s|was)\b/.test(flat)) return 'who';
  return 'what';
}

/** Which parts of a card answer this kind of question, best first. */
export const ASPECTS_FOR: Record<QuestionType, readonly KnowledgeAspect[]> = {
  compare: ['what', 'stats'],
  stats: ['stats', 'what'],
  how_beat: ['how', 'stats', 'what'],
  how_use: ['how', 'what'],
  where: ['where', 'what'],
  why: ['why', 'what'],
  who: ['what', 'why'],
  what: ['what', 'how', 'where'],
};
