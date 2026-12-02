# Twists

Rare mid-run moments, planned once per run from their own rng (`seed + 0x7a11`), so no other roll shifts. Data/tuning: `src/game/data/twists.ts`; engine: `updateTwists`, `tapRelay`, `tapWorldMoment` in `engine/world.ts`; render: `drawTwists` in `render/draw.ts`.

- **Wanted** (v0.43.39): needs a live revenge bounty (`RunScreen` passes `wantedEnemyIds`). Spawns that enemy marked, 3x hp, 1.15x size; killing it bursts coins and counts toward the bounty as normal.
- **Gamble Gate**: ~30% of runs. Stand in the ring for 1s: for 20s enemies spawn with 1.5x hp and each defeat drops doubled coins (extra coin value capped at 250 per run). Expires after 18s if ignored.
- **Rhythm Relay**: ~30% of runs. Tap the ring within 150ms of its 700ms pulse, 8 times: +25% damage and 15% faster cooldowns for 15s. Off-beat taps are used up but cost nothing.
- **Heist Bot**: a Lok Bot (`data/lokBots.ts`, behavior `thief`): fast, 3-4 taps, drops a 70-coin bag on the last tap.

- **Cursed Chest** (v0.43.40, ~20%): the curse is shown first (Heavy Boots -15% speed, Thin Gems half xp, Glass Skin +30% damage taken). Stand in the ring 1s: loot box + 120 bouncing coins, curse for 45s.
- **Trade Wagon** (~15%, from 60s): parks 25s; tap buttons while within range: Heal 30 cred (+40% hp), Level 60 (a free level-up), Gems 20 (+25% of the next level). Never spends more than you have.
- **Gravity Flip** (~20%): 8s, non-boss enemies are pulled toward where you stood when it started.
- **Echo Wave** (~20%): 15s, each hit queues one echo 1s later at 50%; echoes never echo; max 60 pending.
- Plans for these draw rng after the first batch, so existing seeds keep their earlier twists. None run in Coin Mayhem or hunt maps.

Backlog (see plan): Low-Rez Glitch, Coin Tide, Mirror Match, Cover Drone, Crew Surprise Visit, Daily Weird Rule.
