/**
 * Daily Block card on the map picker: today's seeded block, the streak, today's best and
 * what the first finish pays. Text only (no stock icons), Lok press/focus feedback.
 */
import { useMemo } from 'react';
import { useMeta } from '@/game/state/metaStore';
import { areaCategory } from '@/game/data/areaCategories';
import { contractDayKey } from '@/game/data/contracts';
import {
  dailyBlockReward,
  dailyBlockSeed,
  dailyBlockToday,
  liveDailyStreak,
  pickDailyBlockArea,
} from '@/game/data/dailyBlock';
import { useT } from '@/lib/i18n';

/** Today's block for the current save, or null when no standard map is open yet. */
export function useDailyBlock() {
  const { unlockedAreas, meta } = useMeta();
  const dayKey = contractDayKey();
  return useMemo(() => {
    // Blocks the player has already cleared, so the daily is about beating a score on a known street,
    // not a first look at a map that can end the run in seconds. Before any clear, every open standard map.
    const standard = unlockedAreas.filter((area) => areaCategory(area) === 'standard');
    const cleared = standard.filter((area) => meta.clearedAreaIds.includes(area.id));
    const pool = (cleared.length > 0 ? cleared : standard).map((area) => area.id);
    const areaId = pickDailyBlockArea(dayKey, pool);
    const area = areaId ? unlockedAreas.find((a) => a.id === areaId) : undefined;
    if (!area) return null;
    const today = dailyBlockToday(meta.dailyBlock);
    return { dayKey, area, seed: dailyBlockSeed(dayKey), today, streak: liveDailyStreak(meta.dailyBlock) };
  }, [unlockedAreas, meta.dailyBlock, meta.clearedAreaIds, dayKey]);
}

function untilMidnight(now = new Date()): string {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const mins = Math.max(1, Math.round((next.getTime() - now.getTime()) / 60000));
  const h = Math.floor(mins / 60);
  return h > 0 ? `${h}h ${mins % 60}m` : `${mins}m`;
}

export function DailyBlockCard({ onPlay }: { onPlay: (areaId: string, seed: number, dayKey: string) => void }) {
  const t = useT();
  const daily = useDailyBlock();
  if (!daily) return null;
  const { area, seed, dayKey, today, streak } = daily;
  // The streak the first finish today would land on.
  const nextStreak = today.claimed ? streak : streak + 1;
  const reward = dailyBlockReward(nextStreak);
  const played = today.attempts > 0;

  return (
    <section
      className="relative mb-6 overflow-hidden border border-amber-300/40 bg-gradient-to-br from-amber-950/40 via-black/40 to-fuchsia-950/30 p-4 sm:p-5"
      data-testid="section-daily-block"
    >
      <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rotate-45 border border-amber-300/20" aria-hidden />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[.25em] text-amber-200">{t('daily.kicker')}</p>
        <p className="font-mono text-[10px] uppercase tracking-widest text-white/50">{t('daily.resets', { time: untilMidnight() })}</p>
      </div>
      <h2 className="mt-1 text-xl font-black uppercase leading-tight text-white">{t('daily.title', { map: area.name })}</h2>
      <p className="mt-1 text-xs text-white/65">{t('daily.body')}</p>

      <div className="mt-3 grid grid-cols-2 gap-2 font-mono text-[11px] uppercase tracking-wide">
        <div className="border border-white/10 bg-black/30 px-3 py-2" data-testid="text-daily-streak">
          <span className={streak > 0 ? 'font-bold text-amber-200' : 'text-white/50'}>
            {streak > 0 ? t('daily.streak', { count: streak }) : t('daily.streakNone')}
          </span>
        </div>
        <div className="border border-white/10 bg-black/30 px-3 py-2" data-testid="text-daily-best">
          <span className={played ? 'font-bold text-white' : 'text-white/50'}>
            {played ? t('daily.best', { score: today.bestScore, attempts: today.attempts }) : t('daily.bestNone')}
          </span>
        </div>
      </div>

      <p className={`mt-3 text-xs ${today.claimed ? 'text-emerald-200/80' : 'font-bold text-amber-100'}`} data-testid="text-daily-reward">
        {today.claimed
          ? t('daily.claimed')
          : t(reward.skeletonKeys > 0 ? 'daily.rewardKey' : 'daily.reward', { cred: reward.cred, cards: reward.cardCredits })}
      </p>
      {today.allTimeBestScore > 0 && today.daysPlayed > 1 ? (
        <p className="mt-1 font-mono text-[10px] uppercase tracking-widest text-white/45">{t('daily.allTime', { score: today.allTimeBestScore })}</p>
      ) : null}

      <button
        type="button"
        onClick={() => onPlay(area.id, seed, dayKey)}
        className="mt-4 min-h-12 w-full border border-amber-100/70 bg-amber-200 px-4 font-mono text-xs font-black uppercase tracking-widest text-slate-950 transition hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-100 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100"
        data-testid="button-daily-block"
      >
        {played ? t('daily.beat') : t('daily.play')}
      </button>
    </section>
  );
}
