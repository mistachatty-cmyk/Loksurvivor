/**
 * Roster / character picker. Owned by the design pass -- keep the export
 * name and props stable.
 */
import { useT, type MessageKey } from '@/lib/i18n';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { BookOpen, HeartPulse, LockKeyhole, Maximize2, Zap } from 'lucide-react';

import {
  characterLevelProgress,
  currentFatiguePct,
  describeUnlock,
  effectiveStats,
  episodeProgress,
  episodeStatus,
  getCharacterFatigueSummary,
  isUnlocked,
  lokPetTeamCapacity,
  useMeta,
  type CharacterFatigueSummary,
} from '@/game/state/metaStore';
import { CHARACTER_EPISODE_BY_CHARACTER_ID } from '@/game/data/episodes';
import { getCharacterSkins, isCharacterSkinUnlocked, resolveCharacterCosmeticPalette } from '@/game/data/characterSkins';
import { DEFAULT_PALETTE_ID, getActivePalette, getThemePalette } from '@/game/data/themedPalettes';
import { characterMasteryStatBonus, characterRankTitle } from '@/game/data/characterMastery';
import type { CharacterDef, MetaState } from '@/game/types';
import { ScreenLayout } from './ScreenLayout';
import { RigPortrait } from './RigPortrait';
import { OperatorInspector } from './OperatorInspector';
import { CharacterAbilityVisualizer } from './CharacterAbilityVisualizer';
import { LokPetIcon, LokPetVariantSheet } from './LokPetVariantSheet';
import { WeaponIcon } from './WeaponIcon';
import { CosmeticPreview } from './CosmeticPreview';
import { AnimatedNumber } from './AnimatedNumber';
import { getRunAuraStyle } from '@/game/data/runAuras';
import { getHatStyle } from '@/game/data/hats';
import { getCelebrationStyle } from '@/game/data/celebrations';
import type { RunModifiers } from '@/game/types';
import { isFeatureEnabled } from '@/game/state/operatorForgeStore';

export interface CharacterSelectProps {
  onBack: () => void;
  /** Called after the player commits to a character. */
  onConfirm: () => void;
  /** Opens the selected character's replayable signature episode. */
  onLaunchEpisode?: (episodeId: string, areaId: string) => void;
}

function StatRow({
  label,
  value,
  restedValue,
  penalty,
  testId,
}: {
  label: string;
  value: string;
  restedValue?: string;
  penalty?: string;
  testId?: string;
}) {
  return (
    <div
      className="flex items-center justify-between border-b border-border/60 py-1.5 text-xs"
      data-testid={testId}
    >
      <div className="flex items-center gap-1.5 min-w-0">
        <span className="uppercase tracking-wider text-muted-foreground">{label}</span>
        {penalty ? (
          <span
            className="font-mono text-[8px] font-bold text-amber-400 bg-amber-400/10 border border-amber-400/30 px-1 py-0.5 shrink-0"
            data-testid="stat-penalty-tag"
          >
            {penalty}
          </span>
        ) : null}
      </div>
      <div className="flex items-baseline gap-1.5 font-bold shrink-0">
        {restedValue && penalty ? (
          <span
            className="font-mono text-[10px] text-muted-foreground line-through opacity-60"
            data-testid="stat-rested-value"
          >
            {restedValue}
          </span>
        ) : null}
        <span className={penalty ? 'text-amber-300' : 'text-white'}>{value}</span>
      </div>
    </div>
  );
}

