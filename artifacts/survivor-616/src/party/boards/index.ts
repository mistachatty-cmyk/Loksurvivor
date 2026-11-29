/**
 * Every Lok Party board, in lobby order. The index is what travels online (see `withBoard` in lokBoard.ts),
 * so only ever add boards at the end.
 */

import type { BoardDef } from '../lokBoard';
import { FLOODWALL } from './floodwall';
import { MONROE_LOOP } from './monroeLoop';
import { PAWNFORD } from './pawnford';

export const BOARDS: BoardDef[] = [MONROE_LOOP, PAWNFORD, FLOODWALL];
export type BoardId = 'monroe-loop' | 'pawnford' | 'floodwall';
export const BOARD_IDS: BoardId[] = BOARDS.map((b) => b.id as BoardId);

export function boardAt(index: number): BoardDef {
  return BOARDS[Math.max(0, Math.min(BOARDS.length - 1, Math.floor(index) || 0))];
}
export function boardIndex(id: string): number {
  const i = BOARDS.findIndex((b) => b.id === id);
  return i < 0 ? 0 : i;
}
