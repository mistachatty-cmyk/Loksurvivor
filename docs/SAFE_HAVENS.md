# Neutrals, walk-alongs and Safe Havens

Built 2026-12-23. Rules live in `artifacts/survivor-616/src/game/engine/walkAlongs.ts`.

## The loop
1. Neutrals (frog, civilian, cat, bubble duck, drifting bubble) can be hurt and killed by enemies. Three death animations each. Some replacements run in.
2. Clear a level with one still alive: that kind can walk with you. The first one ever is named and asks to come (yes / not now).
3. Walk-alongs cannot be hurt and each has its own buff.
4. Clear a level where nobody died: the next run with a walk-along is empowered (glows, 1.5x).
5. Clear a level you had already beaten, with a walk-along: that level becomes a Safe Haven. Neutrals there cannot be hurt. Hidden achievement, shown as Unknown.

## My readings of the request (change any)
- "Not now" on the first one keeps it unlocked; it just is not equipped.
- A Safe Haven clear never grants the empowerment, or it would be permanent there.
- A finished run with a walk-along spends the empowerment, win or lose.
- Names (Puddle, Marlow, Biscuit, Waddles, Halo) are placeholders.

## Buffs (empowered in brackets)
Frog: 4 far experience drops every 6s (6). Civilian: heal 8% every 30s (12%). Cat: push enemies back every 12s (1.5x force and reach). Bubble duck: one-hit bubble, 25s recharge (16.7s). Drifting bubble: nearby enemies 18% slower (27%, wider).

- Indoor (roofed) levels have no neutrals, so they cannot unlock anything or become havens.

## To balance by playing
`NEUTRAL_HP` 6, hurt cooldown 3.5s, they run from close enemies, replace chance 50% (max 4 per run).

## Ideas not built
- Named walk-along memory: levels cleared together, a small hat or scarf at milestones.
- Haven marker on the map select, and a haven gets calmer street life.
- Rescued crew allies as walk-alongs.
- Unique kinds found only in one district (rat in the tunnels, pigeon on rooftops).
- Walk-along reactions: the frog croaks before an elite arrives, the cat looks at hidden finds.
- Hub achievements page: export the catalog so it keeps this one hidden.

## Keepers (0.67.6)
A haven can be switched Safe/Off in the walk-along panel (not during a run). Off + the walk-along that made it + clear + nobody lost = "Keeper of <level>". All of them = "Keeper of the City". Eligible levels: `data/keeperAreas.ts`. Keeper entries stay out of the Archive until the first haven.

Later: a special level opened by "Keeper of the City", with its own achievements (not designed yet).

## Still to do before main
- Translations of the new menu text (Auto-translate action).
- Hub achievements catalog export (hide secret and unlisted entries there too).
