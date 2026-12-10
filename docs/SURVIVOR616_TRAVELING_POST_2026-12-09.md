# Survivor 616 0.57 — Traveling Post

Owner: Codex; status: local review. Scope: shared Lok Chat collection logic, Survivor chat gallery, inventory shortcut, authored catalog and tests. No character art changes.

## Player loop
Open Lok Chat > Gallery > Request a postcard (or /postcard). One new mail-route card per local day, six total, with three existing Survivor city backdrops and three fictional guest cards (Lok Party, Queens N Kings, Lok Mech Arena). Visit 05:00–07:59 or 23:00–01:59 for two extra cards. Three /knock commands in one open chat discover Paper Moth; three accepted crew messages in one open chat collect a crew postcard. Gallery has game, series, type and discovery filters; missing cards show hints rather than the full art. The Forgotten Door has no new behavior. No random pressure, rewards, currencies, paid entitlements or streak loss.

## Inventory separation and expansion
Survivor's existing packs, gear, materials and currency remain in its own inventory, which links to the Lok Chat gallery. Shared @lok/chat offers a namespaced catalog and versioned collection format containing only collectible IDs and receipt timestamps. The Survivor adapter stores it on the current browser origin, separately from conversation history. Other origins do NOT currently share it. Unknown valid IDs survive normalization; newer formats are not overwritten. Browser local time and storage are not authoritative; local cosmetics never grant access or rewards.

Next integration: each game supplies reviewed public artwork and stable IDs, with attribution/source metadata for imported assets. The guest postcards are fictional correspondence, not proof of a visit to those games; they have typographic artwork placeholders until approved art is imported. For cross-origin/account inventory, create a separately reviewed authenticated, owner-scoped service with server-approved catalog and receipts; never trust client claims to unlock protected items. Keep chat credentials, private assets and developer capabilities out of the collection. Do not connect chat directly to private APIs. No backend or deployment in this batch.

## Verification
Shared unit tests include time boundaries, deduplication, daily cadence, wrong event/count and corrupt saves. A mobile E2E scenario covers collection, filtering and reload; browser execution currently blocked by missing Chromium binary in this environment.
