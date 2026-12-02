import type { KnowledgeVoice } from './types';

const both = (family: readonly string[], wry: readonly string[] = family) => ({ family, wry });

/** Neutral frames that work for any person; an app can pass its own `voice`, and the person's own openers are mixed in on top. */
export const DEFAULT_KNOWLEDGE_VOICE: KnowledgeVoice = {
  leadOwn: both(['I know <entity> well. <fact>', 'Oh, <entity>. <fact>', '<fact>'], ['<entity>? I have opinions. <fact>', 'Fine, <entity>. <fact>', '<fact>']),
  leadGeneral: both(['Here is what I know about <entity>. <fact>', 'What I have heard about <entity>: <fact>'], ['All I know about <entity>: <fact>', 'Secondhand, but <fact>']),
  leadRumor: both(['Do not quote me on this. <fact>', 'It is only a rumor to me. <fact>'], ['Take it with salt. <fact>', 'Rumor, not gospel. <fact>']),
  refer: both(['<entity>? That is <expert>\'s territory. Ask them.', 'Not my department. <expert> is the one to ask about <entity>.'], ['<entity>? Ask <expert>. I only pretend to know things.', 'Out of my lane. <expert> handles <entity>.']),
  referDeeper: both(['<fact> For the details, ask <expert>.', '<fact> <expert> knows how to really deal with it.'], ['<fact> Anything deeper is <expert>\'s department.', '<fact> Ask <expert> for the rest.']),
  compare: both(['Let me compare them. <fact> <factB>', 'Side by side: <fact> <factB>'], ['A showdown, then. <fact> <factB>', 'Fine, compare. <fact> <factB>']),
  closer: both(['Want more on that?', 'There is more, if you want it.'], ['I could say more. Want it?', 'There is a bit more. Interested?']),
};
