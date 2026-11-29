# LOK Chat: how it works today, and the question for review

Hand this whole file to Gemini (or any reviewer). It is self-contained. Section 9 is the prompt to paste with it.
Written 2026-11-29 for 616 Survivor v0.42.9 (knowledge retrieval was built from this review in v0.43.0: see `docs/LOK_CHAT_KNOWLEDGE.md`). Everything below is real and tested in the repo; nothing is aspirational unless marked.

## 1. What LOK Chat is
LOK Chat is the in-game messenger of **616 Survivor**, a browser survivor game set in a fictionalized Grand Rapids ("616"). You rescue
crew members, they live in a hideout, and you can message any of them. There are 20 crew members, each with a distinct voice
(a market stall keeper, a bell-tower keeper, a rooftop painter, a ferryman, an archivist who is a process, and so on).
It is built as a reusable plugin (`@lok/chat`, `packages/lok-chat`) so other apps in the LOK ecosystem can mount the same engine with their own cast.

## 2. Hard constraints (non-negotiable)
1. **No LLM and no network at runtime.** Pre-revenue: no per-message cost, works offline, free. Replies are authored text + rules + live facts.
2. **Deterministic given a seed** (so every behaviour is unit-testable).
3. **Player text is matched, never stored or echoed.** Saved state is only ids and counts. Nothing a player types can come back out of the game.
4. **Kid-safe.** No profanity, sexual content, gore, drug/alcohol punchlines, real-world politics. A banned-word scan runs over every authored string and thousands of rendered replies.
5. **Device-local.** Conversations live in `localStorage`; no accounts needed. No telemetry of what players type.
6. Every feature has two switches (the app's manifest and the player's Settings). Off means nothing is generated, stored or shown.
7. Browser game on phones: code size and runtime cost matter (the matching runs on every message; keep it a few ms).

