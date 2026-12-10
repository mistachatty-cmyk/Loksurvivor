import type { AreaDef, RunResult } from '@/game/types';
import { areaCategory } from './areaCategories';

/** A restart is a new attempt at the same activity, not necessarily the same seed. */
export interface RunLaunch {
  areaId: string;
  challengeIds?: string[];
  seed?: number;
  episodeId?: string;
  missionId?: string;
  tutorial?: boolean;
}

export function readPendingRun(raw: string | null): RunLaunch | null {
  try {
    const run = JSON.parse(raw ?? 'null');
    if (!run || typeof run.areaId !== 'string' || !run.areaId.trim()) return null;
    return {
      areaId: run.areaId,
      ...(Array.isArray(run.challengeIds) && run.challengeIds.every((id: unknown) => typeof id === 'string') ? { challengeIds: run.challengeIds } : {}),
      ...(Number.isSafeInteger(run.seed) && run.seed >= 0 && run.seed <= 0xffffffff ? { seed: run.seed } : {}),
      ...(typeof run.episodeId === 'string' ? { episodeId: run.episodeId } : {}),
      ...(typeof run.missionId === 'string' ? { missionId: run.missionId } : {}),
      ...(run.tutorial === true ? { tutorial: true } : {}),
    };
  } catch { return null; }
}

export function retryRun(run: { areaId: string; missionId?: string; episode?: { id: string }; challenges?: readonly { id: string }[] }): RunLaunch {
  return { areaId: run.missionId ?? run.areaId, missionId: run.missionId, episodeId: run.episode?.id, challengeIds: run.challenges?.map(c => c.id) };
}

export function recommendDistrict(playable: readonly AreaDef[], cleared: readonly string[]): AreaDef | undefined {
  return playable.find(a => areaCategory(a) === 'standard' && !cleared.includes(a.id))
    ?? playable.find(a => areaCategory(a) === 'standard') ?? playable[0];
}

export type RunAdvice = 'pothole' | 'mission' | 'early' | 'endless' | 'clear' | 'survive';
export function runAdvice(run: Pick<RunResult, 'cleared' | 'level' | 'deathCause' | 'missionId' | 'missionComplete'> & { endless?: boolean }): RunAdvice {
  if (run.deathCause === 'lethal-pothole') return 'pothole';
  if (run.missionId && !run.missionComplete) return 'mission';
  if (run.cleared || run.missionComplete) return 'clear';
  if (run.level <= 2) return 'early';
  if (run.endless) return 'endless';
  return 'survive';
}

export type HideoutAdvice = 'evolve' | 'rest' | 'equip' | 'district' | 'explore';
export function hideoutAdvice({ evolutionReady, selected, tired, ready, freshDistrict }: {
  evolutionReady: boolean; selected: boolean; tired: boolean; ready: boolean; freshDistrict: boolean;
}): HideoutAdvice {
  if (evolutionReady) return 'evolve';
  if (tired) return 'rest';
  if (!selected && ready) return 'equip';
  return freshDistrict ? 'district' : 'explore';
}