function FatigueIndicator({ summary }: { summary: CharacterFatigueSummary }) {
  const { isFatigued, fatiguePct, maxFatiguePct, effectiveStats, diffs } = summary;

  return (
    <div
      className={`mt-3 border p-3 transition-colors ${
        isFatigued
          ? 'border-amber-500/50 bg-amber-500/10'
          : 'border-emerald-500/30 bg-emerald-500/5'
      }`}
      data-testid="character-fatigue-indicator"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-2">
          <HeartPulse
            className={`h-4 w-4 shrink-0 ${
              isFatigued ? 'text-amber-400 animate-pulse' : 'text-emerald-400'
            }`}
          />
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-[9px] font-bold uppercase tracking-widest text-muted-foreground">
                Readiness &amp; Fatigue
              </span>
              <span
                className={`font-mono text-[8px] font-black uppercase tracking-wider px-1 py-0.2 border ${
                  isFatigued
                    ? 'border-amber-400/50 bg-amber-400/20 text-amber-300'
                    : 'border-emerald-400/40 bg-emerald-400/20 text-emerald-300'
                }`}
              >
                {isFatigued ? 'Fatigued' : 'Peak readiness'}
              </span>
            </div>
            <h4 className="text-xs font-black uppercase text-white mt-0.5">
              {isFatigued
                ? `${fatiguePct.toFixed(1)}% Combat Stat Penalty Active`
                : 'Fully Rested (0.0% Penalty)'}
            </h4>
          </div>
        </div>
        <div className="self-start text-left sm:self-auto sm:text-right shrink-0">
          <span
            className={`inline-block border px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
              isFatigued
                ? 'border-amber-400/50 bg-amber-400/15 text-amber-300'
                : 'border-emerald-400/50 bg-emerald-400/15 text-emerald-300'
            }`}
            data-testid="fatigue-penalty-badge"
          >
            {fatiguePct.toFixed(1)}% / {maxFatiguePct}% cap
          </span>
        </div>
      </div>

      {/* Visual meter bar relative to 5% max cap */}
      <div className="mt-2.5">
        <div className="flex justify-between font-mono text-[8px] uppercase text-muted-foreground mb-1">
          <span>0% (Fresh)</span>
          <span>{isFatigued ? `-${fatiguePct.toFixed(1)}% stat impact` : 'No debuff'}</span>
          <span>5% (Max Fatigue)</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden border border-white/10 bg-black/40">
          <div
            className={`h-full transition-all duration-300 ${
              isFatigued ? 'bg-amber-400' : 'bg-emerald-400'
            }`}
            style={{
              width: `${Math.min(100, Math.max(isFatigued ? 6 : 0, (fatiguePct / maxFatiguePct) * 100))}%`,
            }}
          />
        </div>
      </div>

      {/* Impact breakdown */}
      {isFatigued ? (
        <div className="mt-2.5 border-t border-amber-500/20 pt-2" data-testid="fatigue-impact-details">
          <p className="text-[10px] leading-snug text-amber-200/90">
            Consecutive deployment strains this operative before starting the run:
          </p>
          <div className="mt-2 grid grid-cols-2 sm:grid-cols-3 gap-1.5 font-mono text-[9px]">
            <div className="flex items-center justify-between border border-amber-400/25 bg-black/40 px-2 py-1">
              <span className="text-muted-foreground uppercase">Health</span>
              <span className="font-bold text-amber-300">
                {Math.round(effectiveStats.maxHp)} HP{' '}
                <span className="text-amber-400/80">({Math.round(diffs.maxHp)})</span>
              </span>
            </div>
            <div className="flex items-center justify-between border border-amber-400/25 bg-black/40 px-2 py-1">
              <span className="text-muted-foreground uppercase">Speed</span>
              <span className="font-bold text-amber-300">
                {Math.round(effectiveStats.speed)}{' '}
                <span className="text-amber-400/80">({Math.round(diffs.speed)})</span>
              </span>
            </div>
            <div className="flex items-center justify-between border border-amber-400/25 bg-black/40 px-2 py-1">
              <span className="text-muted-foreground uppercase">Damage</span>
              <span className="font-bold text-amber-300">
                x{effectiveStats.power.toFixed(2)}{' '}
                <span className="text-amber-400/80">(-{fatiguePct.toFixed(1)}%)</span>
              </span>
            </div>
            <div className="flex items-center justify-between border border-amber-400/25 bg-black/40 px-2 py-1">
              <span className="text-muted-foreground uppercase">Armor</span>
              <span className="font-bold text-amber-300">
                {Math.round(effectiveStats.armor * 100)}%{' '}
                <span className="text-amber-400/80">(-{fatiguePct.toFixed(1)}%)</span>
              </span>
            </div>
            <div className="flex items-center justify-between border border-amber-400/25 bg-black/40 px-2 py-1">
              <span className="text-muted-foreground uppercase">Cooldowns</span>
              <span className="font-bold text-amber-300">
                +{fatiguePct.toFixed(1)}% delay
              </span>
            </div>
            <div className="flex items-center justify-between border border-amber-400/25 bg-black/40 px-2 py-1">
              <span className="text-muted-foreground uppercase">Area / Magnet</span>
              <span className="font-bold text-amber-300">
                -{fatiguePct.toFixed(1)}% reach
              </span>
            </div>
          </div>
          <p className="mt-2 text-[9px] text-muted-foreground">
            Operative can rest at the Hideout Rooftop Recovery Deck to restore stats over time.
          </p>
        </div>
      ) : (
        <p className="mt-2 font-mono text-[9px] text-emerald-400/90">
          Operative is at 100% combat capacity. Deploying into this run with zero penalties.
        </p>
      )}
    </div>
  );
}

