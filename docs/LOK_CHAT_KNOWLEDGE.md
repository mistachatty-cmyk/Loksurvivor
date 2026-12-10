# LOK Chat knowledge: answering what was asked (v0.43.0)

Crew now answer questions about the game world from **fact cards**, in their own voice, with no runtime model and no network.
This doc is the design, what we took from the external review (`docs/LOK_CHAT_GEMINI_BRIEF.md` -> Gemini's answer) and what we changed.

## How it works
1. **Cards** (`packages/lok-chat/src/knowledge/types.ts`): `KnowledgeCard { id, kind, name, aliases, domains, facts{what,how,where,why,stats,secret}, related, terms }`.
   One sentence per fact (<= 200 chars). Closed world: a character only ever says what a card says.
2. **616's cards are generated from the game's own data** (`src/game/data/knowledgePack.ts`), built on the first question, so they never drift:
   enemies (lore -> what, role/behaviour/traits -> counter-play `how`, wave tables -> `where`, hp/speed -> `stats`), factions, weapons
   (description, kind -> tip, damage/cooldown), areas (description, district, who spawns), crew (role, room, boost), chronicles (summary, first passage, key intel
   as the friend-only `secret`). `knowledgeOverrides.ts` adds nicknames and hand-written tips. Currently ~345 cards.
3. **Finding the subject** (`entities.ts`, `search.ts`): longest-name-first entity linking over names and aliases (a leading "the" is ignored; shared names
   resolve by question type); game nouns feed the typo-repair vocabulary ("cabnet rot"); for a real question with no name, a small BM25 over the cards, accepted only if
   confident, clearly best and covering most of what was asked.
4. **Question type** (`questionType.ts`): compare, how_beat, how_use, where, why, who, what -> which fact answers it.
5. **Who knows what** (`KnowledgeProfile`, `KNOWLEDGE_PROFILES`): `expert` subjects answer fully (and tell the secret to friends), `familiar` ones give the basics and send
   you to an expert for the how/why, anyone else refers you ("That is Cinder's territory") or, if the expert is not among the rescued crew, shares it as a rumour.
   Cards carry a `domain` (machines, streets, water, digital, stage, sky, nature, bosses, lore, general); a test requires an expert for every one.
6. **Voice** (`KnowledgeVoice`, `DEFAULT_KNOWLEDGE_VOICE`): frames per tone around the fact (`<entity>`, `<fact>`, `<expert>`). Facts are never mixed across cards.
7. **In `converse()`**: if the message names a thing in the world (or is a clear question about one) it is answered **before** pending questions, topics and intents, so
   "any advice for the foghorn" is not swallowed by the generic advice template and a new question breaks out of "did you eat today?". Exception: "what do you think of
   <crew member>" still gets the authored opinion. "Tell me more" (or yes to "want more?") steps through what/how/where/why/stats; the secret waits for friends.
8. Switch: feature `knowledge` ("Knows the world" in Settings). Off = nothing is looked up and no pack is built.

## Safety
- Replies use only card text, the card's canonical name and a crew member's name from the cast: never any substring of the player's message. Saved state is
  `ConvState.card = { id, told[] }`, ids only. A canary test feeds unique tokens (and `<script>`) and asserts nothing appears in replies or saved state.
- The game's own text still contains words the chat must not repeat (the banned naming word, "killing ground", "kills"); `soften()` rewrites them before any fact is stored, and
  `validateKnowledgePack` fails the build on any banned word (proper nouns like "Digitized Damned" are allow-listed by exact name).
- No guessing: below the confidence threshold the engine does not answer from a card (a false "I don't know" beats a confident wrong answer).

## What we took from the Gemini review, and what we changed
Adopted: entity linking + BM25 (no embeddings), question-type detection, closed-world composition, per-character domains with referrals, breaking out of a pending
question, card follow-ups on the affinity ladder, secret = friends, canary/echo tests, golden-question and latency gates.
Changed: **cards are built at runtime from the game data** instead of a committed JSON (no 100 KB payload, can never be stale; the pack function is lazy);
**no general-world pack yet** (phase 4: needs a human review pipeline); voice frames are generic per tone with the person's own `own` voice kept for scenes (per-person
frames are a later authoring pass); spoiler gating by discovery is not built (needs live discovery facts in `buildContext`); Gemini's example replies invented mechanics
(e.g. "splits on death") that are not in our data, so every claim here is derived from a real field.

## Quality gates (`src/game/knowledge.test.ts`, `packages/lok-chat/src/knowledge.test.ts`)
Pack valid and kid-safe; every card asked by name from three different people is answered (>= 93%, currently all); experts vs generalists; typos and nicknames;
unanswerable questions are not answered from cards; no echo/save of typed text; deterministic and fast (< 15 ms average per message); switch off = nothing.

## Adding knowledge
New enemy/weapon/area/crew/chronicle: nothing to do (cards come from the records); give an enemy a `faction`, `role` and `behavior` and its counter-play line follows.
Nicknames, tips, secrets: `knowledgeOverrides.ts`. New subject: add it to `DOMAIN_BY_GROUP` and make sure a profile in `KNOWLEDGE_PROFILES` is expert in it.
New app: pass `knowledge: { pack, profiles }` to `createChatEngine`.

## Not done yet
List questions ("which enemy teleports?"), per-person voice frames, discovery spoiler gates, the general-world pack, richer `how` text for factions, searching the
lokserver-knowledge doc as cards, a UI chip showing who to ask.

## Ecosystem authoring (0.55.0)

Survivor now compiles an additional reviewed catalog from
`artifacts/survivor-616/src/game/data/ecosystemKnowledge.ts`. These entries
cover connected games, tools, account and collection services. Descriptions
refer to established project concepts and do not assert live uptime or feature
availability. Party capacity is derived from the existing shared directory;
the Queens N Kings destination comes from the vendored invite registry.

For future content:

1. Add one catalog record with a stable ID, name, aliases, short factual
   clauses, related IDs, source reference and review date. Prefer verified
   manifest or directory fields for changing facts.
2. The package-level `compileKnowledgeCatalog` merges packs and rejects
   duplicate IDs and missing review metadata; `validateKnowledgePack` checks
   references, unsafe text, ambiguous names and fact length.
3. From the game folder run
   `node --import tsx scripts/export-ecosystem-knowledge.ts` to refresh
   `docs/LOK_CHAT_ECOSYSTEM_CATALOG.md`. Use `--check` to detect stale output.
4. Run game and shared chat suites. Add a golden question for new question
   types, not a separate engine branch for each game.
5. A consumer of @lok/chat can compose other reviewed packs using the same
   compiler, without importing Survivor cast data. The related-question helper
   returns canonical prompts, never user text. The active Survivor UI exposes
   two related cards when available.

No runtime web requests or LLM calls are required. Unverified multiplayer
details, pricing, availability and current releases should not be invented.
