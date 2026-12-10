/** Offline authoring inventory; use --check to detect stale generated docs. */
import { readFileSync, writeFileSync } from 'node:fs';
import { compileKnowledgeCatalog, validateKnowledgePack } from '@lok/chat';
import { ECOSYSTEM_KNOWLEDGE } from '../src/game/data/ecosystemKnowledge';
const pack = compileKnowledgeCatalog(ECOSYSTEM_KNOWLEDGE);
const errors = validateKnowledgePack(pack);
if (errors.length) throw new Error(errors.join('\n'));
const out = ['# Lok Chat ecosystem knowledge inventory', '', 'Generated from the reviewed catalog. Descriptions are not live status checks.', ''];
for (const { card, source, reviewedOn } of ECOSYSTEM_KNOWLEDGE) {
  out.push(`## ${card.name}`, '', `ID: \`${card.id}\` · Reviewed: ${reviewedOn}`, '', `Source: ${source}`, '', `Aliases: ${card.aliases.join(', ')}`, '');
  for (const [aspect, fact] of Object.entries(card.facts)) out.push(`- **${aspect}:** ${fact}`);
  out.push('', `Related: ${card.related?.join(', ') ?? 'none'}`, '');
}
const result = out.join('\n') + '\n';
const dest = new URL('../../../docs/LOK_CHAT_ECOSYSTEM_CATALOG.md', import.meta.url);
if (process.argv.includes('--check')) {
  if (readFileSync(dest, 'utf8') !== result) throw new Error('Ecosystem knowledge inventory is stale');
  console.log('Ecosystem knowledge inventory is current.');
} else {
  writeFileSync(dest, result);
  console.log(`${pack.cards.length} ecosystem cards exported.`);
}
