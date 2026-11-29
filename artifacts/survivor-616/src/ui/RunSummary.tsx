/**
 * Post-run debrief. Owned by the design pass -- keep the export name and
 * props stable.
 */
import { getArea } from '@/game/data/areas';
import { GameIcon } from './GameIcon';
import { LokJarNudge } from './LokJarNudge';
import { getCharacter } from '@/game/data/characters';
import { ENEMIES_BY_ID } from '@/game/data/enemies';
import { ENEMY_QUIRKS_BY_ID } from '@/game/data/enemyQuirks';
import { ALLIES_BY_ID, DISCOVERIES_BY_ID } from '@/game/data/progression';
import { LOKPET_ELEMENT_COLORS, LOKPET_RARITY_COLORS, LOKPET_VARIANTS_BY_ID } from '@/game/data/lokPets';
import { CITY_RELICS_BY_ID, RELIC_RECIPES } from '@/game/data/relics';
import { SECTOR_MISSIONS_BY_ID } from '@/game/data/sectorMissions';
import { BODY_PLAN_BY_ID, THEME_BY_ID, definingTraits, feelLabel, rollCreature } from '@/game/data/creatureTraits';
import type { AreaDef, LokPetRunDiscovery, RunResult } from '@/game/types';
import type { RunHighlightKind } from '@/game/data/runHighlights';
import { ScreenLayout } from './ScreenLayout';
import { RigPortrait } from './RigPortrait';
import { WeaponIcon } from './WeaponIcon';
import { AccountNudge } from './AccountNudge';
import { AnimatedNumber } from './AnimatedNumber';
import { playCollectBurst } from './collectBurst';
import { runShareText } from '@/lib/sharePlatforms';
import { encodeChallenge } from '@/lib/challengeCode';
import { AREAS_BY_ID } from '@/game/data/areas';
import { useT } from '@/lib/i18n';
import { CARD_SHOP_PACKS_BY_ID } from '@/game/data/passiveCards';
import type { CardPackId } from '@/game/types';
import { formatClock } from '@lok/recap';
import { PetGrowthRecap } from './PetGrowthRecap';
import type { GameRunSummaryLike } from '@lok/recap';
import { loadMediaAssets } from '@/game/audio/localMediaStore';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Share2 } from 'lucide-react';
import { useAuth } from '@/state/authStore';
import { motion } from 'framer-motion';
import { Skull, Coins, Zap, Trophy, Heart, Unlock, MapPin, TrendingDown, Package, CheckCircle, BatteryLow, BookOpen, Sparkles, Bell, Magnet, SprayCan, Utensils, Radio, KeyRound, Flame, Music } from 'lucide-react';
import { characterLevelProgress, playerLevelProgress, useMeta } from '@/game/state/metaStore';
import { characterRankTitle } from '@/game/data/characterMastery';
import { resolveCharacterCosmeticPalette } from '@/game/data/characterSkins';
import { DEFAULT_PALETTE_ID, getActivePalette } from '@/game/data/themedPalettes';
import { prefersReducedMotion as prefersReducedMotionNow } from '@/anim/motion';

const ShareSheet = lazy(() => import('./ShareSheet'));
const RunRecapPlayer = lazy(() => import('@lok/recap/player').then((module) => ({ default: module.RunRecapPlayer })));

export interface RunSummaryProps {
  result: RunResult;
  onReturnToHub: () => void;
  onRetry: () => void;
  /** The map that naturally comes next, when the player can play it and the offer is switched on. */
  nextMap?: { name: string; onPlay: () => void };
  onOpenArchive?: (variantId: string) => void;
  onOpenAccount?: () => void;
  /** Opens the Lok Shop (where the Boost Jar is collected). */
  onOpenLokShop?: () => void;
  areaOverride?: AreaDef;
}

function discoveryHeadline(discovery: LokPetRunDiscovery): string {
  if (discovery.newVariant) return 'New variant';
  if (discovery.newRarities.length > 0 || discovery.newTraits.length > 0) return 'New catalog data';
  return 'Repeat sighting';
}

const RUMOR_ICONS: Record<string, typeof Bell> = {
  bell: Bell,
  'spray-can': SprayCan,
  utensils: Utensils,
  radio: Radio,
  magnet: Magnet,
};

const RUN_HIGHLIGHT_ICONS: Record<RunHighlightKind, typeof Zap> = {
  'level-up': Zap,
  'boss-defeated': Skull,
  'close-call': Heart,
  ultimate: Sparkles,
  'ally-rescued': Unlock,
  'kill-streak': Flame,
  'music-surge': Music,
  'run-cleared': Trophy,
  'run-ended': BatteryLow,
};

