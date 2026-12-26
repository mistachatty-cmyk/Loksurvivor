<!-- LOK-DEPLOYMENT-APPROVAL:START -->
## Deployment approval - read on every visit

Eric's current rule (2026-11-29), for every AI: build and test, then ask for confirmation before deploying the finished batch. Read [DEPLOYMENT_POLICY.md](DEPLOYMENT_POLICY.md) before work and again before publishing. No production/preview deployments, promotions, release tags or publishing workflows without fresh, explicit approval for this batch. Earlier permission does not carry forward. "Continue", "push" and "merge" do not mean "deploy". Coordinate updates as a group; keep automatic deployments off. This rule supersedes older shipping instructions. This policy-only rollout authorizes GitHub notes/guards, not an app deployment.
<!-- LOK-DEPLOYMENT-APPROVAL:END -->

# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

When the user says **“Pullcheck,” read `docs/PULLCHECK.md` before inspecting pull requests**. It lists old PR branches that must be skipped during routine review.

**Docs index: `docs/README.md`.** The full list of every game asset is `docs/ASSETS.md` (generated: after adding or renaming content run `pnpm exec tsx scripts/export-asset-catalog.ts ../../docs/ASSETS.md` from `artifacts/survivor-616/`; a test fails when it is stale).

## What this repo is

A pnpm workspace monorepo. The only real product is **"616 Survivor"**, a browser
beat-em-up/survivor game (Vampire-Survivors-like) set in a fictionalized Grand
Rapids ("616"), at `artifacts/survivor-616/`. The other workspace packages are
scaffolding, not shipped product:
- `artifacts/api-server` — Express skeleton, health-check route only, not wired to the game.
- `artifacts/mockup-sandbox` — a shadcn/ui component preview sandbox, not shipped.
- `lib/*` — Drizzle ORM + OpenAPI codegen scaffolding, unused by the game (empty schema/spec).

Do not confuse `/home/user/Loksurvivor` (capital L) with `/home/user/loksurvivor`
(lowercase) if both exist on disk — the lowercase one is the real, actively
developed clone with commit history; the capitalized one is a stale duplicate
stuck on the initial import commit.

## Cost discipline — mandatory for every AI

We are pre-revenue, so data and AI usage must stay minimal. **Read `docs/LOK_COST_DISCIPLINE.md` before building** (procedural SVG/CSS art only, no new network or image cost, cached shared feeds, no runtime LLM calls, no subagent fan-out unless asked, read docs/memory before searching, batch tool calls). Memory: `.agents/memory/cost-discipline.md`.

## Naming rule — never use “signal”

**“Signal” is prohibited.** Do not introduce it in player-facing copy, theme
or palette names, character/enemy/ability names, ids, CSS classes, test ids,
comments, documentation, or new code. This is a permanent creative constraint.

Choose a specific alternative that fits the context instead: `beacon` for a
broadcast/navigation idea, `pulse` for rhythm or energy, `relay` for routing,
`static` for interference, `frequency` for radio texture, or an original
contextual name. Do not perform broad historical renames unless a task asks for
them; this rule governs all new and edited work.

## Commands

