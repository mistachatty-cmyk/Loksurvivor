/**
 * "Next map" after a run: the map the player would naturally play after this
 * one, so the summary can offer it next to Run it back.
 *
 * Lok design practice: a finished round always offers a way forward, not only
 * a repeat (docs/LOK_GAME_STARTER.md, "Always offer the next step"). Pure, so
 * the choice is tested and identical on every screen that asks.
 *
 * Order of preference:
 *  1. A map this one unlocks (`unlock: clearArea` pointing here) that the
 *     player can play, same category (a 2x map leads to the next 2x map),
 *     not yet cleared first.
 *  2. Otherwise the next playable map in the same category, in list order,
 *     not yet cleared first.
 * Endless maps are never offered from a finite map (they are a different
 * kind of session), and an endless run gets no next map.
 */

import type { AreaDef } from '@/game/types';
import { areaCategory } from './areaCategories';

export function nextMapAfter(
  areaId: string,
  allAreas: readonly AreaDef[],
  playable: readonly AreaDef[],
  clearedAreaIds: readonly string[] = [],
): AreaDef | null {
  const current = allAreas.find((a) => a.id === areaId);
  if (!current || current.endless) return null;
  const category = areaCategory(current);
  const playableIds = new Set(playable.map((a) => a.id));
  const cleared = new Set(clearedAreaIds);
  const ok = (a: AreaDef) => a.id !== areaId && playableIds.has(a.id) && !a.endless && areaCategory(a) === category;
  const freshFirst = (list: AreaDef[]) => list.find((a) => !cleared.has(a.id)) ?? list[0] ?? null;

  const unlockedByThis = allAreas.filter((a) => a.unlock.kind === 'clearArea' && a.unlock.areaId === areaId && ok(a));
  const chained = freshFirst(unlockedByThis);
  if (chained) return chained;

  const index = allAreas.findIndex((a) => a.id === areaId);
  const after = [...allAreas.slice(index + 1), ...allAreas.slice(0, index)].filter(ok);
  return freshFirst(after);
}
