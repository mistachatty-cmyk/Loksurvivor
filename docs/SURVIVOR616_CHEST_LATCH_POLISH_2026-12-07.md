# Survivor 616 — Lucky Chest interaction polish (0.51.0)

Scope: gameplay and usability only. No new or edited character art. The rejected
V2 sprite work and 0.50.0 decoration batch are excluded from the pending branch.
No changes to approved source artwork, the reward economy, or deployment guards.

## Changes

- The Lucky Chest has a short fictional three-dial opening scene. Match each
  brass dial's pointer to its lit target. Each correctly matched dial holds in
  place; the progress indicator and release button respond to the match.
- No countdown, failure penalty, extra currency cost, or additional reward for
  solving. A direct-open shortcut delivers the same reward. Closing the scene
  without opening consumes no claim. The reward reveal stays on screen until
  dismissed.
- The existing reward table, chest window, daily cap and claim rules remain the
  source of truth. The reward preview and claim share a timestamp. An expired
  scene cannot claim a later window's chest. A cancelled inspection retains its
  reward seed while that hub is mounted.
- The hideout offers a large inspect button when the chest is available. The
  roaming chest is hidden when away, and claimed chests are no longer marked
  ready. Availability refreshes at window boundaries and on visibility return.
- Touch/keyboard/controller interactions share the existing focus and sound
  settings. The modal traps focus, prevents walking keyboard input, and restores
  focus when dismissed. The reveal focuses the completion button. Dial motion
  respects reduced-motion and power-saving preferences.
- New text is in the English catalog, with existing English fallback for other
  untranslated locales.

## Verification

Unit coverage: deterministic dial targets across 100 windows, latched positions,
invalid input and existing chest-open tests. Browser coverage: phone-sized modal,
real formatted progress values, cancel without claim, release/reveal focus,
single claim after reload, simulated standard Xbox gamepad A/B input, direct
opening and stale-window rejection. Full build and test results are recorded
in the pending handoff. Physical iPhone and Xbox/Edge hardware checks remain
pending; browser simulation is not hardware certification.

## Next small experience passes

Dungeon cache/loot feedback, clearer pickup and inventory confirmation, consistent
back/cancel and focus restoration across menus, and low-cost interaction sounds.
Keep passes narrow, test existing economy and controller behavior, and avoid
character art. No automatic source publication or deployment.
