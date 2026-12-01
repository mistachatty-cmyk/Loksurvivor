# Twists

Rare mid-run moments, planned once per run from their own rng (`seed + 0x7a11`), so no other roll shifts. Data/tuning: `src/game/data/twists.ts`; engine: `updateTwists`, `tapRelay`, `tapWorldMoment` in `engine/world.ts`; render: `drawTwists` in `render/draw.ts`.

- **Wanted** (v0.48.0): needs a live revenge bounty (`RunScreen` passes `wantedEnemyIds`). Spawns that enemy marked, 3x hp, 1.15x size; killing it bursts coins and counts toward the bounty as normal.
- **Gamble Gate**: ~30% of runs. Stand in the ring for 1s: for 20s enemies spawn with 1.5x hp and each defeat drops doubled coins (extra coin value capped at 250 per run). Expires after 18s if ignored.
- **Rhythm Relay**: ~30% of runs. Tap the ring within 150ms of its 700ms pulse, 8 times: +25% damage and 15% faster cooldowns for 15s. Off-beat taps are used up but cost nothing.
- **Heist Bot**: a Lok Bot (`data/lokBots.ts`, behavior `thief`): fast, 3-4 taps, drops a 70-coin bag on the last tap.

Backlog (see plan): Cursed Chest, Trade Wagon, Gravity Flip, Low-Rez Glitch, Coin Tide, Echo Wave, Mirror Match, Cover Drone, Crew Surprise Visit, Daily Weird Rule.
