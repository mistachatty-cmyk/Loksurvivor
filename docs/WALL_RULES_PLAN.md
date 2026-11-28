# Wall Rules: bounce, shock, cling, wrap, split (PLAN, not built)

Owner direction, 2026-11-28: enemies (and things you knock around) pile up stuck in corners and against walls.
Give them a way out, and turn walls into something you can build around: skills, relics or shop items that change
what happens when something hits a wall. Planned here; built later. Nothing in this file is built yet.

Reading of the request (PROPOSED, correct me if wrong): "the blocks" means the crowd of enemies and the props and
blocks you launch (boulder, glass and ice blocks, movable props). The rules below apply to both, and each says
which.

## Part 1: the base fix (always on, no item needed)

Today `clampToArena` simply holds an actor inside the walls, so a crowd being pushed toward a corner stacks there.

1. **Corner repel:** within about 60 units of a corner, add a gentle steering push along the wall toward open space
   (a few units a second, scaled by crowding). Enemies slide out of corners instead of stacking.
2. **Wall slide:** an enemy whose chase direction points into a wall keeps only the part of its motion along the
   wall, so it slides around instead of pressing.
3. **Unstick timer:** an actor that has barely moved for 1.5 seconds while touching two walls gets one small nudge
   toward the arena centre.
4. Knockback against a wall: today it stops dead. Base behaviour becomes a short soft bounce (20 percent of the
   speed back), so hits still read.

All four live in one place (`clampToArena` plus a small pure helper with tests), never per enemy.

## Part 2: Wall Rules (earned, bought or found)

Each rule is a record (`WallRuleDef`), data-driven like everything else: id, name, glyph key, what it affects
(`enemies`, `props`, `projectiles`), trigger (hits a wall at speed above X), effect, cooldown per actor, and how
you get it. Only one rule of each "family" can be active; up to two families at once (rule book below).

| Rule | Family | What happens when it hits a wall | Ideas for how you get it |
| --- | --- | --- | --- |
| **Rebound** | Bounce | Knocked-back enemies and launched props bounce off at 80 percent speed and keep dealing contact damage on the way back. | Starter relic, common. |
| **Live Wire** | Bounce | The wall is electrified: anything slammed into it is shocked (short stun plus chain damage to the nearest two) and bounced out. | Level-up evolution of Rebound plus any electric weapon. |
| **Magnet Wall** | Cling | Things cling to the wall for a moment, get pulled into it, then are fired back out toward the nearest enemy group like a cannon. | Relic from a boss chest. |
| **Wraparound** | Wrap | The wall is a portal: whatever hits it slides out of the opposite wall, keeping its speed (endless maps: the dungeon walls only). | LokShop item, rare. |
| **Fork Bomb** | Wrap | As Wraparound, but what comes out is split into three smaller copies (enemies split at one third health each and give no extra drops; props split into three fragments). | Evolution: Wraparound plus a "split" weapon. |
| **Echo Spawn** | Spawn | A launched prop that hits a wall leaves a short-lived copy that rolls back the other way (props only, so it can never flood the map with enemies). | Mission reward. |
| **Gravity Well** (extra idea) | Cling | Corners become small wells that pull enemies in and crush them together for splash damage every few seconds. | Relic, uncommon. |
| **Ricochet Rounds** (extra idea) | Bounce | Your projectiles bounce off walls once (or twice at max level) instead of vanishing. | Passive upgrade path. |
| **Firewall** (extra idea) | Hazard | Walls burn: anything slammed into them catches fire (damage over time). | Card in the Battle Deck. |
| **Cushion** (extra idea, defensive) | Soft | You bounce off walls instead of stopping, with a short speed boost, so the edge becomes a dash pad. | Character perk for movement characters. |

## Part 3: the rule book (balance rules, so it stays fun)

- **Families:** Bounce, Cling, Wrap, Spawn, Hazard, Soft. One rule per family; at most two families active.
- **No infinite loops:** every rule has a per-actor cooldown (about 0.6 s) and a speed floor below which nothing
  triggers; bounce speed always drops.
- **Spawn and split caps:** Fork Bomb and Echo Spawn obey the existing swarm ceilings (the 850 to 1000 enemy budget
  in `swarm-performance-2026-09-12.md`) and never multiply drops, so they cannot be farmed.
- **Bosses:** bosses ignore Wrap and Spawn rules and take reduced Bounce effects.
- **Endless mode:** open streets have no walls, so rules apply to dungeon and building walls and to large
  obstacles (cars, barriers). Difficulty caps in `endless-mode-engine.md` are untouched.
- **Feel:** each rule has its own hit sound in the SFX table, a matching haptic cue (`audio/hapticsMap.ts`), and
  a visible wall flash in the rule's colour, so the player learns what happened.
- **Dev Mode:** every rule toggleable on and off, including ones the player has not earned.

## How you get them (PROPOSED)

- Rebound: unlocked for everyone after the first boss.
- The rest: one from each source, so every system feeds it: a boss-chest relic (Magnet Wall), a LokShop item
  (Wraparound), a level-up evolution (Live Wire, Fork Bomb), a mission reward (Echo Spawn), a Battle Deck card
  (Firewall), a character perk (Cushion).
- Shown in a new "Wall Rules" page of the Bestiary-style rule book, with a short animated example each.

## Build order (for the builder)

1. Part 1 base fix, with pure tests (corner repel, slide, unstick, soft bounce).
2. `WallRuleDef` data plus the single hook in `clampToArena` and the knockback path; Rebound and Ricochet Rounds.
3. Live Wire, Magnet Wall, Wraparound.
4. Fork Bomb, Echo Spawn, Gravity Well, Firewall, Cushion, with the caps.
5. Rule book page, LokShop and deck entries, onboarding row, patch notes.
