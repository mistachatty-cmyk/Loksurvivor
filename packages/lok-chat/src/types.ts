/** Shared types for LOK Chat and the `ChatCast` an app supplies. */
import type { Feeling } from './talk';
import type { CrewVoice, Pools, Tone } from './template';

export type ChatFeature =
  | 'chat' | 'depth' | 'questionsBack' | 'twoBubbles' | 'proactive' | 'memory'
  | 'strip' | 'scenes' | 'group' | 'moods' | 'presence' | 'reactions' | 'understanding' | 'knowledge' | 'offers';

export type ChatIntent =
  | 'greet' | 'howAreYou' | 'work' | 'room' | 'crew' | 'run' | 'pet' | 'weather' | 'advice' | 'joke' | 'story'
  | 'confide' | 'thanks' | 'bye' | 'topic' | 'followUp' | 'feeling' | 'smalltalk' | 'knowledge' | 'unknown';

/** Intents answered from the shared templates (the rest have their own sources). */
export type TemplatedIntent = Exclude<ChatIntent, 'crew' | 'joke' | 'story' | 'confide' | 'topic' | 'followUp' | 'feeling' | 'smalltalk' | 'knowledge'>;

export type TimeBucket = 'morning' | 'afternoon' | 'evening' | 'night';
export type ProactiveKind = 'afterRunCleared' | 'afterRunFell' | 'welcomeBack' | 'morning' | 'evening' | 'tierUp';

export type MoodId = 'bright' | 'steady' | 'tired' | 'restless' | 'wistful';
export const MOOD_IDS: readonly MoodId[] = ['bright', 'steady', 'tired', 'restless', 'wistful'];

/** Something that happened that people may bring up later. Structured ids only, never player text. */
export type ChatEventKind = 'cleared' | 'fell' | 'rescued' | 'pet';
export interface ChatEvent {
  /** Stable key so the same thing is logged once (e.g. `cleared|monroe|123`). */
  key: string;
  kind: ChatEventKind;
  /** A name to say: an area, a person, a companion. */
  ref: string;
  at: number;
  /** How many times someone has brought it up. */
  used: number;
}

/** A short scripted exchange between people. `a`, `b` (and `c`) are filled from whoever is present. */
export interface SceneDef {
  id: string;
  /** Fixed people (in a, b order). Without it any two people can play it. */
  between?: readonly string[];
  when?: { weather?: readonly string[]; time?: readonly TimeBucket[]; run?: 'cleared' | 'fell' };
  lines: ReadonlyArray<{ who: 'a' | 'b' | 'c'; text: string }>;
}

/** A topic has layers. Layer 1 is for anyone, 2 opens at "friend", 3 at "close". One layer = a reaction. */
export interface TopicDef {
  key: string;
  /** How it reads in "Want to hear about <label>?". Empty for reactions. */
  label: string;
  pattern: RegExp;
  layers: string[][];
}

export interface QuestionDef {
  id: string;
  ask: string;
  /** Free-form questions react the same way to any answer. */
  free?: boolean;
  yes: string[];
  no: string[];
  unsure: string[];
  other: string[];
}

/**
 * Everything an app authors to give its characters a voice. `validateCast` checks it. Template
 * syntax is the crew-talk expander's: `{a|b}` branches, `<slot>` pool fills.
 */
export interface ChatCast {
  intentRules: ReadonlyArray<readonly [ChatIntent, RegExp]>;
  intentTemplates: Record<TemplatedIntent, Record<Tone, string[]>>;
  confideDeflections: readonly string[];
  /** Two or more personal lines per person, told once you are friends. */
  confides: Record<string, readonly string[]>;
  /** Opinions: `relations[speaker][subject]`. */
  relations: Record<string, Record<string, string>>;
  /** Built from the subject's role when two people have no authored opinion. */
  fallbacks: Record<Tone, readonly string[]>;
  proactiveLines: Record<ProactiveKind, readonly string[]>;
  runLines: Record<'cleared' | 'fell' | 'none', Record<Tone, readonly string[]>>;
  timeWords: Record<TimeBucket, readonly string[]>;
  voices: Record<string, CrewVoice>;
  fallbackVoice: CrewVoice;
  sharedPools: Pools;
  /** Words for each weather state an app can report. Unknown states fall back to the state name. */
  weatherWords: Record<string, readonly string[]>;
  moods: readonly string[];
  sharedTopics: readonly TopicDef[];
  topicsByPerson: Record<string, readonly TopicDef[]>;
  moreOffers: readonly string[];
  topicDeflections: readonly string[];
  topicExhausted: readonly string[];
  noTopic: readonly string[];
  hooks: readonly string[];
  noThanks: readonly string[];
  takeYourTime: readonly string[];
  lastRunCallbacks: readonly string[];
  lastTopicCallbacks: readonly string[];
  feelingLines: Record<Feeling, readonly string[]>;
  smalltalkLines: { laugh: readonly string[]; ack: readonly string[]; statement: readonly string[]; question: readonly string[] };
  questions: readonly QuestionDef[];
  /** Alternative words and phrases folded into the words the rules know (feature `understanding`): `{ tired: ['exhausted'] }`. */
  synonyms?: Readonly<Record<string, readonly string[]>>;
  /** Crew-to-crew scenes (feature `scenes`). */
  scenes?: readonly SceneDef[];
  /** Replies to an opinion when the other person has none authored, for opinion scenes. */
  sceneReplies?: readonly string[];
  /** Words and openers for each mood (feature `moods`). */
  moodWords?: Record<MoodId, readonly string[]>;
  moodOpeners?: Record<MoodId, readonly string[]>;
  /** What they say when they bring up something that happened (feature `memory`); `<ref>` is the name. */
  eventCallbacks?: Partial<Record<ChatEventKind, readonly string[]>>;
}
