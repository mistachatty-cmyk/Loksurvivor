# Survivor 616 — Lok Party control and retention audit

Version 0.43.45; local continuation of issue #419 and the four earlier December quality passes.
Owner: Codex. Scope: Party hub, board, eight shared-stage cartridges, Ring Run Rush, Lok Drop,
pause/leave and calibration overlay. No new economy or backend behavior; no push or hosted deployment.

## Findings and fixes

| Priority | Root cause in the existing implementation | Change |
| --- | --- | --- |
| P0 | Shared minigame stage read all connected gamepads regardless of selected mode; pointer aim won even when the stick moved. | Shared directional resolver honors Touch mode, prefers an explicit direction to stale mouse aim, and supports pointer fallback if a forced controller disconnects. Applied to all ten arenas. |
| P0 | Board continued handling Start and Escape while a minigame was visible; switching board to Touch released the controller claim so the global navigator could activate board buttons. | Active arena owns its pause or leave control; board claims input even in Touch mode while ignoring gameplay presses. |
| P0 | Pause stopped fixed steps, but entrance, podium, particles and effects clocks advanced. Key/attack events continued to accumulate. | Paused stage stops advancing its clock/drawing, clears held and queued input, and resumes without accumulated time. |
| P1 | Pointer cancellation was passed through the same short-tap path as intentional release. Focus loss could leave old inputs behind. | Pointer capture, cancellation without an attack, and cleanup on blur and mode switches. |
| P1 | Controller could resume or toggle controls, but could not use the existing leave button while the gamepad was claimed. The leave guard called a parent callback inside a state updater. | Y opens confirmation, A confirms, B/Start cancels; explicit on-screen confirmation. Dedicated leave guards for Drop/Rush on the board and online cartridges. Leave callbacks execute outside render/state updater. |
| P1 | Global first-use calibration card was eligible to appear over Lok Party, including active arenas. | Lok Party is a quiet screen; setup/settings still offer calibration elsewhere. |
| P2 | Practice games below board modes/passport required scrolling; controller choice was buried in settings/pause. | Two first-screen actions jump directly to practice with focus on the first cartridge, and cycle the remembered controls. |
| P2 | Shared stage and Ring Rush used raw OS reduced-motion query, ignoring the game's selected motion override. | Use shared motion preference helper. |

All game rules, scores, seeded movement, bot difficulty, unlock costs and capped grants remain unchanged.
Pause is offline only; the two legacy arenas retain their running-clock leave overlay.

## Research beyond this batch — ranked backlog

1. **Multiplayer reliability (P0):** `BoardScreen.tsx` accepts minigame reports into a seat-indexed map before checking the round. A delayed old report could replace a current report, forcing timeout. Validate round, seat role and score bounds before storing; verify out-of-order delivery, reconnect and host loss in two actual browser sessions. Online result ranking stays disabled until verified.
2. **Cross-save reward durability (P0):** `LokDropScreen.tsx` dispatches the capped main-game grant then marks the Party outbox delivered; the main reducer can reject a capped grant, and persistence is separate. Audit explicit acknowledgement and interruption recovery without adding a second payout path. No real purchase or reward claim was performed in this pass.
3. **Party cosmetics in main 616 (P1):** existing `exportFlex` remains an integration gap in the design notes. Map compatible hats/palettes/capes with no combat impact, preview and equip them, preserve ownership across reload. Keep Party progress separate.
4. **Daily replay / onboarding (P1):** daily seeded board, passport, weekly missions, and local Booth already exist. Add same-seed practice rematch with no streak/reward duplication and a device-aware controls card per cartridge. Avoid fake public leaderboard, streak comparisons or shared photos until backend validation and consent pathways exist.
5. **Mobile and console rendering (P1):** benchmark all ten arenas, especially Roof Collapse and Face Off, on iPhone 17 Pro Safari and Xbox Series X Edge. This work corrects control delivery, not measured physical-device FPS. Measure draw/particle costs, aspect ratio and orientation changes before setting budgets.
6. **Survivor-wide next pass (P2):** asset/chunk weight (main and overlay remain large), companion charge eligibility consistency, late-run and run-result recovery, settings focus across menus, and real device gamepad mappings. Follow existing December audit reports.

Reference: [Lok Party architecture](./LOK_PARTY.md), [retention backlog](./LOK_PARTY_RETENTION.md),
[ten modes](./LOK_PARTY_TEN_MODES.md). Repository audit script scanned 980 source files. Its seeded-random and DOM checks identify review candidates, not proof of bugs.

## Verification

- Pure input policy regressions verify Touch, Auto, connected/disconnected forced controller, keyboard and directional precedence.
- Browser coverage uses simulated standard Xbox controller; physical controller, real phone touch, online relay and production account checks remain pending.
- No external service data or paid quota used.

### Completed checks on the final candidate

- TypeScript no-emit: passed.
- Full unit suite: 1,580 passed, zero failed.
- Chromium browser regression: three passed (practice jump/focus, frozen canvas, mode switch, controller confirmation; Rush leave/cancel; Touch board claim and pause).
- Inspected 390 x 844 phone viewport screenshots of the Party hub and confirmation. New buttons visible above the board cards; confirm layout remains centered.
- Main production and public overlay builds passed; pre-existing source map/dynamic import/large chunk warnings remain.
- No-emoji and diff whitespace checks passed. Public update feed regenerated (283 entries).
- A full end-to-end board-to-cartridge transition and physical device tests were not performed.
