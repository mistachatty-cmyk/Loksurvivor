# Lok Bots

Rare tap-only runners. Data: `src/game/data/lokBots.ts` (records, ladder, caps). Engine: `engine/world.ts` (`updateLokBots`, `tapLokBot`, bounce physics in `updatePickups`). Render: `drawLokBots` and the coin streaks/shadows in `drawPickups` (`render/draw.ts`). Input: `RunScreen` `bot` pointer mode (never counts toward the double-tap dash).

- A run has a bot ~40% of the time (own rng `seed + 0xb07`, so no other roll shifts). One at a time, crosses in ~6-9s from a random direction.
- **Coin Pinata Bot**: tap 15-25 times; each tap bursts coins by `TAP_COIN_LADDER` (2, 3, 5, ... 30); the last tap rains 160 bouncing coins + 3 gems. Coins are 1 cred each, well under `LOK_BOT_RUN_CRED_CAP` (400), and `PICKUP_CAP` (600) bounds the screen.
- **Fuse / Zap Bot** (`bomb`): drop timed blasts / shocks (ring telegraph, hurt only if you are inside when it goes off).
- **Sour Coin Bot** (`poison-coin`): drops `poison-coin` pickups with a warning ring; never magnetized; picking one up hurts and poisons for 4s.
- **Brew Bot / Splash Bot** (`splash`): bottle buffs (haste, big, power, invisible) on one random enemy / all enemies in a radius, 8s, max 40 buffed.
- Art is a placeholder (`blobRig`, recolored). Replace `rig`/`palette` when the Lok Bot design lands.

Backlog: more variants and worlds, bots on the hideout, bounty tie-ins, bot lines in chat, obstacle collisions for coins, achievements.
