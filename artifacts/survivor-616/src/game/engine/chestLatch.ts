/** A fictional three-dial matching puzzle. Pure visual interaction; chest payouts
 * remain governed by the existing chest window and reward policy. */
import { createRng } from './math';

export const CHEST_LATCH_STEPS = 5;
export interface ChestLatch {
  targets: readonly number[];
  positions: readonly number[];
}
export function createChestLatch(window: number): ChestLatch {
  const rng = createRng(window * 8191 + 616);
  return { targets: Array.from({ length: 3 }, () => 1 + Math.floor(rng() * (CHEST_LATCH_STEPS - 1))), positions: [0, 0, 0] };
}
export function advanceChestLatch(lock: ChestLatch, index: number): ChestLatch {
  if (!Number.isInteger(index) || index < 0 || index >= lock.positions.length || lock.positions[index] === lock.targets[index]) return lock;
  return { ...lock, positions: lock.positions.map((value, i) => i === index ? (value + 1) % CHEST_LATCH_STEPS : value) };
}
export function isChestLatchAligned(lock: ChestLatch): boolean {
  return lock.positions.every((position, index) => position === lock.targets[index]);
}
