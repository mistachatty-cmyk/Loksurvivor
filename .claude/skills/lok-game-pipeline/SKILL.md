---
name: lok-game-pipeline
description: Use at the start of any game work in a Lok, GSix or Robo Mech Arena repo (new feature, fix, visual pass, audit, or a new game). Runs the shared game skills together in a fixed order and ends with the quality gates.
---

# Lok game pipeline

Run these in order. Load only the skills the task touches.

1. **Repo rules first.** CLAUDE.md or AGENTS.md and the deployment policy beat every skill here.
2. **Architecture:** `web-game-architect` for any engine, data, save, timing or performance change.
3. **Look and feel:** `game-craft-director` for anything the player sees or hears.
4. **Topic skills, as needed:**
   - Feel and screens: game-feel, game-ui-ux, camera-systems, input-systems
   - Sound and timing: audio-design
   - Systems: save-systems, game-ai, physics-tuning, procedural-gen, level-design
   - Genre: roguelike, tower-defense, rpg
   - Speed: performance-optimization
   - 3D only: the threejs-* skills and shader-programming
5. **Build:** write the rule or test first, then the code.
6. **Gates:** the repo's own checks, then both gates in `game-craft-director` and `web-game-architect`. Look at a phone-size screenshot (about 390 x 844). Controls Eric must press stay out of the right third.
7. **Record:** what was built, what was not checked on a real device, open questions with defaults.

## When two skills disagree
Repo rules, then Lok overrides, then `web-game-architect` and `game-craft-director`, then topic skills.

## Existing games (retroactive use)
Audit before changing: run the pack's `audit.mjs` on the repo, read each hit in the code, then fix one small group at a time when you are already working in that area. A hit is a place to look, not a proven bug.

## New games
Copy the pack in with `skills-pack/sync.mjs` from Lok-EcoSystsem before writing the first file.

## Never
Never deploy, spend credits, upload private source to an outside service or install more skill packs without Eric's approval.
