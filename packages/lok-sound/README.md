# @lok/sound -- the Lok sound design system

One sound system for every Lok game, the way Lok Facet is one icon system. It gives a game a living world
(ambience bed, accents, footsteps, creature voices) that is synthesized in the browser (no audio files, no
network) and that listens to the game's music clock.

Plain JS with type declarations, no build step, same pattern as `@lok/jukebox`. Pure rules run under
`node --test`; the engine is browser-only.

## The pieces

| File | What it is |
|---|---|
| `tokens.js` | The numbers every game mixes against: `MIX` (bed under music 0.14, bed solo 0.30, action 0.6, duck depth), `FREQ` (bed high-pass 140 Hz), `BUDGET` (10 voices, 10 accents per 4 s window, chatter never under 0.7 s, 460-unit hearing radius), `TIMING` (stride 26 units, max beat wait 0.35 s). Change a token here, never in a game. |
| `styles.js` | World styles, the sonic version of a colour theme. `digital-dystopia` (Survivor 616: nature rebuilt from data, creatures bit-crushed, drones and dead PA loops), `medieval-realm` (Loks Queens N Kings: clean, warm, bells and hearths), `neutral` (a new game before it has an identity). |
| `plan.js` | Pure decisions: seeded accent plans, day/night, stride, chatter timing, spatial falloff, and music coupling (`bedLevelFor` energy ducking, `snapToGrid` beat lock). |
| `engine.js` | `createSoundscapeEngine(ctx, soundscape, options)`: the live Web Audio engine. |

## A soundscape is data

```js
{
  id: 'streets',
  style: 'digital-dystopia',
  digitize: 0.4,                       // how much of this place's nature comes back as data
  bed: { wind: 0.45, hum: 0.4, data: 0.35, rain: 0, water: 0, buzz: 0, room: 0 },
  day: { bird: 1.6, drone: 0.9, broadcast: 0.3 },   // events per minute
  night: { cricket: 2.6, drone: 1.1 },
  footstep: 'concrete',
  melody: { notes: [220, 261.63, 392], everySec: 5 },  // optional: the place humming to itself, only when no music plays
}
```

A game maps its own places to soundscapes (616 does it from each map's theme, sky, landmark and name, so a new
map needs no sound authoring) and its own creatures to the nine voices: `growl`, `screech`, `servo`, `gurgle`,
`glitch`, `moan`, `buzz`, `grunt`, `roar`.

## Wiring it into a game (five calls)

1. Create once per scene with the app's ONE shared AudioContext:
   `createSoundscapeEngine(ctx, scape, { seed, style, ambienceGain, actionGain })`.
2. Every rendered frame: `engine.setMusic({ playing, energy, bpm, phase, confidence })` from the game's beat
   clock, then `engine.tick(night, combat)`.
3. When the player's foot lands (`advanceStride`): `engine.footstep(surface, foot)`.
4. Now and then, a nearby creature: `engine.voice(kind, gain, pan, pitch, digitize)` (gain and pan from
   `spatialize`). It waits for the next half beat when the music has one.
5. On a big moment (boss kill, ultimate, going down): `engine.duck(0.6)`. On a loud downbeat in a style with
   `pulseWithMusic`: `engine.accentNow('gridPulse')`. `dispose()` when the scene ends.

## Rules the engine keeps

- The bed is air, not rumble: everything under 140 Hz is cut. Accents and actions skip that filter.
- The bed breathes against the music: loud drops push it down, quiet intros and the gap between tracks let
  the world back in, and with no music it rises so a game is never dead air.
- Music playback is never touched. The engine only reads the clock.
- Voice slots are counted on the audio clock, not timers, so a throttled tab cannot leak them.
- Modulation (tremolo, rotor chop) always scales a sound, never adds to its envelope. Adding made growls about
  15 times too loud in the first pass; the spectrogram check caught it.
- The bit-crusher is driven hot and turned back down after, because crushing a quiet sound turns it into loud
  square steps.

## How to check a change by ear without a speaker

Render offline in headless Chrome (`OfflineAudioContext`, step time with `ctx.suspend(t)`), write a WAV, and
look at a spectrogram (`ffmpeg -lavfi showspectrumpic`). Footsteps should read as thin vertical ticks above
the bed, the bed should sit between roughly 300 Hz and 1 kHz, and nothing but a boss should paint a solid
column down to 20 Hz.

Run the tests: `pnpm --filter @lok/sound test`.
