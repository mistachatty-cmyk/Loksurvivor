# Survivor 616 — Player journey and replayability pass
Owner: Codex · tracking issue #419 (continuation) · 0.43.42 pending, includes 0.43.41
Baseline: local dc48ada / upstream 62f8def. Nothing pushed or deployed.

## Goal

Make the game easier to start, understand, finish, and voluntarily return to. Preserve the existing art, combat, progression, rewards, preferences, and sandbox modes. No mandatory account, forced tutorial, new currency, pressure mechanic, or new network service.

## Sequential review

| Journey stage | Finding / implementation | Validation and remaining work |
|---|---|---|
| Title and entry | Main Enter action explicitly marked controller primary. Existing briefing, account, and optional tutorial remain available. | Title source reviewed; complete brand-new profile onboarding on a physical phone and console remains a gate. |
| First match | Tutorial forced High graphics, counter to player preference; now uses saved graphics quality. Device-aware movement/dash help uses connected controller or rebound keyboard button; original Lok Facet glyphs replace coach-card stock icons. | Automated tutorial prompt check; actual comfort and frame pacing on Xbox/iPhone need hardware. |
| Map choice | Existing recommendation was buried after optional boards. Move it ahead, show finite survival target or endless mode, share recommendation rule with hideout. Increase mode filter targets, add selected semantics and custom card wrapping. | Phone capture and standard Xbox-like controller recommendation. Optional contracts, challenge code, and custom routes preserved. |
| Loadout | Companion draft could be lost by switching directly to Look or using Skip; commit it on finish or skip. New direct Save companions action; optional appearance flow unchanged. Correct briefing to show draft, filter stale/exhausted selections. Play selection/navigation feedback using existing SFX/haptics preferences. | Browser saves an actual changed companion selection without visiting Look. |
| Standard combat | Existing fixed-step engine and adaptive render modes retained; no damage, spawn, loot or economy changes. Tutorial no longer overrides quality. Earlier 0.43.41 fixes keep pad input and level-up/pause menu ownership separate. | Simulated Start/B pause and map entry; actual controller reroutes and late-game frame times still need device tests. |
| Run completion | Put replay, next-map, and return actions before lengthy stats and progress detail. Compact time/defeats/level and context-specific advice based on outcome. Hide unavailable retry rather than sending the player to a different screen. Preserve campaign mission launch ID vs authored map ID, show correct mission-map backdrop, and preserve explicit seeds/episode/mission on update reload. | Pure rule tests, phone capture and navigation. Retry generates a new seed by design, challenge replay uses an explicit imported seed. Refresh resumes launch, not a mid-run snapshot. |
| Hideout and crew | Previous batch makes rescued visits sparse and proportional. Returning players now receive one optional companion-led suggestion after onboarding (evolution, rest, choose companion, next uncleared district, or explore). Routes go to existing menus; no reward or save mutation for the advice. | Pure rules; existing visit/resize tests. No claim of relationship simulation beyond existing crew behavior. |
| Bedroom and Lok Hall | Left stick movement, A nearby-use, D-pad menu focus, B back. Back control no longer hidden beneath desktop dock; mobile use prompt clears dock. Clear held keys on blur. | Controller-only hall -> bedroom -> move -> interact with map table -> return -> hideout browser test. |
| Loading playgrounds | Focusable walking/climbing canvas, left stick and A for movement/hop, A leap; D-pad can focus Enter/Back. | Source/typecheck; physical controller playground timing unverified. |
| Crew missions | Focused canvas supports controller movement without clicking HUD. End-of-run menu gets its own pad scope. | Pure input tests plus source review; real host/guest sessions unverified. |
| Local and online Arena | Single-player online seat and two-controller local match supported; retain original two keyboard layouts, prioritize extra seats in mixed 3/4-player matches; all controller seats when enough pads. Controller canvas focus and explicit leave button; end menu scoped. | Four deterministic seat mapping tests. Device reconnect and multi-controller physical assignment, live network match still unverified. |
| Collection, economy, shop, archive, upgrades, editors, music | Existing unlocks, mastery, cards, local soundtrack, Locker, Kennel, map editor, settings, and archive remain intact. Reviewed entry routes and earlier roadmap; companion guide links to existing kennel. | No change to payment or inventory rules. Independent real-account purchase/recovery, accessibility, localization, long editor sessions still require focused QA. |
| Performance and reliability | Source audit confirms existing fixed-step run, DPR cap, reduced motion and no public source maps. Fix tutorial graphics override, avoid background controller polling for unfocused scene canvases. | Local build and tests; large main/overlay chunks and actual hardware frame times remain optimization targets. |

## Retention evaluation (no live analytics assumed)

Validate time to first run, percent reaching first upgrade, percent completing or retrying first run, return-to-hideout use, map recommendations followed, and voluntary repeat visits. Verify independently by device class and input method before claiming any retention lift. Do not add tracking without reviewing the existing telemetry and privacy approach.

## Release / handoff

- Pending batches 0.43.41 and 0.43.42, one coordinated release if Eric approves.
- Target survivor.gsix.online. Git deployment remains disabled, no source push, merge or hosted build initiated.
- Next: real Xbox Edge / iPhone 17 Pro / other controller families, live co-op, physical arena seats; then tune performance using measured frame time and loading data.
- English source strings use the existing localization fallback workflow. No generated locale files edited for new strings.

## Local check results

- TypeScript: passed. Unit suite: 1,574 passed, zero failures (including nine new pure journey/seat regressions).
- Targeted Chromium browser pass: eight passed. Checked recommended map, responsive walking view, Start/B pause, phone debrief, save companion, controller hall/bedroom/map interaction, phone map target, controller-specific tutorial. Phone map/debrief captures visually checked at 390×844.
- Browser used a local Chromium fallback; this is not a real Xbox or Safari certification. Dev error reporter recorded the same style-resource load warning as the preceding audit; no uncaught page error in the targeted checks that collect page errors.

- Production game and public overlay builds passed. Existing large-chunk warnings remain (~3.31 MB main, ~3.90 MB overlay, minified); no claim of increased measured FPS.
- Original-glyph lint, whitespace check and synchronized public updates feed passed.
