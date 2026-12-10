# Survivor 616 — walking simulation, UI and controller audit
December 5, 2026 (ET) · pending 0.43.41 · issue #419

Scope: Survivor 616 only, from main 62f8def. No Queens and Kings changes, remote source sync or hosted deployment.

## Findings and fixes

| Priority | Finding | Local fix |
|---|---|---|
| High | The Cage supplied the entire rescued roster to the preview's NPC render list. | Keep the roster and room services, but select at most one rescued guest. First visit after 8–20 seconds of active scene time; visits 10–18 seconds, normally 45–100 seconds apart. Quiet triples the gap; Off stops automatic guest visits. Explicit crew call still works. Guests avoid immediate repeats and fade in/out. |
| High | Operator, crew and pets depended on initial canvas dimensions and rig scale; resizing could leave stale geometry/cache. | Bound body height by CSS viewport, not backing pixel ratio; normalize individual rigs, recompute geometry and remap positions on resize. Correct new-actor remapping. Attract-mode characters also relayout on size changes; rare visitors are rate-limited. |
| High | Controller focus could overlook clipped cards or navigate behind gameplay overlays; no explicit selected-sector play action. | Scope and prioritize visible controls; restore focus/scroll behavior and add explicit Play action to map cards. Handle Back through the current menu. Preserve keyboard and pointer interactions. |
| High | Gameplay input capture prevented navigation of live upgrade choices and could leak held buttons back to gameplay. | Controller pause binding opens the live choice panel without pausing the world; ownership transfers to menu navigation and held inputs are tracked. Pause, settings, music and reel overlays have focus scopes. Resume and Back have explicit targets. |
| Medium | Manual hideout walking was slow on wide displays and prop invocation could wait beyond usable range. | Scale manual speed with walking bounds; invoke the requested prop as soon as within reach. Focused walking canvas takes left stick and A, without also invoking a generic menu action. |
| Low | Existing emoji lint failed for Vietnamese music labels. | Remove the two decorative glyphs without changing the words. |

## Verified locally

- TypeScript check; 1,565 unit tests, zero failures; both game and public overlay production builds.
- Simulated standard-mapped Xbox pad in Chromium: D-pad focus and A select recommended map, Start opens pause and B dismisses it.
- Responsive preview at 390×844, 1280×720 and 320×568; visually inspected phone and TV captures. No uncaught page errors in resize check.
- Existing hideout browser regressions: animated crew strip, double-click dash, and prop speech bubble/interaction. The last case initially failed on cross-room travel, then passed after the reach adjustment.
- Pure tests cover visitor timing, off/quiet modes, manual invitation, fade, scene scaling and crew resizing.
- Emoji check and whitespace diff check passed. Browser run used a local Chromium fallback because the ordinary Playwright browser download was unavailable.
- Automated source audit scanned 979 files: existing reduced-motion paths, DPR limits, fixed run timestep and disabled public source maps were present. Existing non-deterministic NPC battle and two world RNG paths remain.

## Remaining audit items / release gates

1. Real Xbox Edge, PlayStation and iOS Safari hardware checks (including reconnect, alternate mappings, controller-only level-up and custom map flow). Browser emulation is not a hardware certification.
2. Rooms, WalkingLoader, ClimbLoader and CrewRunScreen still lack complete controller navigation/gameplay coverage. Arena currently gives first two seats keyboard assignments and pad seats 3/4. Treat these as next controller coverage work, not verified fixes.
3. Shared input ownership is split between the app input core and the vendored lok-universe gamepad implementation; upstream consolidation and safe Gamepad API polling merit a separate change.
4. Production bundle still warns about large chunks (main ~3.3 MB minified, overlay ~3.9 MB); profile and split with measured device data. A dev-only style resource warning was reported in the restricted Chromium environment; its external stylesheet cause is not confirmed.
5. No save-format migration or balance changes. No source push, Vercel build or deployment. Pending target is survivor.gsix.online, only after explicit source and deployment approval per DEPLOYMENT_POLICY.md.

## Release notes

Quiet hideout visits and controller menus: rescued allies visit individually with varied gaps; characters stay proportional when the display changes; map selection offers a clear Play control; menu navigation and upgrade/pause focus are isolated from gameplay.
