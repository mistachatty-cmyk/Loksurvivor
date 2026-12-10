---
name: 616 Survivor supplied art
description: How the user's supplied pixel-art files may and may not be shown in the game UI.
---

The user supplied their own pixel-art character sheets and urban scene photos (copied into
`artifacts/survivor-616/public/art/`). These are their artwork, not placeholders — do not
regenerate or replace them with AI art.

**Rule:** the character sheets are working sheets, not portraits. They contain baked-in
annotation text (frame labels, "Weapon Levels 1-8", "WALK", etc.), so they must never be shown
raw in a card or panel. Menus render the character's in-game sprite rig to a canvas instead,
and use the sheet only as a blurred background texture.

**Why:** an early roster pass dropped the sheets in directly and the cards displayed the
sheet's own labels, which read as broken UI.

**How to apply:** any new surface that needs a character likeness should draw the rig rather
than the sheet. Scene photos (street, alley, bar, cellar, rooftops) are clean and can be used
as backdrops directly.

Related standing constraint from the user: do not invent real artists, names, likenesses, or
represent music as licensed. The soundtrack feature only plays files the player controls --
picked from their own device, or fetched from a direct link they paste in (see
`soundtrack-import.md` for exactly where that line is drawn). It never pulls from a streaming
catalog and never claims a track is licensed.

**Added later:** three more supplementary reference images the user shared in chat, saved into
`public/art/` but **not** wired to any `CharacterDef.referenceArt`:
- `ref-charactersheet-template.jpeg` — a generic character-sheet template (idle/walk/attack/
  death frame layout) illustrating the stat-card format; useful as a format reference only.
- `ref-cuu-gameplay.jpeg` — a screenshot of another game's bee-swarm ultimate, useful as a
  visual reference for swarm/orbit-style ability effects.
- `ref-unified-asset-sheet.jpeg` — a composite sheet covering four characters at once (including
  ones that map to Shade and Masky already in this roster); general mood/style reference, not a
  single character's working sheet.

The user separately shared several sexualized reference images (pin-up/pinup-style character
art) across multiple messages. Those were **not** saved, wired to any character, or used as
design inspiration in any way -- flag this again if asked to revisit that request.


## Reference art is painted as a CSS background, never an `<img>`

`HubScreen.tsx` and `ScreenLayout.tsx` used to render their room/area backdrop
as an `<img>` sitting under a stack of absolutely-positioned overlay divs. That
looks right only while the stylesheet is loaded. When the built CSS failed to
load (reported from a phone: the whole hideout rendered as a white serif
document), every overlay collapsed and the `<img>` rendered full-bleed at the
top of the page -- raw user-supplied art shown as page content, the exact thing
the rule above forbids.

Both now use a `<div>` with `style={{ backgroundImage: url(...) }}`, which
renders *nothing* without CSS. `index.html` also carries a small inline
critical block (dark ground, sans-serif stack, `#root` min-height) so a missing
stylesheet degrades to a dark, readable shell instead of a default browser
document. Any new backdrop surface should copy this, not reintroduce an `<img>`.

## 2026-12-07 — Stop character-art iterations

Eric explicitly rejected the assistant's V2 character designs at any point and
asked for no further character work. Do not create or modify character designs,
sprites, character-specific decoration, or character artwork in future passes.
Preserve existing supplied originals. Focus instead on gameplay, interactions,
lockpicking, usability, reliability, and small experiential details. The pending
gameplay-only branch intentionally excludes the rejected V2 and 0.50.0 sprite
decoration commits rather than incorporating them.

### Follow-up — V1 refinement only

Eric requested a further health pass, 20 extra Paint Gallery palettes, and
improvements to existing V1 base models. V1 presentation refinement (framing,
consistent scale, crisp existing art, rendering performance) and optional
palette customization are welcome. Do not restart V2 design work or replace
original artwork. Keep the previous rejected commits out of handoffs.
