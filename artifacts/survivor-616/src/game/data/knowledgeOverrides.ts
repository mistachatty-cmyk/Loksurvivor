/**
 * Hand-reviewed additions to the generated knowledge cards (`knowledgePack.ts`): nicknames players type,
 * and tips or secrets that cannot be derived from game data. Keys are card ids (`enemy:<id>`, `weapon:<id>`,
 * `area:<id>`, `faction:<id>`, `crew:<id>`). Kid-safe, plain English, one sentence per fact (about 180 characters
 * at most). Never state a rule here that the game does not actually enforce: characters repeat this as fact.
 * `secret` is only told to friends. `pnpm test` (knowledgePack.test.ts) validates every override.
 */
import type { KnowledgeAspect } from '@lok/chat';

export interface KnowledgeOverride {
  aliases?: string[];
  facts?: Partial<Record<KnowledgeAspect, string>>;
  terms?: string[];
}

export const KNOWLEDGE_OVERRIDES: Record<string, KnowledgeOverride> = {
  'area:monroe-strip': { aliases: ['the strip', 'monroe', 'downtown strip'], terms: ['starting', 'first', 'beginner'] },
  'area:back-alley': { aliases: ['the alley', 'fulton alley', 'back alley'], terms: ['fire escapes', 'crates'] },
  'area:rooftops': { aliases: ['the roofs', 'rooftop line', 'rooftops'], terms: ['skyline', 'view'] },
};
