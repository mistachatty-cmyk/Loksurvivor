/** Local arena input: keyboard fallbacks and distinct standard-mapped controller seats. */
import { getControls, padMove } from '@/game/input/controls';

export interface ArenaMove {
  moveX: number;
  moveY: number;
}

const HOST_KEYS = { left: ['a', 'arrowleft'], right: ['d', 'arrowright'], up: ['w', 'arrowup'], down: ['s', 'arrowdown'] };
const GUEST1_KEYS = { left: ['j'], right: ['l'], up: ['i'], down: ['k'] };

function axisFromKeys(pressed: Set<string>, keys: typeof HOST_KEYS): ArenaMove {
  let moveX = 0;
  let moveY = 0;
  if (keys.left.some((k) => pressed.has(k))) moveX -= 1;
  if (keys.right.some((k) => pressed.has(k))) moveX += 1;
  if (keys.up.some((k) => pressed.has(k))) moveY -= 1;
  if (keys.down.some((k) => pressed.has(k))) moveY += 1;
  return { moveX, moveY };
}

type ArenaPad = Pick<Gamepad, 'axes'> & Partial<Pick<Gamepad, 'buttons' | 'index'>>;

/** A seat belongs to its browser pad index for the lifetime of the match. */
export class ArenaPadSeats {
  private assigned = new Map<number, number>();
  resolve(pads: readonly ArenaPad[], order: readonly number[], seatCount: number): number[] {
    const occupied = new Set(this.assigned.values());
    return pads.map((pad, i) => {
      const index = pad.index ?? i;
      const existing = this.assigned.get(index);
      if (existing !== undefined && existing < seatCount) return existing;
      const seat = order.find((candidate) => !occupied.has(candidate));
      if (seat === undefined) return -1;
      this.assigned.set(index, seat);
      occupied.add(seat);
      return seat;
    });
  }
}

function connectedPads(): ArenaPad[] {
  try {
    if (typeof navigator === 'undefined' || !getControls().gamepad.enabled) return [];
    return Array.from(navigator.getGamepads?.() ?? []).filter((pad): pad is Gamepad => Boolean(pad?.connected));
  } catch { return []; }
}

/** Reserve seats beyond the two keyboard layouts for pads until there are enough pads
 * for everybody. A one- or two-player console match always gets pad input. */
export function readArenaInputs(pressedKeys: Set<string>, seatCount: number, pads: readonly ArenaPad[] = connectedPads(), seats?: ArenaPadSeats): ArenaMove[] {
  if (seatCount <= 0) return [];
  const inputs = Array.from({ length: seatCount }, (_, seat) => seat === 0 ? axisFromKeys(pressedKeys, HOST_KEYS)
    : seat === 1 ? axisFromKeys(pressedKeys, GUEST1_KEYS) : { moveX: 0, moveY: 0 });
  const order = pads.length >= seatCount || seatCount <= 2
    ? inputs.map((_, i) => i) : [...inputs.keys()].slice(2).concat(0, 1);
  const positions = seats?.resolve(pads, order, seatCount) ?? order;
  for (let i = 0; i < Math.min(positions.length, pads.length); i++) {
    const pad = pads[i]!;
    const seat = positions[i]!;
    if (seat < 0) continue;
    const { x, y } = padMove(pad.axes, (button) => Boolean(pad.buttons?.[button]?.pressed), getControls().gamepad.deadzone);
    if (x || y) inputs[seat] = { moveX: x, moveY: y };
  }
  return inputs;
}