Run from the repo root unless noted:
- `pnpm install` — install all workspace deps.
- `pnpm run typecheck` — typechecks every workspace package (`tsc --build` for
  library refs, then each `artifacts/*` package's own `typecheck` script).
  Run this after any data/type change — the codebase is heavily typed, so
  most content mistakes (a malformed `CharacterDef`, a bad `UnlockRule`, etc.)
  surface here immediately.
- `pnpm run build` — typecheck, then build every package. Note:
  `artifacts/mockup-sandbox` requires a `PORT` env var to build/dev and will
  fail without it — this is a pre-existing quirk of that package, unrelated
  to the game; if you just need the game to build, run the survivor-616
  commands directly instead (below).
- `pnpm test` (from `artifacts/survivor-616/`) runs the game's `node:test`
  suites — engine, data and audio-studio tests, ~174 cases. Run it alongside
  `typecheck` after any engine or data change. The script globs
  `src/**/*.test.ts` (see `package.json`), so **a new `*.test.ts` file is
  picked up automatically** — nothing else to wire up. (This used to be a
  hardcoded file list in the `test` script; a file left off it ran locally
  but never in CI, silently. If you ever see the test script name files
  explicitly again, that regression is worth fixing the same way.) Note the
  hand-built fixtures in `world.test.ts`: an enemy literal there must set
  *every* `EnemyActor` field (a missing `invisibleUntil`/`ghostUntil`
  silently disables contact damage, because `w.now >= undefined` is false).
  The only other package with tests is `packages/auto-l10n` (`pnpm --filter
  @lok/auto-l10n test`, plain `node:test`). Don't add a second runner as a side
  effect of an unrelated task.

For the game itself, run from `artifacts/survivor-616/`:
- `PORT=5173 BASE_PATH=/ pnpm dev` — Vite dev server. `PORT` and `BASE_PATH`
  fall back to `5173` and `/` when unset (which is why the Vercel build, whose
  build command passes neither, works); set them explicitly to pick a free port.
- `PORT=5173 BASE_PATH=/ pnpm build` — production build (`dist/public/`).
- `pnpm typecheck` — just this package.

There is no automated visual/gameplay test suite. Verify changes by running
`pnpm typecheck`, then playtesting via `pnpm dev` (a headless browser +
screenshots works well for this from an agent context — see any recent
commit's description for the manual-verification pattern used).

## Architecture (`artifacts/survivor-616/src/game/`)

The whole game is **data-driven by design** — this is the load-bearing rule,
stated in `types.ts`'s header comment: *"Adding a character, enemy, area,
ally or upgrade means adding a record — never editing the simulation loop."*
Content changes (new character, enemy, weapon, area, ally, upgrade) should
almost always be a new entry in `data/*.ts`, not a change to `engine/world.ts`.

- `engine/world.ts` — the entire simulation (`stepWorld`, ~2300 lines): fixed
  timestep, spatial-hash-grid collision, waves, endless-mode chunk streaming
  and dungeons. `damageEnemy()` is the single choke point all player-caused
  damage flows through (crit/lifesteal, splash damage, etc. all hook in
  there). `World.cycle.phase` (0..1) is the day/night clock, advanced once
  per frame in `stepWorld` — pure function of `w.now` (run-elapsed ms), never
  wall-clock time.
- `engine/math.ts` — shared collision/geometry helpers (`resolveCircleBox`,
  `circleHitsBox`, `createRng`, etc.), reused by both the sim and the renderer.
- `engine/chunks.ts` — endless-mode procedural chunk generation (obstacle
  placement per chunk `variant`); has its own size/weight tables that must
  stay in sync with any new `ObstacleDef` kind (see below).
- `data/characters.ts`, `data/enemies.ts`, `data/areas.ts`, `data/weapons.ts`,
  `data/evolutions.ts`, `data/passives.ts`, `data/progression.ts` (allies,
  hub rooms, discoveries, level-up upgrades), `data/ambient.ts` (non-combat
  background actors), `data/factions.ts` (named enemy rosters) — all
  plain-record content.
- `data/authoring.ts` — shared content-authoring helpers, used across
  `characters.ts`/`enemies.ts`/`areas.ts` rather than duplicated per file:
  - `palette(seed)` fills a full `SpritePalette` from the 4 colors that
    actually vary per record (`ink`/`body`/`bodyDark`/`accent`);
    `accentBright`/`skin`/`glow` default to `accent`/`body`/`accent` and are
    only worth overriding when a record wants them visibly distinct (most
    humanoid characters do, most enemies don't). Existing records were not
    mass-migrated to it — use it for new ones, hand-write the full object
    only when every field genuinely differs.
  - `squadWave(seed)` builds a `WaveDef` that spawns an entire faction's
    roster (see `data/factions.ts` below) together each spawn tick — the
    ergonomic path to "a bigger group" instead of typing out `enemyId` +
    `group: [...]` by hand and risking an id typo nothing catches. See
    "Spawning a larger group" below.
- `data/factions.ts` — registry of named enemy rosters (`Afterimage Choir`,
  `Cabinet Rot`, etc.). An enemy's own `faction` field and every
  `squadWave()` roster are checked against this registry by
  `factions.test.ts`, so a typo on either side fails the test suite instead
  of silently drifting. (A `WaveDef.faction` label — the flavor string shown
  on a wave banner — is looser and *not* checked here: it's fine for one
  burst of a single enemy id to be labeled with a faction name for mood, the
  way `back-alley`'s corner-cutter wave is labeled "Afterimage Choir" without
  corner-cutter itself belonging to that faction.) Adding a new faction means
  adding one `FactionDef` here, not touching the engine.
- `sprites/rigs.ts` — procedural pixel-rig factories (`humanoidRig`,
  `quadrupedRig`, `blobRig`). Characters/enemies are built from a handful of
  parameters (height, width, `bulk`/`hunched`/`seated`/`hood`/`cap`/etc.), not
  hand-authored sprite sheets — extend a factory's options for new
  silhouettes rather than hand-placing `SpritePart`s.
- `render/draw.ts` (`renderWorld`) / `render/sprite.ts` (`drawRig`) — 100%
  Canvas2D, no WebGL, no sprite sheets, no bitmaps in the render path
  (radial-gradient lighting, a hand-rolled shadow-polygon caster, procedural
  rectangle sprites). Screen-space overlays (vignette, damage flash, the
  minimap) are drawn after `ctx.restore()` at the end of `renderWorld`, once
  the camera transform is popped.
- `RunScreen.tsx` — the run loop tying engine + renderer + level-up/pause/
  reel UI together; owns the fixed-timestep loop (`FIXED_STEP`/`MAX_SUBSTEPS`).
- `state/metaStore.tsx` — persistent meta-progression (`localStorage` key
  `survivor616.meta.v1`): unlocks, bestiary, currencies, rescued allies.
  `effectiveStats()` applies permanent ally-boost totals on top of a
  character's base stats — every `BaseStats` field must be a concrete number
  (not optional) or this arithmetic produces `NaN`.

### Enemy `behavior` and `traits` are orthogonal, not alternatives

`EnemyDef.behavior` (`chase`/`charger`/`spitter`/`drifter`/`flanker`/
`shockwave`/`prowler`/`lookout`/`current`/`ringer`/`wraith`/...) selects the
per-frame movement routine in `updateEnemyAI` in `world.ts` — this is a
`switch` with one case per behavior, `chase` being the implicit default when
a behavior has no case.

`EnemyDef.traits` (`teleportMs`, `ghostMs`, `shiftMs`/`shiftScale`,
`burstSpeed`, `swayRadius`/`swayMs`, `revealMs`) are checked *before* that
switch and apply regardless of which `behavior` is selected: any behavior
can teleport periodically (`teleportMs`), go briefly untargetable
(`ghostMs`), or pulse its collision radius (`shiftMs`/`shiftScale`). Despite
`EnemyBehavior` also listing `teleporter`/`ghost`/`shifter` as literal
values, no case in the switch handles them — they read as pure labels and
fall through to `chase`. **Don't set `behavior: 'teleporter'` expecting a
teleport effect; set `behavior: 'chase'` (or any real movement behavior) and
add `traits: { teleportMs: ... }` instead.** Every existing enemy that
teleports/ghosts/shifts follows this pattern — e.g. `spiral-moth` is
`behavior: 'flanker'` with `traits: { teleportMs: 4200, ghostMs: 520 }` — so
grep `enemies.ts` for `traits:` before inventing a new combination.

`ringer` and `wraith` are the two behaviors that *do* fully own an enemy's
movement (constant orbit around the player, and invisible-then-orbiting
respectively) — pairing a `swayRadius` trait with a different behavior does
nothing, since only the `ringer`/`wraith` switch cases read it.

### Spawning a larger group

A `WaveDef` already spawns more than one enemy per tick, two ways that
compose:
- `burst` — copies spawned together each time the wave's `ratePerSec` credit
  fires.
- `group` — additional enemy ids spawned alongside `enemyId` in the *same*
  tick, one of each per `burst` copy.

So `{ enemyId: 'a', burst: 3, group: ['b', 'c'] }` spawns 9 enemies per
tick (3 of `a`, 3 of `b`, 3 of `c`), not 3. `formation`
(`ring`/`wedge`/`wall`/`escort`/`pincer`/`file`/`bait`) then places that
tick's whole batch geometrically around the player instead of stacking them
on one point — see `formationPositions` in `world.ts`.

For a *named* group (a faction's whole roster arriving together, not an ad
hoc id list), use `squadWave()` from `data/authoring.ts` instead of writing
`enemyId`/`group` by hand — it pulls the roster from `data/factions.ts`, so
adding a member to a faction automatically makes every `squadWave()` call
for that faction spawn one more enemy, and `factions.test.ts` catches a
roster id that no longer exists. `squadWave`'s own `burst` still means
"copies of the whole roster," same multiplication as above.

### Cross-cutting rules to respect when adding an `ObstacleDef` kind

Adding a new obstacle kind touches several exhaustive/lookup structures at
once — confirmed by hitting each of these both when `vending-machine` and
later `server-rack` (Null Sector, see null-sector.md) were added: `types.ts`
(`ObstacleDef['kind']` union), `world.ts` (`OBSTACLE_WEIGHT_PROFILES` sets HP
and movability variant together — an entry with no `hp` reads as
indestructible; movability comes from `propProfile()`'s `propVariant`
mapping, not a separate pushable-kinds list — plus any per-kind branch in
`damageBreakable` for on-destroy effects), `draw.ts` (`OBSTACLE_COLORS`, and
*both* the light-source list and its shadow-exclusion counterpart if it
glows — they're two separate `.includes([...])` filters that must stay in
sync), and `chunks.ts` (the `sizes` record is an exhaustive
`Record<ObstacleDef['kind'], ...>` for endless-mode chunk generation, even if
the kind isn't added to `KINDS`/the per-variant weight tables).

### Adding an enemy, checklist

1. `data/enemies.ts` — new `EnemyDef`: pick a real `behavior` for movement
   (default to `chase` if none of the specialized ones fit) and layer
   `traits` on top for teleport/ghost/shift, per the section above. Use
   `palette()` from `data/authoring.ts` unless every color genuinely differs
   from its default.
2. If it belongs to a named group, either add its id to an existing
   `FactionDef.roster` in `data/factions.ts`, or add a new `FactionDef` —
   don't just set `faction: '...'` on the `EnemyDef` to a string that isn't
   registered; `factions.test.ts` will fail.
3. Reference the new enemy id from at least one `AreaDef.waves` entry (by
   hand, or via `squadWave()` for a whole faction) — an enemy nothing spawns
   is dead content.
4. `pnpm typecheck` (catches a malformed `EnemyDef` or a `WaveDef.enemyId`
   that doesn't type-check) and `pnpm test` (catches a `faction`/roster typo
   and any `world.test.ts` fixture affected).

### Adding an area, checklist

1. `data/areas.ts` (or a themed sibling file spread into `AREAS`, like
   `areas-2x.ts`) — new `AreaDef`: `bounds`, `obstacles` (existing
   `ObstacleDef['kind']` values unless you're also doing the cross-cutting
   work below), `waves`, `unlock`. Chain `unlock: { kind: 'clearArea', areaId: '<previous>' }`
   to the area that should precede it, or `{ kind: 'default' }` only for a
   true entry point.
2. Add a `DISCOVERIES` entry in `data/progression.ts` if `discoveryId` is
   set — the id is a plain string, not validated by the type system, so a
   typo there silently shows no discovery text in the UI.
3. If introducing a new ally rescue, add the `AllyDef` in `data/progression.ts`
   before setting `rescueAllyId`.
4. `pnpm typecheck` then `pnpm dev` and playtest the new area's wave
   pacing — `durationSec` and `ratePerSec` values aren't checked for being
   survivable by anything automated.

### Durable decisions in `.agents/memory/`

Read these before touching the areas they cover — they record *why*, not
just *what*, so the reasoning doesn't need to be re-derived:
- `survivor-616-art-assets.md` — user-supplied reference art in `public/art/`
  must never be shown raw in a UI card/panel (only the procedural rig may
  represent a character; scene photos are fine as backdrops directly).
  Also: never fabricate real artist/licensing claims — the soundtrack only
  plays the player's own local audio files.
- `endless-mode-engine.md` — why dungeons are centered on the player's entry
  position, why chunk obstacles lose their visual `kind` (inferred from
  dimensions in `draw.ts` instead), and the endless-mode difficulty caps
  (`hpMult` ≤ 1.7, spawn rate ≤ 3.2/s) — any new difficulty multiplier must
  be composed *inside* those `Math.min()` calls, never stacked on top.
- `rts-mechanics-roadmap.md` — before building any character ability that
  casts, then drag-selects a result, then issues a follow-up command
  (RTS-shaped, multi-step, stateful across input frames), read this first:
  it's neither a `DashSkillDef` kind nor an `UltimateDef.effect` (both are
  proven poor fits, see `zero-day-freeze-throw.md`), and reuses concrete
  pieces (the `PointerMode` extension pattern, world-space box selection,
  the DOM marquee overlay) that already exist rather than re-deriving them.
- `artiste-draw-dodge.md` — read before changing Artiste's Draw control,
  polyline bounds, or dodge resolution. It records why the live mark is an
  SVG pointer overlay while the completed route is a short world-space
  canvas trail, and why cancelled/too-short marks never consume cooldown.
- `sector-command-design.md` — read before touching Sector Command (the
  dev-gated RTS/campaign mode) or anything it hooks into: why captured units
  are excluded at `damageEnemy()` and not just at targeting, why `commanded`
  is separate from the allymaker's `convertedUntil`, the mobile rule that the
  movement stick and the RTS pointer grammar never share a pointer-down, and
  the Tier 2/3 economies that are typed but deliberately unbuilt.
- `hideout-interactables.md` — read before adding a hideout prop, pet play verb, choice event or anything else that
  pays a reward in the hideout: every payout must go through `engine/hideoutRewards.ts` (daily caps, rare limits), and
  idle events are a chip on the strip, never a pop-up.
- `MEMORY.md` — index/entry point for the above.

## LOK universe, store and gsix.online sync

616 Survivor is the reference implementation of the shared LOK platform
contract. The full guide is `Lok-EcoSystsem/LokToken EcoSystem/LOK_PLATFORMS.md`
(source of truth); this section is the 616-side checklist. **When you change
content or lore here, do the matching sync as part of the same update.**

- **Cards / palettes / auras / hats / celebrations changed** -> from
  `artifacts/survivor-616/`: `pnpm exec tsx scripts/export-lok-registry.ts <outDir>`
  and apply the SQL to the shared project (prices only seed new items; live
  `lok_catalog` prices win). Palettes are LokToken-only (`LOKTOKEN_ONLY_KINDS`
  in `src/lib/lokStoreCatalog.ts`).
- **Cards or character/enemy/ally/LokPet rigs changed** -> the hub LokDex draws
  them from `artifacts/survivor-616/scripts/export-lokdex-art.ts`
  (`node --import tsx scripts/export-lokdex-art.ts <Gsixhub>/apps/hub/public/lokdex/survivor616.art.json`),
  next to `export-lokdex-catalog.ts` for names/rarity. Procedural rigs only,
  never `public/art` sheets.
- **Achievements added or reworded** -> from `artifacts/survivor-616/`:
  `node --import tsx scripts/export-achievements-catalog.ts <Gsixhub>/apps/hub/lib/achievements/catalog-survivor616.json`
  so the hub's Achievements page lists them (unlocks themselves report from
  `src/lib/lokAchievements.ts`, kept in a localStorage ledger because 616 computes
  achievements and never stores when they were earned).
- **Lore changed** (`src/game/data/lore.ts`) -> run
  `pnpm exec tsx scripts/export-public-lore.ts <outDir>` and copy
  `survivor616.lore.json` to `Gsixhub/apps/hub/content/lore/` so
  survivor.gsix.online's lore (gsix.online/games/survivor616) stays the same lore.
  `--check <file>` tells you whether the hub copy is stale. The hub page uses
  this game's own palette (read from `src/index.css`), so a theme change
  carries over on the next export.
- **Patch notes changed** (every version bump, see "Versioning") -> from
  `artifacts/survivor-616/`: `pnpm exec tsx scripts/export-public-updates.ts public/lok-updates.json`.
  The hub reads that file live from `https://survivor.gsix.online/lok-updates.json`
  for gsix.online/games/survivor616 (the "Updates" page), so nothing is copied
  into Gsixhub. `src/game/data/publicUpdates.test.ts` fails if you forget.
- **SDK** lives in `lib/lok-universe` and is **vendored: never edit it here**.
  Change `Lok-EcoSystsem/universe-sdk` and run its `sync-sdk.sh`.
- Platform manifest: `artifacts/survivor-616/lok.universe.json`.
- Future games follow the same pattern (manifest, publisher, public lore).

## LOK ecosystem

Shared plugins, conventions and tooling: `docs/LOK_ECOSYSTEM.md` (catalog `docs/lok-plugins.json`, status `docs/ECOSYSTEM_STATUS.md`). `pnpm lok:check` validates every app manifest (also in CI), `pnpm lok:new-app <name>` scaffolds a new app on the plugins, `pnpm lok:status` reports plugin use. New plugin = a row in `packages/lok-ecosystem/src/catalog.ts`.

## LOK Chat

Crew chatter and LOK Chat run on the `@lok/chat` plugin (`packages/lok-chat`, spec `docs/LOK_CHAT.md`, roadmap `docs/LOK_CHAT_ROADMAP.md`, memory `.agents/memory/lok-chat-plugin.md`). New crew content goes in the 616 cast (`data/lokChat*.ts`) and must pass `validateCast` and the transcript gates; every feature has a manifest + player switch.

## Crash reports

Crashes are captured by LokErrorReport (`packages/lok-error-report`, spec in `docs/LOK_ERROR_REPORT.md`, memory `.agents/memory/lok-error-report.md`). In dev they are written to `docs/errors/`; check `docs/ERRORS.md` (`pnpm errors:docs`) for known crashes.

## Localization

Player-facing text goes in `artifacts/survivor-616/src/locales/en.json` and is
shown with `t('some.key')` (outside React) or `useT()` (in components) from
`@/lib/i18n`. Keys are typed, so a typo fails `pnpm typecheck`. **Never edit the
other language files for new text**: the Auto-translate GitHub Action fills them
in after you push. Add invented nouns to `glossary` in `l10n.config.json` so they
are not translated. The game defaults to "Match my device" (browser/phone language,
followed live); Settings has a Language picker to pin another. Details and gotchas (including that Google
Translate is unreachable from the Claude sandbox): `.agents/memory/localization.md`.

## Versioning

Every update bumps the version in `artifacts/survivor-616/src/game/data/changelog.ts`
(`CHANGELOG`, whose last entry is `CURRENT_VERSION`). Format is `major.middle.patch`:
- Minor updates and hotfixes bump the **last** number (`0.10.0` -> `0.10.1`).
- After the last number reaches 9 it rolls over and the **middle** number goes up
  (`0.10.9` -> `0.11.0`). Rules for the first number are still to be decided.
- The existing changelog already runs through v0.10.0 — continue from the latest
  entry rather than restarting at 0.0.0. Never reuse a version (`changelog.test.ts`).

## Game skills (every AI)
Always apply the `game-craft-director` and `web-game-architect` skills for all visual, shader, UI, procedural asset and engine work. Start with `lok-game-pipeline`, which says what else to load. They live in `.claude/skills/`; tools without skill loading should read those SKILL.md files directly. Repo rules and deployment approval still win.

<!-- LOK-BEACON:START (managed by scripts/add-beacon.mjs in Lok-EcoSystsem) -->
**Beacon first (Eric, 2026-12-26, every AI):** before starting work, read `docs/BEACON.md` and make sure there is a place to write notes. If either is missing, set it up from [the template](https://github.com/mistachatty-cmyk/Lok-EcoSystsem/blob/main/docs/templates/BEACON.md) first; it is one short file. When you finish, update the card if something moved and leave a short handoff: done, not checked, open. **Bypass:** skip the setup when Eric says "skip setup", when something live is broken, or when your tool can't write files; do the work and leave one line saying it was skipped and why. Never put Eric's exact words, personal details about anyone, codes, passwords or private links in a repo or a card. Deployment approval and the usage guard still rule. Details: [LOKMESH.md](https://github.com/mistachatty-cmyk/Lok-EcoSystsem/blob/main/docs/LOKMESH.md).
<!-- LOK-BEACON:END -->
