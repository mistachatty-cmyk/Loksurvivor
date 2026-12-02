/**
 * The bridge from the world sound engine to React: which soundscape is
 * playing, day or night, and whether it is locked to the music's beat.
 *
 * Same idea as `beatBus` -- a tiny module-level store the run loop writes and
 * UI reads -- but it only notifies when something a human would see changes,
 * so writing it every frame costs nothing and the music bar never re-renders
 * at 60 fps.
 */

import { useSyncExternalStore } from 'react';

export interface WorldSoundStatus {
  active: boolean;
  soundscapeId: string;
  night: boolean;
  beatLocked: boolean;
}

let current: WorldSoundStatus | null = null;
const listeners = new Set<() => void>();

const same = (a: WorldSoundStatus | null, b: WorldSoundStatus | null) =>
  a === b ||
  (!!a && !!b && a.active === b.active && a.soundscapeId === b.soundscapeId && a.night === b.night && a.beatLocked === b.beatLocked);

/** Called by the run loop each frame; null when no run is playing. */
export function publishWorldSoundStatus(next: WorldSoundStatus | null): void {
  if (same(current, next)) return;
  current = next ? { ...next } : null;
  for (const l of listeners) l();
}

export function readWorldSoundStatus(): WorldSoundStatus | null {
  return current;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** React: the current world sound, or null outside a run. */
export function useWorldSoundStatus(): WorldSoundStatus | null {
  return useSyncExternalStore(subscribe, readWorldSoundStatus, () => null);
}
