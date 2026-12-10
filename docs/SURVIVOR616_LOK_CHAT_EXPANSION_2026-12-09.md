# Survivor 616 0.54.0 — Around the hideout

Owner: Codex. Local continuation of accepted 0.53.0 on fix/s616-gameplay-polish.
Scope: existing offline crew chat, guide cards and conversation UX. No character
art, rig, V2, gameplay balance, online player messaging or paid model changes.

## Implemented

- Reconnect the existing group conversation engine to the actual Survivor
  messenger, which previously exposed only a command input in the channel.
  One to three rescued crew/contacts reply; the group feature switch remains
  authoritative. Three no-typing shortcuts allow controller players to join.
- Conversation chips now pass saved topic, card and pending-question state.
  Follow-up selections retain their intent analysis; free-text guide chips
  flow through intent detection rather than becoming an unknown intent.
- Group replies retain detection analysis; a seeded Fisher-Yates shuffle
  replaces random comparator sorting.
- Four authored knowledge cards for the Paint Gallery, Chest Latch, LOK Chat
  and Neon Sleeve. Contextual chips expose last district or practical guides;
  failed-run autopsy prompts continue to take priority.
- Five additional pair scenes (Nyx/Sable, Pippa/Latch, Sarge/Mara,
  Constance/Mama Jo, Cinder/Theo) under existing once-daily scene rules.
- Per-contact transient drafts, own group message labeling, larger controls,
  reduced unwanted auto-focus on coarse pointers/controller navigation,
  restore selected row focus on mobile back, and disable repeat sends while
  the current response is arriving. Existing local save format unchanged.

## Verification

- 1,622 game tests passed; focused game/shared chat suite 99 passed before
  final added guide test, which also passed in the full suite.
- TypeScript passed. Game and public production builds passed; existing
  bundle-size and sourcemap diagnostic warnings persist.
- Gameplay feel checks passed. Architecture audit scanned 994 source files;
  prior unrelated random/DOM findings remain.
- Public changelog regenerated and validated. Added browser regression
  covering per-contact drafts and group shortcuts; existing group specs now
  have the expected input and message selectors. Playwright discovery only:
  no installed local Chromium and no physical phone/Xbox test this batch.
- No source publication, remote issue changes or deployment.

## Future fortnightly patch cycle

Review latest remote work before editing. Expand authored event reactions and
rare conversations, add room-specific dialogue and more discoverable help,
check controller and touch navigation on physical devices, and review
performance, progression and save safety. Preserve offline operation and
feature gates. No player-to-player chat without a separate explicit decision.
