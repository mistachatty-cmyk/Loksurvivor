# Survivor 616 — Living Pigments, 0.53.0

Owner: Codex. Related issue #41 (global customizations). Local candidate for
review on fix/s616-gameplay-polish. Builds on accepted 0.52.0. Scope: shared
pigments, V1 recolors, cosmetic effects and Paint Gallery presentation.
No V2 designs, replacement art, rig changes or combat-stat changes.

## New collection

Nine distinct recipes blend two existing eligible GSIX registry pigments.
Six are rare and three legendary; existing local fallback and LokToken tier
pricing, ownership, equip and export paths are retained.

| Palette | Source IDs | Reaction | Tier |
| --- | --- | --- | --- |
| Calder Fold | gr-03 + gr-04 | Dodge fold | Legendary |
| River Loom | gr-06 + gr-21 | Woven vitality | Rare |
| Walnut Foil | gr-05 + gr-03 | Strike foil | Rare |
| Gaslight Origami | gr-08 + gr-07 | Dodge fold | Rare |
| Fern Stitched | gr-11 + gr-06 | Woven vitality | Rare |
| Ceramic Refrain | gr-30 + gr-05 | Strike foil | Legendary |
| Bridge Fold | gr-04 + gr-22 | Dodge fold | Rare |
| Amber Weft | gr-09 + gr-24 | Woven vitality | Legendary |
| Slate Hammer | gr-21 + gr-03 | Strike foil | Rare |

The Living Pigments filter is independent of the earlier 20-palette Pigment
Atelier collection. The shop offers resting and action/low-health previews
using the same bounded Canvas geometry as the world, without purchase.

## Skin quality and behavior

- All existing fighters gain three selectable personal recolors, Enamel Fold,
  Woven Jade and Foil Studio; fourteen skin variants per fighter, including
  the existing unlock-gated styles. Original skin tone and silhouette
  preserved in the new personal finishes.
- New recipes and opted-in world/personal blends receive improved light/dark
  separation. The original unblended skin remains unchanged. Enemy
  recoloring is not affected.
- Dodge lattice folds open mid-dash and closes after recovery; vitality
  stitches reflect health fraction, eight normally or four in performance
  mode; strike foil facets expand on attack and settle. These are cosmetics,
  not changes to health, damage, timing or collision.
- Separate aura drawing state prevents a rotated or translated aura from
  misplacing another equipped effect. Personal skin effects use their own
  palette colors rather than incorrectly inheriting the world theme.
- Previews use the actual selected effect intensity; six-color roster
  swatches and selected skin descriptions improve comparison. No new
  persistent particles or trails. Palette animation and OS reduced-motion
  settings disable world effects at run creation; power saver also
  suppresses the new shop preview and run palette effects at run creation.

## Verification

- Full automated suite: 1,621 passed, zero failed.
- TypeScript, production game and public builds passed; pre-existing bundle
  size warnings remain.
- All gameplay feel checks passed.
- Generated asset catalog and public update feed current.
- Registry export generated 347 cards and 446 catalog items; verified all
  nine new palette IDs. No database/catalog publication.
- New Playwright spec discovered successfully alongside the previous gallery
  spec. Mobile pagination, preview toggle, no purchase and width assertions
  authored, but browser execution is not verified here (no installed local
  Chromium). A static contact sheet uses the exact catalog colors and
  recorded renderer geometry; it is not a gameplay screenshot.
- No physical device or controller retest in this batch.

## Next actions

Run gallery tests in a browser-enabled environment and inspect the reactions
in multiple arena lighting conditions and at small-screen sizes. Verify
real controller navigation and review the local store export before any
coordinated release. No push, release or deployment has been performed.
