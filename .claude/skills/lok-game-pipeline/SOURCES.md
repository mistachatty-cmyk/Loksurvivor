# Lok game skill pack

One source for the game skills used across Lok, GSix and Robo Mech Arena. Edit here, then sync.

    node skills-pack/sync.mjs ../some-game          copy into that repo
    node skills-pack/sync.mjs ../some-game --check  is it current?
    node skills-pack/audit.mjs ../some-game         heuristic audit

## Where the skills come from (added 2026-12-02)
- `game-craft-director`, `web-game-architect`: text Eric supplied, with Lok overrides added.
- `lok-game-pipeline`: written for Lok to order the rest.
- 18 skills from gamedev-skills/awesome-gamedev-agent-skills at 93d39af, Apache-2.0.
- 7 skills from cloudai-x/threejs-skills at 0e18186, MIT.
- Licences are in `licenses/`. Third-party text was changed only to replace emoji and stock symbols with plain text and to reword one term a Lok repo bans.
- skyrant/gamedev-agent-skills was not installed: its 76 skill paths all exist in the gamedev-skills collection above.
- Scenario skills are not included: they need a paid-capable account.

Update third-party skills by reading the upstream diff first. Skills run with the agent's permissions.
