# Survivor 616 0.49.0: anatomy-specific movement

Owner: Codex; issues #179 and #419 original-art handoff.
Branch: fix/s616-original-art-handoff; prior commit 4be9ae1.
Status: local candidate, no push or deployment.

## Changes

- Eight anatomy-based movement families across thirteen existing characters:
  Llamaste, Llama Mama, Llama Overlord and Emberback use diagonal hoof
  pairs; Glass Eel swims; Sleet and Neon Leviathan undulate; Orbit Whale
  and Bloomheart float; Hoarfrost skitters; Mawheel braces inside its
  intact wheel; Digital Russel pecks and hops; Cryo-Mantis raises its blades.
- Each uses a four-pose dash (180 ms, one-shot, final rest) and a separate
  low pose. Face anchors follow the head. No fictional leg motion is applied
  to Mawheel, and segmented swimmers move without shortening body segments.
- The authored part arrays, colors, existing five clips, save data,
  character abilities, combat timing, and collision remain unchanged.
  These are visual-only, precomputed frame deltas, not new art or mechanics.

## Checks

- TypeScript passed, 1,610 unit tests passed, both production builds passed.
- All three Chromium browser tests passed including thirteen-character pose
  sheet, original 12-character pose sheet, and phone-size run/dash cooldown.
- Visually reviewed the creature sheet and phone-size run screenshot.
- Existing build warnings remain. No new dependencies/network calls.
- Real Xbox and iPhone Safari, custom Studio dash editing, and measured
  frame-time budgets are still not verified. Crouch is not a combat input.
- Next: add small interior trim to the original creature parts, using their
  established palettes and descriptions, not replacement V2 sprites.
