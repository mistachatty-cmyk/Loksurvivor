# Classic (V1) maps overhaul (PLAN, not built)

Owner direction, 2026-11-28: the original maps are too small. "You walk 4 feet, you hit a wall." Overhaul every
classic map so it feels like a place to move through, not a box. Planned here; built later by Opus in its own
session. Nothing in this file is built yet.

## Why they feel tiny (measured)

- `AreaDef.bounds` is the full arena size in world units (`clampToArena` uses `bounds.w / 2` as the half width).
- The run camera shows `targetViewForWidth()` units across: **470 on a phone, up to 1,500 on a desktop or the
  Xbox browser** (`width * 0.78`, capped).
- Player speed is about 96 to 102 units a second (base stats in `data/characters.ts`).

| Map | Size (units) | Fits on one desktop screen? | Seconds from centre to the side wall |
| --- | --- | --- | --- |
| Monroe Strip | 900 x 620 | yes, all of it | about 4.5 |
| Fulton Back Alley | 620 x 780 | yes | about 3 |
| Rooftop Line | 1000 x 560 | yes | about 5 |
| Crystal Cellar | 700 x 700 | yes | about 3.5 |
| Siege on the Sanctum | 760 x 620 | yes | about 4 |
| Grand River Floodwall | 1040 x 660 | yes | about 5 |
| Old Market Hall | 920 x 680 | yes | about 4.5 |
| Neon Arcade / Overflow | 780 x 640 / 700 x 600 | yes | 3 to 4 |
| Northline Rail Yard | 1080 x 620 | yes | about 5.5 |
| Civic Plaza | 820 x 820 | yes | about 4 |
| Haven of the Bubs | 940 x 760 | yes | about 4.5 |
| Monroe Strip (Classic, 30 min) | 1100 x 760 | yes | about 5.5 |

(The `2x` and `4x` copies scale these; Flats, Lev Spire, Null Sector and Disco are already larger and are out of
scope unless they show the same problem.) On desktop and Xbox the whole arena is on screen at once, so there is
nothing to explore and the wall is always in view; on a phone it is better but still cramped.

## Goals

1. A map should take **20 to 40 seconds to cross** at base speed: roughly 3 to 5 screens wide on desktop.
2. Walls should be a **choice** (a place to make a stand), not the thing you hit by accident.
3. Every map keeps its identity: same district, landmark, story beat, waves and rescues.
4. No new image cost: procedural only (cost discipline), same renderer.
5. Wave pacing re-tuned for the bigger space, so it never feels empty (the Queens N Kings lesson: neither
   constant chasing nor an empty desert).

## The overhaul, per map (same recipe for each)

1. **Scale the arena** 2.5x to 3.5x on each axis (Monroe Strip 900 x 620 becomes about 2,600 x 1,800). Use one
   helper (`scaleArea(area, k)` in `data/authoring.ts`) so obstacles, landmark, player start, hostile entries and
   map pickups scale together. The 2x/4x variants then derive from the new base.
2. **Districts inside the map:** split each arena into 3 to 5 zones with their own mood (Monroe Strip: the strip
   itself, a parking lot, an alley spur, the variety store interior, a rooftop ramp). Zones are just obstacle
   clusters and ground patches (`authoredGroundTiles`), no new systems.
3. **Lanes and loops:** at least two loops around the landmark so kiting has routes; chokepoints between zones for
   making a stand. No dead-end corridors narrower than 3 enemy widths.
4. **Set pieces:** one interactive thing per zone (existing kinds: breakables, movable props, the boulder idea
   from the expansion plan, relays, caches).
5. **Soft edges:** the outer wall becomes a readable border (fence, river, barrier lights) with a few "peek" gaps
   that show the city beyond (decorations only). Optionally a gentle push-back zone 40 units before the wall so
   players feel the edge coming instead of slamming into it.
6. **Waves re-tuned:** spawn from the zone edges the player is not in, keep density per screen about the same as
   today (more enemies total, not more per screen), and let some waves roam between zones.
7. **Camera:** keep the current view widths; with bigger maps the minimap matters, so show it by default on these.
8. **World sound** already follows each map (`audio/worldSoundPlan.ts`); give each new zone its own accents.

## Rollout order

Monroe Strip first (it is where every run starts), then Fulton Back Alley and Rooftop Line (the opening chain),
then the rest in unlock order. Each map ships alone with a before/after screenshot, a timed crossing check and a
playtest note.

## Checks for the builder

- `pnpm typecheck`, `pnpm test` (area tests, faction tests), and a crossing-time test per map (pure: path length
  from start to each wall at base speed must be at least 10 seconds).
- `docs/ASSETS.md` regenerated; patch notes and version bump.
- Playtest on phone and desktop; endless-mode caps untouched (`endless-mode-engine.md`).

## Open questions (defaults marked PROPOSED)

- Keep the old small maps as a "Classic" toggle? PROPOSED: yes, under the existing Classic category, so speed
  runners keep their routes.
- Scale factor per map or one for all? PROPOSED: per map, 2.5x to 3.5x, chosen by the crossing-time target.
