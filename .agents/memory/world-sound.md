# World sound in runs (2026-11-28, v0.43.18)

Why: Eric said runs sounded "dark, dank, nothing" whenever music was off. Only combat blips existed;
the hideout had an optional room bed but runs had no ambience, footsteps or enemy voices.
Loks Queens N Kings already had layered hits, a wind/bird/bell bed and surface footsteps
(`apps/v2/audio/ambience.ts`, `sfx.ts`), so this brings 616 up to parity and past it.

Files (same pure/live split as `sfxCues.ts` / `sfxEngine.ts`):
- `src/game/audio/worldSoundPlan.ts` -- pure, tested: area -> soundscape (from endlessTheme, sky,
  landmark and words in the area's own id/name/district; descriptions only feed the water check
  because 616 lore says "data" everywhere), seeded accent plans, day/night from `cycle.phase`,
  stride tracking, enemy voice by family/name, spatial falloff.
- `src/game/audio/worldSound.ts` -- live Web Audio, procedural, no files, shared AudioContext.
- `src/game/audio/worldSoundDirector.ts` -- reads `World` once per rendered frame in RunScreen.
  Render-side only; the sim never knows, so determinism and gameplay are untouched.
- `SFX_IMPACT_LAYERS` in `sfxCues.ts` adds a thump + click under hit/crit/kill/break/stomp,
  styled by the equipped sound pack.

Decisions:
- On by default (device-local `survivor616.worldSound`, Settings > World sound in runs).
  Footsteps/voices also obey the Gameplay SFX toggle and volume; the bed uses the Ambience volume.
- The bed rises when no music plays (0.30) and sits under music (0.14).
- The bed is high-passed at 140 Hz. The first render was a sub-bass rumble that buried footsteps
  (checked by rendering offline in headless Chrome and reading the spectrogram). Accents skip the EQ.
- Voice slots are counted on the audio clock (max 10), chatter never faster than ~0.7 s, accents
  capped at 10 per 4 s window and thinned when the screen is crowded. 1000-enemy swarms stay a texture.

Not built yet (ideas): per-weapon swing/whoosh sounds, footsteps for allies/guests, surface switching
per ground tile (puddles, grass patches), reverb on roofed maps, a Dev Mode panel to solo each layer.
