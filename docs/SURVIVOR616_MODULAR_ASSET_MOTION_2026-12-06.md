# Survivor 616 — Modular character assets and reusable animation

Version 0.45.0, local continuation of the accepted 0.44.0 handoff.
Owner: Codex. Branch: `fix/s616-original-art-handoff`.
Related prior ownership: #419 quality pass, #179 character reactions.
Status: local candidate; no source push or deployment.

## Intent and access

Settings > Endgame > Operator Forge > Assets.

The existing art language stays intact. Characters are assembled from a base body,
independent slot choices and a reusable motion set, not from a replacement hero
sprite. The same Forge draft, identity, equipment kit and undo/redo are shared
with the existing Operators tab. Existing progression and slot limits still apply.

- Nine base builds with adjustable height/width and skin tone.
- 210 catalog choices across 15 equipment slots: hair, headwear, eyes, brows,
  mouth/beard, marks, top, shoulders, sleeves/gloves, belt, legwear, footwear,
  accessory, back item and held item.
- Isolated real pixel-art thumbnails, filter/search within a slot, paginated
  results, per-item palette-channel selection, equipped-state badges, a live
  assembled view, a compact mobile assembly preview and explicit bare-body action.
- Five new wardrobe choices: Splitvisor, Patchwork, Anklebrace, Relaypack,
  Tuningfork. The previous argyle, split mantle and banded sleeves remain.
- The motion library offers six interchangeable motion sets: Steady, Agile,
  Caster, Brawler, Performer, Guard. The original Forge motion remains selectable.
  Each set has eight idle frames, six walk frames, four attack frames and existing
  hurt/death clips with attached face movement. Attacks fit the existing 280 ms
  combat window. The UI supports playback, replay and explicit pose inspection.
- The full-screen Forge now identifies itself as a modal so floating fullscreen
  and back controls do not intercept the workshop's controls.

## Architecture and reuse

`operatorAssets.ts` uses the existing Forge feature table rather than a separate
catalog of unrelated images. Equipping or recoloring one slot creates a new
design without touching other slots, base proportions, palette recipe or kit.
Swatches are projected from the same actual part geometry, not external artwork.

`operatorMotion.ts` defines reusable anchor-based profiles. A Forge design can
optionally save a motion ID; normalization and FORGE1 sharing retain it.
Legacy designs without this field retain their old animation. The modular
geometry is evaluated by the renderer, not by duplicating a costume into every
pose. When a chosen profile extends a limb, its attached cosmetic rectangles
follow the translation but retain their authored thickness/dimensions. The baked,
tinted/dissolving and portrait-fit paths honor the same geometry rule.

Nine additional authored operators use these animation sets without changing
their base parts, colors, stats, equipment or unlocks: Punchline, Afterimage,
Harrow, Storm Chaser, Apex Shade, Chrono Runner, Elder Warden, Jackpot, and Eclipse
Survivor. Combined with the twelve previously refined originals, 21 authored
operators now have new micro-motion. Nonhumanoid rigs outside the previous
twelve-character pass remain unchanged.

## Layered Studio

Choose **Open layered Studio draft** from the assembled Forge design. This creates
and saves a new local 48-by-48 project before navigating to the Studio editor.
Nothing is published or applied to an existing character on this path.

Instead of a single flattened imported sprite, the new draft uses nonempty
painter-depth groups (legs/footwear, rear arm/backwear, torso/clothing,
front arm/held gear, head, face/hair, headwear/accessories, and optional
back/outer highlights, plus a blank details layer). The Forge remains the
15-slot parametric source; the Studio project is an independently editable raster
projection. The exact painter order is preserved, including overlapping pixels.
Each draft retains the existing 192 required frames (eight directions, five
clips), per-clip timing, original palette, and separate layer visibility and
transforms. Generated projections require manual review and are not treated as
approved art. The eight-frame live idle motion is sampled into four Studio idle
frames to preserve the existing format; the original full Forge clip remains.
No migration or cloud write is needed. Legacy flat imports and saved projects
remain compatible.

## Performance approach

- Static swatches: at most twelve per page, with existing viewport-aware
  rendering. Only the main assembly animates. The mobile secondary preview
  is static. No new gameplay-frame allocations or React animation updates.
- New blank Studio drafts skip generating placeholder pixels only to erase them.
- A typical layered project is approximately 370 KB serialized; actual size
  depends on wardrobe detail. Local IndexedDB and the existing Studio workflow
  handle saving; signed-in cloud sync was not exercised.

## Files in scope

- `src/game/data/operatorAssets.ts`, `operatorForge.ts`, `characters.ts`
- `src/game/sprites/operatorMotion.ts`, `operatorDetail.ts`
- `src/game/render/sprite.ts`, `portraitFit.ts`, `types.ts`
- `src/game/studio/v3Project.ts`, `src/ui/CharacterStudioV3.tsx`
- `src/ui/OperatorForgePanel.tsx`, `OperatorAssetsPanel.tsx`, `RigPortrait.tsx`
- Unit regressions and `e2e/operator-assets.spec.ts`; version/update export.

## Verification

- TypeScript typecheck passed.
- Full unit suite: 1,600 passed, zero failed.
- Production builds: main game and public overlay passed (existing chunk and source-map warnings remain).
- Playwright: 3 passed, including phone-sized Assets assembly, real attack-frame pixel changes, undo/redo, saving, and layered Studio draft import; existing motion review and phone gameplay also passed.
- Phone testing exposed the pre-existing floating Fullscreen/Forge Undo overlap. The modal semantics now prevent that obstruction, and the rerun passed.
- Studio parity: all 192 authored frames reproduce the flat projection's visible pixels; layers remain independent and saved originals unchanged.

## Future direction

The next step is to extract an explicit ecosystem asset interchange format with
named body anchors and layered pixel-image export, build a motion library for
quadrupeds, floating creatures, and other anatomy, and add additional bespoke
character-specific performances. Multiple items in the same accessory slot are
not yet implemented. The 8-view projections are a starting point for directional
art review, not a newly drawn 8-direction hero. Physical Xbox controller and
iPhone Safari tests, live game frame timing, and signed-in Studio review/save
remain separate validation tasks.

No experimental replacement character sprites or skin registry changes are
included. Keep the previous accepted version history intact, and obtain explicit
approval before push or deployment.
