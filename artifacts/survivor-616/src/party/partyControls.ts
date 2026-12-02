/**
 * Lok Party controls: which way the player is steering (Auto, Gamepad, Touch) and the pure helpers that turn a
 * stick or d-pad push into a choice between paths. The mode is remembered on this device.
 *
 * Auto uses the gamepad as soon as one is connected. Gamepad forces it (the controller is claimed so A never
 * clicks a menu behind the board). Touch ignores controllers entirely.
 */

export type PartyControlMode = 'auto' | 'pad' | 'touch';
export const PARTY_CONTROL_MODES: PartyControlMode[] = ['auto', 'pad', 'touch'];
export const PARTY_CONTROLS_EVENT = 'lok:party-controls';
const KEY = 'survivor616.partyControls.v1';

export function readPartyControls(): PartyControlMode {
  try {
    const v = window.localStorage.getItem(KEY);
    return v === 'pad' || v === 'touch' ? v : 'auto';
  } catch { return 'auto'; }
}

export function writePartyControls(mode: PartyControlMode): void {
  try { window.localStorage.setItem(KEY, mode); } catch { /* the choice lasts until the page closes */ }
  window.dispatchEvent(new Event(PARTY_CONTROLS_EVENT));
}

export function nextPartyControls(mode: PartyControlMode): PartyControlMode {
  return PARTY_CONTROL_MODES[(PARTY_CONTROL_MODES.indexOf(mode) + 1) % PARTY_CONTROL_MODES.length];
}

export function padWanted(mode: PartyControlMode, connected: boolean): boolean {
  return mode === 'pad' || (mode === 'auto' && connected);
}

export interface PathOption { id: string; dx: number; dy: number }

/** The path that lies most in the direction pushed; keeps the current one if the push is too small to mean anything. */
export function pickPath(options: readonly PathOption[], vx: number, vy: number, current: string, minPush = 0.5): string {
  if (!options.length) return current;
  if (Math.hypot(vx, vy) < minPush) return current;
  let best = current;
  let bestDot = -Infinity;
  const push = Math.hypot(vx, vy);
  for (const o of options) {
    const len = Math.hypot(o.dx, o.dy) || 1;
    const dot = (o.dx * vx + o.dy * vy) / (len * push);
    if (dot > bestDot) { bestDot = dot; best = o.id; }
  }
  return best;
}

/** Next (or previous) path in a loop: the one-button way to choose when a stick is awkward. */
export function cyclePath(options: readonly PathOption[], current: string, step: 1 | -1 = 1): string {
  if (!options.length) return current;
  const i = options.findIndex((o) => o.id === current);
  return options[(i + step + options.length) % options.length].id;
}