export function RunSummary({ result, onReturnToHub, onRetry, nextMap, onOpenArchive, onOpenAccount, onOpenLokShop, areaOverride }: RunSummaryProps) {
  const { meta } = useMeta();
  // meta.totalLevelUps already includes this run's contribution (completeRun
  // folds it in before RunSummary mounts) -- subtract it back out to find the
  // player level going into this run, so we can tell whether it ticked up.
  const levelUpsThisRun = Math.max(0, result.level - 1);
  const playerLevelBefore = playerLevelProgress(Math.max(0, meta.totalLevelUps - levelUpsThisRun)).level;
  const playerLevelAfter = playerLevelProgress(meta.totalLevelUps).level;
  // Same before/after trick, scoped to this run's character -- its own
  // characterLevelUps entry already includes this run's contribution.
  const characterLevelUpsAfter = meta.characterLevelUps[result.characterId] ?? 0;
  const characterLevelBefore = characterLevelProgress(
    { ...meta, characterLevelUps: { ...meta.characterLevelUps, [result.characterId]: Math.max(0, characterLevelUpsAfter - levelUpsThisRun) } },
    result.characterId,
  ).level;
  const characterLevelAfter = characterLevelProgress(meta, result.characterId).level;
  const characterRankBefore = characterRankTitle(characterLevelBefore);
  const characterRankAfter = characterRankTitle(characterLevelAfter);
  const { session, user } = useAuth();
  const [showAfterAction, setShowAfterAction] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  // Only built-in maps can be shared: a custom map or mission lives on this device.
  const challengeCode = result.seed !== undefined && !result.missionId && AREAS_BY_ID[result.areaId] ? encodeChallenge(result.areaId, result.seed) : null;
  const t = useT();
  const [clipUrlsByAssetId, setClipUrlsByAssetId] = useState<Record<string, string>>({});

  // Resolve captured-clip ids to local blob URLs for the after-action report's
  // highlight reel. `saveMediaAsset`/`loadMediaAssets` live in the game's own
  // IndexedDB (`localMediaStore`) -- `@lok/recap` never reaches into it
  // itself, so the resolved `src` is handed to it as a plain prop.
  useEffect(() => {
    const assetIds = [...new Set((result.highlights ?? [])
      .map((highlight) => highlight.clipAssetId)
      .filter((id): id is string => Boolean(id)))];
    if (assetIds.length === 0) return;
    let cancelled = false;
    const createdUrls: string[] = [];
    loadMediaAssets(assetIds)
      .then((records) => {
        if (cancelled) return;
        const next: Record<string, string> = {};
        for (const record of records) {
          const url = URL.createObjectURL(record.blob);
          createdUrls.push(url);
          next[record.id] = url;
        }
        setClipUrlsByAssetId(next);
      })
      .catch(() => {
        // Local media unavailable -- the report falls back to a text beat list.
      });
    return () => {
      cancelled = true;
      for (const url of createdUrls) URL.revokeObjectURL(url);
    };
  }, [result.highlights]);
  const prefersReducedMotion = prefersReducedMotionNow();
  // Paid daily contract rewards fly into the run's cred total, bumping it as each piece lands.
  const contractSectionRef = useRef<HTMLElement>(null);
  const credStatRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const paid = result.completedDailyContracts ?? [];
    const amount = paid.reduce((sum, contract) => sum + contract.rewardCred, 0);
    if (amount <= 0) return undefined;
    let cancel = () => {};
    const timer = window.setTimeout(() => {
      cancel = playCollectBurst({
        from: contractSectionRef.current,
        to: credStatRef.current,
        amount,
        reducedMotion: prefersReducedMotionNow(),
        onLand: () => {
          const el = credStatRef.current;
          if (!el) return;
          el.classList.remove('lok-collect-bump');
          void el.offsetWidth;
          el.classList.add('lok-collect-bump');
        },
      });
    }, 600);
    return () => {
      window.clearTimeout(timer);
      cancel();
    };
  }, [result.completedDailyContracts]);
  const area = areaOverride ?? getArea(result.areaId);
  const character = getCharacter(result.characterId);
  const characterPalette = resolveCharacterCosmeticPalette(
    character,
    meta.characterSkinByCharacterId[character.id],
    meta.activePaletteId === DEFAULT_PALETTE_ID ? undefined : getActivePalette(meta.activePaletteId),
    meta.worldPaletteBlendEnabled,
  );
  // Reuses the highlight recorder's already-tested detections rather than a
  // second, separate event log -- only the kinds the recap timeline knows
  // about (see `MILESTONE_KINDS` in @lok/recap) have a mapping.
  const recapSummary: GameRunSummaryLike = {
    playerName: user?.email?.split('@')[0],
    signedIn: Boolean(session),
    characterId: character.id,
    characterName: character.name,
    stageName: area.name,
    endless: Boolean(result.endless),
    outcome: result.cleared ? 'cleared' : 'died',
    elapsedSeconds: result.survivedSec,
    kills: result.kills,
    level: result.level,
    cred: result.cred,
    events: (result.highlights ?? []).flatMap((highlight) => {
      const type = highlight.kind === 'level-up' ? 'level'
        : highlight.kind === 'boss-defeated' ? 'boss'
        : highlight.kind === 'close-call' ? 'close-call'
        : null;
      return type ? [{ atSeconds: highlight.atMs / 1000, type, label: highlight.label }] : [];
    }),
    highlightClips: (result.highlights ?? []).flatMap((highlight) => {
      const src = highlight.clipAssetId ? clipUrlsByAssetId[highlight.clipAssetId] : undefined;
      return src ? [{ atMs: highlight.atMs, kind: highlight.kind, label: highlight.label, src }] : [];
    }),
  };
  const ally = result.rescuedAllyId ? ALLIES_BY_ID[result.rescuedAllyId] : undefined;
  const discovery = result.cleared && result.discoveryId ? DISCOVERIES_BY_ID[result.discoveryId] : undefined;
  const lokPets = result.lokPets ?? [];
  const lokPetDiscoveries = result.lokPetDiscoveries ?? [];
  const fieldCreature = result.fieldCreatureSeed
    ? rollCreature(result.fieldCreatureSeed, { tier: 'wild', findability: 'common' })
    : undefined;
  const hasLokPetProgress = lokPets.length > 0;
  const rumorAlly = result.crewRumor ? ALLIES_BY_ID[result.crewRumor.allyId] : undefined;
  const RumorIcon = result.crewRumor ? (RUMOR_ICONS[result.crewRumor.icon] ?? Sparkles) : Sparkles;
  const firstNight = result.firstNight;
  // Sector Command: a mission run is judged on its objectives, so it gets its
  // own headline and its authored debrief instead of the block-cleared copy.
  const mission = result.missionId ? SECTOR_MISSIONS_BY_ID[result.missionId] : undefined;
  const missionWon = Boolean(mission && result.missionComplete);
  const title = mission
    ? (missionWon ? 'Mission complete' : 'Mission failed')
    : (result.cleared ? 'Block cleared' : 'You went down');
  const positive = mission ? missionWon : result.cleared;

  return (
    <ScreenLayout 
      title={title}
      subtitle={mission ? mission.name : area.name}
      backdrop={area.backdrop}
      className={positive ? 'border-t-8 border-primary' : 'border-t-8 border-destructive'}
    >
      <div className="max-w-4xl mx-auto w-full space-y-8 mt-4">
        <LokJarNudge onOpenShop={onOpenLokShop} />

        {fieldCreature ? (
          <section className="border border-violet-300/35 bg-violet-950/15 p-5" data-testid="section-field-creature-discovery">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-violet-200">New field specimen · {area.name}</p>
            <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="grid h-16 w-16 shrink-0 place-items-center border border-violet-200/35 bg-violet-300/10 font-mono text-[9px] font-black uppercase text-violet-100" aria-hidden="true">
                {(BODY_PLAN_BY_ID[fieldCreature.plan]?.noun ?? fieldCreature.plan).slice(0, 3)}
              </div>
              <div>
                <h2 className="text-xl font-black uppercase text-white">{fieldCreature.name}</h2>
                <p className="text-xs uppercase tracking-wider text-violet-100/70">{BODY_PLAN_BY_ID[fieldCreature.plan]?.noun ?? fieldCreature.plan} · {feelLabel(fieldCreature.traits)}</p>
                <p className="mt-1 text-xs leading-relaxed text-white/70">{THEME_BY_ID[fieldCreature.themes[0] ?? '']?.blurb ?? 'A new creature has left a trace in this district.'}</p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {definingTraits(fieldCreature.traits, 4).map(({ axis, value }) => (
                <span key={axis.id} className="border border-violet-200/20 bg-black/25 px-2 py-1 font-mono text-[9px] uppercase tracking-wider text-violet-100">{axis.label} {value}/5</span>
              ))}
              {fieldCreature.quirks.slice(0, 2).map((quirk) => <span key={quirk} className="border border-white/10 px-2 py-1 font-mono text-[9px] uppercase tracking-wider text-white/60">{quirk.replace(/-/g, ' ')}</span>)}
            </div>
            <p className="mt-3 font-mono text-[9px] uppercase tracking-wider text-violet-200/70">{t('runSummary.cataloguedInTheBestiaryTraits')}</p>
          </section>
        ) : null}

        {mission ? (
          <section
            className={`border p-5 ${missionWon ? 'border-amber-200/45 bg-amber-950/15' : 'border-destructive/45 bg-destructive/10'}`}
            data-testid="section-mission-debrief"
          >
            <div className="flex items-center gap-2">
              <Radio className={`h-4 w-4 ${missionWon ? 'text-amber-200' : 'text-destructive'}`} />
              <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-white">
                {missionWon ? 'Objectives met' : 'Objectives outstanding'}
              </h2>
            </div>
            {!missionWon ? (
              <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-destructive/90">
                Nothing banked — the campaign only advances on a completed mission.
              </p>
            ) : null}
            <ul className="mt-3 space-y-1">
              {mission.objectives.map((objective) => (
                <li key={objective.id} className="font-mono text-[11px] text-white/80">
                  · {objective.label}{objective.optional ? ' (optional)' : ''}
                </li>
              ))}
            </ul>
            {missionWon ? (
              <p className="mt-3 border-t border-amber-200/20 pt-3 text-[13px] leading-relaxed text-white/80">
                {mission.debrief}
              </p>
            ) : null}
          </section>
        ) : null}

        {result.dailyBlock ? (
          <section className="border border-amber-300/50 bg-gradient-to-br from-amber-950/40 to-black/30 p-5" data-testid="section-daily-block-result">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-amber-200">{t('daily.reportTitle')}</p>
                <h2 className="mt-1 text-2xl font-black uppercase text-white">
                  {t('daily.reportScore', { score: result.dailyBlock.score, attempt: result.dailyBlock.attempt })}
                </h2>
              </div>
              <span className="border border-amber-200/40 bg-amber-200/10 px-3 py-1 font-mono text-[11px] font-black uppercase tracking-widest text-amber-100">
                {t('daily.reportStreak', { count: result.dailyBlock.streak })}
              </span>
            </div>
            <p className={`mt-3 text-sm font-bold uppercase ${result.dailyBlock.newBest ? 'text-emerald-300' : 'text-white/60'}`}>
              {result.dailyBlock.newAllTimeBest
                ? t('daily.reportAllTime')
                : result.dailyBlock.newBest
                  ? t('daily.reportNewBest')
                  : t('daily.reportBest', { best: result.dailyBlock.bestScore })}
            </p>
            {result.dailyBlock.reward ? (
              <p className="mt-2 font-mono text-[11px] font-bold uppercase tracking-widest text-amber-100">
                {t('daily.reportReward', { cred: result.dailyBlock.reward.cred, cards: result.dailyBlock.reward.cardCredits })}
                {result.dailyBlock.reward.skeletonKeys > 0 ? ` · ${t('daily.reportKey')}` : ''}
              </p>
            ) : null}
            <p className="mt-3 text-xs text-white/55">{t('daily.reportRetry')}. {t('daily.reportDone')}.</p>
          </section>
        ) : null}

        {result.completedDailyContracts && result.completedDailyContracts.length > 0 ? (
          <section ref={contractSectionRef} className="border border-cyan-200/40 bg-cyan-950/15 p-5" data-testid="section-daily-contract-rewards">
            <div className="flex items-center gap-3">
              <Radio className="h-5 w-5 text-cyan-200" />
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-cyan-200">{t('runSummary.broadcastBoard')}</p>
                <h2 className="mt-1 text-xl font-black uppercase text-white">{t('runSummary.callAnswered')}</h2>
              </div>
            </div>
            <div className="mt-4 space-y-2">
              {result.completedDailyContracts.map((contract) => (
                <div key={contract.id} className="flex flex-wrap items-center justify-between gap-2 border border-cyan-200/20 bg-black/20 px-3 py-2">
                  <span className="flex items-center gap-2 text-sm font-bold uppercase text-white">
                    <CheckCircle className="h-4 w-4 text-primary" /> {contract.name}
                  </span>
                  <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-primary">
                    +{contract.rewardCred} cred
                    {contract.rewardTokens > 0 ? ` · +${contract.rewardTokens} token` : ''}
                    {contract.rewardKeys > 0 ? ` · +${contract.rewardKeys} key` : ''}
                  </span>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {firstNight ? (
          <section className="border border-cyan-300/30 bg-cyan-950/10 p-5" data-testid="section-first-night-consequence">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-cyan-200">
                  First Night · Chapter {firstNight.chapter}
                </p>
                <h2 className="mt-1 text-xl font-black uppercase text-white">{firstNight.label}</h2>
              </div>
              <span className={`font-mono text-[10px] font-bold uppercase tracking-widest ${result.cleared ? 'text-primary' : 'text-amber-200'}`}>
                {result.cleared ? 'Lead advanced' : 'Lead remains open'}
              </span>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-white/85">
              {result.cleared
                ? firstNight.consequence
                : `The crew could not close this lead tonight. The route is still open: ${firstNight.goal}`}
            </p>
            {(ally || discovery) ? (
              <div className="mt-4 grid gap-2 border-t border-cyan-200/15 pt-3 sm:grid-cols-2">
                {ally ? (
                  <div className="border-l-2 border-primary/60 pl-3">
                    <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-primary">{t('runSummary.rescueHandoff')}</p>
                    <p className="mt-1 text-xs text-white/75">{ally.name} is now part of the shared case.</p>
                  </div>
                ) : null}
                {discovery ? (
                  <div className="border-l-2 border-cyan-200/50 pl-3">
                    <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-cyan-200">{t('runSummary.discoveryPinned')}</p>
                    <p className="mt-1 text-xs text-white/75">{discovery.name} links this block to the city thread.</p>
                  </div>
                ) : null}
              </div>
            ) : null}
            <p className="mt-4 border-t border-cyan-200/15 pt-3 text-xs italic leading-relaxed text-cyan-100/70">“{firstNight.thread}”</p>
          </section>
        ) : null}

        {result.districtIncursion ? (
          <section
            className="border p-5"
            style={{ borderColor: result.districtIncursion.phase === 'complete' ? '#35d0bb88' : '#f26b5e88', backgroundColor: result.districtIncursion.phase === 'complete' ? '#35d0bb0d' : '#f26b5e0d' }}
            data-testid="section-district-incursion"
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-white/60">Landmark setpiece · {result.districtIncursion.landmark}</p>
                <h2 className="mt-1 text-xl font-black uppercase text-white">{result.districtIncursion.title}</h2>
              </div>
              <span className={`font-mono text-[10px] font-bold uppercase tracking-widest ${result.districtIncursion.phase === 'complete' ? 'text-primary' : 'text-amber-200'}`}>
                {result.districtIncursion.phase === 'complete' ? 'Completed' : 'Failed'}
              </span>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs text-white/75">
              <span>Progress {result.districtIncursion.progress}/{result.districtIncursion.target}</span>
              {result.districtIncursion.phase === 'complete' ? (
                <span className="text-primary">
                  +{result.districtIncursion.rewardCred} cred{result.districtIncursion.rewardTokens > 0 ? ` · +${result.districtIncursion.rewardTokens} token${result.districtIncursion.rewardTokens === 1 ? '' : 's'}` : ''}
                </span>
              ) : (
                <span>{t('runSummary.theEncounterRewardWasNot')}</span>
              )}
            </div>
          </section>
        ) : null}
        
        {result.episode ? (
          <section className="border border-primary/35 bg-primary/5 p-5" data-testid="section-character-episode">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-primary">{t('runSummary.characterEpisode')}</p>
                <h2 className="mt-1 text-xl font-black uppercase text-white">{result.episode.title}</h2>
              </div>
              <span className={`font-mono text-[10px] font-bold uppercase tracking-widest ${result.episode.completed ? 'text-primary' : 'text-amber-200'}`}>
                {result.episode.completed ? (result.episode.completedThisRun ? 'Evolution unlocked' : 'Completed') : 'Progress saved'}
              </span>
            </div>
            <div className="mt-3 flex items-center gap-3">
              <div className="h-2 flex-1 overflow-hidden bg-white/10">
                <div className="h-full bg-primary" style={{ width: `${(result.episode.progress / Math.max(1, result.episode.target)) * 100}%` }} />
              </div>
              <span className="font-mono text-xs text-white/80">{result.episode.progress}/{result.episode.target}</span>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-white/80">{result.episode.objectiveLabel}</p>
            {result.evolution ? (
              <p className="mt-2 text-xs uppercase tracking-wider text-primary">Signature equipped · {result.evolution.name} — {result.evolution.identity}</p>
            ) : null}
          </section>
        ) : null}

        {result.newlyDiscoveredRelicIds && result.newlyDiscoveredRelicIds.length > 0 ? (
          <section className="border border-orange-300/40 bg-orange-300/5 p-5" data-testid="section-relic-discovery">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-orange-200">{t('runSummary.cityRelicRecovered')}</p>
            {result.newlyDiscoveredRelicIds.map((relicId) => {
              const relic = CITY_RELICS_BY_ID[relicId];
              if (!relic) return null;
              return (
                <div key={relic.id} className="mt-2">
                  <h2 className="text-xl font-black uppercase text-white">{relic.name}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-white/80">{relic.description}</p>
                  <p className="mt-3 font-mono text-[10px] uppercase tracking-widest text-orange-200">
                    Recipe knowledge added permanently · {RELIC_RECIPES.find((recipe) => recipe.relicId === relic.id)?.name ?? 'workshop recipe'}
                  </p>
                </div>
              );
            })}
          </section>
        ) : null}

        {result.relicRecipe ? (
          <section className="border border-orange-300/35 bg-orange-300/5 p-5" data-testid="section-relic-evolution">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-orange-200">{t('runSummary.relicRecipeApplied')}</p>
            <h2 className="mt-1 text-xl font-black uppercase text-white">{result.relicRecipe.name}</h2>
            <p className="mt-2 text-sm uppercase tracking-wider text-orange-100">{result.relicRecipe.identity}</p>
            <p className="mt-3 text-sm leading-relaxed text-white/80">{t('runSummary.thisRunEarnedTheTreatment')}</p>
          </section>
        ) : null}

        {result.evolution && !result.episode ? (
          <section className="border border-cyan-300/30 bg-cyan-950/10 p-5" data-testid="section-signature-evolution">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-cyan-200">{t('runSummary.signatureEvolution')}</p>
            <h2 className="mt-1 text-xl font-black uppercase text-white">{result.evolution.name}</h2>
            <p className="mt-2 text-sm text-white/80">{result.evolution.identity}</p>
          </section>
        ) : null}

        {/* Core Stats */}
        <div className="bg-card border border-border p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 bg-black border border-border overflow-hidden shrink-0 flex items-end justify-center">
              <RigPortrait rig={character.rig} palette={characterPalette} anim="idle" size={64} />
            </div>
            <div>
              <p className="text-xs uppercase tracking-widest text-muted-foreground mb-1">{t('runSummary.operative')}</p>
              <p className="text-2xl font-black text-white">{character.name}</p>
            </div>
          </div>
          
          <div className="h-px w-full md:h-12 md:w-px bg-border hidden md:block" />

          <div className="flex flex-wrap gap-8 w-full md:w-auto">
            {result.endless ? (
              <>
                <div>
                  <p className="text-xs uppercase tracking-widest text-muted-foreground mb-1 flex items-center gap-1.5"><MapPin className="w-3 h-3 text-primary" /> {t('runSummary.blocksWalked')}</p>
                  <p className="text-2xl font-mono font-bold text-white">
                    <AnimatedNumber value={result.endless.blocksWalked} disabled={prefersReducedMotion} />
                  </p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-widest text-muted-foreground mb-1 flex items-center gap-1.5"><TrendingDown className="w-3 h-3 text-primary" /> {t('runSummary.depth')}</p>
                  <p className="text-2xl font-mono font-bold text-white">
                    <AnimatedNumber value={result.endless.dungeonDepth} disabled={prefersReducedMotion} />
                  </p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-widest text-muted-foreground mb-1 flex items-center gap-1.5"><Sparkles className="w-3 h-3 text-primary" /> {t('runSummary.edgeReached')}</p>
                  <p className="text-sm font-mono font-bold text-white">{result.endless.currentBandId.replaceAll('-', ' ')}</p>
                </div>
              </>
            ) : (
              <div>
                <p className="text-xs uppercase tracking-widest text-muted-foreground mb-1 flex items-center gap-1.5"><Trophy className="w-3 h-3 text-primary" /> {t('runSummary.time')}</p>
                <p className="text-2xl font-mono font-bold text-white">
                  <AnimatedNumber value={Math.floor(result.survivedSec)} suffix="s" disabled={prefersReducedMotion} />
                </p>
              </div>
            )}
            <div>
              <p className="text-xs uppercase tracking-widest text-muted-foreground mb-1 flex items-center gap-1.5"><Skull className="w-3 h-3 text-primary" /> {t('runSummary.defeated')}</p>
              <p className="text-2xl font-mono font-bold text-white" data-testid="text-run-kills">
                <AnimatedNumber value={result.kills} disabled={prefersReducedMotion} />
              </p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-widest text-muted-foreground mb-1 flex items-center gap-1.5"><Zap className="w-3 h-3 text-primary" /> {t('runSummary.level')}</p>
              <p className="text-2xl font-mono font-bold text-white">
                <AnimatedNumber value={result.level} disabled={prefersReducedMotion} />
              </p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-widest text-muted-foreground mb-1 flex items-center gap-1.5"><Coins className="w-3 h-3 text-primary" /> {t('runSummary.cred')}</p>
              <p ref={credStatRef} className="text-2xl font-mono font-bold text-white" data-testid="text-run-cred">
                <AnimatedNumber value={result.cred} durationMs={1400} disabled={prefersReducedMotion} />
              </p>
            </div>
          </div>
        </div>
        {onOpenAccount ? <AccountNudge runNumber={meta.totalRuns} onOpenAccount={onOpenAccount} /> : null}
        {levelUpsThisRun > 0 && (
          <motion.section
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, ease: [0.34, 1.56, 0.64, 1] }}
            className="border border-cyan-300/30 bg-gradient-to-br from-cyan-950/30 to-transparent p-5 text-center"
            data-testid="section-level-up-reveal"
          >
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-cyan-300">{t('runSummary.levelUp')}</p>
            <p className="mt-1 text-4xl font-black" style={{ color: '#5EEAD4', textShadow: '0 0 32px rgba(94,234,212,0.45)' }}>
              Lv <AnimatedNumber value={result.level} disabled={prefersReducedMotion} />
            </p>
            <p className="mt-1 text-xs uppercase tracking-widest text-muted-foreground">
              +<AnimatedNumber value={levelUpsThisRun} disabled={prefersReducedMotion} /> level-up{levelUpsThisRun === 1 ? '' : 's'} this run
            </p>
            {playerLevelAfter > playerLevelBefore && (
              <motion.p
                initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 }}
                className="mt-3 inline-flex items-center gap-1.5 border border-sky-300/40 bg-sky-300/10 px-3 py-1.5 text-xs font-bold uppercase tracking-widest text-sky-200"
                data-testid="text-player-level-up"
              >
                <Zap className="h-3.5 w-3.5" />
                Player Level {playerLevelAfter}
              </motion.p>
            )}
            {characterLevelAfter > characterLevelBefore && (
              <motion.p
                initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.35 }}
                className="mt-2 inline-flex items-center gap-1.5 border border-emerald-300/40 bg-emerald-300/10 px-3 py-1.5 text-xs font-bold uppercase tracking-widest text-emerald-200"
                data-testid="text-character-level-up"
              >
                <Zap className="h-3.5 w-3.5" />
                {character.name} Lv {characterLevelAfter}
                {characterRankAfter !== characterRankBefore ? ` — ${characterRankAfter}` : ''}
              </motion.p>
            )}
          </motion.section>
        )}
        {result.highlights && result.highlights.length > 0 ? (
          <section className="border border-primary/25 bg-primary/5 p-5" data-testid="section-run-highlights">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-primary">{t('runSummary.highlights')}</p>
            <ol className="mt-3 space-y-2">
              {result.highlights.map((highlight, index) => {
                const Icon = RUN_HIGHLIGHT_ICONS[highlight.kind] ?? Sparkles;
                return (
                  <li key={`${highlight.kind}-${highlight.atMs}-${index}`} className="flex items-center gap-3 text-sm text-white/85">
                    <Icon className="w-3.5 h-3.5 text-primary shrink-0" />
                    <span className="font-mono text-[11px] text-muted-foreground w-10 shrink-0">{highlight.detail}</span>
                    <span>{highlight.label}</span>
                  </li>
                );
              })}
            </ol>
          </section>
        ) : null}
        <section className="border border-cyan-200/30 bg-cyan-950/10 p-5" data-testid="section-after-action-report">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-cyan-200">{t('runSummary.liveAfteractionReport')}</p>
              <p className="mt-1 text-sm text-white/75">{t('runSummary.replayTheRunsOutcomeStats')}</p>
            </div>
            <button
              type="button"
              onClick={() => setShowAfterAction((visible) => !visible)}
              aria-expanded={showAfterAction}
              className="shrink-0 border border-cyan-200/40 bg-cyan-200/10 px-4 py-2 font-mono text-[10px] font-bold uppercase tracking-widest text-cyan-100 hover:border-cyan-100"
              data-testid="button-toggle-after-action"
            >
              {showAfterAction ? 'Close report' : 'Play report'}
            </button>
          </div>
          {showAfterAction ? (
            <Suspense fallback={<div className="mt-4 aspect-video animate-pulse bg-black/40" aria-label={t('runSummary.loadingAfteractionReport')} />}>
              <RunRecapPlayer summary={recapSummary} autoPlay={!prefersReducedMotion} className="mt-4 overflow-hidden border border-cyan-100/20" />
            </Suspense>
          ) : null}
        </section>
        {result.endless && (result.endless.discoveredBandIds.length > 1 || result.endless.discoveredRouteEventIds.length > 0) ? (
          <section className="border border-violet-300/25 bg-violet-300/5 p-5" data-testid="section-endless-discoveries">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-violet-200">{t('runSummary.outercityKnowledgeRecovered')}</p>
            <p className="mt-2 text-sm leading-relaxed text-white/80">
              {result.endless.discoveredBandIds.length} distance bands mapped · {result.endless.discoveredRouteEventIds.length} route beacon{result.endless.discoveredRouteEventIds.length === 1 ? '' : 's'} secured.
            </p>
          </section>
        ) : null}

        <div className="border border-[#fbbf24]/45 bg-[#fbbf24]/5 p-5" data-testid="section-crew-rumor-result">
          {result.crewRumor ? (
            <div className="flex items-start gap-4">
              <div className="grid h-14 w-14 shrink-0 place-items-center border-2 border-[#fbbf24]/60 bg-black/50 text-[#fbbf24]">
                <RumorIcon className="h-7 w-7" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <p className="text-xs font-bold uppercase tracking-[0.25em] text-[#fbbf24]">Crew rumor · {result.crewRumor.triggered ? 'triggered' : 'consumed without firing'}</p>
                  <span className="font-mono text-[10px] uppercase tracking-widest text-white/45">{t('runSummary.onerunTwistSpent')}</span>
                </div>
                <h2 className="mt-1 text-xl font-black uppercase text-white">{result.crewRumor.rumorName}</h2>
                <p className="mt-1 font-mono text-[10px] uppercase tracking-widest text-white/55">
                  Brought by {rumorAlly?.name ?? 'the crew'}
                </p>
                <p className="mt-3 text-sm font-bold text-white">{result.crewRumor.effectLabel}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{result.crewRumor.outcome}</p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <Radio className="h-6 w-6 shrink-0 text-muted-foreground" />
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.25em] text-muted-foreground">{t('runSummary.noCrewRumorThisRun')}</p>
                <p className="mt-1 text-sm text-muted-foreground">{t('runSummary.noOneHadARumor')}</p>
              </div>
            </div>
          )}
        </div>

        {/* Endless stats title */}
        {result.endless && (
          <div className="bg-card border border-border p-4">
            <p className="text-xs uppercase tracking-widest text-muted-foreground">
              Survived {Math.floor(result.survivedSec)}s on the endless block
            </p>
          </div>
        )}

        {result.deathCause === 'lethal-pothole' && (
          <div className="border border-red-500/50 bg-red-950/30 p-5" data-testid="section-pothole-death">
            <div className="flex items-center gap-2 text-red-300">
              <TrendingDown className="h-4 w-4" />
              <span className="text-xs font-bold uppercase tracking-widest">{t('runSummary.causeOfLossLethalPothole')}</span>
            </div>
            <p className="mt-2 text-sm text-red-100/80">
              The ground opened beneath the operative. Potholes only become lethal after a visible opening telegraph.
            </p>
          </div>
        )}

        {result.challenges && result.challenges.length > 0 && (
          <div className="border border-red-500/30 bg-red-500/5 p-4" data-testid="section-challenge-rewards">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-red-300">{t('runSummary.contractPayout')}</p>
                <p className="mt-1 text-sm text-white/70">{t('runSummary.youTookTheHarderRoute')}</p>
              </div>
              <p className="font-mono text-sm font-bold text-red-200">
                {result.challenges.map((challenge) => challenge.name).join(' + ')}
              </p>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {result.challenges.map((challenge) => (
                <span key={challenge.id} className="border border-red-400/30 bg-black/30 px-2 py-1 font-mono text-[10px] uppercase tracking-widest text-red-200">
                  {challenge.name} ×{challenge.rewardMultiplier.toFixed(2)}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-2" data-testid="section-loadout">
          <div className="border border-border bg-card p-5">
            <p className="mb-3 text-xs font-bold uppercase tracking-widest text-muted-foreground">{t('runSummary.finalWeapons')}</p>
            <div className="flex flex-wrap gap-2">
              {result.loadout.weapons.map((weapon) => (
                <span key={weapon.id} className="flex items-center gap-2 border border-primary/40 bg-primary/5 px-2 py-1.5 text-sm font-bold uppercase text-white">
                  <WeaponIcon weaponId={weapon.id} kind={weapon.kind} color={weapon.color} size={28} label={weapon.name} />
                  {weapon.name} <span className="font-mono text-primary">Lv {weapon.level}</span>
                </span>
              ))}
            </div>
          </div>
          <div className="border border-border bg-card p-5">
            <p className="mb-3 text-xs font-bold uppercase tracking-widest text-muted-foreground">{t('runSummary.passives')}</p>
            <div className="flex flex-wrap gap-2">
              {result.loadout.passives.length > 0 ? result.loadout.passives.map((passive) => (
                <span key={passive.id} className="border border-border bg-black px-3 py-1.5 text-sm font-bold uppercase text-white">
                  {passive.name} <span className="font-mono text-primary">x{passive.stacks}</span>
                </span>
              )) : <span className="font-mono text-sm text-muted-foreground">{t('runSummary.noneEquipped')}</span>}
            </div>
          </div>
        </div>

        {typeof result.fatigueAfterPct === 'number' && (
          <div className="border border-amber-500/30 bg-amber-500/5 p-5" data-testid="section-fatigue">
            <div className="flex items-center gap-2 text-amber-300">
              <BatteryLow className="h-4 w-4" />
              <span className="text-xs font-bold uppercase tracking-widest">{t('runSummary.postrunFatigue')}</span>
            </div>
            <div className="mt-2 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
              <p className="text-sm text-muted-foreground">
                {character.name} needs rooftop recovery before their stats return to full strength.
              </p>
              <p className="font-mono text-xl font-bold text-amber-300">
                {result.fatigueAfterPct.toFixed(1)}% penalty
              </p>
            </div>
            <div className="mt-3 h-2 overflow-hidden bg-black">
              <div className="h-full bg-amber-400" style={{ width: `${result.fatigueAfterPct * 20}%` }} />
            </div>
            <p className="mt-2 font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
              Open the rooftop recovery deck from the Hideout to restore {result.fatigueAddedPct?.toFixed(1) ?? '0.5'}% over time.
            </p>
          </div>
        )}

        {/* Unlocks & Discoveries */}
        {(ally || discovery || result.newlyUnlockedCharacterIds.length > 0) && (
          <div className="grid gap-4 sm:grid-cols-2">
            {ally && (
              <div className="border border-border bg-card p-5" data-testid="text-rescued-ally">
                <div className="flex items-center gap-2 mb-2 text-primary">
                  <Heart className="w-4 h-4" />
                  <span className="text-xs font-bold uppercase tracking-widest">{t('runSummary.crewRescued')}</span>
                </div>
                <p className="text-lg font-black text-white">{ally.name}</p>
                <p className="text-sm text-muted-foreground mt-1">{ally.boostLabel}</p>
              </div>
            )}
            
            {discovery && (
              <div className="border border-border bg-card p-5" data-testid="text-discovery">
                <div className="flex items-center gap-2 mb-2 text-primary">
                  <Unlock className="w-4 h-4" />
                  <span className="text-xs font-bold uppercase tracking-widest">{t('runSummary.secretFound')}</span>
                </div>
                <p className="text-lg font-black text-white">{discovery.name}</p>
                <p className="text-sm text-muted-foreground mt-1">{discovery.blurb}</p>
              </div>
            )}

            {result.newlyUnlockedCharacterIds.length > 0 && (
              <div className="border border-border bg-card p-5 sm:col-span-2" data-testid="text-new-characters">
                <div className="flex items-center gap-2 mb-2 text-primary">
                  <Unlock className="w-4 h-4" />
                  <span className="text-xs font-bold uppercase tracking-widest">{t('runSummary.nowPlayable')}</span>
                </div>
                <div className="flex gap-2 flex-wrap">
                  {result.newlyUnlockedCharacterIds.map((id) => (
                    <span key={id} className="bg-black text-white font-bold px-3 py-1 text-sm border border-border uppercase tracking-wide">
                      {getCharacter(id).name}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Quirks this run */}
        {(result.quirkSurgeSurvived || (result.killsByQuirk && Object.keys(result.killsByQuirk).length > 0)) && (
          <div className="border border-border bg-card p-6" data-testid="section-run-quirks">
            <h2 className="text-sm font-bold uppercase tracking-widest text-muted-foreground mb-4">{t('runSummary.quirksDefeated')}</h2>
            <div className="flex flex-wrap gap-3">
              {result.quirkSurgeSurvived && (
                <div className="border border-fuchsia-300 px-3 py-2 font-mono text-xs uppercase text-fuchsia-200" data-testid="chip-surge-survived">{t('runSummary.surgeSurvived')}</div>
              )}
              {Object.entries(result.killsByQuirk ?? {}).sort((a, b) => b[1] - a[1]).map(([quirkId, count]) => {
                const quirk = ENEMY_QUIRKS_BY_ID[quirkId];
                return (
                  <div key={quirkId} className="border px-3 py-2 font-mono text-xs uppercase" style={{ borderColor: quirk?.color ?? '#64748b', color: quirk?.color ?? '#cbd5e1' }}>
                    {quirk?.name ?? quirkId} <span className="text-white/80">x{count}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Enemy Breakdown */}
        {Object.keys(result.killsByEnemy).length > 0 && (
          <div className="border border-border bg-card p-6">
            <h2 className="text-sm font-bold uppercase tracking-widest text-muted-foreground mb-4">{t('runSummary.threatBreakdown')}</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {Object.entries(result.killsByEnemy).map(([enemyId, count], i) => (
                <motion.div 
                  key={enemyId}
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: i * 0.05 }}
                  className="flex flex-col"
                >
                  <span className="text-xs font-bold text-white uppercase tracking-wide truncate mb-1">
                    {ENEMIES_BY_ID[enemyId]?.name ?? enemyId}
                  </span>
                  <div className="flex items-center gap-2 text-muted-foreground font-mono text-sm">
                    <Skull className="w-3 h-3" />
                    {count}
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        )}

        {/* Loot & Objectives */}
        {(result.lootBoxesOpened > 0 || lokPets.length > 0 || result.completedObjectives.length > 0 || result.skeletonKeysGained > 0 || (result.cardPacksFound?.length ?? 0) > 0) && (
          <div className="grid gap-4 md:grid-cols-2">
            {result.lootBoxesOpened > 0 && (
              <div className="border border-border bg-card p-5" data-testid="section-loot">
                <div className="flex items-center gap-2 mb-3">
                  <Package className="w-4 h-4 text-blue-400" />
                  <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                    Loot Boxes — {result.lootBoxesOpened} opened
                  </span>
                  {result.lootTokensGained > 0 && (
                    <span className="ml-auto font-mono text-xs text-amber-400 font-bold">
                      +{result.lootTokensGained} tokens
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {result.openedPrizes.map((label, i) => (
                    <span key={i} className="border border-blue-800/60 bg-blue-950/40 px-2 py-0.5 font-mono text-[11px] text-blue-200">
                      {label}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {(result.cardPacksFound?.length ?? 0) > 0 && (
              <div className="border border-fuchsia-300/30 bg-card p-5" data-testid="section-packs-found">
                <div className="mb-3 flex items-center gap-2">
                  <Package className="h-4 w-4 text-fuchsia-300" />
                  <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground">{t('inv.runFound')}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries((result.cardPacksFound ?? []).reduce<Record<string, number>>((tally, id) => ({ ...tally, [id]: (tally[id] ?? 0) + 1 }), {})).map(([id, qty]) => (
                    <span key={id} className="border border-fuchsia-800/60 bg-fuchsia-950/40 px-2 py-0.5 font-mono text-[11px] text-fuchsia-200">
                      {CARD_SHOP_PACKS_BY_ID[id as CardPackId]?.name ?? id} ×{qty}
                    </span>
                  ))}
                </div>
                <p className="mt-2 text-[11px] text-muted-foreground">{meta.autoOpenPacksEnabled ? t('inv.runFoundOpened') : t('inv.runFoundSealed')}</p>
              </div>
            )}

            {result.skeletonKeysGained > 0 && (
              <div className="border border-sky-500/30 bg-card p-5" data-testid="section-skeleton-keys">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-sky-400" />
                  <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                    Skeleton keys found
                  </span>
                  <span className="ml-auto font-mono text-xs text-sky-400 font-bold">
                    +{result.skeletonKeysGained}
                  </span>
                </div>
                <p className="mt-2 text-[11px] text-muted-foreground">{t('runSummary.notablyRareSpendThemAt')}</p>
              </div>
            )}

            <PetGrowthRecap entries={result.petGrowth ?? []} />

            {hasLokPetProgress && (
              <div className="border border-pink-400/30 bg-card p-5 md:col-span-2" data-testid="section-lokpets">
                <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <div className="flex items-center gap-2">
                    <span className="text-lg text-pink-300"><GameIcon name="spark" /></span>
                    <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                      LokPets — {lokPets.length} generated
                    </span>
                  </div>
                  {onOpenArchive && lokPetDiscoveries.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onOpenArchive(lokPetDiscoveries[0]!.variantId)}
                      className="inline-flex items-center gap-1.5 border border-pink-300/40 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-widest text-pink-200 transition-colors hover:border-pink-200 hover:bg-pink-300/10 sm:ml-auto"
                      data-testid="button-open-lokpet-archive"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      View LokPet Archive
                    </button>
                  )}
                </div>
                <div className="space-y-2">
                  {lokPets.map((pet, i) => (
                    <div key={`${pet.name}-${i}`} className="flex items-center justify-between gap-3 border border-white/10 bg-black/25 px-2 py-1.5">
                      <div className="min-w-0">
                        <p className="truncate text-[11px] font-black uppercase tracking-wide text-white">{pet.name}</p>
                        <p className="truncate font-mono text-[9px] uppercase tracking-wider text-pink-300">
                          {pet.rarity} {pet.family} · {pet.attackKind} · {pet.element}
                        </p>
                      </div>
                      <span className={`shrink-0 font-mono text-[9px] uppercase tracking-widest ${pet.ghosted ? 'text-white/50' : 'text-emerald-300'}`}>
                        {pet.ghosted ? 'ghosted' : 'active'}
                      </span>
                    </div>
                  ))}
                </div>

                {lokPetDiscoveries.length > 0 && (
                  <div className="mt-5 border-t border-pink-300/20 pt-4" data-testid="section-lokpet-discoveries">
                    <div className="mb-3 flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-pink-300" />
                      <span className="text-xs font-bold uppercase tracking-widest text-pink-200">
                        Archive progress
                      </span>
                      <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                        — new intel from this run
                      </span>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {lokPetDiscoveries.map((discoveryDelta) => {
                        const variant = LOKPET_VARIANTS_BY_ID[discoveryDelta.variantId];
                        if (!variant) return null;
                        const isRepeat = !discoveryDelta.newVariant &&
                          discoveryDelta.newRarities.length === 0 &&
                          discoveryDelta.newTraits.length === 0;
                        return (
                          <div
                            key={discoveryDelta.variantId}
                            className={`border px-3 py-2.5 ${isRepeat ? 'border-white/10 bg-black/20' : 'border-pink-300/30 bg-pink-300/5'}`}
                            data-testid={`lokpet-progress-${discoveryDelta.variantId}`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="truncate text-xs font-black uppercase tracking-wide text-white">{variant.name}</p>
                                <p className={`mt-0.5 text-[9px] font-bold uppercase tracking-widest ${isRepeat ? 'text-muted-foreground' : 'text-pink-200'}`}>
                                  {discoveryHeadline(discoveryDelta)}
                                </p>
                              </div>
                              <span className="shrink-0 font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
                                {discoveryDelta.sightings} this run · {discoveryDelta.totalSightings} total
                              </span>
                            </div>
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {discoveryDelta.newVariant && (
                                <span className="border border-pink-300/40 bg-pink-300/10 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-pink-100">
                                  Variant logged
                                </span>
                              )}
                              {discoveryDelta.newRarities.map((rarity) => (
                                <span
                                  key={rarity}
                                  className="border border-white/10 bg-black/30 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider"
                                  style={{ color: LOKPET_RARITY_COLORS[rarity] }}
                                >
                                  New rarity: {rarity}
                                </span>
                              ))}
                              {discoveryDelta.newTraits.map((trait) => (
                                <span
                                  key={`${trait.attackKind}:${trait.element}`}
                                  className="border border-white/10 bg-black/30 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider"
                                  style={{ color: LOKPET_ELEMENT_COLORS[trait.element] }}
                                >
                                  New trait: {trait.label}
                                </span>
                              ))}
                              {isRepeat && (
                                <span className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
                                  Progress logged, no duplicate discovery
                                </span>
                              )}
                            </div>
                            {onOpenArchive && (
                              <button
                                type="button"
                                onClick={() => onOpenArchive(discoveryDelta.variantId)}
                                className="mt-2 inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-widest text-pink-200 transition-colors hover:text-white"
                                data-testid={`button-open-lokpet-${discoveryDelta.variantId}`}
                              >
                                <BookOpen className="h-3 w-3" />
                                Open archive entry
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {result.completedObjectives.length > 0 && (
              <div className="border border-border bg-card p-5" data-testid="section-objectives">
                <div className="flex items-center gap-2 mb-3">
                  <CheckCircle className="w-4 h-4 text-amber-400" />
                  <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                    Objectives — {result.completedObjectives.length} done
                  </span>
                </div>
                <div className="space-y-2">
                  {result.completedObjectives.map((obj) => (
                    <div key={obj.id} className="flex items-center justify-between">
                      <span className="font-mono text-[11px] text-white/80">{obj.label}</span>
                      <span className="font-mono text-[11px] text-amber-400">
                        +{obj.rewardCred} cred{obj.rewardTokens > 0 ? ` +${obj.rewardTokens}t` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-col gap-3 pt-4" data-testid="run-summary-actions">
          <button
            type="button"
            onClick={onReturnToHub}
            className="min-h-14 w-full bg-primary px-4 py-4 text-sm font-black uppercase tracking-widest text-primary-foreground transition-colors hover:bg-white"
            data-testid="button-return-hub"
          >
            {t('summary.headToHideout')}
          </button>
          {nextMap ? (
            <button
              type="button"
              onClick={nextMap.onPlay}
              className="flex min-h-14 w-full flex-col items-center justify-center border border-primary bg-primary/10 px-4 py-3 text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
              data-testid="button-next-map"
            >
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] opacity-80">{t('summary.nextMap')}</span>
              <span className="text-sm font-black uppercase tracking-widest">{nextMap.name}</span>
            </button>
          ) : null}
          <div className="flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={onRetry}
              className="flex-1 border border-border bg-card py-4 text-sm font-black uppercase tracking-widest text-white transition-colors hover:border-primary"
              data-testid="button-run-again"
            >
              {t('summary.runItBack')}
            </button>
            {challengeCode ? (
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(challengeCode).then(() => setCodeCopied(true)).catch(() => undefined);
                }}
                className="inline-flex flex-1 items-center justify-center gap-2 border border-border bg-card py-4 text-sm font-black uppercase tracking-widest text-white transition-colors hover:border-primary"
                data-testid="button-copy-challenge-code"
                title={challengeCode}
              >
                {codeCopied ? t('challenge.copied') : t('challenge.copy')}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="inline-flex flex-1 items-center justify-center gap-2 border border-primary/40 bg-primary/5 py-4 text-sm font-black uppercase tracking-widest text-primary transition-colors hover:border-primary"
              data-testid="button-share-recap"
            >
              <Share2 className="h-4 w-4" aria-hidden="true" />
              {t('summary.share')}
            </button>
          </div>
        </div>

        {shareOpen ? (
          <Suspense fallback={null}>
            <ShareSheet
              summary={recapSummary}
              text={runShareText(area.name, formatClock(result.survivedSec), result.kills)}
              highlightClips={(result.highlights ?? []).flatMap((highlight) => {
                const url = highlight.clipAssetId ? clipUrlsByAssetId[highlight.clipAssetId] : undefined;
                return url && highlight.clipAssetId ? [{ id: highlight.clipAssetId, label: highlight.label, url }] : [];
              })}
              onClose={() => setShareOpen(false)}
            />
          </Suspense>
        ) : null}

      </div>
    </ScreenLayout>
  );
}

export default RunSummary;
