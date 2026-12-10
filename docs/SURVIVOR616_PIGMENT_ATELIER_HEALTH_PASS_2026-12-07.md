# Survivor 616 — The Pigment Atelier, 0.52.0

Owner: Codex. Goal: add 20 new Paint Gallery palettes, improve the V1
preview presentation, and make a focused health pass. Related open issue:
#41 (global customizations). Status: local candidate for review. Scope is
the gallery registry, gallery UI, original rig preview presentation, and
purchase ownership validation. No source publication or deployment.

## Collection

Exactly 20 new independent color recipes: eight standard still palettes,
four uncommon, four rare and four legendary animated palettes. The 12
animated choices use the existing effect registry; neither characters nor
gameplay stats change. The existing tier purchasing and ownership policy,
LokToken catalog and local fallback are retained. All 20 are in the everyday
shop and exported in the catalog SQL. Live catalog seeding is a separate
coordinated action, not performed here.

- Standard: Vermilion Press, Cobalt Porcelain, Olive Linen, Graphite Rose,
  Saffron Clay, Mineral Aqua, Plum Inkwell, Limestone Copper.
- Uncommon: Wax and Wick, Wet Gouache, Verdigris Clock, Silk Tide.
- Rare: Kiln Blue, Pressed Orchid, Silver Halide, Rain on Pigment.
- Legendary: Opal Inlay, Celestial Enamel, Black Cherry Lacquer, Dawn to Indigo.

Use the Pigment Atelier button to browse the 20 without searching the full
catalog. Existing tier, search, ownership and clear-filter controls still work;
the result count excludes unowned hidden themes, swatches show ink, shadow,
body, accent, highlight and glow. Only the selected swatches animate; touch
targets are larger and the selected preview name updates with audio feedback.

## V1 presentation

Common idle/attack scale and feet baseline in the shop and compact roster
cosmetic preview, validated against every original rig and every idle/attack
frame at 72 and 158 CSS pixels. Decorative palette animation is applied around
the portrait rather than scaling, translating or fading the entire model.
Power saver stops preview motion; reduced-motion preference stops decorative
animation. Original model geometry, sprites, reference art and combat behavior
are unchanged. No V2 work; rejected V2 and 0.50.0 commits remain excluded.

## Health and checks

- Repo architecture audit: 990 source files before changes; existing explicit
  randomness in pet battles and quick fight remains a potential replayability
  improvement, not a regression. Other flagged DOM matches are comments.
- Full code suite: 1,616 tests passed, 0 failed (four new tests).
- TypeScript and both production builds passed. Existing build size and
  source-map warnings are backlog items, not build errors.
- Game-feel script: all checks passed via Node's installed TS loader
  (the default tsx CLI could not open its IPC pipe in this environment).
- Generated asset catalog and public update feed refreshed and checked.
- 347 cards and 437 catalog entries exported for review; 20 new palette
  SKUs present, reserve pool SKU absent. No database writes.
- New gallery browser test authored: mobile discovery, pagination, tier filter,
  preview, local purchase, equip, save persistence, width and error assertions.
  Browser execution blocked by missing local Chromium and loopback connection
  refusal. No claim of new visual, physical iPhone, Xbox or controller validation.
  The swatch sheet is an exact static illustration of the recipes, not a screenshot.

## Next checks

Run gallery and companion cosmetic Playwright specs plus chest regression,
on a browser-enabled environment; verify real-device viewport and controller.
Review catalog SQL before coordinated publication. Continue gameplay-focused
quality passes on dungeon pickups, inventory feedback, menu focus, build size
and replayable seeded combat. Preserve V1 original art and keep V2 untouched.
