/**
 * Hideout room ambience -- optional (off unless `meta.hideoutAmbienceEnabled`),
 * procedural, asset-free, and since 0.43.24 built on the shared Lok sound
 * design system (`@lok/sound`), the same engine as world sound in runs, so the
 * hideout and the streets sound like one world. Room content lives in
 * `hideoutSoundPlan.ts`.
 *
 * Same contract as before for its callers: `startHideoutAmbience` returns a
 * handle with `setLevel` and `stop`, or null when audio is unavailable. The
 * hideout has no frame loop, so the handle ticks the engine itself a few
 * times a second and reads the music clock from `beatBus` (read only --
 * playback is never touched). Night follows the player's real clock.
 */

import { createSoundscapeEngine, isNightPhase } from '@lok/sound';
import type { HideoutSceneDef } from '@/game/types';
import { ambienceVolumeGain } from '@/game/state/audioLevelSettings';
import { beatBus } from './beatBus';
import { hideoutSoundscape } from './hideoutSoundPlan';

export interface AmbienceHandle {
  /** 0..1, applied to the whole bed. */
  setLevel: (level: number) => void;
  /** Fades out and releases every node. Safe to call twice. */
  stop: () => void;
}

const TICK_MS = 200;

/** Real local time as a day/night phase (0/1 = midnight). */
function localPhase(): number {
  const d = new Date();
  return (d.getHours() + d.getMinutes() / 60) / 24;
}

export function startHideoutAmbience(
  context: AudioContext | null,
  scene: HideoutSceneDef,
  level: number,
): AmbienceHandle | null {
  if (!context || context.state === 'closed') return null;
  let current = Math.max(0, Math.min(1, level));
  const engine = createSoundscapeEngine(context, hideoutSoundscape(scene), {
    seed: scene.biome.length * 97 + scene.weather.length,
    style: 'digital-dystopia',
    // Callers pass 0.35 (sitting in a room) to 0.85 (the arrival beat); the
    // engine's bed is already mixed to sit under music, so scale up to match.
    ambienceGain: () => Math.min(1.6, current * 2) * ambienceVolumeGain(),
  });
  let stopped = false;

  const step = () => {
    if (stopped) return;
    const clock = beatBus.read();
    engine.setMusic({
      playing: clock.source !== 'none' && clock.energy > 0.01,
      energy: clock.energy,
      bpm: clock.bpm,
      phase: clock.phase,
      confidence: clock.confidence,
    });
    engine.tick(isNightPhase(localPhase()), 0);
  };
  step();
  const timer = setInterval(step, TICK_MS);

  return {
    setLevel: (next) => {
      current = Math.max(0, Math.min(1, next));
      step();
    },
    stop: () => {
      if (stopped) return;
      stopped = true;
      clearInterval(timer);
      engine.dispose();
    },
  };
}
