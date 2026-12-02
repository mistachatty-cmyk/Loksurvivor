<!-- LOK-DEPLOYMENT-APPROVAL:START -->
## Deployment approval - read on every visit

Eric's current rule (2026-11-29), for every AI: build and test, then ask for confirmation before deploying the finished batch. Read [DEPLOYMENT_POLICY.md](DEPLOYMENT_POLICY.md) before work and again before publishing. No production/preview deployments, promotions, release tags or publishing workflows without fresh, explicit approval for this batch. Earlier permission does not carry forward. "Continue", "push" and "merge" do not mean "deploy". Coordinate updates as a group; keep automatic deployments off. This rule supersedes older shipping instructions. This policy-only rollout authorizes GitHub notes/guards, not an app deployment.
<!-- LOK-DEPLOYMENT-APPROVAL:END -->


## Game skills (every AI)
Always apply the `game-craft-director` and `web-game-architect` skills for all visual, shader, UI, procedural asset and engine work. Start with `lok-game-pipeline`, which says what else to load. They live in `.claude/skills/`; tools without skill loading should read those SKILL.md files directly. Repo rules and deployment approval still win.