function CharacterLevelIndicator({ character, meta }: { character: CharacterDef; meta: MetaState }) {
  const progress = characterLevelProgress(meta, character.id);
  const rank = characterRankTitle(progress.level);
  const pct = (progress.levelUpsIntoLevel / Math.max(1, progress.levelUpsToNext)) * 100;
  const powerBonusPct = Math.round(characterMasteryStatBonus(progress.level, 'power') * 100);
  const hpBonus = Math.round(characterMasteryStatBonus(progress.level, 'maxHp'));

  return (
    <div
      className="mt-3 border border-sky-500/30 bg-sky-500/5 p-3"
      data-testid={`character-mastery-indicator-${character.id}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Zap className="h-4 w-4 shrink-0 text-sky-300" />
          <div>
            <span className="font-mono text-[9px] font-bold uppercase tracking-widest text-muted-foreground">
              Mastery
            </span>
            <h4 className="text-xs font-black uppercase text-white mt-0.5">
              Lv <AnimatedNumber value={progress.level} data-testid={`text-character-level-${character.id}`} /> · {rank}
            </h4>
          </div>
        </div>
        {progress.level > 1 ? (
          <span
            className="inline-block border border-sky-400/50 bg-sky-400/15 px-2 py-0.5 font-mono text-[9px] font-bold uppercase text-sky-300"
            data-testid={`character-mastery-bonus-${character.id}`}
          >
            +{powerBonusPct}% power, +{hpBonus} HP
          </span>
        ) : null}
      </div>
      <div className="mt-2.5 h-1.5 w-full overflow-hidden border border-white/10 bg-black/40">
        <div
          className="h-full bg-gradient-to-r from-sky-400 to-cyan-300 transition-[width] duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="mt-1.5 font-mono text-[9px] text-muted-foreground">
        {progress.levelUpsIntoLevel} / {progress.levelUpsToNext} level-ups to next
      </p>
    </div>
  );
}

function CharacterDetail({
  character,
  meta,
  onLaunchEpisode,
  inline = false,
  onSelectSkin,
}: {
  character: CharacterDef;
  meta: MetaState;
  onLaunchEpisode?: (episodeId: string, areaId: string) => void;
  inline?: boolean;
  onSelectSkin: (characterId: string, skinId: string) => void;
}) {
  const fatigueSummary = getCharacterFatigueSummary(character, meta);
  const stats = fatigueSummary.effectiveStats;
  const isFatigued = fatigueSummary.isFatigued;
  const fatiguePct = fatigueSummary.fatiguePct;
  const penaltyTag = isFatigued ? `-${fatiguePct.toFixed(1)}%` : undefined;

  const episode = CHARACTER_EPISODE_BY_CHARACTER_ID[character.id];
  const status = episode ? episodeStatus(episode.id, meta) : 'locked';
  const progress = episode ? episodeProgress(episode.id, meta) : 0;
  const skins = getCharacterSkins(character);
  const selectedSkin = skins.find((skin) => skin.id === meta.characterSkinByCharacterId[character.id]) ?? skins[0]!;
  const selectedSkinId = selectedSkin.id;
  const worldPalette = meta.activePaletteId === DEFAULT_PALETTE_ID ? undefined : getActivePalette(meta.activePaletteId);
  const displayPalette = resolveCharacterCosmeticPalette(character, selectedSkinId, worldPalette, meta.worldPaletteBlendEnabled);
  const selectedEffect = selectedSkin.effect ?? getThemePalette(meta.activePaletteId)?.effect;
  const paletteEffect = meta.paletteAnimationsEnabled ? selectedEffect?.kind : undefined;

  return (
    <div
      className={`terminal-frame border border-border bg-card p-4 ${inline ? 'flex flex-wrap gap-5' : 'flex flex-col gap-4'}`}
      data-testid={`section-character-detail-${character.id}`}
    >
      <div className="flex shrink-0 items-center gap-3">
        <CosmeticPreview rig={character.rig} palette={displayPalette} aura={getRunAuraStyle(meta.activeRunAuraId)} hat={getHatStyle(meta.activeHatId)} celebration={getCelebrationStyle(meta.activeCelebrationId)} paletteEffect={paletteEffect} effectPalette={selectedSkin.effect ? selectedSkin.palette : worldPalette} effectIntensity={selectedEffect?.intensity} compact />
        <div className="min-w-0">
          {character.rarity === 'legendary' ? <span className="font-mono text-[8px] font-black uppercase tracking-[0.22em] text-amber-300">Legendary</span> : null}
          <h3 className="terminal-glow truncate text-lg font-black uppercase leading-tight text-white">{character.name}</h3>
          <p className="truncate text-[11px] font-bold uppercase tracking-wider text-primary">{character.handle}</p>
          {character.crew ? <p className="truncate font-mono text-[8px] uppercase tracking-widest text-sky-300">{character.crew.name} · {character.crew.role}</p> : null}
        </div>
      </div>

      <div className={`border border-primary/20 bg-black/20 p-3 ${inline ? 'min-w-[16rem] flex-1' : ''}`} data-pad-group="roster-skins" data-testid={`character-skins-${character.id}`}>
        <div className="flex items-center justify-between gap-2">
          <p className="font-mono text-[9px] font-bold uppercase tracking-widest text-primary">Personal skins</p>
          <span className="font-mono text-[8px] uppercase text-muted-foreground">{meta.worldPaletteBlendEnabled ? 'World blend on' : 'Personal only'}</span>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-1.5 sm:grid-cols-4">
          {skins.map((skin) => {
            const locked = !isCharacterSkinUnlocked(skin, meta.rescuedAllyIds.length, status === 'completed', meta.totalKills);
            const selected = selectedSkinId === skin.id;
            const killProgress = skin.totalKillsRequired
              ? `${Math.min(meta.totalKills, skin.totalKillsRequired).toLocaleString()} / ${skin.totalKillsRequired.toLocaleString()} KILLS`
              : '';
            return (
              <button
                key={skin.id}
                type="button"
                onClick={() => { if (!locked) onSelectSkin(character.id, skin.id); }}
                disabled={locked}
                aria-pressed={selected}
                aria-label={`${skin.name}${locked ? skin.totalKillsRequired ? `, ${skin.totalKillsRequired.toLocaleString()} lifetime defeats required` : skin.crewRequired ? `, rescue ${skin.crewRequired} crew to unlock` : ', complete episode to unlock' : ''}`}
                title={skin.description}
                className={`min-h-12 min-w-0 border p-1.5 text-left transition-colors ${skin.tier === 'ultimate' ? 'border-amber-200/35 bg-gradient-to-br from-violet-950/65 via-black/35 to-amber-950/55 hover:border-amber-100/70' : 'border-white/15 bg-black/25'} ${selected ? 'ring-1 ring-primary' : ''} disabled:opacity-55`}
                data-testid={`button-character-skin-${skin.style}`}
              >
                <span className="flex h-5 overflow-hidden border border-white/10">
                  {[skin.palette.ink, skin.palette.bodyDark, skin.palette.body, skin.palette.accent, skin.palette.accentBright, skin.palette.glow].map((color, index) => <span key={index} className="flex-1" style={{ backgroundColor: color }} />)}
                </span>
                <span className={`mt-1 block truncate font-mono text-[7px] font-black uppercase ${skin.tier === 'ultimate' ? 'text-amber-100' : 'text-white/75'}`}>{skin.name}</span>
                {skin.effect && skin.tier !== 'ultimate' ? <span className="block truncate font-mono text-[7px] font-bold text-primary">{skin.effect.label}</span> : null}
                {skin.tier === 'ultimate' ? <span className="block truncate font-mono text-[6px] font-bold uppercase text-white/55">{locked ? killProgress : 'ULTIMATE SKIN'}</span> : null}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-muted-foreground" data-testid="selected-skin-description"><span className="font-bold text-primary">{selectedSkin.name}:</span> {selectedSkin.description}</p>
        {status !== 'completed' ? (
          <p className="mt-2 text-[9px] text-muted-foreground">
            {episode ? <>Complete <span className="text-primary">{episode.title}</span> to unlock Afterstory.</> : 'Afterstory unlocks when this character’s episode arrives.'}
          </p>
        ) : null}
      </div>

      <div className={inline ? 'min-w-[14rem] flex-1' : ''}>
        <p className="text-xs italic text-muted-foreground">&ldquo;{character.tagline}&rdquo;</p>
        {character.lokPetCollector ? (
          <div className="mt-2 border border-pink-300/35 bg-pink-300/10 p-2 font-mono text-[9px] uppercase tracking-wider text-pink-100" data-testid={`collector-rank-${character.id}`}>
            {character.lokPetCollector.rank} · +{character.lokPetCollector.extraTeamSlots} team slots · {character.lokPetCollector.lokPetPrizeWeightMultiplier.toFixed(2)}× LokPet pulls
          </div>
        ) : null}
        {character.signatureTraits ? (
          <div className="mt-2 flex flex-wrap gap-1.5" data-testid={`character-traits-${character.id}`}>
            {character.signatureTraits.map((trait) => (
              <span key={trait} className="border border-primary/30 bg-primary/10 px-2 py-1 font-mono text-[8px] font-bold uppercase tracking-wider text-primary">{trait}</span>
            ))}
          </div>
        ) : null}

        <CharacterLevelIndicator character={character} meta={meta} />

        {/* Visual indicator showing how current fatigue levels affect character stats before starting a run */}
        <FatigueIndicator summary={fatigueSummary} />

        <div className={`mt-3 grid gap-x-4 ${inline ? 'grid-cols-3' : 'grid-cols-2'}`}>
          <StatRow
            label="Health"
            value={Math.round(stats.maxHp).toString()}
            restedValue={isFatigued ? Math.round(fatigueSummary.restedStats.maxHp).toString() : undefined}
            penalty={penaltyTag}
            testId="stat-row-health"
          />
          <StatRow
            label="Speed"
            value={Math.round(stats.speed).toString()}
            restedValue={isFatigued ? Math.round(fatigueSummary.restedStats.speed).toString() : undefined}
            penalty={penaltyTag}
            testId="stat-row-speed"
          />
          <StatRow
            label="Power"
            value={`x${stats.power.toFixed(2)}`}
            restedValue={isFatigued ? `x${fatigueSummary.restedStats.power.toFixed(2)}` : undefined}
            penalty={penaltyTag}
            testId="stat-row-power"
          />
          <StatRow
            label="Armor"
            value={`${Math.round(stats.armor * 100)}%`}
            restedValue={isFatigued ? `${Math.round(fatigueSummary.restedStats.armor * 100)}%` : undefined}
            penalty={penaltyTag}
            testId="stat-row-armor"
          />
          <StatRow
            label="Crit"
            value={`${Math.round(stats.crit * 100)}%`}
            testId="stat-row-crit"
          />
          <StatRow
            label="Lifesteal"
            value={`${Math.round(stats.lifesteal * 100)}%`}
            testId="stat-row-lifesteal"
          />
        </div>
      </div>

      <div className={`flex flex-col gap-3 ${inline ? 'min-w-[14rem] flex-1' : ''}`}>
        <div>
          <div className="mb-1 flex items-center gap-2">
            <WeaponIcon weaponId={character.weapon.id} kind={character.weapon.kind} color={character.weapon.color ?? displayPalette.accent} size={24} label={character.weapon.name} />
            <span className="text-[10px] font-bold uppercase tracking-widest text-white">{character.weapon.name}</span>
          </div>
          <p className="text-xs text-muted-foreground">{character.weapon.description}</p>
          {character.weapon.milestones?.length ? (
            <ol className="mt-2 space-y-1 border-l border-white/15 pl-2" data-testid="weapon-path">
              {character.weapon.milestones.map((m) => (
                <li key={m.level} className="text-[11px] leading-snug text-white/70"><span className="font-mono font-bold text-primary">Lv {m.level}</span> <span className="font-bold text-white">{m.name}</span> · {m.description}</li>
              ))}
            </ol>
          ) : null}
        </div>
        <div>
          <div className="mb-1 flex items-center gap-2">
            <Zap className="h-3 w-3 text-primary" />
            <span className="text-[10px] font-bold uppercase tracking-widest text-white">{character.ultimate.name}</span>
          </div>
          <p className="text-xs text-muted-foreground">{character.ultimate.description}</p>
        </div>
        {episode ? (
          <div className="border-t border-primary/20 pt-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <BookOpen className="h-3 w-3 shrink-0 text-primary" />
                <span className="truncate text-[10px] font-bold uppercase tracking-widest text-primary">
                  Episode &middot; {episode.title}
                </span>
              </div>
              <span className="shrink-0 font-mono text-[9px] uppercase text-muted-foreground">
                {status === 'completed' ? 'Complete' : status === 'locked' ? 'Locked' : `${progress}/${episode.objective.targetCount}`}
              </span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">{status === 'completed' ? episode.completionText : episode.teaser}</p>
            {onLaunchEpisode && status !== 'locked' ? (
              <button
                type="button"
                onClick={() => onLaunchEpisode(episode.id, episode.areaId)}
                className="mt-2 w-full border border-primary/40 bg-primary/10 px-2 py-1.5 text-[10px] font-bold uppercase tracking-widest text-primary hover:bg-primary hover:text-primary-foreground"
                data-testid={`button-episode-${episode.id}`}
              >
                {status === 'completed' ? 'Replay episode' : status === 'in-progress' ? 'Continue episode' : 'Play episode'}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function CharacterTile({
  character,
  selected,
  onSelect,
  palette,
  fatiguePct,
  characterLevel,
  onInspect,
  foil,
  aura,
}: {
  character: CharacterDef;
  selected: boolean;
  onSelect: () => void;
  onInspect?: () => void;
  /** End-game extras (off unless earned and switched on). */
  foil?: boolean;
  aura?: boolean;
  palette: CharacterDef['palette'];
  fatiguePct?: number;
  characterLevel?: number;
}) {
  const hasFatigue = typeof fatiguePct === 'number' && fatiguePct > 0;
  const hasLevel = typeof characterLevel === 'number' && characterLevel > 1;

  return (
    <div className="relative">
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`terminal-frame relative flex h-full w-full flex-col items-center gap-2 border p-3 text-center transition-colors ${
        selected ? 'border-primary bg-primary/10' : 'border-border bg-card hover:border-primary/50'
      } ${foil ? 'foil-tile' : ''}`}
      data-testid={`button-character-${character.id}`}
      style={character.rarity === 'legendary' ? { boxShadow: `0 0 18px ${palette.glow}33` } : aura ? { boxShadow: `0 0 14px ${palette.glow}40, inset 0 0 10px ${palette.glow}1a` } : undefined}
    >
      <div className="relative grid h-14 w-14 place-items-center border border-border bg-black/40">
        <RigPortrait rig={character.rig} palette={palette} anim="idle" size={48} />
        {hasFatigue ? (
          <span
            className="absolute -top-1.5 -right-1.5 flex items-center gap-0.5 border border-amber-400/80 bg-black/90 px-1 py-0.5 font-mono text-[7px] font-bold text-amber-300 shadow"
            title={`${fatiguePct.toFixed(1)}% fatigue stat penalty`}
            data-testid={`tile-fatigue-${character.id}`}
          >
            <HeartPulse className="h-2 w-2 text-amber-400" />
            -{fatiguePct.toFixed(1)}%
          </span>
        ) : null}
        {hasLevel ? (
          <span
            className="absolute -top-1.5 -left-1.5 flex items-center gap-0.5 border border-sky-400/80 bg-black/90 px-1 py-0.5 font-mono text-[7px] font-bold text-sky-300 shadow"
            title={`Mastery level ${characterLevel}`}
            data-testid={`tile-level-${character.id}`}
          >
            Lv{characterLevel}
          </span>
        ) : null}
      </div>
      <span className="w-full truncate text-[10px] font-black uppercase tracking-wide text-white">{character.name}</span>
      {character.rarity === 'legendary' ? <span className="font-mono text-[7px] font-black uppercase tracking-[0.2em] text-amber-300">Legendary</span> : null}
    </button>
    {onInspect ? (
      <button
        type="button"
        onClick={onInspect}
        className="absolute right-1 top-1 z-10 border border-border/80 bg-black/70 p-1 text-muted-foreground transition-colors hover:border-primary hover:text-primary"
        aria-label={`Inspect ${character.name} at full size`}
        title="Inspect at full size"
        data-testid={`button-inspect-${character.id}`}
      >
        <Maximize2 className="h-3 w-3" />
      </button>
    ) : null}
    </div>
  );
}

function LockedCharacterTile({ character, meta }: { character: CharacterDef; meta: MetaState }) {
  // A Collector character's own progress rule can be met while the separate
  // LokToken Collector Access purchase is still missing -- say so plainly
  // rather than repeating a "challenge" description that already reads done.
  const needsCollectorAccess = Boolean(character.lokPetCollector) && !meta.lokPetCollectorAccessUnlocked && isUnlocked(character.unlock, meta);
  return (
    <div
      className="flex flex-col items-center gap-2 border border-border/60 bg-card/30 p-3 text-center opacity-60"
      data-testid={`character-locked-${character.id}`}
    >
      <div className="grid h-14 w-14 place-items-center border border-border bg-black/30">
        <LockKeyhole className="h-5 w-5 text-muted-foreground" />
      </div>
      <span className="text-[10px] font-black uppercase tracking-wide text-muted-foreground">???</span>
      <p className="text-[9px] leading-tight text-primary/80">
        {needsCollectorAccess ? 'Buy Collector Access in the Lok Shop' : describeUnlock(character.unlock)}
      </p>
    </div>
  );
}

const RUN_MODIFIER_OPTIONS: Array<{ key: keyof RunModifiers; name: string; description: string; nameKey?: MessageKey; descKey?: MessageKey }> = [
  { key: 'doubleMode', name: '2x Mode', description: 'Doubled spawn rate and a flat hp bump on any run. Stacks with everything else here.' },
  { key: 'quadSpawnMode', name: '4x Spawns', description: 'Optional fourfold wave pressure. If 2x Mode is also on, 4x wins for spawns while its hp bump remains.' },
  { key: 'unleashedMode', name: 'Unleashed 1000', description: 'Up to 1,000 live enemies with optimized 8x pressure. Overrides other spawn-rate toggles, but keeps their hp effects.' },
  { key: 'millionHordeMode', name: 'Million Horde', description: 'Millions of real enemies at once: a device-sized live battle backed by a crowd of millions pressing in from off-screen, never millions of heavyweight actors.' },
  { key: 'invertedMap', name: 'Invert', description: 'Mirrors the area layout left-to-right.' },
  { key: 'speedMode', name: 'Speed Mode', description: 'Raises player and enemy movement speed.' },
  { key: 'scalerMode', name: 'Scaler', description: "Enemy hp scales up with your level as the run goes." },
  { key: 'infiniteMode', name: 'Infinite Mode', description: 'The clock never runs out -- the final wave repeats and escalates instead.' },
  { key: 'hordeSpinEnabled', name: 'HordeSpin', description: 'Every 45s, spin a wheel for a scaled horde event and a reward. 5x5 and 666 are rare.' },
  { key: 'discoMode', name: 'Disco Mode', description: 'Cycles the whole map through a shifting disco palette for the run. Pure visuals -- no change to spawns or hp.' },
  // Only shown once meta.directorModeUnlocked -- see RunModifiersChecklist below.
  { key: 'directorModeEnabled', name: 'Director Mode', description: 'Raises the odds the Director crashes the run with its crew, once eligible.' },
  { key: 'bionicCluckProtocol', name: 'Bionic Cluck Protocol', description: 'Digital Russel mutiny: Hostile bots transmute into friendly clucking Chicken-Bots that lay restorative & explosive eggs.' },
  { key: 'glassCannonMode', name: '', description: '', nameKey: 'modifier.glassCannon', descKey: 'modifier.glassCannonBody' },
  { key: 'paperHordeMode', name: '', description: '', nameKey: 'modifier.paperHorde', descKey: 'modifier.paperHordeBody' },
  { key: 'jackpotMode', name: '', description: '', nameKey: 'modifier.jackpot', descKey: 'modifier.jackpotBody' },
  { key: 'frenzyMode', name: '', description: '', nameKey: 'modifier.frenzy', descKey: 'modifier.frenzyBody' },
];

function RunModifiersChecklist({ modifiers, directorModeUnlocked, onToggle }: { modifiers: RunModifiers; directorModeUnlocked: boolean; onToggle: (key: keyof RunModifiers) => void }) {
  const t = useT();
  const options = RUN_MODIFIER_OPTIONS.filter((option) => option.key !== 'directorModeEnabled' || directorModeUnlocked);
  return (
    <section className="border border-primary/30 bg-card p-4" data-testid="section-run-modifiers">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="font-mono text-[9px] font-bold uppercase tracking-widest text-primary">Run modifiers</p>
          <h2 className="mt-1 text-lg font-black uppercase text-white">Check off before you go out</h2>
        </div>
        <span className="font-mono text-[10px] uppercase text-muted-foreground">Applies to every run</span>
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {options.map((option) => {
          const checked = modifiers[option.key] === true;
          return (
            <button
              key={option.key}
              type="button"
              onClick={() => onToggle(option.key)}
              aria-pressed={checked}
              className={`flex items-start gap-2 border p-2.5 text-left transition-colors ${checked ? 'border-primary bg-primary/10' : 'border-border bg-black/20 hover:border-primary/50'}`}
              data-testid={`button-toggle-modifier-${option.key}`}
            >
              <span
                className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center border font-mono text-[9px] ${checked ? 'border-primary bg-primary text-primary-foreground' : 'border-white/30 text-transparent'}`}
              >
                &#10003;
              </span>
              <span className="min-w-0">
                <span className="block text-[11px] font-bold uppercase tracking-wide text-white">{option.nameKey ? t(option.nameKey) : option.name}</span>
                <span className="block text-[10px] leading-snug text-muted-foreground">{option.descKey ? t(option.descKey) : option.description}</span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function CharacterSelect({ onBack, onConfirm, onLaunchEpisode }: CharacterSelectProps) {
  const { unlockedCharacters, lockedCharacters, selectedCharacter, selectCharacter, selectCharacterSkin, setUiPanelLayout, meta, toggleSavedLokPet, restoreSavedLokPet, refreshPetElixirs, toggleRunModifier } = useMeta();

  useEffect(() => {
    refreshPetElixirs();
    const timer = window.setInterval(refreshPetElixirs, 60_000);
    return () => window.clearInterval(timer);
  }, [refreshPetElixirs]);
  const layout = meta.uiPanelLayout;
  const unlockedCollectors = unlockedCharacters.filter((character) => character.lokPetCollector);
  const lockedCollectors = lockedCharacters.filter((character) => character.lokPetCollector);
  const unlockedOperatives = unlockedCharacters.filter((character) => !character.lokPetCollector);
  const lockedOperatives = lockedCharacters.filter((character) => !character.lokPetCollector);
  const petTeamCapacity = lokPetTeamCapacity(selectedCharacter);
  const [inspectId, setInspectId] = useState<string | null>(null);
  // End-game extras: each is off unless earned and switched on in Settings.
  const fx = useMemo(() => ({
    inspect: isFeatureEnabled('inspector'),
    foil: isFeatureEnabled('foil'),
    aura: isFeatureEnabled('aura'),
  }), []);
  const inspectorEntries = [...unlockedOperatives, ...unlockedCollectors].map((character) => ({
    character,
    palette: resolveCharacterCosmeticPalette(character, meta.characterSkinByCharacterId[character.id], meta.activePaletteId === DEFAULT_PALETTE_ID ? undefined : getActivePalette(meta.activePaletteId), meta.worldPaletteBlendEnabled),
  }));

  return (
    <ScreenLayout
      title="Roster"
      subtitle="Assemble the crew"
      onBack={onBack}
      action={
        <button
          type="button"
          onClick={onConfirm}
          className="px-6 py-4 bg-primary text-primary-foreground font-black uppercase tracking-widest text-sm hover:bg-white transition-colors"
          data-pad-group="roster-confirm" data-testid="button-confirm-character"
        >
          Take {selectedCharacter.name} out
        </button>
      }
    >
      <div className="mx-auto w-full max-w-6xl space-y-6">
        <div className="sticky top-0 z-30 flex items-center justify-between gap-2 border border-border bg-background/95 p-2 backdrop-blur" data-pad-group="roster-layout" data-testid="roster-layout-toggle">
          <div><p className="font-mono text-[9px] uppercase tracking-widest text-primary">Roster view</p><p className="text-[10px] text-muted-foreground">Switch without leaving this page.</p></div>
          <div className="grid grid-cols-2 gap-1">
            <button type="button" onClick={() => setUiPanelLayout('slideout')} aria-pressed={layout === 'slideout'} className={`border px-3 py-2 font-mono text-[9px] uppercase ${layout === 'slideout' ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}>Compact</button>
            <button type="button" onClick={() => setUiPanelLayout('rail')} aria-pressed={layout === 'rail'} className={`border px-3 py-2 font-mono text-[9px] uppercase ${layout === 'rail' ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}>Original</button>
          </div>
        </div>
        <RunModifiersChecklist modifiers={meta.runModifiers} directorModeUnlocked={meta.directorModeUnlocked} onToggle={toggleRunModifier} />
        <details className="border border-border bg-card/40 p-3" data-testid="character-combat-preview">
          <summary className="cursor-pointer font-mono text-[10px] font-bold uppercase tracking-widest text-primary">Weapon &amp; ability preview</summary>
          <div className="mt-3"><CharacterAbilityVisualizer character={{ ...selectedCharacter, palette: resolveCharacterCosmeticPalette(selectedCharacter, meta.characterSkinByCharacterId[selectedCharacter.id], meta.activePaletteId === DEFAULT_PALETTE_ID ? undefined : getActivePalette(meta.activePaletteId), meta.worldPaletteBlendEnabled) }} /></div>
        </details>
        {meta.savedLokPets.length > 0 ? (
          <section className="border border-pink-300/30 bg-card p-4" data-testid="section-pet-loadout">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-black uppercase text-white">LokPet loadout</h2>
                <p className="text-xs text-muted-foreground">Select up to {petTeamCapacity} saved companions. Elixirs regenerate 3 every 20 minutes.</p>
              </div>
              <span className="font-mono text-sm text-pink-200">{meta.petElixirs} elixir</span>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {meta.savedLokPets.map((pet) => {
                const selected = meta.selectedLokPetIds.includes(pet.id);
                return (
                  <article key={pet.id} className={`flex items-center gap-2 border p-2 ${selected ? 'border-pink-300 bg-pink-300/10' : 'border-white/15'}`}>
                    <LokPetIcon silhouette={pet.roll.silhouette} palette={pet.roll.palette} size={30} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[10px] font-bold uppercase text-white">{pet.roll.name}</p>
                      <p className="text-[9px] text-muted-foreground">
                        {pet.roll.rarityLabel} · {pet.starter ? 'Companion · always fights' : `${pet.stamina}/3 charge`}
                      </p>
                    </div>
                    {pet.starter ? (
                      <button type="button" onClick={() => toggleSavedLokPet(pet.id)} className="border border-pink-300/60 px-2 py-1 font-mono text-[8px] uppercase text-pink-100">
                        {selected ? 'Packed' : 'Pack'}
                      </button>
                    ) : pet.stamina > 0 ? (
                      <button type="button" onClick={() => toggleSavedLokPet(pet.id)} className="border px-2 py-1 font-mono text-[8px] uppercase text-pink-100">
                        {selected ? 'Packed' : 'Pack'}
                      </button>
                    ) : (
                      <button type="button" onClick={() => restoreSavedLokPet(pet.id)} disabled={meta.petElixirs < 1} className="border px-2 py-1 font-mono text-[8px] uppercase text-pink-100 disabled:opacity-40">
                        Restore
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        ) : null}
        {meta.lokPetFieldGuideUnlocked || meta.devModeAllUnlocks ? (
          <LokPetVariantSheet />
        ) : (
          <section className="mb-5 border border-pink-400/30 bg-card/70 p-3 sm:p-4" data-testid="lokpet-variant-sheet-locked">
            <div className="flex items-center gap-2">
              <LockKeyhole className="h-4 w-4 text-pink-300" />
              <h2 className="text-sm font-black uppercase tracking-widest text-white">LokPet field guide</h2>
            </div>
            <p className="mt-2 max-w-xl text-[11px] leading-relaxed text-muted-foreground">
              Buy the field guide from the Lok Shop to catalogue every LokPet variant and silhouette.
            </p>
          </section>
        )}

        {layout === 'rail' ? (
          <div className="grid gap-4 lg:grid-cols-[20rem_1fr]" data-pad-group="roster-grid" data-testid="section-roster-grid">
            <CharacterDetail character={selectedCharacter} meta={meta} onLaunchEpisode={onLaunchEpisode} onSelectSkin={selectCharacterSkin} />
            <div className="space-y-5">
              <section aria-labelledby="standard-roster-heading">
                <h2 id="standard-roster-heading" className="mb-2 font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Operatives</h2>
                <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                  {unlockedOperatives.map((character) => (
                    <CharacterTile
                      key={character.id}
                      character={character}
                      selected={character.id === selectedCharacter.id}
                      onSelect={() => selectCharacter(character.id)}
                      onInspect={fx.inspect ? () => setInspectId(character.id) : undefined}
                      foil={fx.foil && character.id === selectedCharacter.id}
                      aura={fx.aura}
                      palette={resolveCharacterCosmeticPalette(character, meta.characterSkinByCharacterId[character.id], meta.activePaletteId === DEFAULT_PALETTE_ID ? undefined : getActivePalette(meta.activePaletteId), meta.worldPaletteBlendEnabled)}
                      fatiguePct={currentFatiguePct(meta, character.id)}
                      characterLevel={characterLevelProgress(meta, character.id).level}
                    />
                  ))}
                  {lockedOperatives.map((character) => <LockedCharacterTile key={character.id} character={character} meta={meta} />)}
                </div>
              </section>
              <section aria-labelledby="collector-roster-heading" className="border border-pink-300/25 bg-pink-300/5 p-3" data-testid="section-lokpet-collectors">
                <div className="mb-2 flex items-end justify-between gap-3"><div><h2 id="collector-roster-heading" className="font-black uppercase text-pink-100">LokPet Collectors</h2><p className="text-[9px] text-muted-foreground">Complete collector runs and catch LokPets to climb ranks.</p></div><span className="font-mono text-[9px] text-pink-200">{meta.lokCollectorRuns} runs · {meta.lokCollectorPetsFound} caught</span></div>
                <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                  {unlockedCollectors.map((character) => (
                    <CharacterTile
                      key={character.id}
                      character={character}
                      selected={character.id === selectedCharacter.id}
                      onSelect={() => selectCharacter(character.id)}
                      onInspect={fx.inspect ? () => setInspectId(character.id) : undefined}
                      foil={fx.foil && character.id === selectedCharacter.id}
                      aura={fx.aura}
                      palette={resolveCharacterCosmeticPalette(character, meta.characterSkinByCharacterId[character.id], meta.activePaletteId === DEFAULT_PALETTE_ID ? undefined : getActivePalette(meta.activePaletteId), meta.worldPaletteBlendEnabled)}
                      fatiguePct={currentFatiguePct(meta, character.id)}
                      characterLevel={characterLevelProgress(meta, character.id).level}
                    />
                  ))}
                  {lockedCollectors.map((character) => <LockedCharacterTile key={character.id} character={character} meta={meta} />)}
                </div>
              </section>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 [grid-auto-flow:dense]" data-pad-group="roster-grid" data-testid="section-roster-grid">
            {unlockedOperatives.map((character) => (
              <Fragment key={character.id}>
                <CharacterTile
                  character={character}
                  selected={character.id === selectedCharacter.id}
                  onSelect={() => selectCharacter(character.id)}
                      onInspect={fx.inspect ? () => setInspectId(character.id) : undefined}
                      foil={fx.foil && character.id === selectedCharacter.id}
                      aura={fx.aura}
                  palette={resolveCharacterCosmeticPalette(character, meta.characterSkinByCharacterId[character.id], meta.activePaletteId === DEFAULT_PALETTE_ID ? undefined : getActivePalette(meta.activePaletteId), meta.worldPaletteBlendEnabled)}
                  fatiguePct={currentFatiguePct(meta, character.id)}
                />
                {character.id === selectedCharacter.id ? (
                  <div className="col-span-full">
                    <CharacterDetail character={selectedCharacter} meta={meta} onLaunchEpisode={onLaunchEpisode} onSelectSkin={selectCharacterSkin} inline />
                  </div>
                ) : null}
              </Fragment>
            ))}
            {lockedOperatives.map((character) => (
              <LockedCharacterTile key={character.id} character={character} meta={meta} />
            ))}
            <div className="col-span-full mt-3 border border-pink-300/25 bg-pink-300/5 p-3" data-testid="section-lokpet-collectors">
              <div className="mb-2 flex items-end justify-between gap-3"><div><h2 className="font-black uppercase text-pink-100">LokPet Collectors</h2><p className="text-[9px] text-muted-foreground">Complete collector runs and catch LokPets to climb ranks.</p></div><span className="font-mono text-[9px] text-pink-200">{meta.lokCollectorRuns} runs · {meta.lokCollectorPetsFound} caught</span></div>
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 [grid-auto-flow:dense]">
                {unlockedCollectors.map((character) => (
                  <Fragment key={character.id}>
                    <CharacterTile
                      character={character}
                      selected={character.id === selectedCharacter.id}
                      onSelect={() => selectCharacter(character.id)}
                      onInspect={fx.inspect ? () => setInspectId(character.id) : undefined}
                      foil={fx.foil && character.id === selectedCharacter.id}
                      aura={fx.aura}
                      palette={resolveCharacterCosmeticPalette(character, meta.characterSkinByCharacterId[character.id], meta.activePaletteId === DEFAULT_PALETTE_ID ? undefined : getActivePalette(meta.activePaletteId), meta.worldPaletteBlendEnabled)}
                      fatiguePct={currentFatiguePct(meta, character.id)}
                      characterLevel={characterLevelProgress(meta, character.id).level}
                    />
                    {character.id === selectedCharacter.id ? <div className="col-span-full"><CharacterDetail character={selectedCharacter} meta={meta} onLaunchEpisode={onLaunchEpisode} onSelectSkin={selectCharacterSkin} inline /></div> : null}
                  </Fragment>
                ))}
                {lockedCollectors.map((character) => <LockedCharacterTile key={character.id} character={character} meta={meta} />)}
              </div>
            </div>
          </div>
        )}
      </div>
      {inspectId ? (
        <OperatorInspector
          entries={inspectorEntries}
          startId={inspectId}
          selectedId={selectedCharacter.id}
          onSelect={selectCharacter}
          onClose={() => setInspectId(null)}
        />
      ) : null}
    </ScreenLayout>
  );
}

export default CharacterSelect;