## 3. Architecture in one picture
```
player text ──▶ normalize ──▶ [understanding: synonyms → typo repair] ──▶ analyze + intent rules ──▶ converse()
                                                                                     │
 live facts (room, weather, hour, last run, pet, tone, affinity, thread state, events) ┘
                                                                                     ▼
              pending-question answer │ follow-up (why/more) │ topic match │ fallback by feeling/shape │ classic intent template
                                                                                     ▼
                         expandTemplate({a|b}, <slot>) ──▶ reply text + new ConvState ──▶ (maybe split into 2 bubbles) ──▶ UI
```
Files (all under `packages/lok-chat/src` unless noted):
- `engine.ts` — `createChatEngine(cast, {features})` → `detectIntent`, `replyToIntent`, `composeReply`, `proactiveLine`. Pure helpers: affinity tiers, `quickReplies`, `splitReply`, `typingMs`, `chooseProactive`.
- `talk.ts` — `analyze(flat)`: what a message is *like* (question?, short?, feeling, follow-up kind: why/more/yes/no/unsure/andYou/laugh/ack/pronoun) and `ConvState`.
- `understanding.ts` — synonym folding, typo repair (edit distance 1 toward a vocabulary built from the cast's own rules), negation detection.
- `template.ts` — the template expander: `{a|b|c}` random branch, `{3*a|b}` weighted, `<slot>` pool fills; plus `generateCrewLine` for a person's own voice.
- `store.ts` — device-local threads (messages, affinity, intents asked, `ConvState`, unread), `#hideout` channel, scene memory, event log; `normalizeLokChat` accepts any junk from storage.
- `actions.ts` — `sendToAlly`, `startProactive`, `runScenes`, `sendToGroup`, `recordEvent`, typing delays.
- `scenes.ts`, `moods.ts`, `harness.ts` (transcript tests), `validate.ts` (`validateCast`), `features.ts`.
- `react/` — the window and launcher (`LokChatWindow`, `LokChatLauncher`).
- 616's authored content: `artifacts/survivor-616/src/game/data/lokChat*.ts`, `crewVoices.ts`, `crewStripLines.ts`; the cast is assembled in `src/game/chat/cast.ts`.

## 4. How a message is answered (the real order in `converse()`)
1. **Understand.** Lowercase, strip punctuation, cap 200 chars. If `understanding` is on: fold synonyms ("exhausted"→"tired"), repair typos ("tierd"→"tired"; swaps from 4 letters, wrong letter from 5, missing/extra from 6, never real word→other word), keep negation ("not tired" is not a feeling). Names of other crew are matched on the raw text.
2. **Intent.** An ordered list of regexes (`INTENT_RULES`: bye, thanks, confide, joke, run, pet, weather, advice, howAreYou, work, room, greet, story). First match wins; a second cheap match (greet/thanks/howAreYou/weather) is answered too. If another crew member is named and the intent is not "strong", the intent becomes `crew` (their authored opinion of that person).
3. **Conversation state** (`ConvState`, saved per person): current topic + depth, a pending question the character asked, per-topic depth, last 6 questions asked, last person discussed, last topic label.
4. **Answer, first match wins:**
   - a **pending question** from them gets a yes/no/unsure/feeling/free-text reaction (authored `QUESTIONS`, ~8);
   - **"why / tell me more / go on"** goes one layer deeper on the current topic;
   - a **keyword topic** (shared topics: city, food, music, fear, enemies, gear, sleep, friends, dreams, the past, plus reactions like compliment/teasing/sorry/"are you real"; and 1–3 personal topics per crew member, e.g. Nyx → walls, the roof; Mama Jo → the kitchen, the table) unless a strong intent applies;
   - otherwise a **fallback by shape**: a feeling gets an empathic line ("I am so tired"), laugh/ack get small talk, a question gets an honest "I don't know", a statement gets an acknowledgement, then an **offer** of a topic ("Want to hear about the shop?");
   - or the **classic intent template** (greet, how are you, work, room, run, pet, weather, advice, thanks, bye) filled from live facts, or their own voice lines for "story/joke".
5. **Depth ladders.** Topics have 3 layers: layer 1 for anyone, layer 2 unlocks at "friend" (12+ affinity points), layer 3 at "close" (40+). A stranger asking "why" gets "that one has another chapter, ask me again once we know each other better". Affinity rises with new topics, follow-ups and feelings; nonsense earns nothing.
6. **They ask back** ~30% of the time (a question from `QUESTIONS`), which becomes the pending question; the next short answer is understood.
7. **Memory callbacks.** Friends' greetings may mention the last cleared/failed run, a new crew member, or the last topic (event log: capped structured events, each used once).
8. **Moods.** A daily mood per person (bright, steady, tired, restless, wistful) from `hash(person, day)` colours the `<mood>` word and some greetings.
9. **Polish.** Re-roll up to 6 times to avoid repeating any of their last 12 lines; long replies sometimes arrive as two bubbles; typing delay depends on length and the person's temperament; quick-reply buttons adapt (Yes/Not really/Not sure while a question waits, "Tell me more" while a topic has layers).

## 5. Beyond one-to-one
- **`#hideout` channel:** the crew talk to each other. ~33 authored scenes (pair-specific, or by weather/time-of-day/after-run outcome) plus one scene for every authored opinion in `CREW_RELATIONS`; 1–3 play per local day, seeded by the day. The player can write in the channel and 1–3 people answer.
- **Proactive messages:** after a finished run, after 3 days away, good morning/evening to friends; at most one per person per 6 hours.
- **Strip chatter:** one-way lines when you walk up to a crew member in the hideout, now weather/hour-aware.

## 6. Authored content size (616)
20 crew voices (openers/topics/closers/wry/own pools each); ~12 shared topics × 3 layers; ~25 personal topics × 3 layers; 8 questions; ~150 synonyms; 33 scenes; 8 moods words/openers; confidences (2 per person); opinions between crew; run/proactive/feeling/small-talk lines. Every line is hand-written English.
Game data that exists but the chat does **not** currently use as knowledge: `data/lore.ts` (chronicles), ~150 enemies, ~83 weapons, ~218 characters/skins, 27 areas, passives, upgrades, discoveries, `docs/lokserver-knowledge.md` (the shop host's knowledge). There is no wiki in the repo today.

## 7. Quality gates already in place
`validateCast` (banned words, template markup, unknown slots, confidences, topics per person, scene speakers); transcript harness over every crew member × both tones × 3 closeness levels (fallback ≤ 20% per run, < 8% average; no repeats; replies < 480 chars); a noisy-typing script (≤ 25% fallback, < 12% average); depth gates (strangers stay on layer 1, close friends reach layer 3); browser tests of the window. Current fallback rate on the standard script is about 2%.

## 8. What is wrong / what we want
Honest weaknesses:
1. **Answers are about the character, not about the question.** Ask "what does the Afterimage Choir do?" or "how do I beat the Cabinet Rot?" or "what is the Monroe Strip?" and the crew member answers with a topic or small talk. They have no access to the game's own knowledge, so they cannot actually *answer*.
2. Matching is keyword/regex; it cannot tell *what* is being asked about, only roughly the genre of message.
3. Replies are mostly assembled from fixed lines, so the same question tends to get a generic answer even if phrased with real specifics.
4. No sense of "what you know" vs "what they know": every character should know different things, in their voice.

**Goal:** when the player types a message, the character should *respond to what was actually asked*, in their own voice, as if they had access to a knowledge base like a wiki of the whole game world (enemies, weapons, areas, lore, shop, crew, tips), and ideally some general real-world knowledge, **without** a runtime LLM, without per-message cost, and without letting player text come back out. Think retrieval + templates + curated, pre-built knowledge, not generation.

Ideas we have thought of but not evaluated (please critique, add better ones):
- A build-time **knowledge base** compiled from existing game data (enemies, weapons, areas, lore, tips) into compact fact cards, searched locally at runtime (BM25/TF-IDF over a few thousand short cards, or tiny on-device embeddings), then phrased by the character's voice via templates.
- **Entity linking** (spot "Cabinet Rot", "Monroe Strip", item/enemy names including nicknames and typos) and **question-type detection** (what is / how do I / where / who / why / compare / recommend) to choose an answer template.
- **Per-character knowledge ownership** (the arcade repairman knows machines and the Neon Arcade; the locksmith knows doors; everyone knows basics), plus "I don't know, but ask X" referrals, which are also true to character.
- **Curated real-world facts** (a build-time pull from vetted sources, reviewed, kid-safe, stored as static JSON) rather than live internet access at runtime. Update by shipping new data.
- **Honest limits**: a character should say what they do not know, and never invent facts about game mechanics.

## 9. The prompt to give Gemini (paste this under the file)
> You are a senior conversational-systems engineer. Read the attached document, "LOK Chat: how it works today", completely.
>
> Context: it describes a shipped, tested, **rule-based** in-game chat where 20 characters answer the player in distinct voices. The hard constraints in section 2 are non-negotiable: **no LLM and no network at runtime, no per-message cost, deterministic and unit-testable, player text never stored or echoed back, kid-safe, device-local, phone-friendly.** Do not propose running an LLM or calling a search API on the player's device. Build-time or offline use of AI to *author* data is allowed if the output is reviewed and shipped as static data.
>
> Goal: make characters **respond to what the player actually asked**, in their own voice, as if they had access to a wiki of the whole game world (enemies, weapons, areas, lore, tips, shop, crew) and some general knowledge, without runtime AI.
>
> Please produce, in this order:
> 1. **Diagnosis.** From the document, the 5 most important reasons responses feel off-topic or generic today, ranked, with evidence from the described pipeline.
> 2. **A concrete architecture** for retrieval-grounded replies that fits the existing pipeline (insertion point in `converse()`, what replaces or extends the intent regexes, how it interacts with topics, depth/affinity, moods and the pending-question mechanism). Include: the knowledge-card schema (fields, size budget), how cards are generated from existing game data at build time, the local search method with a justified choice (BM25/TF-IDF vs small embeddings vs hybrid) including bundle size and per-message latency on a mid-range phone, entity linking and question-type detection design, and the answer-composition templates that keep the character's voice.
> 3. **Per-character knowledge** design: who knows what, referrals ("ask Otis about that"), confidence levels and honest "I don't know" behaviour, and how to stop invented facts.
> 4. **General-world knowledge** without runtime internet: a curation pipeline (sources, licensing, kid-safe filtering, review step, update cadence), the data format, and how it is kept clearly separate from game facts.
> 5. **Safety**: how to keep player text from being echoed or stored, how to prevent retrieval from surfacing unsafe or wrong content, and what automated tests would prove it.
> 6. **Evaluation plan**: a question set format, metrics (answer relevance, groundedness, voice consistency, fallback rate, latency), thresholds, and how to run them as deterministic unit tests.
> 7. **A phased roadmap** (smallest shippable first), each phase with files/modules to add, estimated authored-data volume, risks, and how to switch it off.
> 8. **Ten example exchanges** (player question → character reply) showing the target quality for different characters and question types, including one the character *cannot* answer.
> Be specific and opinionated; prefer the simplest approach that works. Flag any assumption you had to make. Format the answer as Markdown with the section numbers above, so it can be handed back to the engineer who will implement it.
