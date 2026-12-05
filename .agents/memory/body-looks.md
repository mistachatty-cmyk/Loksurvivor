# Body looks (patterns, forms, trim) and the palette passes, v0.43.41

Read before adding a pattern, form, trim, cosmetic tier or palette effect.

- Engine is `src/game/sprites/rigStyle.ts` (`styledRig(rig, {pattern, form, trim})`); catalog is `src/game/data/looks.ts`; shop tab is `src/ui/LooksShop.tsx`.
  A look record names an implementation by id (`pattern-<name>`, `form-<name>`, `trim-<name>`); `looks.test.ts` fails if either side is missing.
- Everything is computed from the rig's own parts by `PartKey`, never per character, so a new model (humanoid, quadruped, blob, forged operator) needs no entry.
  Trim and patterns paint on the largest part of each body key; forms rescale three zones (legs / torso+arms / head) through one piecewise y-map, so adjacent parts stay adjacent.
- Pattern and trim cells are `SpritePart.overlay` parts: no outline, ignored for sprite bounds, inserted right after their host part (draw order is array order; the rig bake does NOT sort by z).
  Behind-the-body attachments (tail, wings, jetpack) are inserted after any leading `shadow` part.
- `styledRig` caches per (rig, ids) so the `render/sprite.ts` bake cache keeps hitting. Never build a styled rig per frame.
- Presentation only: `pixelHeight`, anims, hitboxes untouched. Applied to the player in `draw.ts` (`w.rigStyle`, set in `RunScreen.tsx`) and to `CosmeticPreview`.
  Not yet applied to hideout/walkable operator, enemies or allies (the engine works on any rig; wiring is the open step).
- Saves: `ownedLookIds`, `activePatternId`, `activeFormId`, `activeTrimId` (bought with loot tokens; stock entries always owned; wrong-kind ids fall back to stock).
  Dev Mode catalog key is `looks`. Looks are NOT in the shared LokToken store yet (would need a new `StoreItemKind` + `export-lok-registry.ts`).
- Tiers are now `standard | uncommon | rare | epic | legendary | mythic`. Supporter tier-included grants still cover only rare and legendary (`tierIncluded.ts`), by design.
- Palette passes live in `themedPalettes.passes.ts`: a row is (id, name, text, tier, hue, harmony, sat, effect) expanded by `buildPalette(hue, scheme, sat, quality)`;
  quality 1/2/3 darkens ink, brightens accent and heats glow. New effect kinds `neon`, `aurora`, `molten` have draw code in `draw.ts`, CSS preview classes in `index.css`
  and entries in `PaletteGalleryPanel`'s `EFFECT_PREVIEW_CLASSES`. A new effect kind needs all four.
- Visual check pattern used: bundle a tiny harness with esbuild (alias `@` to src), draw `styledRig` through `drawRig` onto a canvas, screenshot with Playwright.
