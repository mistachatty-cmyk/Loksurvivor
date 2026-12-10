# Survivor 616 v0.62.0 — controller accessibility
Local release candidate, owner Codex. Changes in menu input and area selection only.
- LB/RB move directly between level categories and available map cards, restoring selected controls where possible. On-screen controller hints appear when pad focus is active.
- Spatial navigation uses existing shared rectangle-aware neighbor scoring rather than center-only scoring; analog diagonal intent chooses the dominant axis.
- Focus ring remains visible on cards with clipped overflow. Stale scene focus is ignored if a modal owns input; right-stick scrolling starts in the active scope.
- Xbox VK_GAMEPAD virtual-key fallback is menu-only, with native pad and gameplay ownership guards to avoid duplicate presses. No changes to shared vendored SDK, bindings, character assets or simulation.
- Full suite 1,636 passed, typecheck and build passed before final focus/scroll refinements; final typecheck and build also passed. Added simulated controller end-to-end scenario; browser executable missing in workspace before launch, so actual Xbox Edge and TV visual behavior remain unverified.
- Next: physical controller test: menu -> category -> map -> run setup -> launch -> pause -> resume -> settings -> back. Check controller reconnect and custom bindings as well.
