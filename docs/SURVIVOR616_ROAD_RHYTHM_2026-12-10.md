# Survivor 616 — Road rhythm, v0.60.0
The outdoor renderer now shares the existing music clock, rather than adding a second analyser. The shared Lok jukebox bands, Survivor beat bus and party juice engine (beat-clock-driven neon and HUD) are the local reference patterns. Repository discovery did not identify Lok Mech Arena, and a LokBeat code search did not return relevant source; no external game code was copied.

| Musical feature | Environment response |
|---|---|
| Trusted beat phase | World-anchored traveling lane and curb accents |
| Downbeat | Stronger decorative chevrons |
| Bass | Lamp glow, ambient light pools, firefly motion and puddle ripple |
| High band and onset | Firefly sparkle and neon glow |

Low-confidence tracks use band energy rather than pretending to have a reliable beat grid. Silence, disabled music reaction, reduced motion, minimal/performance rendering, roofed scenes and overlay rendering suppress the new road envelopes. Existing combat hazards and gameplay timing are unchanged. Cached glow sprites are scaled, not regenerated for the lamp effects. V1 and V2 assets are untouched.

Validation: automated envelope regression tests, full game tests, typecheck, build and repository checks. Physical-device and music playback visual tuning remain separate manual checks. This is a local candidate, not a published release.
