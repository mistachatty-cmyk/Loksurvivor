# Survivor 616 v0.64.0 — quick accessibility wins
Local candidate, Codex.
- Lucky chest: pad A turns the focused dial. On alignment focus moves to the next unfinished dial or release button. No automatic claim; B still cancels; mouse, keyboard and payment rules unchanged.
- Reconnect: menu waits for neutral input after disconnect. Run detects pad identity, seeds held buttons on reconnection or replacement, avoiding unintended dash, ultimate or menu actions. Control rebinding uses the guarded active-pad reader and captures only one new button per frame.
- Settings: bumper groups across tabs, categories and input subsections; separate device-local road rhythm and touch echo visual intensity (Off / Subtle / Full). Existing default preserved. Render-only, no music, gameplay, collision, progression or audio timing changes. Reduced motion and performance still win.
- Regression checks for neutral controller, bounded visual intensity and suppressed touch drawing. Simulated controller chest scenario added. Native browser QA pending because Chromium executable is absent in this workspace.
