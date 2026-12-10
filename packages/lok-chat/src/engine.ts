/**
 * LOK Chat rules (game-agnostic): understand a typed message, answer in the speaker's own voice,
 * and remember how well two people know each other. Pure and seeded (no `Math.random`, no clock,
 * no network): given the same message, context and rng it always answers the same, so it is
 * testable and costs nothing to run (docs/LOK_COST_DISCIPLINE.md: no LLM in the loop).
 *
 * Everything an app authors (voices, topics, questions, templates) arrives as a `ChatCast`;
 * `createChatEngine(cast)` binds the rules to it. A reply never echoes what the player typed.
 */

import { FEELINGS, FOLLOWS, analysisFor, analyze, emptyConv, type Analysis, type ConvState, type Follow } from './talk';
import { expandTemplate, generateCrewLine, type CrewVoice, type Pools, type Tone } from './template';
import { featureOn, type FeatureFlags } from './features';
import { ASPECT_ORDER, type KnowledgeAspect, type KnowledgeCard, type KnowledgeConfig, type QuestionType } from './knowledge/types';
import { ASPECTS_FOR, detectQuestionType } from './knowledge/questionType';
import { buildEntityIndex, findEntities, type EntityIndex } from './knowledge/entities';
import { CardSearch } from './knowledge/search';
import { DEFAULT_KNOWLEDGE_VOICE } from './knowledge/voice';
import { applySynonyms, correctTypos, extractVocabulary } from './understanding';
import { moodOf } from './moods';
import type { ChatCast, ChatEvent, ChatIntent, ProactiveKind, QuestionDef, TemplatedIntent, TimeBucket, TopicDef } from './types';

export type { ChatIntent, ProactiveKind } from './types';
export { analysisFor, emptyConv } from './talk';
export type { Analysis, ConvState, Feeling, Follow } from './talk';
/* ------------------------------------------------------------------ */
/* Relationship                                                        */
/* ------------------------------------------------------------------ */

export type AffinityTier = 'new' | 'friend' | 'close';

/** Points needed for each step; talking to someone is how you earn them. */
export const AFFINITY_THRESHOLDS = { friend: 12, close: 40 } as const;
export const AFFINITY_MAX = 100;

export function affinityTier(points: number): AffinityTier {
  if (points >= AFFINITY_THRESHOLDS.close) return 'close';
  if (points >= AFFINITY_THRESHOLDS.friend) return 'friend';
  return 'new';
}

/** Something new to say to them earns more than repeating yourself; nonsense earns nothing. */
export function affinityGain(intent: ChatIntent, timesAskedBefore: number): number {
  if (intent === 'unknown' || intent === 'smalltalk') return 0;
  if (intent === 'knowledge') return timesAskedBefore === 0 ? 3 : timesAskedBefore < 25 ? 2 : 0;
  // Staying on a subject is how people get close, so following up pays steadily.
  if (intent === 'followUp') return timesAskedBefore < 40 ? 2 : 0;
  if (intent === 'topic') return timesAskedBefore === 0 ? 3 : timesAskedBefore < 12 ? 2 : 0;
  if (intent === 'feeling') return timesAskedBefore === 0 ? 3 : timesAskedBefore < 6 ? 1 : 0;
  if (timesAskedBefore === 0) return intent === 'confide' ? 5 : 3;
  return timesAskedBefore < 4 ? 1 : 0;
}

/* ------------------------------------------------------------------ */
/* Understanding                                                       */
/* ------------------------------------------------------------------ */

export interface ChatPerson {
  id: string;
  name: string;
  role: string;
}

export interface DetectedIntent {
  intent: ChatIntent;
  subject?: ChatPerson;
  /** What the message was like (a feeling, a "why?", a "yes"). Absent for quick replies and tests. */
  analysis?: Analysis;
  /** A second, cheap thing the message also asked ("hi, how are you"), answered after the first. */
  also?: ChatIntent;
}

export const MAX_MESSAGE_CHARS = 200;

