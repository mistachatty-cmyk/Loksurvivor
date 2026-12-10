/** Scene-only presence: no saved roster mutation and no catch-up burst. */
export interface Presence {
  active: string | null;
  previous: string | null;
  until: number;
  arrived: number;
  invited: boolean;
  next: number;
}
type Mode = 'on' | 'quiet' | 'off';
export function createPresence(now: number, rng: () => number): Presence {
  return { active: null, previous: null, until: 0, arrived: 0, invited: false, next: now + 8000 + rng() * 12000 };
}
export function stepPresence(state: Presence, ids: readonly string[], now: number, rng: () => number, mode: Mode, keep = false): string | null {
  if (state.active && ((mode === 'off' && !state.invited) || !ids.includes(state.active) || (!keep && now >= state.until))) {
    state.previous = state.active;
    state.active = null;
    state.invited = false;
    state.next = now + (45000 + rng() * 55000) * (mode === 'quiet' ? 3 : 1);
  }
  if (mode === 'off' || !ids.length || state.active || now < state.next) return state.active;
  const pool = ids.length > 1 ? ids.filter(id => id !== state.previous) : ids;
  state.active = pool[Math.floor(rng() * pool.length)] ?? null;
  state.arrived = now;
  state.until = now + 10000 + rng() * 8000;
  return state.active;
}
/** CSS-pixel size, intentionally unrelated to device pixel ratio. */
export function sceneBodyHeight(width: number, height: number): number {
  return Math.max(1, Math.min(104, height * .48, width * .23));
}
export function rigScale(pixelHeight: number, targetHeight: number): number {
  return targetHeight / Math.max(1, pixelHeight);
}

/** Fade at the edges of the visit, without fading an actor being used. */
export function presenceOpacity(state: Presence, now: number, keep = false): number {
  if (!state.active) return 0;
  return Math.max(0, Math.min(1, (now - state.arrived) / 650, keep ? 1 : (state.until - now) / 650));
}

/** An explicit crew command may invite one ally even with ambient events disabled. */
export function invitePresence(state: Presence, ids: readonly string[], now: number, rng: () => number): string | null {
  if (!state.active || !ids.includes(state.active)) {
    const pool = ids.length > 1 ? ids.filter(id => id !== state.previous) : ids;
    state.active = pool[Math.floor(rng() * pool.length)] ?? null;
    state.arrived = now - 650;
  }
  if (state.active) {
    state.invited = true;
    state.until = now + 18000;
  }
  return state.active;
}
