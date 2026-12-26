<!-- LOK-DEPLOYMENT-APPROVAL:START -->
## Deployment approval - read on every visit

Eric's current rule (2026-11-29), for every AI: build and test, then ask for confirmation before deploying the finished batch. Read [DEPLOYMENT_POLICY.md](DEPLOYMENT_POLICY.md) before work and again before publishing. No production/preview deployments, promotions, release tags or publishing workflows without fresh, explicit approval for this batch. Earlier permission does not carry forward. "Continue", "push" and "merge" do not mean "deploy". Coordinate updates as a group; keep automatic deployments off. This rule supersedes older shipping instructions. This policy-only rollout authorizes GitHub notes/guards, not an app deployment.
<!-- LOK-DEPLOYMENT-APPROVAL:END -->

# Loksurvivor AI Collaboration Guide

This repository is the shared working space for Loksurvivor. Gemini, Claude, and Replit Agent should use the same handoff rules and GitHub workflow.

When the user says **“Pullcheck,” read `docs/PULLCHECK.md` first**. It records PRs intentionally excluded from routine review and the current triage procedure.

## Before starting work

1. Read `COLLABORATION.md`.
2. Read the relevant notes in `.agents/memory/`, and the latest handoff in `docs/` (currently `docs/ai-handoff-2026-10-04.md`).
3. Check open GitHub issues and pull requests before choosing a task.
4. Claim one issue or create one before making a substantial change.

## Ownership and handoffs

- Keep each change focused on one issue or one clearly described improvement.
- Record the current owner, status, files in scope, and the next action in the issue or pull request.
- Do not rewrite another agent's unmerged work. Coordinate in the issue or branch from the latest `main`.
- Treat `main` as integration-ready. Work on a descriptive branch and use a pull request for review.
- The final handoff must include what changed, how it was checked, known limitations, and the next suggested task.

## Agent roles

- **Replit Agent:** implementation, local preview, integration, and resolving conflicts.
- **Claude:** focused feature implementation and code changes on an isolated branch.
- **Gemini:** design critique, gameplay ideas, balancing, and targeted implementation when assigned.
- **GitHub:** source of truth for issues, branches, pull requests, review discussion, and history.

## Game-specific guardrails

- Preserve the supplied pixel-art assets and follow `.agents/memory/survivor-616-art-assets.md`.
- Keep endless-mode behavior consistent with `.agents/memory/endless-mode-engine.md`.
- Do not invent real artists, names, likenesses, or licensed music. Player-selected local music is the supported soundtrack path.

## Design standard: no emoji, no stock icons (Lok ecosystem rule, before MVP)

Nothing that looks like it was grabbed off a phone or an icon pack: no emoji, no system symbol glyphs
(arrows, stars, hearts, geometric shapes), no stock icon libraries for game or brand art.
- Every icon is original Lok Facet art. Source: `scripts/build-lok-glyphs.py` (24x24 grid, straight edges, split shards). Run it after editing; it writes `artifacts/survivor-616/src/ui/lokGlyphs.generated.ts`.
- UI: store a glyph KEY in data and render with `<GameIcon name="..." />`. Rank marks use `<RankMarks />`; "->" in strings renders as the Lok arrow via `<GlyphText />`.
- Canvas: `drawGlyph(ctx, key, x, y, size)` from `ui/lokGlyphCanvas.ts` (same paths).
- Plain text alerts and popups use words only.
- Run `node scripts/check-no-emoji.mjs` before every commit; it fails on emoji and stock symbol glyphs.

## Game skills (every AI)
Always apply the `game-craft-director` and `web-game-architect` skills for all visual, shader, UI, procedural asset and engine work. Start with `lok-game-pipeline`, which says what else to load. They live in `.claude/skills/`; tools without skill loading should read those SKILL.md files directly. Repo rules and deployment approval still win.

<!-- LOK-BEACON:START (managed by scripts/add-beacon.mjs in Lok-EcoSystsem) -->
**Beacon first (Eric, 2026-12-26, every AI):** before starting work, read `docs/BEACON.md` and make sure there is a place to write notes. If either is missing, set it up from [the template](https://github.com/mistachatty-cmyk/Lok-EcoSystsem/blob/main/docs/templates/BEACON.md) first; it is one short file. When you finish, update the card if something moved and leave a short handoff: done, not checked, open. **Bypass:** skip the setup when Eric says "skip setup", when something live is broken, or when your tool can't write files; do the work and leave one line saying it was skipped and why. Never put Eric's exact words, personal details about anyone, codes, passwords or private links in a repo or a card. Deployment approval and the usage guard still rule. Details: [LOKMESH.md](https://github.com/mistachatty-cmyk/Lok-EcoSystsem/blob/main/docs/LOKMESH.md).
<!-- LOK-BEACON:END -->
