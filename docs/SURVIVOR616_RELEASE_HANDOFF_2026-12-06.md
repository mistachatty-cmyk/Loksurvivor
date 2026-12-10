# Survivor 616 — December 5–6 release handoff

**Local candidate: 0.44.0.** Owner: current Survivor 616 quality pass (issues #419 and #179).
Repository: `mistachatty-cmyk/Loksurvivor`. Branch: `fix/s616-original-art-handoff`.
Base: `62f8def` (merged PR #418). Status: prepared for review, not published or deployed.

## Included versions

All seven accepted versions are retained as successive commits in this branch, with their
version history, source, tests and detailed audit notes. The experimental replacement
character sprites are deliberately excluded. Existing base character artwork, palettes,
selection and saved designs are retained; there are no replacement-skin registrations
or experimental release entries in this candidate.

| Version | Commit | Included work and detailed report |
| --- | --- | --- |
| 0.43.41 | `dc48ada` | [Rare, spaced-out Walk/Hideout encounters, responsive character scale, controller level/navigation fixes](SURVIVOR616_WALK_CONTROLLER_AUDIT_2026-12-05.md) |
| 0.43.42 | `52c0c2c` | [Player journey, companion guidance and controller coverage](SURVIVOR616_PLAYER_JOURNEY_AUDIT_2026-12-05.md) |
| 0.43.43 | `640ae65` | [Collection navigation, deterministic combat and save protection](SURVIVOR616_COLLECTION_COMBAT_RELIABILITY_AUDIT_2026-12-05.md) |
| 0.43.44 | `3c4e3f2` | [Horde throughput, companion readiness, cosmetic fixes](SURVIVOR616_PERFORMANCE_COMPANION_COSMETICS_2026-12-06.md) |
| 0.43.45 | `60a7888` | [Lok Party input ownership, pause and safe exit](SURVIVOR616_LOK_PARTY_CONTROL_AUDIT_2026-12-06.md) |
| 0.43.46 | `8ed4be0` | [Lok Party round synchronization and durable reward recovery](SURVIVOR616_LOK_PARTY_RECOVERY_2026-12-06.md) |
| 0.44.0 | branch tip | Original-art character animation pass, portrait and combat rendering optimization, Forge/Studio editing improvements |

The existing in-game version, asset catalog and exported update feed are synchronized.
Earlier commits remain available to inspect or bisect individually.

## 0.44.0 — character performance and expression, without replacing art

The twelve original operators below now have eight-frame authored idle loops and a
four-frame 280 ms attack clip (including wind-up, action and return to resting pose).
Motion is built from the original rig's pixels, not replacement models or new skins.
Existing sprite geometry, pixel height, hitbox, palette, weapon timings and damage
remain unchanged. Previously saved custom appearance projects retain their approval state.

| Character | Standing and movement | Fighting |
| --- | --- | --- |
| Shade | Slow guarded breath, hood/halo and head movement | Brace, directional void-slash reach, recoil |
| Queen Bee | Wing flutter and confident breathing | Hive release with wings opening |
| Lil Stinger | Curious cap/head glances | Swarm command and follow-through when the primary orb hits |
| Masky | Seated idle and whole-body glide | Symmetric pressure-pulse bracing and release |
| Llamasté | Calm breathing and nod | Lotus Hum exhale and hoof lift |
| Llamá Máma | Protective head movement and hoof shift | Stampede summon and forward posture |
| Llamá Overlòrd | Regal rise and measured hoof shift | Broad, braced elemental release |
| Glacier Warden | Controlled staff adjustment | Plant, lift and cast the staff |
| Rift Witch | Hand/channel motion | Two-sided arc wind-up and release |
| Finblum | Heavy stance and guard adjustment | Brace and heavy tide cast |
| Artisan Valor Prime | Deliberate tool adjustment | Stylus plant and recoil |
| The Foreman | Weight shift and raised hand | Mark a drop zone and recover |

Updated walk cycles preserve foot attachment rather than overlapping legs as the body
bobs. Head/face alignment follows the original geometry through walk, attack, hurt and
death; staff components follow the same displacement. Left-facing slow-path tint and
dissolve rendering now mirrors the same underlying motion as the cached renderer.
Arena guests hold the attack for its full window while movement and damage continue.
Primary aura ticks and orbit contacts start a pose without resetting an active attack or
interrupting hurt/death. Disabling effects motion suppresses the decorative idle
movement in the world; existing portrait reduced-motion and battery-saving behavior
is retained.

## Optimization

- Menu portraits no longer clear, repaint the shadow and redraw the rig on every display
  refresh when the selected frame has not changed. A deterministic 60 Hz, 10-second
  sample over twelve idle portraits selected 678 redraws out of 7,200 callbacks,
  a 90.6% reduction in draw work for that scenario, not a measured total-game FPS gain.
- Approved directional Studio art still selects the appropriate direction; ordinary
  rigs do not need the direction selection. Removed unused direction queries for
  base actors and made the direction table shared.
- Removed three temporary array slices per weapon fire while retaining the exact
  projectile, effect and follower weapon attribution rules.
- Cached clip bounds keep a character portrait's scale stable throughout the selected
  animation; world size and hitboxes are not changed.
- Previous 0.43.44 horde benchmark remains documented in its report; no new full-game
  frame-time or physical-device claim is made by this batch.

## Customization and editor

Existing Forge/Studio customization remains in place. Expanded selectable argyle tops,
split mantles and banded sleeves. A larger 672-pixel backing canvas and up to 620-pixel
workspace make the 48-by-48 logical grid easier to edit. Existing custom Forge designs
can be imported into editable directional Studio drafts with their original rig details
and palette. These projections are draft scaffolds, not final approved character art.
The logical grid and save format are unchanged; existing approval requirements still apply.

## Files to review

- `artifacts/survivor-616/src/game/sprites/characterMotion.ts` and its tests
- `artifacts/survivor-616/src/game/data/characters.ts`
- `artifacts/survivor-616/src/game/engine/world.ts` and its tests
- `artifacts/survivor-616/src/game/render/{sprite,draw,portraitFit}.ts`
- `artifacts/survivor-616/src/ui/RigPortrait.tsx`
- `artifacts/survivor-616/src/game/sprites/operatorDetail.ts`, `src/game/studio/v3Project.ts`
  and `src/ui/CharacterStudioV3.tsx`
- `artifacts/survivor-616/e2e/character-motion.spec.ts` and Studio editor browser tests

## Validation

- TypeScript no-emit: passed.
- Full unit suite: 1,594 passed, zero failed, including new animation geometry, frame
  gating, attachment, aura timing, guest movement and Studio-import regressions.
- Chromium: four targeted browser checks passed (native sprite pose review, 390 x 844
  run viewport, Studio brush/XY editing and directional copy/undo). Actual sprite
  output and phone run screenshots accompany the portable handoff.
- Main and public overlay production builds passed; existing large-chunk and source-map
  warnings remain. A development style resource warning was recorded during Chromium
  runs; no JavaScript page errors occurred in the phone-run check.
- Public updates regenerated (285 entries). Asset catalog, whitespace and no-emoji
  checks passed. No experimental replacement character art files, registry changes
  or version entries are present in the candidate.
- Physical Xbox, real iPhone Safari, and live two-device play are still unverified.

## Handoff and next actions

The included version series starts from the above base; review the branch against that
base rather than cherry-picking unrelated art experiments. To reproduce:

```sh
git checkout fix/s616-original-art-handoff
cd artifacts/survivor-616
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright test e2e/character-motion.spec.ts e2e/character-studio-v3.spec.ts
```

A portable incremental Git bundle, if accompanying this note, contains this branch's
commits and expects base `62f8def` to exist in the receiving repository. It can be
inspected with `git bundle verify <bundle-path>` and imported with
`git fetch <bundle-path> fix/s616-original-art-handoff:fix/s616-original-art-handoff`.

Next priorities: extend character-specific motion to more roster members while keeping
the original art language; test rare Walk/Hideout behavior with real phone rotation,
physical Xbox controllers and console browsers; profile canvas and frame-time at
high horde counts and low-power settings; test live two-device Lok Party and save
interruption recovery; review integrated browser flows. The 48-by-48 Studio editor can
later gain an optional higher-detail format only with explicit versioning, migration
and save-size testing. No such format migration is included here.

Do not publish, merge to a deployment branch, create a release tag, run a publishing
workflow, or deploy without the owner's explicit approval for this completed batch.
