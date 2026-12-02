# LOK Bounties (Phase 1)

After a finished run, a deterministic chance that someone in LOK Chat offers a bounty. Pure engine: `src/game/data/bounties.ts`; words: `bountyLines.ts`; Chief: `digiBounty.ts`.

## Rules
- Chance per run (seeded by run key, so the same run always gives the same answer): 45% death with a known killer, 20% death without, 15% clear. One offer per run key.
- `RunResult.killedByEnemyId` is captured in `damagePlayer` (contact, slam, burst, lock-explode, enemy projectiles via `Projectile.ownerDefId`).
- Kinds: `revenge` (defeat N of the killer; N by hp tier 25/18/12/8/5) and `rerun` (clear the district you lost).
- Offerer: the crew member who is expert in the killer's domain (`enemyDomain`), or the Digi Bounty Chief (digital and boss enemies, 55%).
- Caps: 3 open, 72h expiry (accepting guarantees at least 24h), 5 full payouts per day then 25% cred and no tokens.
- Rewards: cred `min(360, 50 + 7*need)`, 1 token when need >= 18; rerun 120 cred + 1 token. Paid in `metaStore.completeRun`.
- Chat: `ChatMessage.offer` carries the bounty id; `LokChatWindow` `offers` prop renders Accept / Not now. Autopsy chips ride `ChatContext.extra`. Player switch: Settings > LOK Chat > Bounties and offers (`offers` feature).

## Digi Bounty Chief and the Digi group
A chat contact, not a crew member (not in `ALLIES`: no room, rescue or boost). Appears after the first run. Placeholder art. The faction record (`DIGI_FACTION`) is the groundwork for more chiefs, villages and towns with the V2 designs.

## Later phases (not built)
2. Hunt maps (built, v0.43.36): `bountyHuntArea()` makes a finite ~90s `AreaDef` (id `hunt-<bountyId>`) with only the target enemy, run through `areaOverride`. "Start hunt" shows on accepted live revenge bounties. Hunt ids never enter `clearedAreaIds`; kills pay via the normal bounty engine and daily cap.
3. Coin Mayhem (built, v0.43.37): `data/coinMayhem.ts`, a synthesized 75s map with `AreaDef.coinMayhem`. Kills drop 3-5 flying `cred` coins instead of an XP gem; collecting one still grants XP. Cred is capped at 300 per run (pickup and `buildResult`), 2 plays per local day (`BountyState.mayhemPlays`), offered by the Chief after ~30% of clears via a chat message with a Play button (once a day). Never counts as a district clear.
Backlog: crew favors reusing the bounty engine, milestone bursts in #hideout, per-crew voice blips, pinned knowledge cards, cross-game postcards.
