# Survivor 616 0.48.0: dodge with character

Owner: Codex; original-art handoff (issues #179 and #419).
Branch: fix/s616-original-art-handoff; prior local commit 08a8395.
Status: local candidate; no remote source changes or deployment.

## Build notes

- The existing dodge state selects a new render-only four-frame brace, launch,
  settle and recovery clip. The clip spans the actual 180 ms dash or the
  existing longer character ability, without changing movement, damage, hit
  detection, stamina, input bindings or cooldown. Hurt/death and falling
  keep their original priority; reduced-motion keeps the old pose path and
  a single directional streak.
- Agile, protective, heavy and held-gear motion selections affect silhouettes
  during the move. The same render path handles original operators and Forge
  bodies. Paired-leg, head, eye, held prop and cloth anchors are respected.
  Existing approved directional Studio art uses its saved walk clip for dash
  and the existing idle clip for the low pose; no replacement artwork.
- The Assets workshop now has seven actions, including Dash and Crouch,
  replay and manual frame inspection. Crouch is an editor pose, not a new
  gameplay action. The workshop chooses one common scale and baseline for
  all seven clips, fitting low collapse frames without shrinking standing
  portraits to miniatures or changing size when actions switch.
- Existing five Studio clips, 192 editable frames and share/save formats
  stay unchanged. Movement clips are optional render data, baked once per
  rig; existing numeric frame-cache keys now cover seven actions. No added
  assets, dependencies, remote calls or gameplay rules.

## Verification

- TypeScript no-emit passed; full unit suite 1,608 passed, zero failed.
- Both production builds passed; existing chunk-size and source map warnings
  remain. The generated public updates feed and asset catalog are current.
- All three final Playwright tests passed: original browser review, keyboard dash/cooldown at phone viewport, and
  mobile workshop with real pose pixel comparisons, save and layered Studio draft. Inspected 390 x 844 attack and crouch screenshots.
- All earlier authored art and rejected V2 exclusions are preserved.

## Known limits

- Crouch is preview only. The approved Studio format still has five clips,
  so separately authored dash/duck pixel frames are not exported.
- Existing non-human rigs need anatomy-specific movement rather than generic
  body anchors; this is the next focused pass.
- Physical Xbox Series X and iPhone Safari and measured frame-time budgets
  remain unverified. Source push/deployment require separate approval.
