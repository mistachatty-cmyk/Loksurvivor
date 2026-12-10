import type { CollectibleDef } from '@lok/chat';

/** Only deliberately published, creator-approved assets belong here. Drafts stay outside public/. */
export interface PublishedSketch {
  id: string; game: string; title: string; art: string; message: string; archiveNote: string; attribution: string;
}
export function sketchCollectibles(sketches: readonly PublishedSketch[]): CollectibleDef[] {
  const seen = new Set<string>();
  return sketches.flatMap(s => {
    if (!/^[a-z0-9-]+:sketch-[a-z0-9-]+$/.test(s.id) || seen.has(s.id) ||
        !/^\/art\/chat-archive\/[a-z0-9-]+\/(?:[a-z0-9-]+\.(?:webp|png|jpeg))$/.test(s.art) ||
        ![s.game,s.title,s.message,s.archiveNote,s.attribution].every(v => typeof v === 'string' && v.trim())) return [];
    seen.add(s.id);
    return [{ ...s, kind: 'sketch', series: 'Creator archive', tint: '#d8bd93', hint: 'A rare piece of the creative archive may travel through the mail.', trigger: 'postcard' }];
  });
}
export const PUBLISHED_CHAT_SKETCHES: readonly PublishedSketch[] = [];
