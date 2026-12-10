# Survivor 616 — Collection, combat and reliability audit (continued)

Owner: Codex; continuation of issue #419. Pending version 0.43.43, based on local 52c0c2c (0.43.42), which includes 0.43.41. Source and deployment remain held under DEPLOYMENT_POLICY.md.

## Sequential pass

| Area | Finding / change | Limit |
|---|---|---|
| Main combat / challenge seeds | Lev Nanite Phantom flanking and Singularity Colossus particle rolls used ambient Math.random. Both now use the existing world RNG; the same-seed test failed before and passes after. No probability, damage, speed, or enemy-cap changes. | This is a regression for these enemy paths, not proof of full run playback parity across all devices/audio setups. |
| Endless HUD | The live minimap wrote the full profile through MetaProvider on every pointer move. Position now previews locally and commits once on release; canceled/lost capture clears the preview. The pause-map is a read-only display rather than offering dead drag and resize controls. | Physical phone touch capture and controller-specific HUD accessibility remain QA targets. |
| Roster / operator viewer | Trap focus in the dialog, return it to the launcher, and let range controls retain native arrow adjustment. Controller B recognizes suffix-close buttons across the app. | Actual Xbox, PlayStation and Switch browser input needs hardware. |
| Archive / threat dossiers | Threat cards had click-only activation, now focusable and keyboard/controller actionable, with bounded entry stagger. Detail modal has a name, 44px close target and consistent Back; focus returns to the selected card. | No enemy art or stats changed. |
| Lock Deck collection / card shop | Card details, matrix chart, and odds simulator have contained focus and explicit Back. Odds preview is still free and doesn't spend player currency. | No drop probabilities, price or inventory mutation changed. |
| Share / fullscreen overlays | Share modal contains focus. The global fullscreen/pop-out control previously visibly obscured Close at top-right on a phone; it now hides whenever an aria-modal dialog owns the screen. A subsequent browser regression also showed the floating control intercepting the live HUD Pause button; hide it during the run as well. | Fullscreen toggle is still reachable before a run and through the Settings panel, including paused Settings. |
| Save protection | Load newest save validates the same schema as file imports before resolving the two-tab guard. Invalid/missing/blocked storage leaves the current in-memory progress protected and shows a recoverable error. | True simultaneous cloud/account sync remains separate; no live account touched. |
| Inventory / workshop / LokShop | Checked routes, disabled craft and spend guards, account entitlements reconciliation, and existing transaction flow. No balance, purchases or rewards changed. | Dedicated QA account required for real purchase, refund/recovery and cross-device inventory; issue #286 remains open. |
| Editors / studio / music | Started broad browser test inventory; initial editor test assumed an old Enter the hideout button even though page was already in the hub. That suite was stopped before source edits could invalidate the run; do not treat broad browser suite as passed. Existing map and studio assets untouched. | Refresh stale fixtures and run all editor, music and visual QA in a stable checkout. |
| Performance | Reused 30 simulated seconds of the repo's headless normal/Unleashed/Million benchmark (40 spawn attempts/s stress wave). Measurements collected alongside local validation, so not directly comparable to prior idle hardware baselines. | Render and physical-device performance still need isolated profiling. |

## Simulation measurements (CPU-only, concurrent local workload)

| Mode | Live actors | Population | Mean step ms | p99 step ms |
|---|---:|---:|---:|---:|
| Normal | 187 | — | 1.098 | 8.873 |
| Unleashed | 1,000 | — | 4.262 | 20.807 |
| Million | 1,000 | 10,001,000 | 8.061 | 29.369 |

These stress results show why p99 profiling should be the next priority; neither these numbers nor a passing unit suite imply stable 60 FPS. Avoid changing game balance or lowering enemy caps without user direction. Profile the hot path first and repeat with benchmark isolated.

## Remaining ordered checks

1. Controller and touch selection on actual devices, including every nested purchase/collection menu, all in-run controls, controller reconnect and physical couch seats.
2. Isolated CPU/render profiling of normal, endless, Unleashed and Million on representative desktop and mobile builds, including music and dense prop/lighting cases. Collect p50/p95/p99 and memory across repeated runs/scene restarts.
3. Long companion recovery, actual QA-account LokShop ownership, inventory and cross-device save import, cloud conflict recovery (no real purchases without approval).
4. Map and character editor save/reload/undo and local music import/rapid track switch; refresh stale UI regression fixtures first.
5. Live co-op and multiplayer Arena host/guest reconnect; real network sessions remain unverified.

## Release handoff

- Preserve all original art, existing difficulty, unlocks and economy. No source push, merge, Vercel deployment or public release happened.
- Target: survivor.gsix.online, coordinated with the two prior local batches only after Eric's explicit approval.
- Current local unit suite: 1,575 passed, zero failed. Targeted browser checks and final build recorded after completion below.

## Local validation results

- The 1,575-test unit suite passed (79 suites, no failures), including the new Lev RNG regression. Latest changelog recheck passed nine tests.
- TypeScript check passed. Original-glyph lint, diff whitespace and update feed synchronization passed.
- Fifteen distinct targeted browser cases passed across the focused suite and reruns: four collection/save checks, three controller/walking scene checks, four card binder/shop checks, four run/settings/minimap checks. The initial focused suite reported 12/15; two test-fixture issues (excessive tab loop timeout, ambiguous dialog selector) passed on corrected reruns; the real live Pause obstruction was fixed and both run interaction cases passed after that change. Five prior player journey checks also completed in the earlier targeted run. The separate broad 118-case suite was not completed.
- Phone inspector capture at 390×844 visually verified after fixing the fullscreen overlap. Browser simulation is not real hardware certification.
- Dev-mode style-resource warning was observed again; a live-edit HMR context error occurred in one earlier run, and the same resize test passed in the stable checkout. Neither generated dev-only report is included in the source batch.
- No observed regression in controller navigation, card gallery, pause/settings or minimap positioning. The new drag test additionally verifies that stored position remains unchanged mid-drag and updates on release.

- Final production game and overlay builds passed (main approximately 3.31 MB, overlay 3.90 MB minified; existing size warnings remain). Vercel automatic Git deployments remain disabled.
