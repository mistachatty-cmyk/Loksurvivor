/**
 * Walk-alongs and Safe Havens: the rules that carry between runs. Pure functions, no engine or React.
 * See docs/SAFE_HAVENS.md.
 */

/** Balance knobs. */
export const NEUTRAL_HP = 6;
/** Minimum gap between two enemy hits on the same neutral. */
export const NEUTRAL_HURT_COOLDOWN_MS = 3500;
/** Chance a fresh neutral runs in after one dies, capped per run. */
export const NEUTRAL_REPLACE_CHANCE = 0.5;
export const NEUTRAL_REPLACE_CAP = 4;
export const NEUTRAL_REPLACE_DELAY_MS = 6000;
/** Buff multiplier after a run where no neutral died. */
export const EMPOWERED_MULT = 1.5;

export interface WalkState {
  /** Neutral kinds that can walk with you. */
  unlockedKindIds: string[];
  equippedKindId: string | null;
  /** The very first one earned: it gets a name and asks to come along. */
  firstKindId: string | null;
  firstAnswered: boolean;
  /** Earned by a run where nobody died; spent by the next run with a walk-along. */
  empowerReady: boolean;
  /** Areas where neutrals can no longer be hurt. */
  safeHavenAreaIds: string[];
  /** Which walk-along made each haven. */
  havenKindByArea: Record<string, string>;
  /** Havens the player has switched off, so neutrals can be hurt there again. */
  havenOffAreaIds: string[];
  /** Havens where everyone was kept alive with protection off. */
  guardedAreaIds: string[];
}

export interface NeutralRunReport {
  /** Kinds still standing at the end. */
  survivedKindIds: string[];
  present: number;
  died: number;
  walkAlongKindId: string | null;
  safeHaven: boolean;
}

export const emptyWalkState = (): WalkState => ({
  unlockedKindIds: [], equippedKindId: null, firstKindId: null,
  firstAnswered: false, empowerReady: false, safeHavenAreaIds: [],
  havenKindByArea: {}, havenOffAreaIds: [], guardedAreaIds: [],
});

export function normalizeWalkState(raw: unknown, kindIds: ReadonlySet<string>, areaIds: ReadonlySet<string>): WalkState {
  const v = (raw && typeof raw === 'object' ? raw : {}) as Partial<WalkState>;
  const list = (x: unknown, ok: ReadonlySet<string>) =>
    Array.isArray(x) ? [...new Set(x.filter((id): id is string => typeof id === 'string' && ok.has(id)))] : [];
  const unlocked = list(v.unlockedKindIds, kindIds);
  const own = (id: unknown) => (typeof id === 'string' && unlocked.includes(id) ? id : null);
  return {
    unlockedKindIds: unlocked,
    equippedKindId: own(v.equippedKindId),
    firstKindId: own(v.firstKindId),
    firstAnswered: v.firstAnswered === true,
    empowerReady: v.empowerReady === true,
    safeHavenAreaIds: list(v.safeHavenAreaIds, areaIds),
    havenKindByArea: Object.fromEntries(Object.entries(v.havenKindByArea ?? {}).filter(([area, kind]) => areaIds.has(area) && kindIds.has(kind))),
    havenOffAreaIds: list(v.havenOffAreaIds, areaIds),
    guardedAreaIds: list(v.guardedAreaIds, areaIds),
  };
}

export function applyNeutralRun(
  state: WalkState,
  run: { areaId: string; cleared: boolean; clearedBefore: boolean; report?: NeutralRunReport },
): WalkState {
  const report = run.report;
  if (!report) return state;
  // An empowerment is spent by any finished run that had a walk-along out.
  let empowerReady = report.walkAlongKindId ? false : state.empowerReady;
  if (!run.cleared) return { ...state, empowerReady };

  const unlockedKindIds = [...new Set([...state.unlockedKindIds, ...report.survivedKindIds])];
  const firstKindId = state.firstKindId ?? report.survivedKindIds[0] ?? null;
  // A Safe Haven cannot lose anyone, so it never earns the glow (otherwise it would be permanent).
  if (!report.safeHaven && report.present > 0 && report.died === 0) empowerReady = true;
  const kind = report.walkAlongKindId;
  const wasHaven = state.safeHavenAreaIds.includes(run.areaId);
  const makesHaven = !wasHaven && Boolean(kind) && run.clearedBefore && report.present > 0;
  const safeHavenAreaIds = makesHaven ? [...state.safeHavenAreaIds, run.areaId] : state.safeHavenAreaIds;
  const havenKindByArea = makesHaven ? { ...state.havenKindByArea, [run.areaId]: kind! } : state.havenKindByArea;
  // Keeper: an existing haven, protection off, the same kind along, and nobody lost.
  const guards = wasHaven && !report.safeHaven && report.present > 0 && report.died === 0
    && kind !== null && kind === (state.havenKindByArea[run.areaId] ?? kind);
  const guardedAreaIds = guards ? [...new Set([...state.guardedAreaIds, run.areaId])] : state.guardedAreaIds;
  return { ...state, unlockedKindIds, firstKindId, empowerReady, safeHavenAreaIds, havenKindByArea, guardedAreaIds };
}
