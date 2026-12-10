# Survivor616 — Xbox and couch play handoff

## Current branch and scope
Build on 0.66.0 and preserve V1 art, gameplay balance and existing LOK Chat security. 0.67.0 implements stable local controller seats (browser pad index), focused Arena D-pad movement and a shared 1280×720 maximum canvas backing budget on console browsers. CSS viewport and world coordinates are unchanged. No source push or deployment.

## Research references
- Xbox Accessibility Guidelines: https://learn.microsoft.com/gaming/accessibility/guidelines — input, UI focus/navigation, text, contrast, motion, haptics, communication. Use as design/testing guidance, not certification.
- MDN Gamepad mapping: https://developer.mozilla.org/en-US/docs/Web/API/Gamepad/mapping — standard mapping is provided by browser; do not assume every device reports it.
- Xbox publishing overview: https://learn.microsoft.com/en-us/xbox/game-publishing/publishing-processes/managed-creators/overview — native store publishing is a separate partner/GDK path, not the browser build.
- ID@Xbox onboarding: https://learn.microsoft.com/en-us/gaming/game-publishing/onboarding/onboarding-join-id-at-xbox — archived guide, follow current docs.xbox.com for enrollment. No enrollment or fees authorized here.

## Device acceptance matrix (not yet verified)
Series X Edge: boot without mouse; choose level; confirm/back; remap; focus chest dials, shop, gallery and pause; reconnect one and two pads in local Arena; test D-pad and analog; ensure menu takes ownership when focus moves; TV 1080p/4K check readable text and backing size; 60 FPS target, 120 optional after profiling; 15/30/60 min survival soak; browser resume after Xbox guide; test missing/unmapped controller and no haptics; check audio autoplay, local save restore, network reconnect. iPhone and desktop regression: touch, keyboard, layout and high DPI. Do not claim Xbox hardware success without testing.

## Mode roadmap — original concepts, not shipped
| Mode | Loop | Implementation / gap |
|---|---|---|
| LOK Relay | Two-four couch seats pass a crew objective between districts while sharing rescue rewards | Start with Arena local seats; add cooperative objective state, individual feedback and join/rejoin policy |
| Road DJ | One player steers survivor, another controls beat-timed hazard warning and support pulses | Reuse road rhythm; local audio clock; accessibility alternative to audio, avoid forced music |
| Midnight Dispatch | Short seeded rescue routes with rotating environmental conditions and postcard rewards | Reuse missions and route events; separate daily reward dedupe and approved LOK Chat redemption |
| Hideout After Hours | Couch party picks rotating short challenges and collects a shared scrapbook | LOK Party rotation, local seat labels and gallery; no universal inventory grant without authorized server validation |
| Director's Cut | Replay authored route variants or compare personal bests offline | Deterministic seeds, save schema and replay metadata; do not imply server verified leaderboard |

Prioritize LOK Relay vertical slice once seat/input tests pass physically. No competitive rewards from client-generated results; no private content in LOK Chat. Keep browser route zero upfront cost; native Xbox publishing is separate and needs explicit authorization and feasibility assessment.

## Known gaps and follow-up
- Seat indices are browser-local; a controller assigned a different index may require a fresh match. Do not reassign active players automatically. Online modes remain single local seat.
- Arena D-pad moves only on focused gameplay canvas; menu navigation remains elsewhere. Crew keeps scene navigation behavior.
- TV rendering cap is a conservative baseline, not measured console performance. Review scaling sharpness and optional quality presets only after console measurements.
- Test high refresh inputs, previous spatial collision fix, long-session allocations, save recovery and gamepad ownership across all modal screens.
