# Survivor 616 — performance, companion and cosmetics pass

Version 0.43.44; continuation of issue #419 and the December 5 walking, player-journey and collection/combat audits. This is a local release candidate, not a published build.

## Completed work

- Profiled the fixed-seed Million Horde simulation and inspected the crowd sweep, the largest sampled CPU cost. Reused the coordinate reads and one radial fraction for both axes, preserving Float32 storage and the original candidate/visibility decisions. No changes to actor limits, population, promotion budget or movement speed.
- Moved companion target lookup until after its attack cooldown is ready. Companion run details now distinguish permanent partners from timed arrivals, show active/ghost phase, and display actual attack readiness. Permanent partners no longer show an infinite countdown.
- Corrected LokPet battle effect descriptions for stun, freeze, slow and empower, using the effect magnitude applied by the engine. Leech uses harmful styling for its target.
- Added three cosmetic-only commissions: Paper Circuit (1 loot token), Mercury Moth (2), Rust Observatory (3). Gallery search covers name, description, ID and effect; owned-only filter, reset and filtered empty state make the catalog easier to navigate. Existing purchase/equip rules and gameplay stats are unchanged.
- Regenerated the asset catalog and public update list; added tests for the crowd reference implementation, companion timing, battle status descriptions and palette effects. Added browser regressions for the run Intel drawer and gallery preview/equip/reload.

## Headless simulation measurements

Command from the game directory: `node --import tsx scripts/bench-sim.ts 45 million` (three separate unprofiled runs before and after the crowd change in the same local environment). The earlier 60-second CPU profile identified the sweep as the primary hotspot. All six unprofiled runs finished with 1,000 live actors, 10,001,000 population, 7,244 kills and 89 particles.

| Metric (milliseconds) | Baseline runs | Updated runs | Median change |
| --- | --- | --- | --- |
| Mean step duration | 3.934 / 3.795 / 3.632 | 3.465 / 3.494 / 3.327 | 3.795 → 3.465 (-8.7%) |
| p99 step duration | 10.043 / 8.647 / 9.295 | 8.489 / 9.038 / 8.918 | 9.295 → 8.918 (-4.1%) |
| p99.9 step duration | 29.300 / 28.655 / 31.577 | 25.311 / 16.249 / 17.844 | 29.300 → 17.844 (-39.1%) |

These are local JavaScript simulation CPU timings, not measured rendering FPS, mobile frame time, GPU usage, or a promise of identical performance on physical devices. Tail timings are noisy. A deterministic reference test covers exact stored coordinates and candidate/visible indices across a mixed-kind anisotropic view.

## Remaining coverage

Physical Xbox controller and iOS Safari tests, real multiplayer/account purchases and long-session GPU/render performance remain unverified. A local headless Chromium run can validate layouts, input navigation and storage, but it does not replace those device or service tests. Keep the existing deployment guards in place; no hosted build or live release without confirmation.

## Final local checks

- TypeScript no-emit check passed.
- Full unit suite: 1,579 passed, 0 failed.
- Targeted Chromium run: 7 passed (companion Intel, cosmetics ownership persistence/search/preview, phone summary and map, controller-only traversal and tutorial). Inspected 390 × 844 screenshots of companion and cosmetic gallery.
- Main production and public overlay builds passed. Existing source-map/dynamic-import and oversized main bundle warnings remain; main entry is about 3.32 MB minified and public overlay about 3.90 MB minified.
- Public updates and asset catalog regenerated; no-emoji and diff whitespace checks passed.
- Dev-only resource reporter captured a style-element warning in the headless browser; no page exception was recorded by the new run test. No claim of full browser suite coverage.
