# Lok game starter: design practices for every new game

Status: living standard, started 2026-11-28. Read this before building a new Lok game or bringing an older one
up to ecosystem quality. It pairs with `LOK_DESIGN_STANDARD.md` (art, feedback, parity) and
`LOK_COST_DISCIPLINE.md` (no new network or image cost). Every AI working on a Lok game follows it.

The goal: a new game starts on day one with a world, a sound, a flow and a settings page that already feel
like the family, so the team builds the game itself instead of rebuilding the basics.

## 1. Write the world first (one page)

Before code, write a short world sheet in the game's repo docs. Sound, art and copy all read from it.

- **What happened to this world, and who is left.** Survivor 616: the city turned digital; few people
  remain; most creatures were rebuilt from data. Queens N Kings: a living medieval realm.
- **Its texture in three words** (616: data, emptiness, hum).
- **What nature sounds and looks like here** (616: birds still fly, but glitched; crickets tick like clocks).
- **What runs for nobody** (616: the power grid, a public-address loop, patrol drones).
- **The sound style** from `@lok/sound` (`digital-dystopia`, `medieval-realm`, or a new style added there).

## 2. Sound: start on the Lok sound design system

Use `@lok/sound` (`packages/lok-sound`, README there). Never start a game silent.

- Map every place to a soundscape from data the game already has (theme, weather, landmarks, names), so new
  levels get sound without extra authoring.
- Map every creature family to one of the nine voices, and decide how digitized each is in this world.
- Wire the five calls (README, "Wiring it into a game"). Read the game's beat clock; never touch music
  playback.
- Every impact has three layers: the tone, a body thump and a transient click (616: `SFX_IMPACT_LAYERS`).
  One oscillator alone reads as a blip.
- Footsteps follow the ground.
- The world gets louder when the music is quiet or off. A game is never dead air.
- Check by ear without a speaker: render offline and read a spectrogram before shipping (README).

## 3. Flow: always offer the next step

At every end point, offer a way forward next to the repeat, never only the repeat.

- **End of a round, run or match:** show **Next map** (or next level, next opponent) beside **Run it back**.
  Survivor 616: `nextMapAfter()` in `src/game/data/nextMap.ts` picks the map this one unlocks, or the next
  playable map in the same set, uncleared first. Endless sessions are never offered from a finite map.
- **It is a toggle, on by default.** Some players and some modes are better with only a repeat (speed-run
  practice, score chasing). 616: Settings > Gameplay > Next map offer.
- **Never offer something the player cannot play.** A locked next map is not shown.
- The same rule covers menus: after buying, offer equip; after a level-up, offer the upgrade screen; after a
  win, offer the share card.

## 4. Settings every Lok game ships with

- Music volume and on/off; effects on/off plus volume; ambience volume; world sound on/off.
- Haptics: strength, phone, controller, impulse triggers, and the five kinds of moment, each with a Try button.
- Bass shake (Amount, Threshold) for games with a camera; a music backdrop for menus (on by default).
- Next step offers (section 3).
- Reduced motion, power save, Calm theme.
- Language ("Match my device" by default).
- Dev Mode: every system in the game toggleable, including ones that are off by default.

Feel preferences (volumes, offers) are device-local. Progress is synced.

## 5. Replay and retention hooks to plan from the start

- Speed-run support: a run timer, splits per map, and a Next map flow so a full route can be run back to back.
- A daily reason to return (the Lok Sky Calendar events are shared across games).
- A share card at the end of every run.
- Anything that needs a backend (ghosts, leaderboards, cross-game streaks) goes in the repo docs as an
  unbuilt idea, not in code.

## 6. Art, copy and quality rules (from the design standard)

- No emoji or system symbols. Lok Facet glyphs only (`LOK_DESIGN_STANDARD.md`).
- Detailed, high-quality art, never flat placeholders. Worlds feel juicy and interactive to touch.
- Every theme or customization made adds one more to the reserve pool at a different quality level.
- Player-facing text goes through the translation file.

## 7. Definition of done for a feature

1. Typecheck and tests pass; pure rules have tests.
2. Checked by eye (screenshot) and, for sound, by spectrogram.
3. A settings toggle exists if the feature changes how the game feels.
4. Version bumped with plain patch notes.
5. Repo docs and agent memory updated with the why.
6. Pushed to a side branch. Never merged to main or deployed without the owner saying so.
7. The passed list (section 8) is updated.

## 8. Passed list

Everything done to this standard, across the whole app, kept in one place.

- 2026-11-28, Survivor 616: world sound in runs (map ambience, footsteps, creature voices, heavier hits);
  moved into the shared `@lok/sound` system with world styles; soundscapes rewritten for the digital
  dystopia (data wind, grid hum, patrol drones, empty-plaza PA, glitched birds, digitized creatures); bed
  breathes against the music's loudness; creature voices and digital accents lock to the beat; soft grid pulse
  on loud downbeats; the world ducks on boss kills and ultimates; the music bar shows which world sound is
  playing; Next map offer on the run summary with a toggle.
- Not yet to this standard: Loks Queens N Kings sound (ambience is tied to the music toggle; sparse accents;
  no unit voices in battle). Next step: adopt `@lok/sound` with the `medieval-realm` style.
- 2026-11-28, Survivor 616: hideout room sound moved onto `@lok/sound` (rooms as places in the dead city,
  weather overlays, music-box line that steps aside when music plays, real-clock night); the bed's low cut is
  now two-stage for every game.
- 2026-11-28, Survivor 616 (v0.43.21): haptics v2 from the shared SDK (categories, phone/controller/impulse
  triggers, authored rumble, iPhone Taptic fallback) fed from every SFX cue; bass shake in runs (Amount and
  Threshold); music backdrop behind every menu screen (four scenes, on by default, theme-coloured), also in the
  ecosystem component library (`components/music-backdrop`).
- Planned, not built: classic map overhaul (`docs/CLASSIC_MAPS_OVERHAUL_PLAN.md`) and Wall Rules
  (`docs/WALL_RULES_PLAN.md`).
- Not yet checked across the app: Lok Party minigames, arcade, LokPet battles, the Studio, menus. Each should
  move onto `@lok/sound` next.
