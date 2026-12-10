# Survivor 616 0.46.0: extra equipment and expressive motion

Owner: Codex. Local continuation of the accepted original-art handoff on
`fix/s616-original-art-handoff`, after 0.45.0 (a64eaa1).
Related tracking: #179 (character moments), #419 (device/control audit).
Status: local implementation; not published or deployed.

## Changes

- The Assets tab now supports four optional additional layers over its 15
  regular slots. Accessory, back and held categories can be stacked, including
  duplicate choices when intentionally positioned differently. The selection
  mode distinguishes replacing the primary slot from adding a piece.
- Each extra layer has its own palette channel and X/Y offset (-3 to +3
  logical pixels). Remove pieces separately. Existing Forge undo/redo tracks
  the complete snapshot. Starting with a bare body clears the optional stack.
- Extra layers use existing body anchors, maintain their authored dimensions
  even with the original motion set, and are painted in the original Z order.
  Import normalization bounds count, offsets, palette channels and asset IDs.
  The older FORGE1 format stays valid; missing extra layers mean no extras.
- Three new profiles (Duelist, Sharpshooter, Sneak) have distinct idle, walk
  and attack poses. Nine profiles in total. Their attack clips remain 280 ms,
  with anticipation, impact and recovery. Compatible Forge eyes (dots, wide,
  tall, big) blink as an independent small pixel feature and follow head
  translation. Visors and other eye equipment retain their prior appearance.
  The original unmodified roster and classic no-motion designs keep their
  existing visuals. No experimental V2 replacement skins included.
- Studio's 192-frame, eight-view export groups contiguous extra gear into
  named editable layers while retaining exact painter order. The existing
  16-layer cap is respected; a crowded depth band falls back to one layer.
  Projection does not create newly hand-drawn directional art. Four idle
  Studio frames sample the eight live idle frames, including the blink pose.

## Performance and limits

No new files downloaded at runtime, no new network calls, and no new simulation
work per tick. The four-extra limit bounds complexity; the existing sprite
cache and portrait frame scheduler handle playback. Separate layer adjustment
remains in the Forge, even when Studio must merge a depth band. The new motion
profiles do not change gameplay attack rate, damage or weapon effects.
Only Forge humanoid rigs are in this expansion; creature-specific anatomy,
full pose editing, arbitrary clothing layers, custom wrist pivots and
additional motion effects are future work. Real Xbox/iPhone Safari, signed-in
sync and frame-time benchmarks have not been verified in this pass.

## Verification

- TypeScript no-emit typecheck passed.
- Full unit suite: 1,603 passed, zero failed. The release timestamp regression
  was corrected and rechecked in the final full run.
- Both production builds passed, with existing large-chunk and source-map
  warnings; no new dependency.
- Three Playwright browser tests passed on Chromium, including the expanded
  390 x 844 phone-sized equipment assembly, color/offset edits, undo/redo,
  actual attack frame pixels, saved operator and named Studio draft.
- Original authored sprite motion and phone gameplay checks also passed.
- All 192 Studio projected frames retain flat-composition pixel parity in the
  extra-stack test; the source design stays independent.
- Mobile preview beside each adjustment card inspected visually.
- No emoji and diff-whitespace checks passed.

