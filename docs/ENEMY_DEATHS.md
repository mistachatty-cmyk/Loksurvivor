# Enemy deaths

`data/enemyDeaths.ts` picks a style; `render/enemyDeaths.ts` draws it from the rig's own blocks, so every enemy has every style.
Add a style: one entry in `DEATH_STYLES` and one `case`.

Styles: vaporize, burn, hole, bees, shatter, electrocute, melt, sliced, glitch, burst, crushed, vortex, ascend, topple, petrify, deleted, sonic, balloon, and the rare encore (1 in 80).
Bees need 3 bee hits. Living enemies show bees, flames or sparks while affected.
Limits: 14 fancy deaths at once (the rest dissolve quickly); off when effect motion is off.

Ideas not built: death sounds per style, leftover marks on the floor (ash, puddle), boss-only finales, a Bestiary page replaying the styles you have seen.
