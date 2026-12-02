# LOK Chat as an ecosystem plugin (`packages/lok-chat`)

- The engine, store and actions are game-agnostic in `@lok/chat`; 616 supplies a `ChatCast` (`src/game/chat/cast.ts`)
  and binds a runtime in `src/game/chat/runtime.ts`. `engine/lokChat.ts`, `state/lokChatStore.ts`, `state/lokChatActions.ts`
  are thin re-exports so old imports keep working. Do not put 616 imports in the package.
- Cast-dependent rules live inside `createChatEngine(cast)`; pure helpers (affinity, quickReplies, splitReply...) are top-level.
- Every feature has a switch: manifest `lokChat.features` AND the player's setting (`src/lib/lokChatSetting.ts`, Settings > LOK Chat).
  `chat:false` gates the messenger and everything on it; `strip` stands alone. A new feature = add to `ChatFeature`,
  `CHAT_FEATURES`, the Settings strings in `en.json` (`lokChat.settings.feature.<key>.*`) and a test that off means nothing happens.
- New content must pass `validateCast` and the transcript gates in `lokChat.test.ts`; add personal topics in
  `data/lokChatTopics.ts` / `data/lokChatTopicsCrew.ts` (3 layers each).
- v0.42.8: scenes (`pickScenes`/`runScenes`, once per local day), group `#hideout` (`sendToGroup`), moods (`moodOf`), event log (`recordEvent`, callbacks), strip lines. Scenes use names only (no pronouns). Group replies are one-shot (`ctx.oneShot`).
- The window/launcher live in `@lok/chat/react`; 616's `ui/LokChat.tsx` is a thin wrapper (strings from `lib/lokChatStrings.ts`, rig portraits via `renderAvatar`). Tailwind v4 needs `@source '../../../packages/lok-chat/src/react'` in `src/index.css` or the window loses its styles. The package TSX imports `* as React` so classic-JSX consumers (tsx run from another package) work.
- v0.43.0 knowledge: `packages/lok-chat/src/knowledge/*` + 616's cards generated lazily from game data in `data/knowledgePack.ts` (`soften()` rewrites banned words in game text, `KNOWLEDGE_ALLOWED_NAMES` for real proper nouns). Knowledge runs BEFORE pending/topics/intents in `converse()` (crew-opinion questions excepted). Every card domain needs an expert in `KNOWLEDGE_PROFILES` (test). Details: `docs/LOK_CHAT_KNOWLEDGE.md`.
- Open: scenes/group/moods/memory log (roadmap phase B),
  presence, reactions, then the community gate. The vendored SDK manifest schema needs a `lokChat` entry.
- Docs: `docs/LOK_CHAT.md` (spec + onboarding), `docs/LOK_CHAT_ROADMAP.md` (plan).

## Bounties (v0.43.35)
Bounty engine is pure and seeded by run key (`data/bounties.ts`), design in `docs/LOK_BOUNTIES.md`. The Digi Bounty Chief is a chat contact outside `ALLIES` (`CONTACTS`); chat people in HubScreen = rescued crew + contacts. Offers ride `ChatMessage.offer`; the `offers` feature switch gates offers and autopsy chips. Hunt maps and Coin Mayhem are later phases.
