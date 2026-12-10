# Survivor 616 v0.61.0 — tactile road
Local candidate, owner Codex. Scope: single-player run control surface and world renderer.
- Every accepted primary contact on the playfield immediately starts a world-anchored ellipse and bright contact mark; the second ring and four pixel accents respond to music without delaying input. A second finger can create feedback without taking ownership of the first gesture.
- Movement drag generates smaller echoes at most once per 85 ms and after 28 world units; no hover trails. Twelve effects maximum, 480 ms lifetime. Reduced motion uses a static marker and disables drag effects; performance mode keeps a simple tap mark.
- Existing special gestures, controller mappings, combat, audio playback, V1 and V2 assets unchanged. Pointer-up/cancel now checks the initiating pointer ID before ending a gesture.
- Test coverage: pool capacity, expiry, drag spacing, invalid input, full/minimal/reduced drawing paths. Phone browser attempt blocked before launch by missing Chromium executable; on-device motion, touch feel and visual tuning remain unverified.
- Next: device QA on iPhone and Xbox controller; consider extending the same cosmetic contact system to co-op and the hideout after testing.
