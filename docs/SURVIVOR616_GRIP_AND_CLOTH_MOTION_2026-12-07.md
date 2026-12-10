# Survivor 616 0.47.0: gear in motion

Owner: Codex; continuing the original-art handoff (issues #179 and #419).
Branch: fix/s616-original-art-handoff; prior local commit de9ce4b (0.46.0).
Status: local candidate; no remote source changes or deployments.

## Build notes

- The primary held item's hand can be selected in Assets. Choosing left
  mirrors attack pose deltas, including arm identities and width-changing
  rectangle edges. Additional held layers independently select either hand;
  their existing color and pixel offsets remain editable. Left-hand choices
  are optional saved fields, compatible with existing FORGE1 codes.
- Rigid held pieces have independent grip keys, driven by the outer edge of
  the corresponding arm. A right-arm extension moves the held item by its
  translation plus its width delta. For a mirrored left-arm extension the
  left edge already includes the mirrored width delta. Equipment retains
  its authored pixel dimensions and stays attached to the striking hand.
- Capes and tattered backs split off their lower hems; scarf ends have their
  own motion. The rest geometry is preserved. Motion-enabled designs animate
  the loose details with a small delayed flutter in idle, walking and attack
  poses, keeping the upper seam attached. Motion-free designs retain their
  original clothing geometry.
- Staff Keeper and Shieldbearer bring the total to 11 reusable motion sets.
  Both feature distinct idle, walk and four-frame 280 ms attack clips. Three
  new pocket-sized pixel-art held props (wardstaff, fieldshield, relayblade)
  bring the catalog to 213 choices. Existing artwork/skins are not replaced.
- Derived attachment frames are computed once at rig construction, not
  inside the per-frame renderer. Existing cached sprites, portrait bounds,
  reduced-motion behavior and Studio projections use the same frame data.
  No new dependencies, network calls, simulation rules, damage or timing
  changes. Left-handed attacks alter appearance, not aim or hit calculations.

## Verification

- TypeScript no-emit passed.
- Full unit suite: 1,605 passed, zero failed; 23 focused tests also passed.
- Both production builds passed; existing chunk-size and source-map warnings remain.
- All three Playwright tests passed: phone-size workshop, primary left-hand
  placement, extra shield hand changes, original motion, actual attack-frame
  pixels, undo/redo, save and 192-frame Studio draft handoff.
- All 192 flat/stacked Studio projection frames matched for the new cape and
  left-handed staff design. The source design remained independent.
- Inspected the 390 x 844 assembly and grip editor screenshots.
- Diff-whitespace and no-emoji checks passed.

## Known limits and next work

- This remains a pixel-rectangle animation system, not full skeletal
  rotation or articulated elbows. Weapon yaw and arbitrary pivots would
  need a separate design pass. New grip poses are limited to the Forge;
  the original roster remains unchanged.
- Existing Studio uses 48x48 logical pixels, 192 projected frames and a
  16-layer limit. Extra layer separation falls back within a crowded depth
  band. Direction projections are review drafts, not hand-drawn final art.
- Shieldbearer is an appearance preset, not a gameplay blocking ability.
  Physical Xbox Series X and iPhone Safari, signed-in sync and measured
  frame-time budgets are not verified in this pass.
- Next: actual dash/duck poses using existing game state and reduced-motion
  controls; further personality gestures and distinct creature anatomy.
- Preserve the earlier accepted commits; rejected experimental replacement
  V2 art must not be integrated. Obtain explicit push/deploy permission.