const normalize = (text: string): string =>
  text.toLowerCase().replace(/[^a-z0-9'\s-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_MESSAGE_CHARS);

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Which other crew member the message mentions, by full name, first name or id. */
export function findSubject(text: string, others: readonly ChatPerson[]): ChatPerson | undefined {
  const flat = normalize(text);
  let best: { person: ChatPerson; at: number } | undefined;
  for (const person of others) {
    const names = new Set([person.name.toLowerCase(), person.name.toLowerCase().split(' ')[0]!, person.id.toLowerCase().replace(/-/g, ' ')]);
    for (const name of names) {
      if (name.length < 3) continue;
      const m = new RegExp(`\\b${escapeRe(name)}\\b`).exec(flat);
      if (m && (!best || m.index < best.at)) best = { person, at: m.index };
    }
  }
  return best?.person;
}

/** Stronger intents that win over "you mentioned somebody". */
const OVERRIDES_SUBJECT: ReadonlySet<ChatIntent> = new Set(['bye', 'thanks', 'confide', 'joke', 'run', 'pet', 'weather']);

/* ------------------------------------------------------------------ */
/* Replying                                                            */
/* ------------------------------------------------------------------ */

export interface ChatContext {
  self: ChatPerson;
  /** Other rescued crew, for "what about Vee?". */
  others: readonly ChatPerson[];
  roomName: string;
  /** Names of crew standing in the speaker's room, not counting them. */
  crewHere: readonly string[];
  weather: string;
  /** Local hour, 0-23. */
  hour: number;
  lastRun?: { cleared: boolean; kills: number; areaName: string };
  petName?: string;
  tone: Tone;
  /** Affinity points with this person. */
  affinity: number;
  /** Where this conversation is: the topic, any question waiting for an answer, how deep each went. */
  conv?: ConvState;
  /** Whole local days since 1970 (for moods). */
  day?: number;
  /** What has happened lately, for callbacks (feature `memory`). */
  events?: readonly ChatEvent[];
  /** A reply with no follow-up state (group chat): no questions back, no offers. */
  oneShot?: boolean;
  /** Extra one-tap chips from the app (e.g. after a run: "Why did I die?"). `text` is sent as if typed. */
  extra?: ReadonlyArray<{ id: string; label: string; text: string }>;
}

export interface ChatReply {
  text: string;
  intent: ChatIntent;
  subjectId?: string;
  /** The conversation after this reply, to be saved with the thread. */
  conv: ConvState;
  /** An event they brought up (so it is not repeated). */
  usedEventKey?: string;
}

export function timeBucket(hour: number): TimeBucket {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 22) return 'evening';
  return 'night';
}

const pickFrom = <T>(items: readonly T[], rng: () => number): T => items[Math.min(items.length - 1, Math.floor(rng() * items.length))]!;

/** Lines for once you know each other: warmer greetings. */
const FRIEND_GREETINGS: Record<Tone, string[]> = {
  family: ['{Hey, you!|There you are.|Good to hear from you.} {You know you can message me any time.|I was hoping it would be you.}'],
  wry: ['{Oh, it is you.|You again. Good.} {I was about to get lonely, which is unacceptable.|Say something. I have a bet going.}'],
};
const CLOSE_FLOURISH = ['{You know where to find me.|Glad it is you.|Always.}'];

function sentence(template: string, ctx: ChatContext, pools: Pools, rng: () => number): string {
  return expandTemplate(template, { tone: ctx.tone, pools }, rng);
}

/* ------------------------------------------------------------------ */
/* Conversation: topics, follow-ups, feelings, questions back          */
/* ------------------------------------------------------------------ */

/** Intents that are plainly about something else, so a keyword topic must not hijack them. */
const STRONG: ReadonlySet<ChatIntent> = new Set<ChatIntent>(['bye', 'thanks', 'confide', 'joke', 'run', 'pet', 'weather']);
const LAYERS_BY_TIER: Record<AffinityTier, number> = { new: 1, friend: 2, close: 3 };
const NEVER = /(?!)/;
const CHEAP: ReadonlySet<ChatIntent> = new Set<ChatIntent>(['greet', 'thanks', 'howAreYou', 'weather']);

const matchTopic = (flat: string, topics: readonly TopicDef[]): TopicDef | undefined => topics.find((t) => t.pattern.test(flat));

const cloneConv = (conv: ConvState | undefined): ConvState => {
  const base = conv ?? emptyConv();
  return { ...base, depths: { ...base.depths }, asked: [...base.asked], card: base.card ? { id: base.card.id, told: [...base.card.told] } : null };
};

interface Said { text: string; intent: ChatIntent }

/** A quick-reply button as if the player had typed it. */
export function detectedFromQuick(q: QuickReply): DetectedIntent {
  return q.follow ? { intent: 'unknown', subject: q.subject, analysis: analysisFor(q.follow) } : { intent: q.intent, subject: q.subject };
}

/**
 * Sometimes a longer reply arrives as two bubbles, the way people send a thought and then
 * the rest of it. Returns one or two pieces.
 */
export function splitReply(text: string, rng: () => number): string[] {
  if (text.length < 110 || rng() < 0.5) return [text];
  const middle = text.length / 2;
  let best = -1;
  for (const m of text.matchAll(/[.!?] /g)) {
    const at = (m.index ?? 0) + 1;
    if (at < 30 || text.length - at < 30) continue;
    if (best < 0 || Math.abs(at - middle) < Math.abs(best - middle)) best = at;
  }
  return best < 0 ? [text] : [text.slice(0, best).trim(), text.slice(best).trim()];
}


/** How long the typing indicator shows for a reply, so short answers do not feel instant. */
export function typingMs(text: string, pace = 1): number {
  return Math.round(Math.max(700, Math.min(2600, 500 + text.length * 18)) * pace);
}

/* ------------------------------------------------------------------ */
/* Quick replies                                                       */
/* ------------------------------------------------------------------ */

export interface QuickReply {
  /** Stable id for keys and the "asked before" count. */
  id: string;
  intent: ChatIntent;
  subject?: ChatPerson;
  /** A follow-up ("tell me more", "yes") rather than a new subject. */
  follow?: Follow;
  labelKey: `lokChat.quick.${string}`;
  labelParams?: Record<string, string>;
  /** An app-supplied chip: shown as `label`, sent as `text`. */
  label?: string;
  text?: string;
}

/** Up to `limit` suggestions, favouring things you have not asked this person yet. */
export function quickReplies(ctx: ChatContext, asked: Partial<Record<ChatIntent, number>>, limit = 5): QuickReply[] {
  const tier = affinityTier(ctx.affinity);
  const nearby = ctx.others.find((p) => ctx.crewHere.includes(p.name)) ?? ctx.others[0];
  const options: QuickReply[] = [
    { id: 'howAreYou', intent: 'howAreYou', labelKey: 'lokChat.quick.howAreYou' },
    { id: 'story', intent: 'story', labelKey: 'lokChat.quick.story' },
    { id: 'work', intent: 'work', labelKey: 'lokChat.quick.work' },
  ];
  if (ctx.lastRun) options.push({ id: 'run', intent: 'run', labelKey: 'lokChat.quick.run' });
  if (ctx.petName) options.push({ id: 'pet', intent: 'pet', labelKey: 'lokChat.quick.pet', labelParams: { pet: ctx.petName } });
  if (nearby) options.push({ id: `crew:${nearby.id}`, intent: 'crew', subject: nearby, labelKey: 'lokChat.quick.crew', labelParams: { name: nearby.name } });
  options.push({ id: 'advice', intent: 'advice', labelKey: 'lokChat.quick.advice' });
  options.push({ id: 'joke', intent: 'joke', labelKey: 'lokChat.quick.joke' });
  options.push({ id: 'weather', intent: 'weather', labelKey: 'lokChat.quick.weather' });
  if (tier !== 'new') options.push({ id: 'confide', intent: 'confide', labelKey: 'lokChat.quick.confide' });
  // Stable sort: fewer past asks first, authored order otherwise.
  const lead: QuickReply[] = [];
  const conv = ctx.conv;
  if (conv?.pending) {
    lead.push({ id: 'yes', intent: 'unknown', follow: 'yes', labelKey: 'lokChat.quick.yes' }, { id: 'no', intent: 'unknown', follow: 'no', labelKey: 'lokChat.quick.no' }, { id: 'unsure', intent: 'unknown', follow: 'unsure', labelKey: 'lokChat.quick.unsure' });
  } else if (conv?.card && conv.card.told.length < 4) {
    lead.push({ id: 'more', intent: 'unknown', follow: 'more', labelKey: 'lokChat.quick.more' });
  } else if (conv?.topic && conv.topic.depth < LAYERS_BY_TIER[tier]) {
    lead.push({ id: 'more', intent: 'unknown', follow: 'more', labelKey: 'lokChat.quick.more' });
  }
  const extra: QuickReply[] = (ctx.extra ?? []).slice(0, 3).map((x) => ({ id: `x:${x.id}`, intent: 'unknown', labelKey: 'lokChat.quick.extra', label: x.label, text: x.text }));
  return [...extra, ...lead, ...options
    .map((option, order) => ({ option, order, seen: asked[option.intent] ?? 0 }))
    .sort((a, b) => a.seen - b.seen || a.order - b.order)
    .map((entry) => entry.option)].slice(0, limit + extra.length);
}

/* ------------------------------------------------------------------ */
/* Messages they start                                                 */
/* ------------------------------------------------------------------ */

export interface ProactiveCandidate {
  id: string;
  affinity: number;
  /** When they last started a conversation, ms. 0 if never. */
  lastProactiveAt: number;
  /** When anyone last wrote in this thread, ms. 0 if never. */
  lastActivityAt: number;
}

export interface ProactiveInput {
  now: number;
  hour: number;
  candidates: readonly ProactiveCandidate[];
  /** A finished run that nobody has reacted to yet. */
  freshRun?: { cleared: boolean };
  /** Cap on how many people write at once. */
  max?: number;
}

export const PROACTIVE_GAP_MS = 6 * 60 * 60 * 1000;
export const WELCOME_BACK_MS = 3 * 24 * 60 * 60 * 1000;

/** Who should start a conversation right now, and about what. Calm by design: a few per day at most. */
export function chooseProactive(input: ProactiveInput): Array<{ id: string; kind: ProactiveKind }> {
  const max = input.max ?? 2;
  const ready = input.candidates
    .filter((c) => input.now - c.lastProactiveAt >= PROACTIVE_GAP_MS)
    .sort((a, b) => b.affinity - a.affinity || (a.id < b.id ? -1 : 1));
  const out: Array<{ id: string; kind: ProactiveKind }> = [];
  if (input.freshRun) {
    for (const c of ready.slice(0, max)) out.push({ id: c.id, kind: input.freshRun.cleared ? 'afterRunCleared' : 'afterRunFell' });
    return out;
  }
  const away = ready.find((c) => c.lastActivityAt > 0 && input.now - c.lastActivityAt >= WELCOME_BACK_MS);
  if (away) return [{ id: away.id, kind: 'welcomeBack' }];
  const friends = ready.filter((c) => affinityTier(c.affinity) !== 'new');
  const bucket = timeBucket(input.hour);
  if (friends[0] && (bucket === 'morning' || bucket === 'evening')) return [{ id: friends[0].id, kind: bucket }];
  return out;
}


/** Rules bound to one app's cast. `features` is read on every call so a settings change applies at once. */
export function createChatEngine(cast: ChatCast, options: { features?: () => FeatureFlags; knowledge?: KnowledgeConfig } = {}) {
  const on = (feature: Parameters<typeof featureOn>[1]): boolean => featureOn(options.features?.(), feature);

  /* ---------------------------------------------------------------- */
  /* Knowledge: answer what was asked from cards, in the speaker's voice */
  /* ---------------------------------------------------------------- */

  let kb: { index: EntityIndex; search: CardSearch } | null | undefined;
  /** The cards, indexed on first use so an app pays nothing until someone asks a question. */
  function knowledgeBase(): { index: EntityIndex; search: CardSearch } | null {
    if (!options.knowledge) return null;
    if (kb === undefined) {
      const pack = typeof options.knowledge.pack === 'function' ? options.knowledge.pack() : options.knowledge.pack;
      kb = { index: buildEntityIndex(pack), search: new CardSearch(pack.cards) };
    }
    return kb;
  }

  interface KnowledgeHit { cards: KnowledgeCard[]; qtype: QuestionType }

  const PREFERRED_KIND: Record<QuestionType, readonly string[]> = {
    compare: ['weapon', 'enemy'], stats: ['ecosystem', 'weapon', 'enemy'], how_beat: ['enemy', 'faction', 'area'], how_use: ['weapon', 'passive', 'mechanic'],
    where: ['area', 'enemy', 'weapon'], why: ['lore', 'faction', 'enemy'], who: ['crew', 'faction', 'enemy'], what: ['enemy', 'weapon', 'area', 'faction'],
  };
  const rank = (kinds: readonly string[], kind: string): number => { const i = kinds.indexOf(kind); return i < 0 ? 99 : i; };

  /** Find what the message is about: a named thing first, otherwise a confident search for a real question. */
  function findKnowledge(analysis: Analysis): KnowledgeHit | null {
    const base = knowledgeBase();
    if (!base) return null;
    const matches = findEntities(base.index, analysis.flat);
    const qtype = detectQuestionType(analysis.flat, matches.length);
    if (matches.length > 0) {
      const cards: KnowledgeCard[] = [];
      for (const m of matches) {
        const prefer = PREFERRED_KIND[qtype];
        const pick = [...m.cards].sort((a, b) => rank(prefer, a.kind) - rank(prefer, b.kind))[0]!;
        if (!cards.includes(pick)) cards.push(pick);
      }
      return { cards: cards.slice(0, 2), qtype: cards.length >= 2 ? 'compare' : qtype };
    }
    // No name in the question: only a real question, and only a confident, clearly-best card.
    if (!analysis.question) return null;
    const results = base.search.search(analysis.flat, 2);
    const top = results[0];
    const threshold = options.knowledge?.searchThreshold ?? 3.2;
    // Confident, clearly best, and covering most of what was asked (one rare word out of four is not an answer).
    const covers = top ? top.matched >= 2 && top.matched / top.asked >= 0.5 || top.asked <= 2 && top.matched === top.asked : false;
    if (!top || top.score < threshold || !covers || (results[1] && top.score < results[1].score * 1.25)) return null;
    return { cards: [top.card], qtype };
  }

  type Stance = 'expert' | 'familiar' | 'outside';
  const stanceFor = (card: KnowledgeCard, person: string): Stance => {
    const profile = options.knowledge?.profiles?.[person];
    if (card.domains.some((d) => profile?.expert.includes(d))) return 'expert';
    if (!profile || card.domains.length === 0 || card.domains.some((d) => d === 'general' || d === 'basics' || profile.familiar?.includes(d))) return 'familiar';
    return 'outside';
  };
  /** Someone else here who really knows this card's subject. */
  const expertFor = (card: KnowledgeCard, self: string, others: readonly ChatPerson[]): ChatPerson | undefined =>
    others.find((p) => p.id !== self && card.domains.some((d) => options.knowledge?.profiles?.[p.id]?.expert.includes(d)));

  let vocab: Set<string> | null = null;
  /** What a typo can be repaired toward: the words in every rule, topic and feeling pattern of this cast. */
  function vocabulary(): Set<string> {
    if (!vocab) {
      const topics = [...cast.sharedTopics, ...Object.values(cast.topicsByPerson).flat()];
      vocab = extractVocabulary([...cast.intentRules.map(([, re]) => re), ...topics.map((t) => t.pattern), ...FEELINGS.map(([, re]) => re), ...FOLLOWS.map(([, re]) => re)]);
      // Game nouns too, so "cabnet rot" is repaired toward "cabinet rot".
      const base = on('knowledge') ? knowledgeBase() : null;
      if (base) for (const word of base.index.vocabulary) vocab.add(word);
    }
    return vocab;
  }

  function detectIntent(text: string, others: readonly ChatPerson[] = []): DetectedIntent {
    const raw = normalize(text);
    if (!raw) return { intent: 'unknown' };
    // Matching is forgiving (typos, synonyms, negation) unless `understanding` is off; names are matched on the raw text.
    const smart = on('understanding');
    const flat = smart ? correctTypos(applySynonyms(raw, cast.synonyms), vocabulary()) : raw;
    const analysis = analyze(flat, text.includes('?'), { negation: smart });
    let intent: ChatIntent = 'unknown';
    let also: ChatIntent | undefined;
    for (const [candidate, pattern] of cast.intentRules) {
      if (!pattern.test(flat)) continue;
      if (intent === 'unknown') intent = candidate;
      else if (candidate !== intent) { also = candidate; break; }
    }
    // Only cheap, self-contained things are answered twice: "hello, how are you" or "thanks, and how is the weather".
    if (!smart || !also || !CHEAP.has(intent) || !CHEAP.has(also)) also = undefined;
    const subject = findSubject(raw, others);
    if (subject && !OVERRIDES_SUBJECT.has(intent)) return { intent: 'crew', subject, analysis };
    return { intent, subject, analysis, also };
  }

  function poolsFor(ctx: ChatContext, ownPool: readonly string[], subject?: ChatPerson, extra: Pools = {}): Pools {
    const run = ctx.lastRun;
    return {
      ...cast.sharedPools,
      mood: (on('moods') && cast.moodWords && ctx.day !== undefined ? cast.moodWords[moodOf(ctx.self.id, ctx.day)] : undefined) ?? cast.moods,
      name: [ctx.self.name],
      role: [ctx.self.role.toLowerCase()],
      room: [ctx.roomName],
      weather: (cast.weatherWords[ctx.weather] ?? [ctx.weather]),
      crew: ctx.crewHere.length > 0 ? [...ctx.crewHere] : ['everybody'],
      pet: [ctx.petName ?? 'your pet'],
      area: [run?.areaName ?? 'last run'],
      time: cast.timeWords[timeBucket(ctx.hour)],
      own: ownPool.length > 0 ? ownPool : ['the work'],
      subject: [subject?.name ?? 'them'],
      subjectRole: [(subject?.role ?? 'someone').toLowerCase()],
      ...extra,
    };
  }

  function templateFor(intent: TemplatedIntent, tone: Tone, tier: AffinityTier, rng: () => number): string {
    if (intent === 'greet' && tier !== 'new' && rng() < 0.6) return pickFrom(FRIEND_GREETINGS[tone], rng);
    const list = cast.intentTemplates[intent][tone];
    return pickFrom(list.length > 0 ? list : cast.intentTemplates[intent].family, rng);
  }

  function runLine(ctx: ChatContext, pools: Pools, rng: () => number): string {
    const kind = !ctx.lastRun ? 'none' : ctx.lastRun.cleared ? 'cleared' : 'fell';
    return sentence(pickFrom(cast.runLines[kind][ctx.tone], rng), ctx, pools, rng);
  }

  function crewLine(ctx: ChatContext, subject: ChatPerson | undefined, pools: Pools, rng: () => number): string {
    if (!subject) return sentence('{Who do you mean?|Which one?|Ask me about someone by name.}', ctx, pools, rng);
    if (subject.id === ctx.self.id) return sentence('{That is me. Ask something else.|You are talking to them.}', ctx, pools, rng);
    const authored = cast.relations[ctx.self.id]?.[subject.id];
    if (authored) return authored;
    return sentence(pickFrom(cast.fallbacks[ctx.tone], rng), ctx, pools, rng);
  }

  function oneReply(intent: ChatIntent, subject: ChatPerson | undefined, ctx: ChatContext, rng: () => number, recent: readonly string[]): string {
    const voice = cast.voices[ctx.self.id] ?? cast.fallbackVoice;
    const pools = poolsFor(ctx, voice.own, subject);
    const tier = affinityTier(ctx.affinity);
    let text: string;
    switch (intent) {
      case 'crew':
        text = crewLine(ctx, subject, pools, rng);
        break;
      case 'run':
        text = runLine(ctx, pools, rng);
        break;
      case 'pet':
        text = ctx.petName
          ? sentence(templateFor('pet', ctx.tone, tier, rng), ctx, pools, rng)
          : sentence('{No LokPet with you? Get one. The place is livelier with something small underfoot.|You should find a LokPet. I would.}', ctx, pools, rng);
        break;
      case 'joke': {
        const jokes = voice.wry.length > 0 ? voice.wry : voice.topics;
        text = sentence(pickFrom(jokes, rng), ctx, pools, rng);
        break;
      }
      case 'story':
        text = generateCrewLine(voice, { tone: ctx.tone, pools }, rng, recent);
        break;
      case 'confide': {
        if (tier === 'new') text = pickFrom(cast.confideDeflections, rng);
        else {
          const lines = cast.confides[ctx.self.id];
          text = lines && lines.length > 0 ? pickFrom(lines, rng) : sentence('{I do not say this often.|Between us:} the work keeps me honest, and you keep it worth doing.', ctx, pools, rng);
        }
        break;
      }
      case 'unknown': {
        const base = sentence(templateFor('unknown', ctx.tone, tier, rng), ctx, pools, rng);
        text = rng() < 0.4 ? `${sentence(pickFrom(voice.openers, rng), ctx, pools, rng)} ${base}` : base;
        break;
      }
      case 'topic':
      case 'knowledge':
      case 'followUp':
      case 'feeling':
      case 'smalltalk':
        text = sentence(templateFor('unknown', ctx.tone, tier, rng), ctx, pools, rng);
        break;
      default:
        text = sentence(templateFor(intent, ctx.tone, tier, rng), ctx, pools, rng);
    }
    if (tier === 'close' && intent !== 'unknown' && intent !== 'confide' && rng() < 0.25) {
      text = `${text} ${sentence(pickFrom(CLOSE_FLOURISH, rng), ctx, pools, rng)}`;
    }
    return text.replace(/\s+/g, ' ').trim();
  }

  function topicsFor(ctx: ChatContext, voice: CrewVoice): TopicDef[] {
    const confides = cast.confides[ctx.self.id] ?? [];
    const own: TopicDef = {
      key: 'own', label: 'my work', pattern: NEVER,
      layers: [voice.topics, voice.wry.length > 0 ? voice.wry : voice.topics, confides.length > 0 ? [...confides] : voice.topics],
    };
    return [...(cast.topicsByPerson[ctx.self.id] ?? []), ...cast.sharedTopics, own];
  }

  function converse(detectedIn: DetectedIntent, ctx: ChatContext, rng: () => number): { text: string; intent: ChatIntent; subjectId?: string; conv: ConvState; usedEventKey?: string } {
    const voice = cast.voices[ctx.self.id] ?? cast.fallbackVoice;
    const tier = affinityTier(ctx.affinity);
    const conv = cloneConv(ctx.conv);
    // With `depth` off there is no follow-up, topic, feeling or pending-question handling: the classic rules answer.
  const a = on('depth') ? detectedIn.analysis : undefined;
    const topics = topicsFor(ctx, voice);
    let detected = detectedIn;
    let usedEventKey: string | undefined;

    const say = (template: string, extra: Pools = {}, subject?: ChatPerson): string =>
      sentence(template, ctx, poolsFor(ctx, voice.own, subject ?? detected.subject, extra), rng);
    const sayOne = (list: readonly string[], extra: Pools = {}): string => say(pickFrom(list, rng), extra);

    /** A topic we could offer next, favouring the ones only this person has. */
    const pickHook = (): TopicDef | undefined => {
      const mine = cast.topicsByPerson[ctx.self.id] ?? [];
      const pool = [...(rng() < 0.5 ? mine : []), ...topics.filter((t) => t.label && t.layers.length > 1)];
      const open = pool.filter((t) => (conv.depths[t.key] ?? 0) < Math.min(t.layers.length, LAYERS_BY_TIER[tier]));
      const list = open.length > 0 ? open : pool;
      return list.length > 0 ? pickFrom(list, rng) : undefined;
    };
    const offerHook = (): string => {
      const hook = pickHook();
      if (!hook) return '';
      conv.pending = `offer:${hook.key}`;
      return say(pickFrom(cast.hooks, rng), { hook: [hook.label] });
    };

    const serve = (topic: TopicDef): Said => {
      if (topic.layers.length === 1) return { text: sayOne(topic.layers[0]!), intent: 'topic' };
      const depth = conv.depths[topic.key] ?? 0;
      const unlocked = LAYERS_BY_TIER[tier];
      conv.topic = { key: topic.key, depth };
      if (depth >= topic.layers.length) return { text: `${sayOne(cast.topicExhausted)} ${offerHook()}`.trim(), intent: 'followUp' };
      if (depth >= unlocked) return { text: `${sayOne(cast.topicDeflections)} ${offerHook()}`.trim(), intent: 'followUp' };
      conv.depths[topic.key] = depth + 1;
      conv.topic = { key: topic.key, depth: depth + 1 };
      conv.lastTopicLabel = topic.label;
      let text = sayOne(topic.layers[depth]!);
      if (depth + 1 < Math.min(unlocked, topic.layers.length) && rng() < 0.55) {
        text = `${text} ${sayOne(cast.moreOffers)}`;
        conv.pending = 'more';
      }
      return { text, intent: depth === 0 ? 'topic' : 'followUp' };
    };

    const currentTopic = (): TopicDef | undefined => (conv.topic ? topics.find((t) => t.key === conv.topic!.key) : undefined);

    const classic = (): Said => {
      let text = oneReply(detected.intent, detected.subject, ctx, rng, []);
      if (a && detected.intent !== 'greet' && detected.intent !== 'unknown' && detected.intent !== 'bye' && /^(hi|hey|hello|yo|sup|howdy|hiya)\b/.test(a.flat)) {
        text = `${pickFrom(['Hey.', 'Hi, you.', 'Hello.'], rng)} ${text}`;
      }
      if (on('moods') && cast.moodOpeners && ctx.day !== undefined && (detected.intent === 'greet' || detected.intent === 'howAreYou') && rng() < 0.45) {
        text = `${sayOne(cast.moodOpeners[moodOf(ctx.self.id, ctx.day)])} ${text}`;
      }
      if (on('memory') && detected.intent === 'greet' && tier !== 'new' && rng() < 0.5) {
        const event = [...(ctx.events ?? [])].reverse().find((e) => e.used < 1 && (cast.eventCallbacks?.[e.kind]?.length ?? 0) > 0);
        if (event) {
          text = `${text} ${sayOne(cast.eventCallbacks![event.kind]!, { ref: [event.ref] })}`;
          usedEventKey = event.key;
        } else if (ctx.lastRun) text = `${text} ${sayOne(cast.lastRunCallbacks)}`;
        else if (conv.lastTopicLabel) text = `${text} ${sayOne(cast.lastTopicCallbacks, { lastTopic: [conv.lastTopicLabel] })}`;
      }
      if (detected.also && detected.also !== 'greet' && detected.also !== detected.intent && text.length < 150) {
        const second = oneReply(detected.also, detected.subject, ctx, rng, []);
        if (second && text.length + second.length < 300) text = `${text} ${second}`;
      }
      return { text, intent: detected.intent };
    };

    const answerPending = (analysis: Analysis): Said => {
      const pending = conv.pending;
      conv.pending = '';
      if (analysis.feeling && analysis.follow !== 'yes' && analysis.follow !== 'no') return { text: sayOne(cast.feelingLines[analysis.feeling]), intent: 'feeling' };
      const offered = pending === 'more' || pending.startsWith('offer:');
      const kind = analysis.follow === 'yes' || analysis.follow === 'no' || analysis.follow === 'unsure' ? analysis.follow : offered && analysis.follow === 'ack' ? 'yes' : 'other';
      if (pending === 'more' || pending.startsWith('offer:')) {
        const topic = pending === 'more' ? currentTopic() : topics.find((t) => t.key === pending.slice(6));
        if (kind === 'yes' && conv.card) return serveCardNext();
        if (kind === 'yes' && topic) return serve(topic);
        if (kind === 'no') return { text: `${sayOne(cast.noThanks)} ${offerHook()}`.trim(), intent: 'followUp' };
        if (kind === 'unsure') return { text: sayOne(cast.takeYourTime), intent: 'followUp' };
        if (analysis.feeling) return { text: sayOne(cast.feelingLines[analysis.feeling]), intent: 'feeling' };
        // Anything else is not taking up the offer: answer it as small talk and offer something fresh.
      return fallback(analysis);
      }
      const question: QuestionDef | undefined = cast.questions.find((q) => `q:${q.id}` === pending);
      if (!question) return { text: sayOne(cast.smalltalkLines.statement), intent: 'followUp' };
      const branch = question.free || kind === 'yes' && question.yes.length === 0 ? 'other' : kind;
      const list = question[branch].length > 0 ? question[branch] : question.other;
      return { text: sayOne(list), intent: 'followUp' };
    };

    const fallback = (analysis: Analysis): Said => {
      let intent: ChatIntent = 'unknown';
      let text: string;
      if (analysis.feeling) { text = sayOne(cast.feelingLines[analysis.feeling]); intent = 'feeling'; }
      else if (analysis.follow === 'laugh') { text = sayOne(cast.smalltalkLines.laugh); intent = 'smalltalk'; }
      else if (analysis.follow === 'ack' || analysis.follow === 'yes' || analysis.follow === 'no') { text = sayOne(cast.smalltalkLines.ack); intent = 'smalltalk'; }
      else if (analysis.question) text = sayOne(cast.smalltalkLines.question);
      else text = sayOne(cast.smalltalkLines.statement);
      const hook = rng() < 0.85 ? offerHook() : '';
      return { text: hook ? `${text} ${hook}` : text, intent };
    };

    /* Knowledge: if the message names a thing in the world (or is a clear question about one), answer that. */
    const an = detectedIn.analysis;
    const skipForCrew = detectedIn.intent === 'crew' && !!detectedIn.subject;
    const personalPreference = !!an && /^(?:do you like|what(?: is|s) your favou?rite)\b/.test(an.flat);
    const hit = an && !personalPreference && on('knowledge') && options.knowledge && detectedIn.intent !== 'bye' && detectedIn.intent !== 'thanks' ? findKnowledge(an) : null;
    const hitIsCrewOpinion = !!hit && skipForCrew && (hit.qtype === 'what' || hit.qtype === 'who') && hit.cards[0]?.kind === 'crew';

    const toldAspects = (card: KnowledgeCard, told: readonly string[]): KnowledgeAspect[] => ASPECT_ORDER.filter((x) => card.facts[x] && !told.includes(x));

    /** Say a card's fact in this person's voice, according to how well they know the subject. */
    const serveKnowledge = (hitIn: KnowledgeHit): Said => {
      const cfg = options.knowledge!;
      const voice = cfg.voice ?? DEFAULT_KNOWLEDGE_VOICE;
      const tone = ctx.tone;
      const fill = (list: Record<'family' | 'wry', readonly string[]>, extra: Pools): string => say(pickFrom(list[tone].length > 0 ? list[tone] : list.family, rng), extra);
      const [card, second] = hitIn.cards as [KnowledgeCard, KnowledgeCard | undefined];
      conv.topic = null;
      conv.lastTopicLabel = card.name;
      const base = knowledgeBase();
      void base;
      if (second && hitIn.qtype === 'compare') {
        const pickFact = (c: KnowledgeCard): string => c.facts.stats ?? c.facts.what;
        conv.card = null;
        return { text: fill(voice.compare, { entity: [card.name], entityB: [second.name], fact: [`${card.name}: ${pickFact(card)}`], factB: [`${second.name}: ${pickFact(second)}`] }), intent: 'knowledge' };
      }
      const stance = stanceFor(card, ctx.self.id);
      const expert = expertFor(card, ctx.self.id, ctx.others);
      const wanted = ASPECTS_FOR[hitIn.qtype];
      const deep = hitIn.qtype === 'how_beat' || hitIn.qtype === 'how_use' || hitIn.qtype === 'why';
      const pools = (fact: string): Pools => ({ entity: [card.name], fact: [fact], expert: [expert?.name ?? 'someone'] });
      const factFor = (aspects: readonly KnowledgeAspect[]): { aspect: KnowledgeAspect; fact: string } => {
        for (const aspect of aspects) { const f = card.facts[aspect]; if (f && aspect !== 'secret') return { aspect, fact: f }; }
        return { aspect: 'what', fact: card.facts.what };
      };
      const finish = (text: string, aspect: KnowledgeAspect | null): Said => {
        conv.card = { id: card.id, told: aspect ? [aspect] : [] };
        let out = text;
        const rest = aspect ? toldAspects(card, [aspect]).filter((x) => x !== 'secret' || tier !== 'new') : [];
        if (rest.length > 0 && !conv.pending && rng() < 0.45 && out.length < 230) {
          out = `${out} ${fill(voice.closer, pools(''))}`;
          conv.pending = 'more';
        }
        return { text: out, intent: 'knowledge' };
      };
      if (stance === 'outside') {
        if (expert) { conv.card = null; return { text: fill(voice.refer, pools('')), intent: 'knowledge' }; }
        const { aspect, fact } = factFor(['what']);
        return finish(fill(voice.leadRumor, pools(fact)), aspect);
      }
      if (stance === 'familiar' && deep && expert) {
        const { aspect, fact } = factFor(['what']);
        return finish(fill(voice.referDeeper, pools(fact)), aspect);
      }
      // Familiar with a subject that has an expert: the basics only. With no expert around, share whatever the card says.
      const { aspect, fact } = factFor(stance === 'familiar' && expert ? wanted.filter((x) => x !== 'how' && x !== 'why').concat('what') : wanted);
      return finish(fill(stance === 'expert' ? voice.leadOwn : voice.leadGeneral, pools(fact)), aspect);
    };

    /** "Tell me more" about the card they just explained: the next part they have not told yet. */
    const serveCardNext = (): Said => {
      const card = knowledgeBase()?.index.byId.get(conv.card!.id);
      if (!card) { conv.card = null; return { text: sayOne(cast.noTopic), intent: 'followUp' }; }
      const left = toldAspects(card, conv.card!.told);
      const next = left.find((x) => x !== 'secret') ?? (tier !== 'new' ? left.find((x) => x === 'secret') : undefined);
      if (!next) {
        const held = left.includes('secret');
        return { text: held ? `${sayOne(cast.topicDeflections)} ${offerHook()}`.trim() : `${sayOne(cast.topicExhausted)} ${offerHook()}`.trim(), intent: 'knowledge' };
      }
      conv.card = { id: card.id, told: [...conv.card!.told, next] };
      conv.lastTopicLabel = card.name;
      const again = toldAspects(card, conv.card.told).some((x) => x !== 'secret' || tier !== 'new');
      let text = say(`<fact>`, { fact: [card.facts[next]!] });
      if (again && rng() < 0.5) { text = `${text} ${sayOne(cast.moreOffers)}`; conv.pending = 'more'; }
      return { text, intent: 'knowledge' };
    };

    let said: Said;
    if (hit && !hitIsCrewOpinion) {
      conv.pending = '';
      said = serveKnowledge(hit);
    } else if (a && conv.pending && (a.follow === 'yes' || a.follow === 'no' || a.follow === 'unsure' || a.follow === 'ack' || a.follow === 'laugh' || a.feeling || (detected.intent === 'unknown' && !a.follow && !matchTopic(a.flat, topics)))) {
      said = answerPending(a);
    } else {
      conv.pending = '';
      if (a?.follow === 'pronoun' && conv.lastSubjectId && !detected.subject && (detected.intent === 'unknown' || detected.intent === 'story')) {
        const earlier = ctx.others.find((o) => o.id === conv.lastSubjectId);
        if (earlier) detected = { ...detected, intent: 'crew', subject: earlier };
      }
      if (a?.follow === 'andYou' && (detected.intent === 'unknown' || detected.intent === 'story')) detected = { ...detected, intent: 'howAreYou' };

      if (a && (a.follow === 'why' || a.follow === 'more') && !STRONG.has(detected.intent) && detected.intent !== 'crew') {
        const topic = currentTopic();
        said = conv.card ? serveCardNext() : topic ? serve(topic) : { text: sayOne(cast.noTopic), intent: 'followUp' };
      } else {
        const topic = a && !STRONG.has(detected.intent) && detected.intent !== 'crew' ? matchTopic(a.flat, topics) : undefined;
        if (topic) said = serve(topic);
        else if (a && detected.intent === 'unknown') said = fallback(a);
        else said = classic();
      }
    }

    if (detected.intent === 'crew' && detected.subject) conv.lastSubjectId = detected.subject.id;
    // Anything but a card answer ends the card thread, so "tell me more" follows what was just said.
    if (said.intent !== 'knowledge') conv.card = null;

    // Now and then they ask you something back, which makes the next answer part of the conversation.
    if (on('questionsBack') && !ctx.oneShot && !conv.pending && said.intent !== 'bye' && said.intent !== 'thanks' && said.intent !== 'confide' && said.intent !== 'smalltalk' && !said.text.endsWith('?') && said.text.length < 210 && rng() < 0.3) {
      const fresh = cast.questions.filter((q) => !conv.asked.includes(q.id));
      if (fresh.length > 0) {
        const q = pickFrom(fresh, rng);
        said = { ...said, text: `${said.text} ${say(q.ask)}` };
        conv.pending = `q:${q.id}`;
        conv.asked = [...conv.asked, q.id].slice(-6);
      }
    }

    return { text: said.text.replace(/\s+/g, ' ').trim(), intent: said.intent, subjectId: detected.subject?.id, conv, usedEventKey };
  }

  /** Answer one message. Re-rolls to avoid repeating anything in `recent`. */
  function replyToIntent(detected: DetectedIntent, ctx: ChatContext, rng: () => number, recent: readonly string[] = []): ChatReply {
    let result = converse(detected, ctx, rng);
    for (let attempt = 1; attempt < 6; attempt += 1) {
      if (result.text && !recent.some((r) => r === result.text || result.text.startsWith(r))) break;
      result = converse(detected, ctx, rng);
    }
    return result;
  }

  /** Understand `message` and answer it. */
  function composeReply(message: string, ctx: ChatContext, rng: () => number, recent: readonly string[] = []): ChatReply {
    return replyToIntent(detectIntent(message, ctx.others), ctx, rng, recent);
  }

  function proactiveLine(kind: ProactiveKind, ctx: ChatContext, rng: () => number): string {
    const voice = cast.voices[ctx.self.id] ?? cast.fallbackVoice;
    return sentence(pickFrom(cast.proactiveLines[kind], rng), ctx, poolsFor(ctx, voice.own), rng).replace(/\s+/g, ' ').trim();
  }


  return { detectIntent, replyToIntent, composeReply, proactiveLine, cast, on };
}

export type ChatEngine = ReturnType<typeof createChatEngine>;
