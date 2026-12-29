import { gameplayCanvasDpr } from '@/lib/renderScale';
import { FixedFrameClock, safeFrameDelta, consumeStepRequest } from '@/game/engine/fixedFrame';
import { ViewportOverlay } from '@/ui/ViewportOverlay';
import { GameIcon } from '@/ui/GameIcon';
/**
 * A single run: canvas simulation, HUD, touch controls, level-up draft,
 * pause, reel overlay, and the hand-off back to the meta layer when it ends.
 */

import { skyXpMultiplier } from '@/game/data/skyEvents';
import { quirkSurgeMode } from '@/game/data/enemyQuirks';
import { earnedQuirkRunSetup } from '@/game/state/quirkStore';
import { getDropStyle } from '@/game/data/dropPacks';
import { ChevronDown, ChevronUp, Eye, Maximize2, Minimize2, Pause, Play, SkipBack, SkipForward, Volume2, ZoomOut } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { beatBus, SILENT_FRAME } from '@/game/audio/beatBus';
import { useMusicPlayer } from '@/game/audio/musicPlayer';
import { WorldSoundDirector } from '@/game/audio/worldSoundDirector';
import { stopHaptics } from '../../../../lib/lok-universe/src/haptics';
import { useSfxPlayer } from '@/game/audio/useSfxPlayer';
import { runPowerScale } from '@/game/engine/petExpCurve';
import { getArea } from '@/game/data/areas';
import { getCharacter } from '@/game/data/characters';
import { getActiveSoundPackStyle } from '@/game/data/soundPacks';
import { DEFAULT_PALETTE_ID, getActivePalette, getThemePalette } from '@/game/data/themedPalettes';
import { EVOLUTIONS } from '@/game/data/evolutions';
import { seasonalOverlay } from '@/game/data/seasonalPalette';
import { getCharacterSkin, resolveCharacterCosmeticPalette } from '@/game/data/characterSkins';
import { getRunAuraStyle } from '@/game/data/runAuras';
import { getCelebrationStyle } from '@/game/data/celebrations';
import { getHatStyle } from '@/game/data/hats';
import { grpdEndgameWeaponEarned } from '@/game/data/grpdArmory';
import { callInRoster } from '@/game/data/crewCallIns';
import { activePad, isConsoleBrowser, setPadGameplay } from '@/lib/consolePad';
import { actionForKey, dashDirection, getControls, padMove } from '@/game/input/controls';
import { registerCrashContext, reporter } from '@/lib/lokErrorReport';
import { getDisabledRunEvents } from '@/game/state/runEventSetting';
import { endgameReached, mapsCleared } from '@/game/data/endgameUnlocks';
import { isFeatureEnabled } from '@/game/state/operatorForgeStore';
import { runHudIntelCount, selectPrimaryRunHudSignal } from '@/game/data/runHudLayout';
import { CHARACTER_EPISODES_BY_ID } from '@/game/data/episodes';
import { activeCardEffects } from '@/game/data/passiveCards';
import { getFirstNightChapter } from '@/game/data/firstNight';
import { getBuildingEntryStyle } from '@/game/state/buildingEntrySetting';
import { nextRescueAllyId } from '@/game/data/progression';
import { createRunHighlightRecorder } from '@/game/data/runHighlights';
import { RunTutorial } from '@/ui/RunTutorial';
import { LokLightHint } from '@/ui/LokLightHint';
import { createClipRecorder } from '@/game/media/clipRecorder';
import { beaconsOf, customMapToArea, objectiveMarkersOf, spawnPointsOf } from '@/game/data/customMaps';
import { CUSTOM_MAP_ASSETS_BY_ID } from '@/game/data/customMaps';
import { SECTOR_MAPS_BY_ID } from '@/game/data/sectorMaps';
import { SECTOR_MISSIONS_BY_ID } from '@/game/data/sectorMissions';
import { availableChallengeContracts } from '@/game/data/vendor';
import {
  armArtisteDraw,
  applyUpgrade,
  consumeReroll,
  skipLevelUp,
  beginArtisteDraw,
  buildResult,
  cancelArtisteDraw,
  castFreezeCone,
  captureNearestEnemy,
  claimLootPrize,
  claimRumorEmergencyHeal,
  createWorld,
  commitArtisteDraw,
  dashPlayer,
  callInCrew,
  endCommandSelectionDrag,
  endFreezeSelectionDrag,
  hudSnapshot,
  missionSnapshot,
  nearbyMapInteractable,
  orderSelectedUnits,
  assignControlGroup,
  selectAllCommandedUnits,
  selectCommandedUnitAt,
  selectCommandedUnitByUid,
  selectControlGroup,
  setCommandMode,
  setHordeView,
  updateCommandSelection,
  updateArtisteDraw,
  primePhysicsObject,
  tapWorldMoment,
  rollUpgradeChoices,
  previewUpgradeChoices,
  setStormCloudMode,
  stepWorld,
  throwSelectedFrozenEnemies,
  updateFreezeSelection,
  type World,
} from '@/game/engine/world';
import { useGyroInput } from '@/game/input/gyro';
import { REEL_FACES, prizeToFaceIndex } from '@/game/data/prizes';
import { WEAPONS_BY_ID } from '@/game/data/weapons';
import { renderWorld, targetViewForWidth } from '@/game/render/draw';
import { roadEffectPref, touchEffectPref, effectStrength } from '@/game/render/interactionPrefs';
import { TouchEchoPool } from '@/game/render/touchEcho';
import { detectRuntimePerformanceTier } from '@/game/performanceProfile';
import { TacticalCamera } from '@/systems/TacticalCamera';
import { FogRenderer, type Entity } from '@/systems/FogRenderer';
import { InputHandler } from '@/systems/InputHandler';
import {
  effectiveStats,
  giantSizeMult,
  hasExtraLife,
  hazardImmunityUnlocked,
  minimapUnlockTiers,
  nightVisionUnlocked,
  physicsObjectClickRadiusBonus,
  rewardCredMultiplier,
  startingWeaponLevel,
  stealthConfig,
  useMeta,
} from '@/game/state/metaStore';
import type { AreaDef, HudSnapshot, LootPrizeDef, RunPhase, RunResult, StormCloudMode, UpgradeDef } from '@/game/types';
import { ChestTally } from '@/ui/ChestTally';
import { HordeSpinWheel } from '@/ui/HordeSpinWheel';
import { HazardImmuneBadge } from '@/ui/HazardImmuneBadge';
import { Minimap } from '@/ui/Minimap';
import { MusicPanel } from '@/ui/MusicPanel';
import { LevelUpAnnouncement, LevelUpFlash } from '@/anim/components/LevelUpFlash';
import { useUiChromeLayout } from '@/game/state/uiChromeLayoutSetting';
import { RunGameBar, type GameBarChip } from './RunGameBar';
import { LootFeed, type LootPickup } from '@/anim/components/LootPop';
import { SettingsPanel } from '@/ui/SettingsPanel';
import { WeaponIcon } from '@/ui/WeaponIcon';
import { prefersReducedMotion as prefersReducedMotionNow } from '@/anim/motion';
import { useT } from '@/lib/i18n';
import { openCrewOverlay } from '@/state/socialStore';
import { effectiveFrameRate, saverCapPref, useSavingPower, isSavingPower } from '@/lib/powerSaver';
import { popoutKind } from '../../../../lib/lok-universe/src/screen';

/**
 * Screen point -> world point, using the same camera math `renderWorld` uses.
 * (The `targetView` expression is duplicated inline elsewhere in this file for
 * the older pointer paths; new code should call this.)
 */
function toWorldPoint(
  canvas: HTMLCanvasElement,
  world: World,
  clientX: number,
  clientY: number,
  targetViewOverride?: number,
) {
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(1, rect.width);
  const targetView = targetViewForWidth(width, targetViewOverride);
  const zoom = width / targetView;
  return {
    x: (clientX - rect.left - width / 2) / zoom + world.camera.x,
    y: (clientY - rect.top - rect.height / 2) / zoom + world.camera.y,
  };
}

/** Resolve the weapon a level-up card represents, if any, for its icon. */
function resolveCardWeapon(upgrade: UpgradeDef) {
  if (upgrade.weaponId) return WEAPONS_BY_ID[upgrade.weaponId];
  return undefined;
}

export interface RunScreenProps {
  areaId: string;
  characterId: string;
  challengeIds?: string[];
  /** A shared challenge code's seed. Without one the run picks its own. */
  seed?: number;
  startingWeaponLevel?: number;
  utilityRewardMultiplier?: number;
  physicsObjectClicksEnabled?: boolean;
  episodeId?: string;
  areaOverride?: AreaDef;
  /** Sector Command: plays this mission on its authored map. */
  missionId?: string;
  /** First-match tutorial: guided cards over the fight, respecting device graphics preferences. */
  tutorial?: boolean;
  onTutorialDone?: () => void;
  onAbort: () => void;
  onFinish: (result: RunResult) => void;
}

interface StickState {
  active: boolean;
  pointerId: number | null;
  originX: number;
  originY: number;
  dx: number;
  dy: number;
}

type PointerMode = 'none' | 'stick' | 'object' | 'bot' | 'cloud' | 'freezeSelect' | 'commandSelect' | 'draw';

interface TapRecord {
  time: number;
  x: number;
  y: number;
}

type ReelPhase = 'spinning' | 'landed';

interface ReelState {
  prize: LootPrizeDef;
  phase: ReelPhase;
  faceIndex: number;
}

interface RandomUpgradeReveal {
  selected: UpgradeDef;
  candidates: UpgradeDef[];
  visibleName: string;
}

const STICK_RADIUS = 54;
/** Sector Command: movement under this many px is a tap (an order), not a drag (a selection). */
const COMMAND_TAP_SLOP = 12;

/** Storm Chaser's weather picker: label/color per mode, matching the cloud's own on-canvas colors. */
const STORM_CLOUD_OPTIONS: Array<{ mode: StormCloudMode; label: string; color: string }> = [
  { mode: 'rain', label: 'Wash', color: '#7fb3e0' },
  { mode: 'fire-rain', label: 'Fire', color: '#ff6b35' },
  { mode: 'acid-rain', label: 'Acid', color: '#8fce4a' },
  { mode: 'frost-rain', label: 'Frost', color: '#8fd9f0' },
];
/** Simulation timestep. */
const FIXED_STEP = 1 / 60;
/** Most catch-up steps allowed in one frame before time is dropped. */
const MAX_SUBSTEPS = 6;
/** Render pacing targets. 30 and 45 only ever come from the battery saver's cap. */
const frameIntervalMs = (rate: number): number => 1000 / rate;

function formatClock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatPopulation(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(value >= 10_000_000 ? 0 : 1)}M`;
  if (value >= 1_000) return `${Math.round(value / 1_000)}K`;
  return String(value);
}

export function RunScreen({
  areaId,
  characterId,
  challengeIds = [],
  seed: seedProp,
  startingWeaponLevel: startingWeaponLevelProp,
  utilityRewardMultiplier: utilityRewardMultiplierProp,
  physicsObjectClicksEnabled = true,
  episodeId,
  areaOverride,
  missionId,
  tutorial = false,
  onTutorialDone,
  onAbort,
  onFinish,
}: RunScreenProps) {
  const {
    meta,
    setMinimapExpanded,
    setMinimapPosition,
  } = useMeta();
  const music = useMusicPlayer();
  const sfx = useSfxPlayer(getActiveSoundPackStyle(meta.activeSoundPackId), meta.sfxEnabled);
  // World sound (map ambience, footsteps, enemy voices) reads these from the
  // frame loop, so they live in refs rather than closing over stale values.
  const worldSoundRef = useRef<WorldSoundDirector | null>(null);
  const musicPlayingRef = useRef(music.isPlaying);
  musicPlayingRef.current = music.isPlaying;
  const sfxEnabledRef = useRef(meta.sfxEnabled);
  sfxEnabledRef.current = meta.sfxEnabled;
  const ensureAudioContextRef = useRef(music.ensureAudioContext);
  ensureAudioContextRef.current = music.ensureAudioContext;
  useEffect(
    () => () => {
      worldSoundRef.current?.dispose();
      worldSoundRef.current = null;
    },
    [],
  );
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const touchEchoRef = useRef(new TouchEchoPool());
  const roadEffectRef = useRef(1);
  const touchEffectRef = useRef(1);
  roadEffectRef.current = effectStrength(roadEffectPref.use());
  touchEffectRef.current = effectStrength(touchEffectPref.use());
  const [tutorialOver, setTutorialOver] = useState(false);
  const endTutorial = useCallback(() => {
    setTutorialOver(true);
    onTutorialDone?.();
  }, [onTutorialDone]);
  const worldRef = useRef<World | null>(null);
  const highlightRecorderRef = useRef(createRunHighlightRecorder());
  const clipRecorderRef = useRef(createClipRecorder(() => canvasRef.current));
  const capturedHighlightCountRef = useRef(0);
  const phaseRef = useRef<RunPhase>('countdown');
  const finishedRef = useRef(false);
  const keysRef = useRef(new Set<string>());
  const ultRequestRef = useRef(false);
  const interactRequestRef = useRef(false);
  const gamepadHeldRef = useRef(new Set<number>());
  const gamepadIdentityRef = useRef<string | null>(null);
  const dashRequestRef = useRef(false);
  const callInRequestRef = useRef(false);
  const lastMoveDirRef = useRef<{ x: number; y: number } | null>(null);
  const stickRef = useRef<StickState>({
    active: false,
    pointerId: null,
    originX: 0,
    originY: 0,
    dx: 0,
    dy: 0,
  });
  const pointerModeRef = useRef<PointerMode>('none');
  const gestureOwnerRef = useRef<number | null>(null);
  const cloudPointerIdRef = useRef<number | null>(null);
  const lastTapRef = useRef<TapRecord | null>(null);
  const freezeSelectPointerIdRef = useRef<number | null>(null);
  const freezeSelectOriginRef = useRef<{ worldX: number; worldY: number; clientX: number; clientY: number } | null>(null);
  const artisteDrawPointerIdRef = useRef<number | null>(null);
  const commandPointerIdRef = useRef<number | null>(null);
  const groupHoldRef = useRef<number | null>(null);
  /**
   * Sector Command's second camera mode. A fully detached, drag-to-pan
   * commander camera would fight the marquee for the same drag on touch, so
   * the shipped "commander view" instead pulls the existing player-locked
   * camera way back through `targetViewOverride` -- you see the whole
   * engagement and can marquee across it, without a second pan gesture.
   */
  const commanderViewRef = useRef(false);
  /** The target view the last rendered frame actually used, so pointer math matches it. */
  const renderTargetViewRef = useRef<number | undefined>(undefined);
  const commandOriginRef = useRef<{ worldX: number; worldY: number; clientX: number; clientY: number } | null>(null);

  // Tactical Camera & Fog of War System
  const tacticalCameraRef = useRef(new TacticalCamera(0, 0));
  const fogRendererRef = useRef(new FogRenderer());
  const [tacticalViewActive, setTacticalViewActive] = useState(false);
  const [zoomLevel, setZoomLevel] = useState<number>(1.0);
  // Re-read the saved controls whenever the in-run settings panel closes, so a change shows up at once.
  const [controlSettings, setControlSettings] = useState(getControls);

  const [phase, setPhase] = useState<RunPhase>('countdown');
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [choices, setChoices] = useState<UpgradeDef[]>([]);
  const [stickVisual, setStickVisual] = useState<StickState>(stickRef.current);
  const [dungeonTransition, setDungeonTransition] = useState<'enter' | 'exit' | null>(null);
  const [freezeSelectBox, setFreezeSelectBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [artisteStroke, setArtisteStroke] = useState<Array<{ x: number; y: number }> | null>(null);
  const [artisteArmed, setArtisteArmed] = useState(false);
  const [commandBox, setCommandBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [commandModeOn, setCommandModeOn] = useState(false);
  const [commanderView, setCommanderView] = useState(false);
  const [commandHint, setCommandHint] = useState<string | null>(null);
  const [missionHud, setMissionHud] = useState<ReturnType<typeof missionSnapshot>>(null);
  const [reel, setReel] = useState<ReelState | null>(null);
  const [reelTick, setReelTick] = useState(0);
  const [chestFlight, setChestFlight] = useState(0);
  const [celebration, setCelebration] = useState(false);
  const [runSettingsOpen, setRunSettingsOpen] = useState(false);
  useEffect(() => { setControlSettings(getControls()); }, [runSettingsOpen]);
  const [pauseSoundtrackOpen, setPauseSoundtrackOpen] = useState(false);
  const runSettingsOpenRef = useRef(false);
  const pauseSoundtrackOpenRef = useRef(false);
  runSettingsOpenRef.current = runSettingsOpen;
  pauseSoundtrackOpenRef.current = pauseSoundtrackOpen;
  const [lootPickups, setLootPickups] = useState<LootPickup[]>([]);
  const expireLootPickup = useCallback(
    (id: string) => setLootPickups((prev) => prev.filter((pickup) => pickup.id !== id)),
    [],
  );
  const [hudMinimized, setHudMinimized] = useState(false);
  const [levelUpMinimized, setLevelUpMinimized] = useState(true);
  // The Live Game Bar is the new UI's run chrome; Classic keeps the separate corner buttons and panels.
  const barUi = useUiChromeLayout() === 'new';
  const [previewChoices, setPreviewChoices] = useState<UpgradeDef[]>([]);
  const [queuedPrizes, setQueuedPrizes] = useState<LootPrizeDef[]>([]);
  const claimedLootRef = useRef(new Set<LootPrizeDef>());
  const claimReelPrize = useCallback((prize: LootPrizeDef) => {
    const world = worldRef.current;
    if (!world || claimedLootRef.current.has(prize)) return;
    claimedLootRef.current.add(prize);
    claimLootPrize(world, prize);
    setHud(hudSnapshot(world));
  }, []);
  const [revealedPrizes, setRevealedPrizes] = useState<string[]>([]);
  const [lootTrayOpen, setLootTrayOpen] = useState(false);
  const [openingAllLoot, setOpeningAllLoot] = useState(false);
  const [randomUpgradeReveal, setRandomUpgradeReveal] = useState<RandomUpgradeReveal | null>(null);
  const [liveDashboardOpen, setLiveDashboardOpen] = useState(false);
  const [padLiveChoices, setPadLiveChoices] = useState(false);
  const padMenuRef = useRef(false);
  padMenuRef.current = liveDashboardOpen || padLiveChoices;
  useEffect(() => { if (!choices.length || phase !== 'playing') setPadLiveChoices(false); }, [choices.length, phase]);
  const [hudIntelOpen, setHudIntelOpen] = useState(false);
  useEffect(() => {
    setLiveDashboardOpen(false);
    setLootTrayOpen(false);
    setHudIntelOpen(false);
  }, [barUi, meta.liveModeEnabled]);

  const reelTimerRef = useRef<number | null>(null);
  const upgradeChoicesRef = useRef<UpgradeDef[]>([]);
  const levelUpPausesRef = useRef(meta.levelUpPresentation === 'pause-focus' && !meta.liveModeEnabled);
  levelUpPausesRef.current = meta.levelUpPresentation === 'pause-focus' && !meta.liveModeEnabled;
  const presentationRef = useRef(meta);
  presentationRef.current = meta;
  // Battery saver: holds the render rate to its cap and rests the music-reactive glow.
  const saving = useSavingPower();
  const saverCap = saverCapPref.use();
  const musicReactiveRef = useRef(meta.musicReactiveEnabled);
  musicReactiveRef.current = meta.musicReactiveEnabled && !saving;
  // Kept in a ref so changing pacing in Settings applies to the next drawn
  // frame without rebuilding the world or restarting a run.
  const frameRateModeRef = useRef<number>(meta.frameRateMode);
  frameRateModeRef.current = effectiveFrameRate(meta.frameRateMode, saving, Number(saverCap));

  // Tilt steering. The hook is inert unless the setting is on, and the ref is
  // read straight from the loop so orientation events never re-render.
  const { readingRef: gyroRef } = useGyroInput({
    enabled: meta.gyroEnabled,
    sensitivity: meta.gyroSensitivity,
    invertY: meta.gyroInvertY,
  });

  // Sector Command: a mission owns its map, its markers and its player spawn,
  // so it supplies the whole area rather than going through AREAS.
  const mission = missionId ? SECTOR_MISSIONS_BY_ID[missionId] : undefined;
  const missionMap = mission ? SECTOR_MAPS_BY_ID[mission.mapId] : undefined;
  const missionArea = missionMap ? customMapToArea(missionMap) : undefined;
  const missionMarkers = missionMap
    ? objectiveMarkersOf(missionMap).map((placement) => ({ assetId: placement.assetId, x: placement.x, y: placement.y }))
    : undefined;
  const missionBeacons = missionMap
    ? beaconsOf(missionMap)
        .map((placement) => ({
          beaconId: CUSTOM_MAP_ASSETS_BY_ID[placement.assetId]?.beaconId ?? '',
          x: placement.x,
          y: placement.y,
        }))
        .filter((placement) => placement.beaconId)
    : undefined;
  const missionPlayerStart = missionMap
    ? spawnPointsOf(missionMap, 'player').map((placement) => ({ x: placement.x, y: placement.y }))[0]
    : undefined;

  const area = missionArea ?? areaOverride ?? getArea(areaId);
  const baseCharacter = getCharacter(characterId);
  const activeCharacterSkin = getCharacterSkin(baseCharacter, meta.characterSkinByCharacterId[baseCharacter.id]);
  const activeWorldPalette = meta.activePaletteId === DEFAULT_PALETTE_ID
    ? undefined
    : seasonalOverlay(meta.activePaletteId, meta.seasonMode, new Date().getMonth() + 1) ?? getActivePalette(meta.activePaletteId);
  const character = {
    ...baseCharacter,
    palette: resolveCharacterCosmeticPalette(
      baseCharacter,
      meta.characterSkinByCharacterId[baseCharacter.id],
      activeWorldPalette,
      meta.worldPaletteBlendEnabled,
    ),
  };
  const firstNightChapter = getFirstNightChapter(areaId);
  const episode = episodeId ? CHARACTER_EPISODES_BY_ID[episodeId] : undefined;
  // Episodes have authored rescue objectives; their target takes priority
  // over the normal rotating recruitment route.
  const rescueAllyId = episode?.crewAllyId
    ?? nextRescueAllyId(area.id, meta.rescuedAllyIds, area.rescueAllyId);
  const challenges = availableChallengeContracts(meta).filter((challenge) => challengeIds.includes(challenge.id));
  const initialWeaponLevel = startingWeaponLevelProp ?? startingWeaponLevel(meta);
  const finalRewardMultiplier = utilityRewardMultiplierProp ?? rewardCredMultiplier(meta);
  const prefersReducedMotion = prefersReducedMotionNow();

  // The run reads the pad itself while playing; menus take it over otherwise.
  useEffect(() => {
    setPadGameplay((phase === 'playing' && !liveDashboardOpen && !padLiveChoices) || phase === 'countdown');
    return () => setPadGameplay(false);
  }, [phase, liveDashboardOpen, padLiveChoices]);

  // The command hint is a nudge, not a state: it clears itself.
  useEffect(() => {
    if (!commandHint) return;
    const timer = window.setTimeout(() => setCommandHint(null), 2600);
    return () => window.clearTimeout(timer);
  }, [commandHint]);

  const setPhaseBoth = useCallback((next: RunPhase) => {
    // Once a run is over it stays over -- nothing may steal the hand-off.
    if (phaseRef.current === 'over') return;
    if (next !== 'paused') {
      setRunSettingsOpen(false);
      setPauseSoundtrackOpen(false);
    }
    if (next !== 'playing') {
      ultRequestRef.current = interactRequestRef.current = false;
      dashRequestRef.current = callInRequestRef.current = false;
      setLiveDashboardOpen(false);
      // A rumble left running into a pause menu feels broken; cut it.
      stopHaptics();
    }
    setLootTrayOpen(false);
    setHudIntelOpen(false);
    phaseRef.current = next;
    setPhase(next);
  }, []);

  // Build the world once per mount.
  if (worldRef.current === null) {
    worldRef.current = createWorld(
      area,
      character,
      effectiveStats(character, meta),
      seedProp,
      challenges,
      initialWeaponLevel,
      physicsObjectClicksEnabled,
      meta.activeCrewRumor,
      {
        unlockedEvolutionIds: meta.devModeAllUnlocks ? EVOLUTIONS.map((evolution) => evolution.id) : meta.unlockedEvolutionIds,
        knownRelicIds: meta.knownRelicIds,
        ownedKeyItemIds: meta.ownedKeyItemIds,
        craftedRelicIds: meta.craftedRelicIds,
        buildingEntryStyle: getBuildingEntryStyle(),
        episode,
        episodeProgress: episode ? meta.episodeProgressById[episode.id] : undefined,
        wildlifeSheltersInRain: meta.wildlifeSheltersInRain,
        safeHaven: meta.walk.safeHavenAreaIds.includes(area.id) && !meta.walk.havenOffAreaIds.includes(area.id),
        walkAlong: meta.walk.equippedKindId
          ? { kindId: meta.walk.equippedKindId, empowered: meta.walk.empowerReady }
          : null,
        physicsObjectClickRadiusBonus: physicsObjectClickRadiusBonus(meta),
        sizeMult: giantSizeMult(meta),
        xpMult: skyXpMultiplier(meta.skyBoost, Date.now()),
        stealth: stealthConfig(meta),
        hazardImmune: hazardImmunityUnlocked(meta),
        unlockedCharacterIds: meta.unlockedCharacterIds,
        nightVisionEnabled: nightVisionUnlocked(meta),
        extraLifeAvailable: hasExtraLife(meta),
        minimapEnemyRadar: minimapUnlockTiers(meta).enemyRadar,
        minimapLootSense: minimapUnlockTiers(meta).lootSense,
        minimapHazardSense: minimapUnlockTiers(meta).hazardSense,
        runAuraStyle: getRunAuraStyle(meta.activeRunAuraId),
        hatStyle: getHatStyle(meta.activeHatId),
        paletteEffect: prefersReducedMotion || !meta.paletteAnimationsEnabled || saving ? undefined : activeCharacterSkin.effect ?? getThemePalette(meta.activePaletteId)?.effect,
        paletteEffectColors: activeCharacterSkin.effect ? activeCharacterSkin.palette : activeWorldPalette,
        effectMotionEnabled: !prefersReducedMotion && meta.paletteAnimationsEnabled,
        rescueAllyId,
        startingLokPets: meta.savedLokPets.filter((pet) => meta.selectedLokPetIds.includes(pet.id) && (pet.starter || pet.stamina > 0)).map((pet) => {
          const scale = runPowerScale(pet.level ?? 1, pet.starter);
          return {
            ...pet.roll,
            stats: { ...pet.roll.stats, health: Math.round(pet.roll.stats.health * scale), damage: Math.round(pet.roll.stats.damage * scale) },
            level: pet.level ?? 1,
            ...(pet.evolutionPath ? { evolutionBranchId: pet.evolutionPath.branchId } : {}),
          };
        }),
        modifiers: meta.runModifiers,
        graphicsQuality: meta.graphicsQuality,
        dropStyle: getDropStyle(meta.activeDropPackId),
        riderSaddle: meta.lokShopPerks.includes('rider-saddle'),
        damageNumberStyle: meta.damageNumberStyle,
        runtimePerformanceTier: detectRuntimePerformanceTier(),
        worldColorPalette: activeWorldPalette,
        worldColorFullRecolor: meta.worldColorFullRecolorEnabled,
        activeDirectorPersonalityId: meta.activeDirectorPersonalityId,
        bonusWeaponId: meta.pendingSaunaReward?.weaponId,
        unlockedMapFindIds: meta.discoveryIds,
        sectorSquadCap: mission?.squadCap,
        playerStart: missionPlayerStart,
        mission,
        missionMarkers,
        missionBeacons,
        cardEffects: activeCardEffects(meta),
        disabledEnemyIds: meta.disabledEnemyIds,
        disabledWeaponIds: meta.disabledWeaponIds,
        grpdActiveWeaponIds: meta.grpdActiveWeaponIds.filter((id) => meta.grpdUnlockedWeaponIds.includes(id) || grpdEndgameWeaponEarned(id, meta.totalKills, endgameReached(meta))),
        endgameEvolutionsEnabled: isFeatureEnabled('weaponEvolutions'),
        callInAllyIds: callInRoster(meta.rescuedAllyIds),
        wantedEnemyIds: meta.bountyState.list.filter((b) => b.kind === 'revenge' && b.status === 'active' && !!b.targetEnemyId && Date.now() <= b.expiresAt).map((b) => b.targetEnemyId!),
        runEvents: { mapsCleared: mapsCleared(meta).have, disabledIds: getDisabledRunEvents() },
        quirkSurgeMode: quirkSurgeMode(meta.clearedAreaIds.length, endgameReached(meta), isFeatureEnabled('quirkSurge')),
        enemyQuirks: { enabled: isFeatureEnabled('enemyQuirks'), ...earnedQuirkRunSetup(meta.quirkKills, meta.devModeAllUnlocks) },
        grpdSpawnTierByWeaponId: meta.grpdSpawnTierByWeaponId,
        grpdCareerKills: meta.totalKills,
        grpdAutoIncreaseEnabled: meta.grpdAutoIncreaseEnabled,
        disabledPassiveIds: meta.disabledPassiveIds,
        threatCalibrations: meta.threatCalibrations,
        threatUpgrades: meta.threatUpgrades,
        dvdEasterEggUnlocked: meta.dvdEasterEggUnlocked,
      },
    );
  }

  /* -------------------------------------------------------------- */
  /* Input                                                           */
  /* -------------------------------------------------------------- */

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (document.querySelector('#viewport-overlays [aria-modal="true"]')) return;
      const key = event.key.toLowerCase();
      if (key === 'escape' && padMenuRef.current) { event.preventDefault(); setPadLiveChoices(false); setLiveDashboardOpen(false); return; }
      if (key === 'escape' && phaseRef.current === 'paused' && (runSettingsOpenRef.current || pauseSoundtrackOpenRef.current)) {
        event.preventDefault();
        if (!event.repeat) { setRunSettingsOpen(false); setPauseSoundtrackOpen(false); }
        return;
      }
      if (target?.closest('input,textarea,select,[contenteditable="true"]')) return;
      const controls = getControls();
      const action = actionForKey(controls, key);
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key) || action === 'dash') {
        event.preventDefault();
      }
      keysRef.current.add(key);
      if (action === 'ultimate') ultRequestRef.current = true;
      if (action === 'interact' && !event.repeat) interactRequestRef.current = true;
      if (action === 'dash' && !event.repeat) dashRequestRef.current = true;
      if (action === 'callin' && !event.repeat) callInRequestRef.current = true;
      if (action === 'tactical') {
        event.preventDefault();
        tacticalCameraRef.current.toggleTacticalView();
        setTacticalViewActive(tacticalCameraRef.current.isTactical());
      }
      if (action === 'zoom') {
        event.preventDefault();
        const nextZoom = tacticalCameraRef.current.cycleManualZoom();
        setZoomLevel(nextZoom);
      }
      if ((action === 'pause' || key === 'p') && !event.repeat) {
        if (phaseRef.current === 'playing' && meta.liveModeEnabled) setLiveDashboardOpen((open) => !open);
        else if (phaseRef.current === 'playing' && !worldRef.current?.player.falling) setPhaseBoth('paused');
        else if (phaseRef.current === 'paused') {
          // Close a pause sub-panel first; a second press resumes.
          if (runSettingsOpenRef.current || pauseSoundtrackOpenRef.current) {
            setRunSettingsOpen(false);
            setPauseSoundtrackOpen(false);
          } else setPhaseBoth('playing');
        }
      }
    };
    const up = (event: KeyboardEvent) => keysRef.current.delete(event.key.toLowerCase());
    const pauseWhenHidden = () => {
      // Popped out into a floating window: this page hides or loses focus while the game plays on.
      if (popoutKind() === 'pip') return;
      keysRef.current.clear();
      if (phaseRef.current === 'playing') setPhaseBoth('paused');
    };
    const isTouchDevice =
      navigator.maxTouchPoints > 0 ||
      window.matchMedia('(pointer: coarse)').matches;
    const blur = () => {
      // Mobile browsers can emit window.blur while handling a touch gesture
      // (for example when the browser chrome or an assistive overlay moves).
      // Treating that as an app switch makes the game pause during normal
      // joystick input. Visibility changes still pause when the player truly
      // leaves the game.
      if (!isTouchDevice) pauseWhenHidden();
    };
    const visibilityChange = () => {
      if (document.visibilityState === 'hidden') pauseWhenHidden();
    };

    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    document.addEventListener('visibilitychange', visibilityChange);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      document.removeEventListener('visibilitychange', visibilityChange);
    };
  }, [meta.liveModeEnabled, setPhaseBoth]);

  const handlePointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (phaseRef.current !== 'playing') return;
    if (dungeonTransition) return;
    const canvas = canvasRef.current;
    const world = worldRef.current;

    if (canvas && world && event.button === 0) {
      const point = toWorldPoint(canvas, world, event.clientX, event.clientY, renderTargetViewRef.current);
      touchEchoRef.current.add(point.x, point.y, performance.now());
    }

    // A second thumb can leave a cosmetic echo, but must not steal the active gesture.
    if (stickRef.current.active || pointerModeRef.current !== 'none') return;
    gestureOwnerRef.current = event.pointerId;
    (event.target as HTMLElement).setPointerCapture?.(event.pointerId);

    // Sector Command: with command mode on, the pointer stops steering the
    // player entirely -- a drag marquee-selects units, a tap orders whatever
    // is selected. This is the one thing that makes an RTS grammar and a
    // virtual movement stick coexist on a touchscreen: they never share a
    // pointer-down.
    if (canvas && world && world.sectorCommand?.commandMode) {
      const point = toWorldPoint(canvas, world, event.clientX, event.clientY, renderTargetViewRef.current);
      pointerModeRef.current = 'commandSelect';
      commandPointerIdRef.current = event.pointerId;
      commandOriginRef.current = { worldX: point.x, worldY: point.y, clientX: event.clientX, clientY: event.clientY };
      // Show the box immediately at zero size. Waiting for the slop threshold
      // to draw anything made the marquee feel like it had failed to start.
      setCommandBox({ x: event.clientX, y: event.clientY, w: 0, h: 0 });
      return;
    }

    // Artiste: once the Draw button arms the brush, this pointer belongs to
    // the freeform path until release. It never shares a gesture with the
    // movement stick, physics props, or another character-specific mode.
    if (canvas && world && world.artisteDraw?.armed) {
      const point = toWorldPoint(canvas, world, event.clientX, event.clientY, renderTargetViewRef.current);
      if (beginArtisteDraw(world, point.x, point.y)) {
        const rect = canvas.getBoundingClientRect();
        const width = Math.max(1, rect.width);
        const zoom = width / targetViewForWidth(width, renderTargetViewRef.current);
        pointerModeRef.current = 'draw';
        artisteDrawPointerIdRef.current = event.pointerId;
        setArtisteArmed(false);
        setArtisteStroke([
          {
            x: rect.width / 2 + (world.player.x - world.camera.x) * zoom,
            y: rect.height / 2 + (world.player.y - world.camera.y) * zoom,
          },
          { x: event.clientX - rect.left, y: event.clientY - rect.top },
        ]);
        return;
      }
    }

    const now = performance.now();
    const previousTap = lastTapRef.current;
    const doubleDashAllowed = event.pointerType === 'mouse' ? getControls().mouse.doubleClickDash : getControls().touch.doubleTapDash;
    if (canvas && world && previousTap && doubleDashAllowed &&
      now - previousTap.time <= 300 &&
      Math.hypot(event.clientX - previousTap.x, event.clientY - previousTap.y) <= 48) {
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, rect.width);
      const targetView = targetViewForWidth(width);
      const zoom = width / targetView;
      const targetX = (event.clientX - rect.left - width / 2) / zoom + world.camera.x;
      const targetY = (event.clientY - rect.top - rect.height / 2) / zoom + world.camera.y;
      dashPlayer(world, targetX - world.player.x, targetY - world.player.y);
      lastTapRef.current = null;
      pointerModeRef.current = 'none';
      return;
    }
    lastTapRef.current = null;

    // Storm Chaser: grab the cloud directly instead of moving, if the
    // pointer came down within its grab radius. Everyone else has no
    // world.stormCloud, so this is a no-op for the rest of the roster.
    if (canvas && world && world.stormCloud) {
      const config = world.character.stormCloud;
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, rect.width);
      const targetView = targetViewForWidth(width);
      const zoom = width / targetView;
      const worldX = (event.clientX - rect.left - width / 2) / zoom + world.camera.x;
      const worldY = (event.clientY - rect.top - rect.height / 2) / zoom + world.camera.y;
      const grabRadius = config?.grabRadius ?? 70;
      if (Math.hypot(worldX - world.stormCloud.x, worldY - world.stormCloud.y) <= grabRadius) {
        world.stormCloud.dragging = true;
        world.stormCloud.targetX = worldX;
        world.stormCloud.targetY = worldY;
        pointerModeRef.current = 'cloud';
        cloudPointerIdRef.current = event.pointerId;
        return;
      }
    }

    // Zero Day: everyone else has no world.freezeThrow, so this whole block
    // is a no-op for the rest of the roster. A held selection throws on the
    // next tap; otherwise, pointer-down starts a drag-select box over
    // whatever is currently frozen (suspending movement for that drag, the
    // same way grabbing the storm cloud above does).
    if (canvas && world && world.freezeThrow) {
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, rect.width);
      const targetView = targetViewForWidth(width);
      const zoom = width / targetView;
      const worldX = (event.clientX - rect.left - width / 2) / zoom + world.camera.x;
      const worldY = (event.clientY - rect.top - rect.height / 2) / zoom + world.camera.y;
      if (world.freezeThrow.selectedUids.length > 0) {
        throwSelectedFrozenEnemies(world, worldX, worldY);
        pointerModeRef.current = 'none';
        return;
      }
      const hasFrozen = world.enemies.some((enemy) => world.now < enemy.frozenUntil);
      if (hasFrozen) {
        pointerModeRef.current = 'freezeSelect';
        freezeSelectPointerIdRef.current = event.pointerId;
        freezeSelectOriginRef.current = { worldX, worldY, clientX: event.clientX, clientY: event.clientY };
        updateFreezeSelection(world, worldX, worldY, worldX, worldY);
        setFreezeSelectBox({ x: event.clientX, y: event.clientY, w: 0, h: 0 });
        return;
      }
    }

    // Lok Bots are played by tapping them; a tap that lands on one is used up (it does not steer or shoot).
    if (canvas && world && (world.lokBots.length > 0 || world.twists.relay || world.twists.wagon)) {
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, rect.width);
      const zoom = width / targetViewForWidth(width);
      if (tapWorldMoment(world, (event.clientX - rect.left - width / 2) / zoom + world.camera.x, (event.clientY - rect.top - rect.height / 2) / zoom + world.camera.y)) {
        pointerModeRef.current = 'bot';
        return;
      }
    }

    if (physicsObjectClicksEnabled && canvas && world) {
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, rect.width);
      const targetView = targetViewForWidth(width);
      const zoom = width / targetView;
      const target = primePhysicsObject(
        world,
        (event.clientX - rect.left - width / 2) / zoom + world.camera.x,
        (event.clientY - rect.top - rect.height / 2) / zoom + world.camera.y,
      );
      if (target) {
        pointerModeRef.current = 'object';
        return;
      }
    }

    // Console browsers turn the controller into a mouse; that cursor must not drive the touch joystick.
    if (isConsoleBrowser && event.pointerType === 'mouse' && activePad()) return;

    pointerModeRef.current = 'stick';
    const next: StickState = {
      active: true,
      pointerId: event.pointerId,
      originX: event.clientX,
      originY: event.clientY,
      dx: 0,
      dy: 0,
    };
    stickRef.current = next;
    setStickVisual(next);
  }, [dungeonTransition, physicsObjectClicksEnabled]);

  const handlePointerMove = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (pointerModeRef.current === 'commandSelect') {
      const canvas = canvasRef.current;
      const world = worldRef.current;
      const origin = commandOriginRef.current;
      if (!canvas || !world || !origin || commandPointerIdRef.current !== event.pointerId) return;
      // Under the tap threshold this is still a pending order, not a drag --
      // don't wipe the standing selection just because a thumb wobbled.
      if (Math.hypot(event.clientX - origin.clientX, event.clientY - origin.clientY) <= COMMAND_TAP_SLOP) return;
      const point = toWorldPoint(canvas, world, event.clientX, event.clientY, renderTargetViewRef.current);
      updateCommandSelection(world, origin.worldX, origin.worldY, point.x, point.y);
      setCommandBox({
        x: Math.min(origin.clientX, event.clientX),
        y: Math.min(origin.clientY, event.clientY),
        w: Math.abs(event.clientX - origin.clientX),
        h: Math.abs(event.clientY - origin.clientY),
      });
      return;
    }
    if (pointerModeRef.current === 'draw') {
      const canvas = canvasRef.current;
      const world = worldRef.current;
      if (!canvas || !world || artisteDrawPointerIdRef.current !== event.pointerId) return;
      const point = toWorldPoint(canvas, world, event.clientX, event.clientY, renderTargetViewRef.current);
      if (updateArtisteDraw(world, point.x, point.y)) {
        const rect = canvas.getBoundingClientRect();
        setArtisteStroke((stroke) => [...(stroke ?? []), { x: event.clientX - rect.left, y: event.clientY - rect.top }]);
      }
      return;
    }
    if (pointerModeRef.current === 'freezeSelect') {
      const canvas = canvasRef.current;
      const world = worldRef.current;
      const origin = freezeSelectOriginRef.current;
      if (!canvas || !world || !world.freezeThrow || !origin || freezeSelectPointerIdRef.current !== event.pointerId) return;
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, rect.width);
      const targetView = targetViewForWidth(width);
      const zoom = width / targetView;
      const worldX = (event.clientX - rect.left - width / 2) / zoom + world.camera.x;
      const worldY = (event.clientY - rect.top - rect.height / 2) / zoom + world.camera.y;
      updateFreezeSelection(world, origin.worldX, origin.worldY, worldX, worldY);
      setFreezeSelectBox({
        x: Math.min(origin.clientX, event.clientX),
        y: Math.min(origin.clientY, event.clientY),
        w: Math.abs(event.clientX - origin.clientX),
        h: Math.abs(event.clientY - origin.clientY),
      });
      return;
    }
    if (pointerModeRef.current === 'cloud') {
      const canvas = canvasRef.current;
      const world = worldRef.current;
      if (!canvas || !world || !world.stormCloud || cloudPointerIdRef.current !== event.pointerId) return;
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, rect.width);
      const targetView = targetViewForWidth(width);
      const zoom = width / targetView;
      world.stormCloud.targetX = (event.clientX - rect.left - width / 2) / zoom + world.camera.x;
      world.stormCloud.targetY = (event.clientY - rect.top - rect.height / 2) / zoom + world.camera.y;
      return;
    }
    const stick = stickRef.current;
    if (pointerModeRef.current !== 'stick' || !stick.active || stick.pointerId !== event.pointerId) return;
    // A mouse with no button down lost its release: let go instead of walking forever.
    if (event.pointerType === 'mouse' && event.buttons === 0) {
      const idle = { ...stick, active: false, pointerId: null, dx: 0, dy: 0 };
      pointerModeRef.current = 'none';
      stickRef.current = idle;
      setStickVisual(idle);
      return;
    }
    const canvas = canvasRef.current;
    const world = worldRef.current;
    if (canvas && world && phaseRef.current === 'playing' && !prefersReducedMotionNow() && world.graphicsQuality !== 'performance') {
      const point = toWorldPoint(canvas, world, event.clientX, event.clientY, renderTargetViewRef.current);
      touchEchoRef.current.add(point.x, point.y, performance.now(), true);
    }
    let dx = event.clientX - stick.originX;
    let dy = event.clientY - stick.originY;
    const len = Math.hypot(dx, dy);
    if (len > STICK_RADIUS) {
      dx = (dx / len) * STICK_RADIUS;
      dy = (dy / len) * STICK_RADIUS;
    }
    const next = { ...stick, dx, dy };
    stickRef.current = next;
    setStickVisual(next);
  }, []);

  const endPointer = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (gestureOwnerRef.current !== event.pointerId) return;
    gestureOwnerRef.current = null;
    const stick = stickRef.current;
    if (pointerModeRef.current === 'commandSelect') {
      const world = worldRef.current;
      const origin = commandOriginRef.current;
      pointerModeRef.current = 'none';
      commandPointerIdRef.current = null;
      commandOriginRef.current = null;
      setCommandBox(null);
      if (!world || !origin) return;
      const wasTap = event.type !== 'pointercancel'
        && Math.hypot(event.clientX - origin.clientX, event.clientY - origin.clientY) <= COMMAND_TAP_SLOP;
      if (!wasTap) {
        endCommandSelectionDrag(world);
        return;
      }
      // Tap grammar, in priority order: a tap on one of your own units selects
      // just that unit (the touch stand-in for clicking a portrait, and the
      // only way to pick one unit out of a stack); any other tap orders the
      // standing selection. Without the first branch, tapping a unit did
      // nothing at all, which reads as command mode being broken.
      if (selectCommandedUnitAt(world, origin.worldX, origin.worldY) > 0) return;
      const orderMode = world.sectorCommand?.orderMode ?? 'move';
      if (orderSelectedUnits(world, origin.worldX, origin.worldY, orderMode) === 0) {
        setCommandHint('Select units first — drag over them, or tap one');
      }
      return;
    }
    if (pointerModeRef.current === 'draw') {
      pointerModeRef.current = 'none';
      artisteDrawPointerIdRef.current = null;
      const world = worldRef.current;
      if (world) {
        if (event.type === 'pointercancel') cancelArtisteDraw(world);
        else commitArtisteDraw(world);
      }
      setArtisteArmed(false);
      setArtisteStroke(null);
      return;
    }
    if (pointerModeRef.current === 'freezeSelect') {
      pointerModeRef.current = 'none';
      freezeSelectPointerIdRef.current = null;
      freezeSelectOriginRef.current = null;
      const world = worldRef.current;
      if (world) endFreezeSelectionDrag(world);
      setFreezeSelectBox(null);
      return;
    }
    if (pointerModeRef.current === 'cloud') {
      pointerModeRef.current = 'none';
      cloudPointerIdRef.current = null;
      const world = worldRef.current;
      if (world?.stormCloud) world.stormCloud.dragging = false;
      return;
    }
    if (pointerModeRef.current === 'bot') {
      // Bot taps never count toward the double-tap dash.
      pointerModeRef.current = 'none';
      return;
    }
    if (pointerModeRef.current === 'object') {
      pointerModeRef.current = 'none';
      if (event.type !== 'pointercancel') {
        lastTapRef.current = { time: performance.now(), x: event.clientX, y: event.clientY };
      }
      return;
    }
    if (stick.pointerId !== event.pointerId) return;
    const wasTap = Math.hypot(stick.dx, stick.dy) <= 12;
    pointerModeRef.current = 'none';
    const next: StickState = { active: false, pointerId: null, originX: 0, originY: 0, dx: 0, dy: 0 };
    stickRef.current = next;
    setStickVisual(next);
    if (event.type === 'pointercancel' || !wasTap) {
      lastTapRef.current = null;
    } else {
      lastTapRef.current = { time: performance.now(), x: event.clientX, y: event.clientY };
    }
  }, []);

  const handleCanvasWheel = useCallback((event: React.WheelEvent<HTMLCanvasElement>) => {
    // Zoom in or out with mouse wheel / trackpad pinch
    const delta = event.deltaY;
    const current = tacticalCameraRef.current.getManualZoom();
    // delta > 0 is scroll down (zoom out), delta < 0 is scroll up (zoom in)
    const step = delta > 0 ? -0.1 : 0.1;
    const next = Math.max(0.45, Math.min(1.35, Number((current + step).toFixed(2))));
    tacticalCameraRef.current.setManualZoom(next);
    setZoomLevel(next);
  }, []);

  /* -------------------------------------------------------------- */
  /* Loop                                                            */
  /* -------------------------------------------------------------- */

  useEffect(() => {
    const canvas = canvasRef.current;
    const world = worldRef.current;
    if (!canvas || !world) return;

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    let raf = 0;
    let last = performance.now();
    let hudAt = 0;
    let countdownLeft = 1500;
    let sizeCheckedAt = 0;
    const clock = new FixedFrameClock(FIXED_STEP, MAX_SUBSTEPS);
    let retryAt = -Infinity;
    let failureReported = false;
    let lastRenderAt = -Infinity;
    let nextRenderAt = 0;
    let scheduledRate: number = frameRateModeRef.current;
    let backingScale = 1;
    let performanceWindowAt = last;
    let renderSamples = 0;
    let missedCadenceSamples = 0;
    let totalRenderCost = 0;

    const resize = () => {
      // Preserve crispness whenever the device has headroom. Under sustained
      // load this backs the canvas down in a few small, reversible steps;
      // that is substantially cheaper than allowing a heavy frame to block
      // input or trigger a long fixed-step catch-up burst.
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, rect.width);
      // Console browsers drive a TV: cap the backing store near 720p wide so fill rate holds up.
      // Saving power (low battery or Data Saver): one canvas pixel per screen point.
      const height = Math.max(1, rect.height);
      const baseRatio = gameplayCanvasDpr(width, height, window.devicePixelRatio || 1, isConsoleBrowser);
      const ratio = isConsoleBrowser ? baseRatio * backingScale : Math.max(0.5, Math.min(baseRatio, isSavingPower() ? 1 : 2) * backingScale);
      // Backing store must be whole pixels, so derive the scale from it --
      // comparing against a fractional product never matches.
      const backingW = Math.max(1, Math.round(width * ratio));
      const backingH = Math.max(1, Math.round(height * ratio));
      if (canvas.width !== backingW || canvas.height !== backingH) {
        canvas.width = backingW;
        canvas.height = backingH;
      }
      return { width, height, dpr: backingW / width };
    };

    // Million Horde keeps its waiting crowd just outside the camera; tell the
    // engine how much of the world this screen shows.
    const reportHordeView = (v: { width: number; height: number }) => {
      if (!world.hordeField) return;
      const target = targetViewForWidth(v.width);
      const zoom = Math.max(0.001, v.width / target);
      setHordeView(world, v.width / 2 / zoom, v.height / 2 / zoom);
    };
    let view = resize();
    reportHordeView(view);

    clipRecorderRef.current.start(world.now);

    const frameBody = (time: number) => {
      const dt = safeFrameDelta(time, last);
      last = time;

      if (time - sizeCheckedAt > 250) {
        sizeCheckedAt = time;
        view = resize();
        reportHordeView(view);
      }

      if (phaseRef.current !== 'playing' || padMenuRef.current) {
        const menuPad = activePad();
        const held = gamepadHeldRef.current;
        held.clear();
        gamepadIdentityRef.current = menuPad ? `${menuPad.index}:${menuPad.id}` : null;
        menuPad?.buttons.forEach((button, index) => { if (button.pressed) held.add(index); });
      }
      if (phaseRef.current !== 'playing') clock.reset();
      if (phaseRef.current === 'countdown') {
        countdownLeft -= dt * 1000;
        if (countdownLeft <= 0) setPhaseBoth('playing');
      } else if (phaseRef.current === 'playing') {
        const keys = keysRef.current;
        let moveX = 0;
        let moveY = 0;
        if (keys.has('a') || keys.has('arrowleft')) moveX -= 1;
        if (keys.has('d') || keys.has('arrowright')) moveX += 1;
        if (keys.has('w') || keys.has('arrowup')) moveY -= 1;
        if (keys.has('s') || keys.has('arrowdown')) moveY += 1;

        // Tilt fills in when the player is not touching the stick, so picking
        // up the joystick always wins without having to disable the setting.
        const gyro = gyroRef.current;
        if (gyro.active && (gyro.x !== 0 || gyro.y !== 0)) {
          moveX = gyro.x;
          moveY = gyro.y;
        }

        const stick = stickRef.current;
        if (stick.active && (stick.dx !== 0 || stick.dy !== 0)) {
          moveX = stick.dx / STICK_RADIUS;
          moveY = stick.dy / STICK_RADIUS;
        }

        // Controller: the first connected pad steers (left stick or d-pad, only when nothing
        // else is steering) and its buttons trigger actions on the press, not while held.
        const controls = getControls();
        const pad = controls.gamepad.enabled && !padMenuRef.current ? activePad() : null;
        if (pad) {
          const isDown = (button: number) => Boolean(pad.buttons[button]?.pressed);
          if (moveX === 0 && moveY === 0) {
            const steer = padMove(pad.axes, isDown, isConsoleBrowser ? Math.max(0.25, controls.gamepad.deadzone) : controls.gamepad.deadzone);
            moveX = steer.x;
            moveY = steer.y;
          }
          const held = gamepadHeldRef.current;
          const identity = `${pad.index}:${pad.id}`;
          if (gamepadIdentityRef.current !== identity) {
            gamepadIdentityRef.current = identity;
            held.clear();
            pad.buttons.forEach((button, index) => { if (button.pressed) held.add(index); });
          }
          for (const [name, button] of Object.entries(controls.gamepad.buttons)) {
            const down = isDown(button);
            if (down && !held.has(button)) {
              if (name === 'interact') interactRequestRef.current = true;
              else if (name === 'ultimate') ultRequestRef.current = true;
              else if (name === 'dash') dashRequestRef.current = true;
              else if (name === 'callin') callInRequestRef.current = true;
              else if (name === 'zoom') setZoomLevel(tacticalCameraRef.current.cycleManualZoom());
              else if (name === 'tactical') { tacticalCameraRef.current.toggleTacticalView(); setTacticalViewActive(tacticalCameraRef.current.isTactical()); }
              else if (name === 'pause' && phaseRef.current === 'playing' && !world.player.falling) {
                if (upgradeChoicesRef.current.length) { setPadLiveChoices(true); setLevelUpMinimized(false); }
                else if (presentationRef.current.liveModeEnabled) setLiveDashboardOpen(true);
                else setPhaseBoth('paused');
              }
            }
            if (down) held.add(button); else held.delete(button);
          }
        } else if (!padMenuRef.current) {
          gamepadIdentityRef.current = null;
          gamepadHeldRef.current.clear();
        }

        if (Math.hypot(moveX, moveY) > 0.15) lastMoveDirRef.current = { x: moveX, y: moveY };
        if (phaseRef.current === 'playing' && dashRequestRef.current) {
          dashRequestRef.current = false;
          const dir = dashDirection({ x: moveX, y: moveY }, lastMoveDirRef.current, world.player.facing);
          dashPlayer(world, dir.x, dir.y);
        }

        if (phaseRef.current === 'playing' && callInRequestRef.current) {
          callInRequestRef.current = false;
          callInCrew(world);
        }


        // Read the beat once per rendered frame and hold it across every
        // catch-up substep -- re-reading inside the loop would let one beat
        // retrigger several times on a slow frame.
        const audio = musicReactiveRef.current ? beatBus.read() : SILENT_FRAME;

        // Fixed-step catch-up: a dropped frame must not slow the run down,
        // but a long stall must not stampede the simulation either.
        if (phaseRef.current === 'playing') clock.add(dt);
        else clock.reset();
        while (clock.takeStep()) {
          const ultimate = consumeStepRequest(ultRequestRef);
          const interact = consumeStepRequest(interactRequestRef);
          stepWorld(world, FIXED_STEP, { moveX, moveY, ultimate, interact, audio });
          if ((world.pendingLevelUps > 0 && levelUpPausesRef.current) || world.outcome !== 'running') {
            clock.reset();
            break;
          }
        }

        // Drain gameplay-SFX cues once per rendered frame, same reasoning as
        // reading `audio` once above: draining inside the substep loop would
        // let a slow frame retrigger the same cue several times.
        const frameSfx = world.sfxEvents.length > 0 ? world.sfxEvents.splice(0) : undefined;
        if (frameSfx) for (const event of frameSfx) sfx.play(event.cue, event.onBeat);

        // World sound: footsteps, enemy voices and the map's ambience bed.
        worldSoundRef.current ??= new WorldSoundDirector(world, () => ensureAudioContextRef.current());
        worldSoundRef.current.update({
          playing: phaseRef.current === 'playing' && world.outcome === 'running',
          musicPlaying: musicPlayingRef.current,
          sfxEnabled: sfxEnabledRef.current,
          events: frameSfx,
        });

        // Detect dungeon room transitions and briefly flash the screen.
        if (world.endless?.pendingTransition) {
          setDungeonTransition(world.endless.pendingTransition);
          world.endless.pendingTransition = null;
        }

        // Pop a queued loot-box prize and open the reel overlay.
        // Use the dedicated 'reel' phase so Escape/P cannot toggle back to 'playing'.
        if (world.pendingReel.length > 0) {
          if (presentationRef.current.liveModeEnabled || presentationRef.current.lootPresentation === 'queue') {
            const prizes = world.pendingReel.splice(0);
            setQueuedPrizes((current) => [...current, ...prizes]);
            setChestFlight((flight) => flight + prizes.length);
          } else {
            const prize = world.pendingReel.shift()!;
            setReel({ prize, phase: 'spinning', faceIndex: prizeToFaceIndex(prize) });
            setPhaseBoth('reel');
          }
        }

        if (world.outcome !== 'running') {
          // The run ended (block cleared or death) -- don't force the
          // player to click through any still-queued level-ups first.
          upgradeChoicesRef.current = [];
          setChoices([]);
          setPhaseBoth('over');
        } else if (world.pendingLevelUps > 0) {
          if (upgradeChoicesRef.current.length === 0) {
            const nextChoices = previewUpgradeChoices(world);
            upgradeChoicesRef.current = nextChoices;
            setChoices(nextChoices);
          }
          if (presentationRef.current.levelUpPresentation === 'random-live' && upgradeChoicesRef.current.length > 0) {
            const candidates = upgradeChoicesRef.current;
            const selected = candidates[Math.floor(world.rng() * candidates.length)] ?? candidates[0];
            applyUpgrade(world, selected);
            upgradeChoicesRef.current = [];
            setChoices([]);
            setRandomUpgradeReveal({ selected, candidates, visibleName: candidates[0]?.name ?? selected.name });
          } else if (levelUpPausesRef.current) {
            setPhaseBoth('levelup');
          }
        }
      } else if (phaseRef.current === 'over' && !finishedRef.current) {
        // Let the death or clear beat land before leaving.
        world.now += dt * 1000;
        if (world.outcome === 'dead') {
          world.player.animStartedAt = Math.min(world.player.animStartedAt, world.now);
        }
      }

      // Update tactical camera position and zoom
      const tacticalCam = tacticalCameraRef.current;
      const baseView = view.width < 620 ? 470 : Math.min(1500, view.width * 0.78);
      const commanderBaseView = view.width < 620 ? 900 : Math.min(1700, view.width * 1.4);

      // Automatic crowd dynamic zoom-out when swarm is heavy on screen
      if (meta.crowdAutoZoomEnabled) {
        const enemyCount = world.enemies.length;
        if (enemyCount > 25) {
          const crowdFactor = Math.max(0.72, 1.0 - (enemyCount - 25) * 0.005);
          tacticalCam.setCrowdScale(crowdFactor);
        } else {
          tacticalCam.setCrowdScale(1.0);
        }
      } else {
        tacticalCam.setCrowdScale(1.0);
      }

      tacticalCam.setTargetView(view.width, commanderViewRef.current ? commanderBaseView : baseView);
      tacticalCam.update(world.player.x, world.player.y, dt);

      // Commander view / Tactical view / Manual zoom: pulls back camera smoothly
      const currentCamZoom = Math.max(0.001, tacticalCam.getZoom());
      const tacticalTargetView = tacticalCam.isTactical() || tacticalCam.getManualZoom() < 0.99
        ? view.width / currentCamZoom
        : commanderViewRef.current
          ? commanderBaseView
          : undefined;
      const commanderTargetView = tacticalTargetView;
      renderTargetViewRef.current = commanderTargetView;

      const requestedRate = frameRateModeRef.current;
      const targetFrameMs = frameIntervalMs(requestedRate);
      const sinceLastRender = time - lastRenderAt;
      if (requestedRate !== scheduledRate) {
        scheduledRate = requestedRate;
        nextRenderAt = time;
      }
      // RAF itself chooses the display cadence. In 60 mode, deliberately
      // skip only redundant high-refresh redraws; simulation is still fixed
      // 60 Hz. A deadline (instead of "every N RAFs") also paces correctly
      // on 90 Hz and 144 Hz panels.
      const shouldRender = time + 0.75 >= nextRenderAt;
      if (shouldRender) {
        const renderStartedAt = performance.now();
        const visualPressure = world.effects.length + world.particles.length + world.popups.length;
        const visualBudget = backingScale <= 0.72 || visualPressure > 430
          ? 'minimal'
          : backingScale < 1 || visualPressure > 230
            ? 'reduced'
            : undefined;
        touchEchoRef.current.prune(time);
        const contact = phaseRef.current === 'playing' ? touchEchoRef.current.items : undefined;
        renderWorld(
          ctx,
          world,
          commanderTargetView
            ? { ...view, targetViewOverride: commanderTargetView, visualBudget, touchEchoes: contact, touchNow: time, roadEffectStrength: roadEffectRef.current, touchEffectStrength: touchEffectRef.current }
            : { ...view, visualBudget, touchEchoes: contact, touchNow: time, roadEffectStrength: roadEffectRef.current, touchEffectStrength: touchEffectRef.current },
        );

        // Environmental Fog & Glowing Eyes Overlay
        const isDarkOrUndergroundMap =
          world.area.sky === 'fog' ||
          world.area.sky === 'roofed' ||
          world.area.id.includes('night') ||
          world.area.id.includes('dark') ||
          world.area.id.includes('abyssal') ||
          world.area.id.includes('obsidian') ||
          world.area.id.includes('blackout') ||
          world.area.id.includes('-4x') ||
          world.area.district.toLowerCase().includes('underground') ||
          world.area.district.toLowerCase().includes('catacombs') ||
          world.area.district.toLowerCase().includes('sub-basement');

        const isFullFogMode = meta.fogAmbianceMode === 'always';
        const isAutoDarkFog = meta.fogAmbianceMode !== 'off' && isDarkOrUndergroundMap;
        const shouldRenderFog = tacticalCam.isTactical() || isFullFogMode || isAutoDarkFog;

        if (shouldRenderFog) {
          const fog = fogRendererRef.current;
          // Build entities list from world enemies
          const entities: Entity[] = world.enemies.map((e) => ({
            id: String(e.uid),
            x: e.x,
            y: e.y,
            type: e.def.family === 'Boss' ? 'boss' : e.def.sizeClass === 'elite' ? 'elite' : 'enemy',
          }));

          const isExtremeDark = Boolean(world.area.extremeDark || world.area.id === 'firefly-hollows-extreme');
          const hasPhosphorCrown = meta.craftedRelicIds.includes('phosphor-crown') || meta.ownedKeyItemIds.includes('phosphor-crown');
          const hasFireflyJar = meta.ownedKeyItemIds.includes('firefly-lantern');
          const hasMiningHelmet = meta.ownedKeyItemIds.includes('mining-helmet');

          let visionBonus = 0;
          if (hasMiningHelmet) visionBonus += 0.3;
          if (hasFireflyJar) visionBonus += 0.6;
          if (hasPhosphorCrown) visionBonus += 1.1;

          let baseVision = tacticalCam.isTactical() ? 320 : 420;
          if (isExtremeDark) {
            // Pitch-black without proper light gear:
            baseVision = hasMiningHelmet || hasFireflyJar || hasPhosphorCrown ? 240 : 110;
          }
          const visionRadius = Math.round(baseVision * (1 + visionBonus));

          // Collect active dynamic light sources (fireflies, glowing enemies, firefly projectiles, fluids)
          const lightSources: import('@/systems/FogRenderer').LightSource[] = [];
          for (const e of world.enemies) {
            if (e.dying) continue;
            if (e.def.glowRadius) {
              lightSources.push({ x: e.x, y: e.y, radius: e.def.glowRadius, intensity: 0.9 });
            } else if (hasPhosphorCrown || (isExtremeDark && (hasMiningHelmet || hasFireflyJar))) {
              // Apex Phosphor Crown illuminates enemy halos in the dark!
              lightSources.push({ x: e.x, y: e.y, radius: hasPhosphorCrown ? 70 : 45, intensity: 0.75 });
            }
          }
          for (const pr of world.projectiles) {
            if (pr.customKind === 'firefly' || pr.customKind === 'firefly-cannon-ball' || pr.color === '#fbbf24' || pr.color === '#f59e0b') {
              lightSources.push({ x: pr.x, y: pr.y, radius: pr.radius * 4.5, intensity: 0.85 });
            }
          }
          for (const fl of world.fluids) {
            if (fl.kind === 'burning-oil') {
              lightSources.push({ x: fl.x, y: fl.y, radius: fl.radius * 1.2, intensity: 0.75 });
            }
          }

          const fogColor = isExtremeDark
            ? 'rgba(2, 4, 10, 0.96)'
            : world.area.id.includes('null')
            ? 'rgba(4, 18, 28, 0.84)'
            : world.area.sky === 'roofed' || world.area.district.toLowerCase().includes('sub-basement')
            ? 'rgba(10, 10, 16, 0.88)'
            : 'rgba(12, 14, 22, 0.82)';

          // Render fog overlay with cutout around player and dynamic light sources
          fog.renderFog(ctx, tacticalCam, view.width, view.height, view.dpr, fogColor, visionRadius, lightSources);

          // Render glowing eyes in the fog for distant enemies
          fog.renderDistantEyes(
            ctx,
            tacticalCam,
            entities,
            view.width,
            view.height,
            dt,
            view.dpr,
            meta.glowingEyesIntensity,
          );

          // Render tactical vignette when in explicit tactical mode
          if (tacticalCam.isTactical()) {
            fog.renderTacticalVignette(ctx, view.width, view.height, view.dpr);
          }
        }
        const renderCost = performance.now() - renderStartedAt;
        totalRenderCost += renderCost;
        renderSamples += 1;
        if (lastRenderAt > 0 && sinceLastRender > targetFrameMs * 1.35) missedCadenceSamples += 1;
        lastRenderAt = time;
        nextRenderAt += targetFrameMs;
        // If a tab resumed after a long pause, restart the pacing clock
        // rather than attempting to pay back a backlog of visual frames.
        if (nextRenderAt < time - targetFrameMs) nextRenderAt = time + targetFrameMs;

        // Do not bounce resolution every frame. A half-second window makes
        // this respond to a true swarm/effects spike while restoring detail
        // gradually once the pressure is gone.
        if (time - performanceWindowAt >= 500) {
          const averageCost = totalRenderCost / Math.max(1, renderSamples);
          const overloaded = missedCadenceSamples >= 3 || averageCost > targetFrameMs * 0.8;
          const comfortablyFast = missedCadenceSamples === 0 && averageCost < targetFrameMs * 0.42;
          const nextScale = overloaded
            ? Math.max(0.6, backingScale - 0.15)
            : comfortablyFast
              ? Math.min(1, backingScale + 0.1)
              : backingScale;
          if (nextScale !== backingScale) {
            backingScale = nextScale;
            view = resize();
          }
          performanceWindowAt = time;
          renderSamples = 0;
          missedCadenceSamples = 0;
          totalRenderCost = 0;
        }
      }

      highlightRecorderRef.current.observe(world);
      clipRecorderRef.current.tick(world.now);
      const highlightsSoFar = highlightRecorderRef.current.getHighlights();
      for (let i = capturedHighlightCountRef.current; i < highlightsSoFar.length; i += 1) {
        const highlight = highlightsSoFar[i]!;
        clipRecorderRef.current.requestClip(highlight.kind, highlight.atMs, highlight.label);
      }
      capturedHighlightCountRef.current = highlightsSoFar.length;

      if (time - hudAt > 60) {
        hudAt = time;
        setHud(hudSnapshot(world));
        if (world.mission) setMissionHud(missionSnapshot(world));
      }
    };

    // The loop runs outside React's error boundaries, so a throw here would otherwise repeat every
    // frame and never reach the player. File it with LokErrorReport and pause the run so it cannot loop.
    const frame = (time: number) => {
      raf = requestAnimationFrame(frame);
      if (time < retryAt) { last = time; return; }
      try {
        frameBody(time);
        failureReported = false;
      } catch (error) {
        clock.reset();
        retryAt = time + 500;
        if (phaseRef.current === 'playing' || phaseRef.current === 'countdown') setPhaseBoth('paused');
        if (!failureReported) {
          failureReported = true;
          reporter.report({ error, kind: 'error', extra: { where: 'run-loop' } });
        }
      }
    };

    // Tell crash reports what this run was doing; read only when something crashes.
    const unregisterCrashContext = registerCrashContext(() => ({
      area: world.area.id,
      character: world.character.id,
      elapsedSec: Math.round(world.time),
      level: world.level,
      enemies: world.enemies.length,
    }));

    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); unregisterCrashContext(); };
  }, [setPhaseBoth]);

  // Dev builds expose the live world so visual checks can stage scenes (stripped from production builds).
  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { __world?: World | null }).__world = worldRef.current;
  }, []);

  // Safety net: if the closing screen is still up long after it should have handed over, offer a way out.
  const tr = useT();
  const [overStuck, setOverStuck] = useState(false);
  useEffect(() => {
    if (phase !== 'over') { setOverStuck(false); return; }
    const timer = window.setTimeout(() => setOverStuck(true), 7000);
    return () => window.clearTimeout(timer);
  }, [phase]);

  // Hand the result back once the closing beat has played.
  // The hand-off timer must survive re-renders: `onFinish` is a fresh closure on every App render, so listing it
  // (or the prize lists) as effect deps cancelled and re-armed the 1.1 s timer each time, and a busy UI kept
  // "Block cleared" on screen forever. Latest values live in a ref and the effect depends on `phase` alone.
  const handoffRef = useRef({ claimReelPrize, finalRewardMultiplier, onFinish, queuedPrizes, reel });
  handoffRef.current = { claimReelPrize, finalRewardMultiplier, onFinish, queuedPrizes, reel };
  useEffect(() => {
    if (phase !== 'over' || finishedRef.current) return;
    const world = worldRef.current;
    if (!world) return;
    const timer = window.setTimeout(async () => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      const { claimReelPrize, finalRewardMultiplier, onFinish, queuedPrizes, reel } = handoffRef.current;
      // Nothing below may keep the run from handing over its result: a throw here used to leave the
      // "Block cleared" screen frozen with no way out.
      try {
        for (const prize of [...world.pendingReel, ...queuedPrizes, ...(reel ? [reel.prize] : [])]) claimReelPrize(prize);
      } catch (error) {
        console.error('claiming reel prizes failed', error);
      }
      const result = buildResult(world, finalRewardMultiplier);
      result.seed = world.rngSeed;
      try {
        const highlights = highlightRecorderRef.current.getHighlights();
        // Clip saving is a nicety: a stalled IndexedDB write (Safari) or a throw must never strand the
        // "Block cleared" screen, so give it a short deadline and carry on without clips.
        const clips = await Promise.race([
          clipRecorderRef.current.finalize(world.now).catch(() => []),
          new Promise<Awaited<ReturnType<typeof clipRecorderRef.current.finalize>>>((resolve) => window.setTimeout(() => resolve([]), 2500)),
        ]);
        const clipAssetIdByKey = new Map(clips.map((clip) => [`${clip.kind}:${clip.atMs}`, clip.assetId]));
        result.highlights = highlights.map((highlight) => {
          const clipAssetId = clipAssetIdByKey.get(`${highlight.kind}:${highlight.atMs}`);
          return clipAssetId ? { ...highlight, clipAssetId } : highlight;
        });
      } catch (error) {
        console.error('saving run highlights failed', error);
      }
      onFinish(result);
    }, 1100);
    return () => window.clearTimeout(timer);
  }, [phase]);

  /** After a level-up step resolves (picked or skipped): roll the next choices if another is owed, else close out. */
  const advancePastLevelUpStep = useCallback(
    (world: World) => {
      if (world.pendingLevelUps > 0) {
        const nextChoices = previewUpgradeChoices(world);
        upgradeChoicesRef.current = nextChoices;
        setChoices(nextChoices);
      } else {
        upgradeChoicesRef.current = [];
        setChoices([]);
        setPhaseBoth(world.outcome === 'running' ? 'playing' : 'over');
      }
    },
    [setPhaseBoth],
  );

  const pickUpgrade = useCallback(
    (upgrade: UpgradeDef) => {
      const world = worldRef.current;
      if (!world) return;
      applyUpgrade(world, upgrade);
      const tier: LootPickup['tier'] =
        upgrade.cardKind === 'evolution' || upgrade.cardKind === 'relic-evolution'
          ? 'evolved'
          : upgrade.cardKind === 'weapon' || upgrade.cardKind === 'passive'
            ? 'rare'
            : 'common';
      setLootPickups((prev) => [...prev, { id: crypto.randomUUID(), label: upgrade.name, tier }]);
      advancePastLevelUpStep(world);
    },
    [advancePastLevelUpStep],
  );

  const skipUpgrade = useCallback(() => {
    const world = worldRef.current;
    if (!world) return;
    skipLevelUp(world);
    advancePastLevelUpStep(world);
  }, [advancePastLevelUpStep]);

  const rerollChoices = useCallback(() => {
    const world = worldRef.current;
    if (!world) return;
    if (!consumeReroll(world)) return;
    const nextChoices = rollUpgradeChoices(world, upgradeChoicesRef.current.length || 3);
    upgradeChoicesRef.current = nextChoices;
    setChoices(nextChoices);
    setHud(hudSnapshot(world));
  }, []);

  const claimRumorHeal = useCallback(() => {
    const world = worldRef.current;
    if (!world || !claimRumorEmergencyHeal(world)) return;
    setHud(hudSnapshot(world));
  }, []);

  const triggerUltimate = useCallback(() => {
    ultRequestRef.current = true;
  }, []);

  const openQueuedPrize = useCallback(() => {
    setQueuedPrizes((current) => {
      const [prize, ...rest] = current;
      if (prize) {
        setReel({ prize, phase: 'spinning', faceIndex: prizeToFaceIndex(prize) });
        setRevealedPrizes((history) => [prize.label, ...history].slice(0, 8));
        if (!meta.liveModeEnabled) setPhaseBoth('reel');
      }
      return rest;
    });
  }, [meta.liveModeEnabled, setPhaseBoth]);

  const openAllQueuedPrizes = useCallback(() => {
    if (reel || queuedPrizes.length === 0) return;
    setLootTrayOpen(false);
    setOpeningAllLoot(true);
    openQueuedPrize();
  }, [openQueuedPrize, queuedPrizes.length, reel]);

  /** A real ticking reel, rather than a timestamp sampled only during unrelated renders. */
  useEffect(() => {
    if (reel?.phase !== 'spinning') return;
    const interval = window.setInterval(() => setReelTick((tick) => tick + 1), prefersReducedMotion ? 260 : 85);
    return () => window.clearInterval(interval);
  }, [reel?.phase, prefersReducedMotion]);

  /** Chain short reveals for the player's explicit Open all action. */
  useEffect(() => {
    if (!openingAllLoot || reel) return;
    if (queuedPrizes.length === 0) {
      setOpeningAllLoot(false);
      return;
    }
    const timer = window.setTimeout(openQueuedPrize, prefersReducedMotion ? 0 : 180);
    return () => window.clearTimeout(timer);
  }, [openingAllLoot, openQueuedPrize, prefersReducedMotion, queuedPrizes.length, reel]);

  useEffect(() => {
    if (!randomUpgradeReveal) return;
    let frame = 0;
    const interval = window.setInterval(() => {
      frame += 1;
      setRandomUpgradeReveal((current) => current ? { ...current, visibleName: current.candidates[frame % current.candidates.length]?.name ?? current.selected.name } : null);
    }, prefersReducedMotion ? 300 : 90);
    const finish = window.setTimeout(() => {
      window.clearInterval(interval);
      setRandomUpgradeReveal((current) => current ? { ...current, visibleName: current.selected.name } : null);
    }, prefersReducedMotion ? 300 : 720);
    const dismiss = window.setTimeout(() => setRandomUpgradeReveal(null), prefersReducedMotion ? 1100 : 1900);
    return () => { window.clearInterval(interval); window.clearTimeout(finish); window.clearTimeout(dismiss); };
  }, [randomUpgradeReveal?.selected.id, prefersReducedMotion]);

  /** Dismiss the reel overlay and resume the run. */
  const dismissReel = useCallback(() => {
    if (reelTimerRef.current !== null) {
      window.clearTimeout(reelTimerRef.current);
      reelTimerRef.current = null;
    }
    if (reel) claimReelPrize(reel.prize);
    setReel(null);
    setCelebration(false);
    if (phaseRef.current === 'reel') setPhaseBoth('playing');
  }, [claimReelPrize, reel, setPhaseBoth]);

  // Auto-land the reel after a short spin, then auto-dismiss.
  useEffect(() => {
    if (!reel) return;
    if (reel.phase === 'spinning') {
      const t = window.setTimeout(() => {
        setReel((prev) => {
          if (!prev) return null;
          claimReelPrize(prev.prize);
          return { ...prev, phase: 'landed' };
        });
        setCelebration(true);
        // Open-all stays brisk; a manually opened reward gets room to read.
        reelTimerRef.current = window.setTimeout(() => {
          setReel(null);
          if (phaseRef.current === 'reel') setPhaseBoth('playing');
        }, openingAllLoot ? 650 : 2200);
      }, openingAllLoot ? 450 : 1400);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [claimReelPrize, openingAllLoot, reel?.phase, setPhaseBoth]);

  useEffect(() => {
    if (!celebration) return;
    const timer = window.setTimeout(() => setCelebration(false), prefersReducedMotion ? 500 : 1250);
    return () => window.clearTimeout(timer);
  }, [celebration, prefersReducedMotion]);

  /** End the run successfully ("head home"). Only available in endless mode. */
  const headHome = useCallback(() => {
    const world = worldRef.current;
    if (!world || world.outcome !== 'running' || world.player.falling) return;
    world.outcome = 'cleared';
    setPhaseBoth('over');
  }, [setPhaseBoth]);

  // Auto-clear the dungeon transition flash after a short beat.
  useEffect(() => {
    if (!dungeonTransition) return;
    const t = window.setTimeout(() => setDungeonTransition(null), 700);
    return () => window.clearTimeout(t);
  }, [dungeonTransition]);

  // Keep the bar's "next level-up" options current: they only change when the build does, so a slow tick is plenty.
  useEffect(() => {
    if (!barUi) return;
    const refresh = () => {
      const world = worldRef.current;
      if (!world) return;
      const next = previewUpgradeChoices(world);
      setPreviewChoices((current) => (current.length === next.length && current.every((upgrade, index) => upgrade.id === next[index]!.id) ? current : next));
    };
    refresh();
    const id = window.setInterval(refresh, 1000);
    return () => window.clearInterval(id);
  }, [barUi, phase, hud?.level, choices.length]);

  const hpPct = hud ? (hud.hp / Math.max(1, hud.maxHp)) * 100 : 100;
  const xpPct = hud ? (hud.xp / Math.max(1, hud.xpToNext)) * 100 : 0;
  const timeLeft = hud && !area.endless ? Math.max(0, hud.durationSec - hud.elapsedSec) : 0;
  const blocksWalked = hud?.endless?.blocksWalked ?? 0;
  const primaryHudSignal = selectPrimaryRunHudSignal(hud, challenges.map((challenge) => challenge.name));
  const hudIntelItems = runHudIntelCount(hud, challenges.length);
  const celebrationMarks = (() => {
    switch (getCelebrationStyle(meta.activeCelebrationId)) {
      case 'coin-burst': return ['dot', 'dotCore', 'dot', 'spark', 'dotCore', 'dot', 'spark'];
      case 'signal-hearts': return ['heart', 'heartHollow', 'heart', 'sparkHollow', 'heartHollow', 'heart', 'sparkHollow'];
      case 'confetti-rain': return ['bar', 'diamond', 'rankUpSmall', 'dot', 'spark', 'diamond', 'bar'];
      case 'moth-swarm': return ['diamondHollow', 'diamondCore', 'sparkHollow', 'diamondHollow', 'diamondCore', 'sparkHollow', 'diamondHollow'];
      case 'spark-shower': return ['slashA', 'slashB', 'spark', 'slashA', 'slashB', 'spark', 'slashA'];
      case 'firefly-drift': return ['dotCore', 'dot', 'sparkHollow', 'dotCore', 'dot', 'sparkHollow', 'dotCore'];
      default: return ['spark', 'sparkHollow', 'star', 'spark', 'sparkHollow', 'star', 'spark'];
    }
  })();

  const chaosTransform = [
    meta.worldInvertEnabled ? 'rotate(180deg)' : '',
    meta.mirrorModeEnabled ? 'scaleX(-1)' : '',
  ].filter(Boolean).join(' ');

  return (
    <div
      className="relative h-dvh w-full overflow-hidden bg-black select-none"
      style={{
        WebkitTouchCallout: 'none',
        WebkitUserSelect: 'none',
      }}
      data-testid="screen-run"
    >
      {/* 666 HordeSpin tier only -- pure screen-space decoration, never touches the simulation. */}
      <style>{`@keyframes hordespin-hue { from { filter: hue-rotate(0deg) saturate(1.4); } to { filter: hue-rotate(360deg) saturate(1.4); } }`}</style>
      <canvas style={{ transform: chaosTransform || undefined, filter: meta.paletteInvertEnabled ? 'invert(1)' : undefined, animation: hud?.wheelSpin?.colorFluctuation ? 'hordespin-hue 2.2s linear infinite' : undefined }} ref={canvasRef} onWheel={handleCanvasWheel} className="absolute inset-0 h-full w-full" />

      {/* Fires on level change only, never on mount -- loading a run mid-level stays quiet. The one full-screen effect in the game. */}
      <LokLightHint worldRef={worldRef} />
      {tutorial && !tutorialOver ? <RunTutorial worldRef={worldRef} onDone={endTutorial} /> : null}
      <LevelUpFlash level={hud?.level ?? 1} />
      <LevelUpAnnouncement level={hud?.level ?? 1} />

      {/* A level-up card taken is this game's "drop" -- new weapon/passive or an evolution reads as rarer than a plain stack. */}
      <LootFeed pickups={lootPickups} onExpire={expireLootPickup} />

      {/* Touch surface: dragging anywhere steers. */}
      <div
        className="absolute inset-0 touch-none"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endPointer}
        onPointerCancel={endPointer}
        data-testid="surface-controls"
      />
      {phase === 'playing' && worldRef.current && nearbyMapInteractable(worldRef.current) ? (
        <button
          type="button"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => { interactRequestRef.current = true; }}
          className="absolute bottom-28 right-5 z-40 rounded-full border border-cyan-200/70 bg-slate-950/85 px-5 py-4 text-xs font-black uppercase tracking-wider text-cyan-100 shadow-lg"
          data-testid="button-map-interact"
          aria-label={`Interact with ${nearbyMapInteractable(worldRef.current)?.kind}`}
        >
          Use · {nearbyMapInteractable(worldRef.current)?.kind}
        </button>
      ) : null}

      {/* Artiste: a cheap screen-space live stroke while the pointer is down. */}
      {artisteStroke && artisteStroke.length > 1 ? (
        <svg className="pointer-events-none absolute inset-0 z-30 h-full w-full" aria-hidden="true" data-testid="artiste-live-stroke">
          <polyline
            points={artisteStroke.map((point) => `${point.x},${point.y}`).join(' ')}
            fill="none"
            stroke={character.palette.accent}
            strokeWidth="12"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.5"
          />
          <polyline
            points={artisteStroke.map((point) => `${point.x},${point.y}`).join(' ')}
            fill="none"
            stroke={character.palette.accentBright}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ) : null}

      {/* Zero Day: RTS-style drag-select box over frozen enemies. Screen-space DOM overlay, not a canvas draw call. */}
      {freezeSelectBox ? (
        <div
          className="pointer-events-none absolute z-30 border-2 border-emerald-300/80 bg-emerald-300/10"
          style={{ left: freezeSelectBox.x, top: freezeSelectBox.y, width: freezeSelectBox.w, height: freezeSelectBox.h }}
          data-testid="freeze-select-box"
        />
      ) : null}

      {/* Top HUD */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-40 p-1"
        style={{ paddingTop: 'max(0.25rem, var(--lok-top,env(safe-area-inset-top,0px)))', paddingLeft: 'max(0.25rem, var(--lok-left,env(safe-area-inset-left,0px)))', paddingRight: 'max(0.25rem, var(--lok-right,env(safe-area-inset-right,0px)))' }}
        data-testid="run-hud-safe-zone"
      >
        <div className="flex h-8 items-start gap-1.5">
          <button
            type="button"
            onClick={() => setHudMinimized((v) => !v)}
            className="pointer-events-auto flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border border-white/20 bg-black/75 text-white/70"
            data-testid="button-hud-minimize"
            aria-label={hudMinimized ? 'Expand HUD' : 'Minimize HUD'}
          >
            {hudMinimized ? <Maximize2 size={11} /> : <Minimize2 size={11} />}
          </button>

          {hudMinimized ? (
            <div className="flex items-center gap-1 font-mono text-[9px] uppercase tracking-wider text-white/80" data-testid="hud-minimized">
              <span className="rounded-sm border border-white/20 bg-black/75 px-1 py-px" data-testid="text-level">L{hud?.level ?? 1}</span>
              <span className="h-1 w-12 overflow-hidden bg-black/70">
                <span className="block h-full bg-[#ff4d5e]" style={{ width: `${hpPct}%` }} />
              </span>
            </div>
          ) : (
            <div className="min-w-0 flex-1 max-w-[min(42vw,170px)] space-y-0.5">
              <div className="h-1 w-full overflow-hidden bg-black/70">
                <div
                  className="h-full bg-[#ff4d5e] transition-[width] duration-150"
                  style={{ width: `${hpPct}%` }}
                  data-testid="bar-health"
                />
              </div>
              <div className="h-0.5 w-full overflow-hidden bg-black/70">
                <div
                  className="h-full bg-gradient-to-r from-[#22b8d6] to-[#6ee7ff] shadow-[0_0_4px_rgba(110,231,255,0.7)] transition-[width] duration-150"
                  style={{ width: `${xpPct}%` }}
                  data-testid="bar-xp"
                />
              </div>
              <div className="flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-wider text-white/80">
                <span data-testid="text-level">Lv {hud?.level ?? 1}</span>
                <span data-testid="text-kills">{hud?.kills ?? 0} K</span>
                <span className="truncate">
                  {area.endless && hud?.endless
                    ? hud.endless.inBuilding
                      ? `Inside · ${hud.endless.buildingLabel}`
                      : `${hud.endless.currentBandLabel} · ${hud.endless.currentDistrict}`
                    : area.name}
                </span>
              </div>
            </div>
          )}

          <div className="ml-auto flex h-7 items-start gap-1">
            <div className="rounded-sm border border-white/20 bg-black/75 px-1.5 py-0.5 font-mono text-[11px] font-bold text-white tabular-nums" data-testid="text-timer">
              {area.endless ? `${blocksWalked} blk` : formatClock(timeLeft)}
            </div>
            <button type="button" onClick={() => setHudIntelOpen((open) => !open)} className="pointer-events-auto flex h-6 items-center gap-1 border border-cyan-200/25 bg-black/75 px-1.5 font-mono text-[8px] uppercase tracking-wider text-cyan-100" aria-expanded={hudIntelOpen} data-testid="button-run-intel">
              Intel {hudIntelItems}{hudIntelOpen ? <ChevronUp size={10} /> : <ChevronDown size={10} />}
            </button>
            {phase === 'playing' ? (
              <button
                type="button"
                onClick={() => {
                  tacticalCameraRef.current.toggleTacticalView();
                  setTacticalViewActive(tacticalCameraRef.current.isTactical());
                }}
                className={`pointer-events-auto flex h-6 items-center gap-1 border px-1.5 font-mono text-[8px] uppercase tracking-wider transition-colors ${
                  tacticalViewActive
                    ? 'border-cyan-300 bg-cyan-400/25 text-cyan-100 shadow-[0_0_8px_rgba(6,182,212,0.4)]'
                    : 'border-white/20 bg-black/75 text-white/80 hover:border-cyan-300/60'
                }`}
                data-testid="button-tactical-view"
                title="Toggle Tactical Fog & Vision View (Tab)"
              >
                <Eye size={10} className={tacticalViewActive ? 'text-cyan-300' : 'text-white/60'} />
                {tacticalViewActive ? 'Tac View' : 'Tac'}
              </button>
            ) : null}
            {phase === 'playing' ? (
              <button
                type="button"
                onClick={() => {
                  const nextZoom = tacticalCameraRef.current.cycleManualZoom();
                  setZoomLevel(nextZoom);
                }}
                className={`pointer-events-auto flex h-6 items-center gap-1 border px-1.5 font-mono text-[8px] uppercase tracking-wider transition-colors ${
                  zoomLevel < 0.95
                    ? 'border-amber-400 bg-amber-400/25 text-amber-200 shadow-[0_0_8px_rgba(251,191,36,0.4)]'
                    : 'border-white/20 bg-black/75 text-white/80 hover:border-amber-300/60'
                }`}
                data-testid="button-hud-zoom"
                title="Cycle Camera Zoom (Z / Mouse Wheel / Pinch): 1.0× Normal -> 0.75× Wide -> 0.58× Panoramic"
              >
                <ZoomOut size={10} className={zoomLevel < 0.95 ? 'text-amber-300' : 'text-white/60'} />
                {zoomLevel > 0.85 ? '1.0×' : zoomLevel > 0.65 ? '0.75×' : '0.58×'}
              </button>
            ) : null}
            {phase === 'playing' || phase === 'paused' ? (
              <button
                type="button"
                onClick={() => meta.liveModeEnabled && phase === 'playing' ? setLiveDashboardOpen((open) => !open) : setPhaseBoth(phase === 'playing' ? 'paused' : 'playing')}
                className="pointer-events-auto h-6 rounded-sm border border-white/20 bg-black/75 px-1.5 font-mono text-[8px] uppercase tracking-wider text-white/80"
                data-testid="button-pause"
              >
                {meta.liveModeEnabled && phase === 'playing' ? (liveDashboardOpen ? 'Close' : 'Tactics') : phase === 'paused' ? 'Resume' : 'Pause'}
              </button>
            ) : null}
          </div>
        </div>

        {primaryHudSignal ? (
          <div
            className="absolute left-1/2 top-[max(2.15rem,calc(var(--lok-top,env(safe-area-inset-top,0px))+2rem))] flex h-6 w-[min(62vw,310px)] -translate-x-1/2 items-center justify-center gap-1.5 overflow-hidden border bg-black/78 px-2 font-mono text-[8px] font-bold uppercase tracking-wider shadow-sm"
            style={{ borderColor: `${primaryHudSignal.accent}66`, color: primaryHudSignal.accent }}
            data-testid="run-hud-primary-signal"
            aria-live={primaryHudSignal.urgent ? 'assertive' : 'polite'}
          >
            <span className="truncate">{primaryHudSignal.label}</span>
            {primaryHudSignal.detail ? <span className="max-w-[42%] shrink-0 truncate text-white/55">{primaryHudSignal.detail}</span> : null}
          </div>
        ) : null}

        {hudIntelOpen ? (
          <aside
            className="pointer-events-auto absolute right-1 top-[max(2.15rem,calc(var(--lok-top,env(safe-area-inset-top,0px))+2rem))] max-h-[min(56dvh,430px)] w-[min(78vw,300px)] space-y-1 overflow-y-auto overscroll-contain border border-cyan-200/25 bg-[#050911]/94 p-1.5 shadow-[0_0_24px_rgba(0,0,0,.45)]"
            data-testid="run-intel-drawer"
            aria-label="Run details"
          >

        {hud?.rescueAvailable ? (
          <div className="mx-auto w-fit rounded-sm border border-[#ffe08a]/40 bg-black/70 px-3 py-1 font-mono text-[11px] uppercase tracking-widest text-[#ffe08a]" data-testid="text-rescue">
            {hud.rescueAllyName ? `${hud.rescueAllyName} is caged` : 'Someone is caged'} — stand with them {hud.rescueProgressPct > 0 ? `(${hud.rescueProgressPct}%)` : ''}
          </div>
        ) : null}

        {hud?.pressureRescue ? (
          <div
            className={`mx-auto flex w-fit max-w-[92vw] items-center gap-2 border bg-black/75 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest ${
              hud.pressureRescue.criticalSystems > 0
                ? 'border-red-300/70 text-red-200'
                : 'border-emerald-300/45 text-emerald-200'
            }`}
            data-testid="indicator-pressure-rescue"
          >
            <span>Rapid line {hud.pressureRescue.integrityPct}%</span>
            <span className="text-white/50">·</span>
            <span>{hud.pressureRescue.exposedSystems} systems holding</span>
            {hud.pressureRescue.criticalSystems > 0 ? <span>· {hud.pressureRescue.criticalSystems} chewed</span> : null}
          </div>
        ) : null}

        {challenges.length > 0 ? (
          <div className="mx-auto flex w-fit flex-wrap justify-center gap-1.5" data-testid="row-active-contracts">
            {challenges.map((challenge) => (
              <span key={challenge.id} className="border border-red-400/45 bg-black/75 px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-red-200">
                Contract: {challenge.name}
              </span>
            ))}
          </div>
        ) : null}

        {hud?.crewRumor ? (
          <div className="mx-auto flex w-fit max-w-full items-center gap-2 border border-[#fbbf24]/45 bg-black/75 px-3 py-1.5 font-mono text-[10px] uppercase tracking-widest text-[#fbbf24]" data-testid="indicator-crew-rumor">
            <span className="text-sm" aria-hidden="true"><GameIcon name="diamond" /></span>
            <span className="truncate">
              Rumor · {hud.crewRumor.name} · {hud.crewRumor.triggered ? 'fired' : hud.crewRumor.effectLabel}
            </span>
          </div>
        ) : null}

        {hud?.loadout ? (
          <div className="flex gap-1.5 overflow-x-auto" data-testid="row-loadout">
            {hud.loadout.weapons.map((weapon) => {
              const kind = weapon.kind;
              return (
                <div key={weapon.id} title={weapon.name} className="flex h-8 min-w-8 items-center gap-1 justify-center border border-white/25 bg-black/75 px-1.5 font-mono text-[10px] font-bold text-white" style={{ borderColor: weapon.color ?? 'rgba(255,255,255,.25)' }}>
                  <WeaponIcon weaponId={weapon.id} kind={kind} color={weapon.color} size={20} className="shrink-0" />
                  {weapon.name.split(' ').map((part) => part[0]).join('').slice(0, 3)}<sup className="ml-0.5 text-primary">{weapon.level}</sup>
                </div>
              );
            })}
            {hud.loadout.passives.map((passive) => (
              <div key={passive.id} title={passive.name} className="flex h-8 min-w-8 items-center justify-center border border-primary/35 bg-primary/10 px-1.5 font-mono text-[10px] font-bold text-primary">
                {passive.name.split(' ').map((part) => part[0]).join('').slice(0, 3)}<sup className="ml-0.5">{passive.stacks}</sup>
              </div>
            ))}
          </div>
        ) : null}

        {hud?.lokPets && hud.lokPets.length > 0 ? (
          <div className="flex gap-1.5 overflow-x-auto pb-0.5" data-testid="row-lokpets">
            {hud.lokPets.map((pet) => {
              const lifetime = pet.expiresInSec === null ? tr('run.petPartner') : `${pet.expiresInSec}s`;
              const phaseLabel = pet.ghost ? tr('run.petGhost') : tr('run.petActive');
              const ready = pet.attackReadyInMs <= 0;
              const cooldownLabel = ready ? tr('run.petReady') : `${(pet.attackReadyInMs / 1000).toFixed(1)}s`;
              return (
                <div
                  key={pet.uid}
                  title={`${pet.name} · ${pet.traitLabel} · ${phaseLabel} · ${lifetime}`}
                  className={`flex min-h-10 min-w-[148px] items-center gap-2 border bg-black/85 px-2 py-1 font-mono text-[9px] uppercase tracking-wide ${pet.ghost ? 'border-white/30' : 'border-pink-400/50'}`}
                  data-testid={`hud-pet-${pet.uid}`}
                >
                  <GameIcon name="diamond" size={14} className="shrink-0" style={{ color: pet.color }} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold text-white">{pet.name}</span>
                    <span className="block truncate text-white/65">{pet.traitLabel}</span>
                    <span className="block text-[8px] font-bold" style={{ color: ready ? '#86efac' : '#bae6fd' }}>
                      {tr('run.petAttack')}: {cooldownLabel}
                    </span>
                  </span>
                  <span className="shrink-0 text-right text-white/90">
                    <span className="block">{lifetime}</span>
                    <span className="block text-[8px] text-white/65">{phaseLabel}</span>
                  </span>
                </div>
              );
            })}
          </div>
        ) : null}

        {hud?.activeEffects && hud.activeEffects.length > 0 ? (
          <div className="flex flex-wrap gap-1.5" data-testid="row-status-effects">
            {hud.activeEffects.map((effect) => (
              <div
                key={effect.id}
                title={`${effect.name}: affecting ${effect.count} enemies`}
                className="flex items-center gap-1 border bg-black/75 px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-wide"
                style={{ borderColor: `${effect.color}99`, color: effect.color }}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: effect.color, boxShadow: `0 0 7px ${effect.color}` }} />
                {effect.name} <span className="opacity-70">×{effect.count}</span>
              </div>
            ))}
          </div>
        ) : null}

        {hud?.alerts.slice(-1).map((alert) => (
          <div key={alert} className="mx-auto w-fit font-mono text-sm uppercase tracking-[0.25em] text-white/90 drop-shadow">
            {alert}
          </div>
        ))}

        {hud?.firstNightBeat ? (
          <div className="mx-auto max-w-xl border border-cyan-200/40 bg-black/80 px-3 py-2 text-center" data-testid="story-beat">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-cyan-200">
              First Night · {hud.firstNightBeat.title}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-white/80">{hud.firstNightBeat.text}</p>
          </div>
        ) : null}

        {hud?.districtIncursion && hud.districtIncursion.phase !== 'pending' ? (
          <div
            className="mx-auto w-full max-w-xl border bg-black/80 px-3 py-2"
            style={{ borderColor: `${hud.districtIncursion.accent}88` }}
            data-testid="row-district-incursion"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em]" style={{ color: hud.districtIncursion.accent }}>
                {hud.districtIncursion.title} · {hud.districtIncursion.landmark}
              </span>
              <span className="font-mono text-[10px] uppercase text-white/70">
                {hud.districtIncursion.phase === 'active'
                  ? `${hud.districtIncursion.progress}/${hud.districtIncursion.target} · ${hud.districtIncursion.remainingSec}s`
                  : hud.districtIncursion.phase}
              </span>
            </div>
            <p className="mt-1 text-xs text-white/80">{hud.districtIncursion.objectiveLabel}</p>
            {hud.districtIncursion.phase === 'active' ? (
              <div className="mt-2 h-1 overflow-hidden bg-white/10">
                <div
                  className="h-full transition-[width]"
                  style={{
                    width: `${Math.min(100, (hud.districtIncursion.progress / Math.max(1, hud.districtIncursion.target)) * 100)}%`,
                    backgroundColor: hud.districtIncursion.accent,
                  }}
                />
              </div>
            ) : null}
          </div>
        ) : null}

        {hud?.wheelSpin ? <HordeSpinWheel wheelSpin={hud.wheelSpin} /> : null}

        {hud?.evolution ? (
          <div
            className="mx-auto flex w-fit max-w-full items-center gap-2 border px-3 py-1.5 text-center"
            style={{ borderColor: `${hud.evolution.color}88`, backgroundColor: `${hud.evolution.color}18`, color: hud.evolution.color }}
            data-testid="text-signature-evolution"
          >
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em]">Signature · {hud.evolution.name}</span>
            <span className="hidden text-[10px] uppercase tracking-wider text-white/70 sm:inline">{hud.evolution.identity}</span>
          </div>
        ) : null}

        {hud?.relicWorkshop.activeRecipe ? (
          <div
            className="mx-auto flex w-fit max-w-full items-center gap-2 border px-3 py-1.5 text-center"
            style={{ borderColor: `${hud.relicWorkshop.activeRecipe.color}88`, backgroundColor: `${hud.relicWorkshop.activeRecipe.color}18`, color: hud.relicWorkshop.activeRecipe.color }}
            data-testid="text-relic-recipe"
          >
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em]">Relic · {hud.relicWorkshop.activeRecipe.name}</span>
            <span className="hidden text-[10px] uppercase tracking-wider text-white/70 sm:inline">{hud.relicWorkshop.activeRecipe.identity}</span>
          </div>
        ) : hud?.relicWorkshop.readyRecipeIds.length ? (
          <div className="mx-auto w-fit max-w-full border border-orange-300/35 bg-orange-300/10 px-3 py-1.5 text-center text-orange-100" data-testid="text-relic-ready">
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em]">Relic recipe ready · level the base weapon</span>
          </div>
        ) : null}

        {hud?.episode ? (
          <div className="mx-auto w-full max-w-xl border border-primary/35 bg-black/75 px-3 py-2" data-testid="row-character-episode">
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-primary">Episode · {hud.episode.title}</span>
              <span className="font-mono text-[10px] uppercase text-white/70">{hud.episode.progress}/{hud.episode.target}</span>
            </div>
            <p className="mt-1 text-xs text-white/80">{hud.episode.label}</p>
            <div className="mt-2 h-1 overflow-hidden bg-white/10">
              <div className="h-full bg-primary transition-[width]" style={{ width: `${(hud.episode.progress / Math.max(1, hud.episode.target)) * 100}%` }} />
            </div>
          </div>
        ) : null}

        {/* Objective strip */}
        {hud && hud.objectives.length > 0 ? (
          <div className="flex flex-wrap gap-1.5" data-testid="row-objectives">
            {hud.objectives.filter((o) => !o.completed).map((obj) => {
              const pct = Math.min(100, Math.round((obj.progress / Math.max(1, obj.target)) * 100));
              return (
                <div key={obj.label} className="flex items-center gap-1.5 rounded-sm border border-amber-800/40 bg-black/70 px-2 py-0.5">
                  <div className="w-16 h-1 bg-white/10 rounded-full overflow-hidden">
                    <div className="h-full bg-amber-500 transition-[width]" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="font-mono text-[9px] uppercase tracking-wide text-amber-300/80 truncate max-w-[110px]">{obj.label}</span>
                </div>
              );
            })}
          </div>
        ) : null}
          </aside>
        ) : null}
      </div>

      {hud?.millionHorde ? (
        <div
          className="pointer-events-none absolute left-1/2 top-[max(4rem,calc(var(--lok-top,env(safe-area-inset-top,0px))+3.85rem))] z-40 -translate-x-1/2 border border-red-300/35 bg-black/80 px-2.5 py-1 text-center font-mono uppercase shadow-[0_0_18px_rgba(248,113,113,.18)]"
          data-testid="hud-million-horde"
        >
          <span className="block text-[10px] font-black tracking-[.18em] text-red-200">{formatPopulation(hud.millionHorde.population)} horde</span>
          <span className="block text-[7px] tracking-wider text-white/55">{hud.millionHorde.liveActors} live · {formatPopulation(hud.millionHorde.defeatedPopulation)} broken</span>
        </div>
      ) : null}

      {area.endless && hud?.endless && meta.minimapVisible ? (
        <Minimap
          map={hud.endless}
          expanded={meta.minimapExpanded}
          position={meta.minimapPosition}
          onPositionChange={setMinimapPosition}
          onToggleExpanded={() => setMinimapExpanded(!meta.minimapExpanded)}
        />
      ) : null}

      {/* Storm Chaser: pick the cloud's weather directly instead of waiting on the auto-cycle.
          Absent for every other character, since hud.stormCloud is only ever set when
          world.stormCloud is (see hudSnapshot). */}
      {hud?.stormCloud ? (
        <div className="absolute bottom-5 left-3 z-40 flex flex-col gap-1 sm:bottom-8 sm:left-6" data-testid="storm-cloud-picker">
          {STORM_CLOUD_OPTIONS.map(({ mode, label, color }) => {
            const active = hud.stormCloud!.mode === mode && !hud.stormCloud!.autoCycle;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => { if (worldRef.current) setStormCloudMode(worldRef.current, mode); }}
                className="h-9 w-9 rounded-full border-2 bg-black/75 font-mono text-[7px] uppercase leading-none tracking-wider text-white sm:h-11 sm:w-11 sm:text-[8px]"
                style={{
                  borderColor: active ? color : 'rgba(255,255,255,0.25)',
                  boxShadow: active ? `0 0 10px ${color}` : 'none',
                }}
                data-testid={`button-storm-${mode}`}
              >
                {label}
              </button>
            );
          })}
        </div>
      ) : null}

      {/* Sector Command: the marquee. Same DOM overlay pattern as Zero Day's. */}
      {commandBox ? (
        <div
          className="pointer-events-none absolute z-30 border-2 border-amber-300/80 bg-amber-300/10"
          style={{ left: commandBox.x, top: commandBox.y, width: commandBox.w, height: commandBox.h }}
          data-testid="command-select-box"
        />
      ) : null}

      {/* Sector Command: objective checklist + squad readout. Mission runs only. */}
      {missionHud ? (
        <div
          className="pointer-events-none absolute left-2 top-[4.75rem] z-40 w-[min(52vw,190px)] border border-amber-300/40 bg-black/80 p-1.5 font-mono text-[9px] uppercase tracking-wider text-amber-100"
          data-testid="mission-hud"
        >
          <div className="truncate text-amber-300">{missionHud.name}</div>
          <div className="text-white/60">
            Squad {missionHud.squadCost}/{missionHud.squadCap} · Units {missionHud.units} · Lost {missionHud.losses}
          </div>
          {missionHud.beaconsTotal > 0 ? (
            <div className={missionHud.beaconsStanding > 0 ? 'text-amber-200/80' : 'text-red-300'}>
              Beacons {missionHud.beaconsStanding}/{missionHud.beaconsTotal}
              {missionHud.beaconsStanding === 0 ? ' — no reinforcements' : ''}
            </div>
          ) : null}
          <ul className="mt-1 space-y-0.5">
            {missionHud.objectives.map((objective) => (
              <li key={objective.id} className={objective.done ? 'text-emerald-300' : 'text-white/80'}>
                {objective.done ? '[x]' : '[ ]'} {objective.label}
                {objective.target > 1 && !objective.done ? ` ${objective.progress}/${objective.target}` : ''}
                {objective.optional ? ' (opt)' : ''}
              </li>
            ))}
          </ul>
          {missionHud.lastBeatLine ? (
            <div className="mt-1 border-t border-amber-300/20 pt-1 text-amber-200/90 normal-case tracking-normal">
              {missionHud.lastBeatLine}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Sector Command: the squad roster. Tapping a chip selects that one unit,
          which is the only way to pick a unit out of a stack with a thumb. */}
      {missionHud && missionHud.roster.length > 0 ? (
        <div
          // One scrolling row, not a wrapping grid: at a full squad of 8 the
          // wrapped version was four rows deep and swallowed the screen.
          className="absolute inset-x-2 bottom-[17.5rem] z-40 flex gap-1 overflow-x-auto pb-0.5"
          data-testid="unit-roster"
        >
          {missionHud.roster.map((unit) => (
            <button
              key={unit.uid}
              type="button"
              onClick={() => { const world = worldRef.current; if (world) selectCommandedUnitByUid(world, unit.uid); }}
              className={`w-[3.75rem] shrink-0 border px-1 py-0.5 text-left font-mono text-[8px] uppercase tracking-wider ${
                unit.selected ? 'border-emerald-300 bg-emerald-300/20 text-emerald-100' : 'border-white/20 bg-black/75 text-white/70'
              }`}
              data-testid={`unit-chip-${unit.uid}`}
            >
              {/* Every capture profile is named "Turned <enemy>"; the prefix is
                  the same on every chip, so it is pure noise in a 60px box. */}
              <span className="block truncate">{unit.name.replace(/^Turned /i, '')}</span>
              <span className="mt-0.5 block h-1 w-full bg-black/70">
                <span
                  className={`block h-full ${unit.hpPct > 35 ? 'bg-emerald-400' : 'bg-red-400'}`}
                  style={{ width: `${unit.hpPct}%` }}
                />
              </span>
            </button>
          ))}
        </div>
      ) : null}

      {/* Sector Command: control groups. Tap recalls, long-press assigns --
          there is no keyboard, so 1-9 hotkeys become three thumb chips. */}
      {missionHud && commandModeOn ? (
        <div className="absolute bottom-[15.5rem] left-2 z-40 flex gap-1" data-testid="group-chips">
          {(missionHud.groupSizes.length > 0 ? missionHud.groupSizes : [0, 0, 0]).map((size, index) => (
            <button
              key={index}
              type="button"
              onClick={() => {
                const world = worldRef.current;
                if (!world) return;
                if (selectControlGroup(world, index) === 0) setCommandHint(`Group ${index + 1} is empty — hold to assign`);
              }}
              onPointerDown={() => {
                groupHoldRef.current = window.setTimeout(() => {
                  const world = worldRef.current;
                  if (!world) return;
                  const n = assignControlGroup(world, index);
                  setCommandHint(n > 0 ? `Group ${index + 1} set (${n})` : 'Select units first');
                }, 550);
              }}
              onPointerUp={() => { if (groupHoldRef.current) window.clearTimeout(groupHoldRef.current); }}
              onPointerLeave={() => { if (groupHoldRef.current) window.clearTimeout(groupHoldRef.current); }}
              className="h-8 w-8 rounded-sm border border-amber-300/45 bg-black/75 font-mono text-[9px] uppercase text-amber-100"
              data-testid={`group-chip-${index + 1}`}
            >
              {index + 1}
              <span className="block text-[7px] text-white/45">{size}</span>
            </button>
          ))}
        </div>
      ) : null}

      {/* Sector Command: one-line coaching when an action did nothing. */}
      {commandHint ? (
        <div
          className="pointer-events-none absolute bottom-[14.5rem] left-1/2 z-40 max-w-[70vw] -translate-x-1/2 border border-amber-300/50 bg-black/85 px-2 py-1 text-center font-mono text-[9px] uppercase leading-snug tracking-wider text-amber-100"
          data-testid="command-hint"
        >
          {commandHint}
        </div>
      ) : null}

      {/* Sector Command: the thumb dock. Command mode swaps the pointer grammar. */}
      {missionHud ? (
        <div className="absolute bottom-5 left-3 z-40 flex flex-col gap-1.5 sm:bottom-8 sm:left-6" data-testid="command-dock">
          <button
            type="button"
            onClick={() => {
              const world = worldRef.current;
              if (!world) return;
              const next = !(world.sectorCommand?.commandMode ?? false);
              setCommandMode(world, next);
              setCommandModeOn(next);
              setCommandBox(null);
              pointerModeRef.current = 'none';
            }}
            className={`h-12 w-[5.5rem] rounded-md border-2 font-mono text-[9px] font-bold uppercase tracking-wider ${
              commandModeOn
                ? 'border-amber-300 bg-amber-300/25 text-amber-100'
                : 'border-white/25 bg-black/75 text-white/75'
            }`}
            data-testid="button-command-mode"
          >
            {commandModeOn ? 'Command On' : 'Command'}
          </button>
          <button
            type="button"
            disabled={(missionHud.captureCandidates ?? 0) === 0}
            onClick={() => {
              const world = worldRef.current;
              if (world && !captureNearestEnemy(world)) setCommandHint('Nothing in reach is weak enough yet');
            }}
            className="h-11 w-[5.5rem] rounded-md border-2 border-emerald-300/60 bg-black/75 font-mono text-[9px] font-bold uppercase tracking-wider text-emerald-100 disabled:border-white/20 disabled:text-white/35"
            data-testid="button-capture"
          >
            {missionHud.captureCandidates > 0 ? `Capture ${missionHud.captureCandidates}` : 'Capture'}
          </button>
          <button
            type="button"
            onClick={() => {
              const next = !commanderViewRef.current;
              commanderViewRef.current = next;
              setCommanderView(next);
            }}
            className={`h-9 w-[5.5rem] rounded-md border font-mono text-[9px] uppercase tracking-wider ${
              commanderView ? 'border-cyan-300 bg-cyan-300/20 text-cyan-100' : 'border-white/25 bg-black/75 text-white/70'
            }`}
            data-testid="button-commander-view"
          >
            {commanderView ? 'Embodied' : 'Cmdr View'}
          </button>
          {commandModeOn ? (
            <button
              type="button"
              onClick={() => {
                const world = worldRef.current;
                if (!world?.sectorCommand) return;
                const next = world.sectorCommand.orderMode === 'move' ? 'attack-move' : 'move';
                world.sectorCommand.orderMode = next;
                setCommandHint(next === 'attack-move' ? 'Taps now order attack-move' : 'Taps now order move');
              }}
              className={`h-9 w-[5.5rem] rounded-md border font-mono text-[9px] uppercase tracking-wider ${
                missionHud.orderMode === 'attack-move'
                  ? 'border-orange-300 bg-orange-300/20 text-orange-100'
                  : 'border-white/25 bg-black/75 text-white/70'
              }`}
              data-testid="button-order-mode"
            >
              {missionHud.orderMode === 'attack-move' ? 'Atk-Move' : 'Move'}
            </button>
          ) : null}
          {commandModeOn ? (
            <button
              type="button"
              onClick={() => { const world = worldRef.current; if (world) selectAllCommandedUnits(world); }}
              className="h-9 w-[5.5rem] rounded-md border border-amber-300/45 bg-black/75 font-mono text-[9px] uppercase tracking-wider text-amber-100"
              data-testid="button-select-all-units"
            >
              Select All
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Artiste: arm the next freeform pointer route. Hidden for every other character. */}
      {!barUi && character.artisteDraw ? (
        <button
          type="button"
          onClick={() => {
            const world = worldRef.current;
            if (!world?.artisteDraw) return;
            if (world.artisteDraw.armed) {
              cancelArtisteDraw(world);
              setArtisteArmed(false);
              return;
            }
            if (armArtisteDraw(world)) setArtisteArmed(true);
          }}
          className={`absolute bottom-5 right-24 h-14 w-14 rounded-full border-2 bg-black/75 font-mono text-[8px] font-bold uppercase leading-tight tracking-wider sm:bottom-8 sm:right-28 sm:h-16 sm:w-16 sm:text-[9px] ${
            artisteArmed ? 'border-yellow-200 bg-fuchsia-500/30 text-yellow-100' : 'border-fuchsia-300/60 text-fuchsia-100'
          }`}
          data-testid="button-artiste-draw"
        >
          {artisteArmed ? 'Cancel' : 'Draw'}
        </button>
      ) : null}

      {/* Zero Day: freeze cast button. Hidden for every other character. */}
      {!barUi && character.freezeThrow ? (
        <button
          type="button"
          onClick={() => { if (worldRef.current) castFreezeCone(worldRef.current); }}
          className="absolute bottom-5 right-24 h-14 w-14 rounded-full border-2 border-emerald-300/60 bg-black/75 font-mono text-[8px] font-bold uppercase leading-tight tracking-wider text-emerald-100 sm:bottom-8 sm:right-28 sm:h-16 sm:w-16 sm:text-[9px]"
          data-testid="button-freeze-cone"
        >
          Freeze
        </button>
      ) : null}

      {/* Crew call-in: the next rescued ally in line. Hidden until someone with a call-in is rescued. */}
      {!barUi && hud?.callIn ? (
        <button
          type="button"
          onClick={() => { callInRequestRef.current = true; }}
          disabled={hud.callIn.readyPct < 100}
          aria-label={`Call ${hud.callIn.name}: ${hud.callIn.label}`}
          className="absolute bottom-24 right-16 h-12 w-14 rounded-full border-2 border-amber-200/40 bg-black/75 px-1 font-mono text-[8px] font-bold uppercase leading-tight tracking-wider text-amber-100 disabled:opacity-45 sm:bottom-32 sm:right-24 sm:h-14 sm:w-16 sm:text-[9px]"
          style={{ background: `conic-gradient(rgba(251,191,36,0.55) ${hud.callIn.readyPct * 3.6}deg, rgba(0,0,0,0.75) 0deg)` }}
          data-testid="button-call-in"
        >
          {hud.callIn.name}
        </button>
      ) : null}

      {/* Dash: on-screen for touch and mouse; Shift (or the controller's dash button) works too. */}
      {!barUi && controlSettings.touch.dashButton ? (
        <button
          type="button"
          onClick={() => { dashRequestRef.current = true; }}
          disabled={(hud?.dashReadyPct ?? 100) < 100}
          aria-label="Dash"
          className="absolute bottom-24 right-3 h-12 w-12 rounded-full border-2 border-white/25 bg-black/75 font-mono text-[8px] font-bold uppercase leading-tight tracking-wider text-white disabled:opacity-45 sm:bottom-32 sm:right-6 sm:h-14 sm:w-14 sm:text-[9px]"
          style={{ background: `conic-gradient(${character.palette.accent}88 ${(hud?.dashReadyPct ?? 100) * 3.6}deg, rgba(0,0,0,0.75) 0deg)` }}
          data-testid="button-dash"
        >
          Dash
        </button>
      ) : null}

      {/* Ultimate */}
      {!barUi ? (
      <button
        type="button"
        onClick={triggerUltimate}
        disabled={(hud?.ultimateReadyPct ?? 0) < 100}
        className="absolute bottom-5 right-3 h-16 w-16 rounded-full border-2 border-white/25 bg-black/75 font-mono text-[8px] uppercase leading-tight tracking-wider text-white disabled:opacity-45 sm:bottom-8 sm:right-6 sm:h-20 sm:w-20 sm:text-[10px]"
        style={{
          background:
            hud && hud.ultimateReadyPct >= 100
              ? `radial-gradient(circle, ${character.palette.accent}55, rgba(0,0,0,0.75))`
              : `conic-gradient(${character.palette.accent}88 ${(hud?.ultimateReadyPct ?? 0) * 3.6}deg, rgba(0,0,0,0.75) 0deg)`,
        }}
        data-testid="button-ultimate"
      >
        {hud?.ultimateActive ? 'Active' : hud && hud.ultimateReadyPct >= 100 ? character.ultimate.name : `${Math.floor(hud?.ultimateReadyPct ?? 0)}%`}
      </button>
      ) : null}

      {barUi && (phase === 'playing' || phase === 'levelup') ? (
        <RunGameBar
          level={hud?.level ?? 1}
          xp={hud?.xp ?? 0}
          xpToNext={hud?.xpToNext ?? 1}
          choices={choices}
          preview={previewChoices}
          paused={phase === 'levelup'}
          padMenu={padLiveChoices || phase === 'levelup'}
          rerollsLeft={hud?.rerollsRemaining ?? 0}
          onPick={pickUpgrade}
          onReroll={rerollChoices}
          onSkip={skipUpgrade}
          renderIcon={(upgrade) => {
            const cardWeapon = resolveCardWeapon(upgrade);
            return cardWeapon ? <WeaponIcon weaponId={cardWeapon.id} kind={cardWeapon.kind} color={cardWeapon.color} size={18} className="shrink-0" /> : null;
          }}
          ultimate={{
            testId: 'button-ultimate',
            ariaLabel: character.ultimate.name,
            label: hud?.ultimateActive ? 'Active' : hud && hud.ultimateReadyPct >= 100 ? character.ultimate.name : `${Math.floor(hud?.ultimateReadyPct ?? 0)}%`,
            pct: hud?.ultimateReadyPct ?? 0,
            ready: (hud?.ultimateReadyPct ?? 0) >= 100,
            accent: character.palette.accent,
            onPress: triggerUltimate,
          }}
          dash={controlSettings.touch.dashButton ? {
            testId: 'button-dash',
            ariaLabel: 'Dash',
            label: 'Dash',
            pct: hud?.dashReadyPct ?? 100,
            accent: character.palette.accent,
            onPress: () => { dashRequestRef.current = true; },
          } : undefined}
          callIn={hud?.callIn ? {
            testId: 'button-call-in',
            ariaLabel: `Call ${hud.callIn.name}: ${hud.callIn.label}`,
            label: hud.callIn.name,
            pct: hud.callIn.readyPct,
            accent: '#fbbf24',
            onPress: () => { callInRequestRef.current = true; },
          } : undefined}
          chips={(() => {
            const chips: GameBarChip[] = [];
            if (character.artisteDraw) {
              chips.push({
                id: 'draw',
                label: artisteArmed ? 'Cancel draw' : 'Draw',
                tone: 'fuchsia',
                active: artisteArmed,
                onPress: () => {
                  const world = worldRef.current;
                  if (!world?.artisteDraw) return;
                  if (world.artisteDraw.armed) {
                    cancelArtisteDraw(world);
                    setArtisteArmed(false);
                    return;
                  }
                  if (armArtisteDraw(world)) setArtisteArmed(true);
                },
              });
            }
            if (character.freezeThrow) chips.push({ id: 'freeze', label: 'Freeze', tone: 'emerald', onPress: () => { if (worldRef.current) castFreezeCone(worldRef.current); } });
            if (choices.length > 0 && hud?.crewRumor?.rumorId === 'pantry-surge' && hud.crewRumor.ready) chips.push({ id: 'pantry-heal', label: 'Pantry heal', tone: 'amber', onPress: claimRumorHeal });
            return chips;
          })()}
        />
      ) : null}

      <ChestTally count={hud?.lootBoxesOpened ?? 0} />
      <HazardImmuneBadge active={hud?.hazardImmune ?? false} />
      {chestFlight > 0 ? (
        <span key={chestFlight} className="pointer-events-none absolute left-1/2 top-1/2 z-50 text-2xl" style={{ animation: 'chest-pocket-fly 700ms cubic-bezier(.2,.85,.25,1) forwards' }} aria-hidden="true"><GameIcon name="squareCore" /></span>
      ) : null}
      {/* The Intel drawer (run-hud-safe-zone, above) and the live tactical
          dashboard both occupy this same top-right footprint and can grow
          tall enough to sit under the loot tray -- hide it rather than let
          two interactive panels overlap. It reappears the instant either
          closes. */}
      {!hudIntelOpen && !liveDashboardOpen ? (
      <div className="absolute right-2 top-[max(4.25rem,calc(var(--lok-top,env(safe-area-inset-top,0px))+4rem))] z-40 flex items-stretch sm:right-5">
        <button
          type="button"
          onClick={openQueuedPrize}
          disabled={queuedPrizes.length === 0 || Boolean(reel)}
          className="flex h-8 w-16 items-center justify-center border border-blue-300/50 bg-[#071225]/92 px-1 font-mono text-[8px] font-bold uppercase tracking-wider text-blue-100 shadow-[0_0_18px_rgba(96,165,250,.22)] disabled:opacity-40"
          data-testid="button-loot-tray"
          aria-label={`Open queued loot boxes, ${queuedPrizes.length} waiting`}
        >
          <GameIcon name="squareCore" /> {queuedPrizes.length} · Open
        </button>
        <button
          type="button"
          onClick={() => setLootTrayOpen((open) => !open)}
          className="h-8 border border-l-0 border-blue-300/50 bg-[#071225]/92 px-1.5 font-mono text-[10px] text-blue-100 shadow-[0_0_18px_rgba(96,165,250,.22)]"
          aria-expanded={lootTrayOpen}
          aria-label="Loot pocket options"
          data-testid="button-loot-tray-options"
        >
          <GameIcon name={lootTrayOpen ? 'chevUp' : 'chevDown'} />
        </button>
        {lootTrayOpen ? (
          <aside className="absolute bottom-9 right-0 w-48 border border-blue-300/45 bg-[#050b16]/95 p-2 shadow-[0_0_24px_rgba(96,165,250,.2)]" aria-label="Loot pocket">
            <div className="flex items-center justify-between font-mono text-[9px] uppercase tracking-wider text-blue-100"><span>Loot pocket</span><span>{queuedPrizes.length} waiting</span></div>
            <div className="mt-2 grid grid-cols-2 gap-1">
              <button type="button" onClick={() => { setLootTrayOpen(false); openQueuedPrize(); }} disabled={queuedPrizes.length === 0 || Boolean(reel)} className="border border-blue-200/30 px-2 py-1.5 font-mono text-[8px] uppercase text-blue-100 disabled:opacity-40">Open one</button>
              <button type="button" onClick={openAllQueuedPrizes} disabled={queuedPrizes.length < 2 || Boolean(reel)} className="border border-amber-200/35 px-2 py-1.5 font-mono text-[8px] uppercase text-amber-100 disabled:opacity-40">Open all</button>
            </div>
            {revealedPrizes.length > 0 ? <div className="mt-2 border-t border-white/10 pt-1.5"><p className="font-mono text-[8px] uppercase tracking-wider text-white/45">This run</p><ul className="mt-1 space-y-0.5 font-mono text-[8px] text-white/75">{revealedPrizes.slice(0, 4).map((label, index) => <li key={`${label}-${index}`} className="truncate">{label}</li>)}</ul></div> : null}
          </aside>
        ) : null}
      </div>
      ) : null}

      {/* Virtual stick */}
      {stickVisual.active ? (
        <div
          className="pointer-events-none absolute rounded-full border border-white/25"
          style={{
            width: STICK_RADIUS * 2,
            height: STICK_RADIUS * 2,
            left: stickVisual.originX - STICK_RADIUS,
            top: stickVisual.originY - STICK_RADIUS,
          }}
        >
          <div
            className="absolute rounded-full bg-white/30"
            style={{
              width: 44,
              height: 44,
              left: STICK_RADIUS - 22 + stickVisual.dx,
              top: STICK_RADIUS - 22 + stickVisual.dy,
            }}
          />
        </div>
      ) : null}

      {/* Countdown */}
      {phase === 'countdown' ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/70 text-center">
          <p className="font-mono text-xs uppercase tracking-[0.4em] text-white/60">{area.district}</p>
          <h2 className="mt-2 text-4xl font-black uppercase text-white">{area.name}</h2>
          <p className="mt-3 max-w-xs px-6 font-mono text-xs text-white/60">
            {area.endless
              ? 'Follow the street grid. Enter marked buildings, find the way back out, and head home when you\'re done.'
              : `Survive ${Math.round(area.durationSec)} seconds. Drag anywhere to move.`}
          </p>
          {firstNightChapter ? (
            <div className="mt-5 max-w-sm border border-cyan-200/30 bg-cyan-950/20 px-4 py-3 text-left" data-testid="run-briefing">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-200">
                Chapter {firstNightChapter.chapter} · {firstNightChapter.worldVerb}
              </p>
              <p className="mt-1 text-sm font-bold text-white">{firstNightChapter.goal}</p>
              <p className="mt-2 text-[10px] uppercase tracking-widest text-white/50">The lead: {firstNightChapter.thread}</p>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Level up */}
      {phase === 'levelup' && meta.levelUpPausesEnabled && !barUi ? (
        <ViewportOverlay>
        <div
          className="ui-fade-in absolute inset-0 flex items-end justify-start bg-black/55 p-3"
          style={{
            paddingBottom: 'max(0.75rem, var(--lok-bottom,env(safe-area-inset-bottom,0px)))',
            paddingLeft: 'max(0.75rem, var(--lok-left,env(safe-area-inset-left,0px)))',
          }}
          data-pad-scope
          data-testid="overlay-levelup"
        >
          <div className="max-h-[60dvh] w-[min(75vw,260px)] space-y-2 overflow-y-auto border border-primary/40 bg-black/90 p-2 shadow-[0_0_24px_rgba(251,191,36,.16)]">
            <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-white/60">Level {hud?.level}</p>
            <h2 className="text-xs font-black uppercase text-white">Pick your edge</h2>
            {hud?.crewRumor?.rumorId === 'pantry-surge' && hud.crewRumor.ready ? (
              <button
                type="button"
                onClick={claimRumorHeal}
                className="w-full border border-[#86efac]/60 bg-[#86efac]/10 p-2 text-left transition hover:bg-[#86efac]/20 active:scale-[0.99]"
                data-testid="button-rumor-heal"
              >
                <p className="font-bold uppercase tracking-wide text-[#86efac]">Emergency pantry heal</p>
                <p className="mt-1 font-mono text-[10px] text-white/70">Use Pantry Surge once alongside your normal upgrade.</p>
              </button>
            ) : null}
            <div className="space-y-2">
              {choices.map((upgrade, choiceIndex) => {
                const cardWeapon = resolveCardWeapon(upgrade);
                return (
                  <button
                    key={upgrade.id}
                    type="button"
                    onClick={() => pickUpgrade(upgrade)}
                    style={{ '--i': choiceIndex } as React.CSSProperties}
                    className="ui-rise-in flex w-full items-center gap-2 rounded-sm border border-white/20 bg-white/5 p-2 text-left transition hover:border-white/60 hover:bg-white/10 active:scale-[0.99]"
                    data-pad-primary={upgrade.id === choices[0]?.id ? true : undefined}
                    data-testid={`button-upgrade-${upgrade.id}`}
                  >
                    {cardWeapon ? (
                      <WeaponIcon weaponId={cardWeapon.id} kind={cardWeapon.kind} color={cardWeapon.color} size={28} className="shrink-0" />
                    ) : null}
                    <span>
                      <p className="text-xs font-bold uppercase tracking-wide text-white">{upgrade.name}</p>
                      <p className="mt-1 font-mono text-[10px] text-white/70">{upgrade.description}</p>
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-2 border-t border-white/10 pt-2">
              <button
                type="button"
                onClick={() => rerollChoices()}
                disabled={(hud?.rerollsRemaining ?? 0) <= 0}
                className="flex-1 border border-white/15 bg-transparent p-1.5 text-center font-mono text-[9px] uppercase tracking-wider text-white/50 transition hover:border-white/40 hover:text-white/80 disabled:cursor-not-allowed disabled:opacity-40"
                data-testid="button-upgrade-reroll"
              >
                Reroll{(hud?.rerollsRemaining ?? 0) > 0 ? ` (${hud?.rerollsRemaining} left)` : ''}
              </button>
              <button
                type="button"
                onClick={() => skipUpgrade()}
                className="flex-1 border border-white/15 bg-transparent p-1.5 text-center font-mono text-[9px] uppercase tracking-wider text-white/50 transition hover:border-white/40 hover:text-white/80"
                data-testid="button-upgrade-skip"
              >
                Skip
              </button>
            </div>
          </div>
        </div>
        </ViewportOverlay>
      ) : null}

      {phase === 'playing' && !meta.levelUpPausesEnabled && choices.length > 0 && !barUi ? (
        <div
          className={`pointer-events-none absolute bottom-3 left-3 z-40 ${levelUpMinimized ? 'w-fit' : 'w-[min(56vw,190px)]'}`}
          data-pad-scope={padLiveChoices ? true : undefined}
          data-testid="panel-continuous-levelup"
        >
          <div className="pointer-events-auto space-y-1.5 border border-primary/40 bg-black/85 p-1.5 shadow-[0_0_18px_rgba(251,191,36,.16)]">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-primary">Level {hud?.level}</p>
                {!levelUpMinimized ? <h2 className="text-xs font-black uppercase text-white">Pick your edge</h2> : null}
              </div>
              <button
                type="button"
                onClick={() => setLevelUpMinimized((v) => !v)}
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-sm border border-white/20 bg-black/60 text-white/70"
                data-testid="button-levelup-minimize"
                aria-label={levelUpMinimized ? 'Expand level-up choices' : 'Minimize level-up choices'}
              >
                {levelUpMinimized ? <Maximize2 size={10} /> : <Minimize2 size={10} />}
              </button>
            </div>
            {levelUpMinimized ? null : (
              <>
                {hud?.crewRumor?.rumorId === 'pantry-surge' && hud.crewRumor.ready ? (
                  <button
                    type="button"
                    onClick={claimRumorHeal}
                    className="w-full border border-[#86efac]/60 bg-[#86efac]/10 p-2 text-left transition hover:bg-[#86efac]/20"
                    data-testid="button-rumor-heal-continuous"
                  >
                    <p className="text-[11px] font-bold uppercase tracking-wide text-[#86efac]">Emergency pantry heal</p>
                    <p className="mt-0.5 font-mono text-[9px] text-white/70">Use once alongside your upgrade.</p>
                  </button>
                ) : null}
                <div className="max-h-[32vh] space-y-1.5 overflow-y-auto">
                  {choices.map((upgrade) => {
                    const cardWeapon = resolveCardWeapon(upgrade);
                    return (
                      <button
                        key={upgrade.id}
                        type="button"
                        onClick={() => pickUpgrade(upgrade)}
                        className="flex w-full items-center gap-1.5 rounded-sm border border-white/20 bg-white/5 p-1.5 text-left transition hover:border-white/60 hover:bg-white/10 active:scale-[0.99]"
                        data-pad-primary={upgrade.id === choices[0]?.id ? true : undefined}
                        data-testid={`button-continuous-upgrade-${upgrade.id}`}
                      >
                        {cardWeapon ? (
                          <WeaponIcon weaponId={cardWeapon.id} kind={cardWeapon.kind} color={cardWeapon.color} size={22} className="shrink-0" />
                        ) : null}
                        <span className="min-w-0">
                          <p className="truncate text-[11px] font-bold uppercase tracking-wide text-white">{upgrade.name}</p>
                          <p className="mt-0.5 line-clamp-2 font-mono text-[9px] text-white/70">{upgrade.description}</p>
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-1.5 border-t border-white/10 pt-1.5">
                  <button
                    type="button"
                    onClick={() => rerollChoices()}
                    disabled={(hud?.rerollsRemaining ?? 0) <= 0}
                    className="flex-1 border border-white/15 bg-transparent p-1 text-center font-mono text-[8px] uppercase tracking-wider text-white/50 transition hover:border-white/40 hover:text-white/80 disabled:cursor-not-allowed disabled:opacity-40"
                    data-testid="button-continuous-upgrade-reroll"
                  >
                    Reroll{(hud?.rerollsRemaining ?? 0) > 0 ? ` (${hud?.rerollsRemaining} left)` : ''}
                  </button>
                  <button
                    type="button"
                    onClick={() => skipUpgrade()}
                    className="flex-1 border border-white/15 bg-transparent p-1 text-center font-mono text-[8px] uppercase tracking-wider text-white/50 transition hover:border-white/40 hover:text-white/80"
                    data-testid="button-continuous-upgrade-skip"
                  >
                    Skip
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      ) : null}

      {randomUpgradeReveal ? (
        <div className="pointer-events-none absolute bottom-24 left-1/2 z-40 w-[min(72vw,300px)] -translate-x-1/2 border border-fuchsia-300/60 bg-black/88 px-4 py-3 text-center shadow-[0_0_28px_rgba(232,121,249,.3)]" data-testid="random-upgrade-reel" aria-live="polite">
          <p className="font-mono text-[9px] uppercase tracking-[0.28em] text-fuchsia-200/70">Live level-up</p>
          <p className="mt-1 truncate text-lg font-black uppercase text-white">{randomUpgradeReveal.visibleName}</p>
          {randomUpgradeReveal.visibleName === randomUpgradeReveal.selected.name ? <p className="mt-1 font-mono text-[10px] uppercase tracking-widest text-emerald-300">Locked in · keep moving</p> : null}
        </div>
      ) : null}

      {/* Pause */}
      {(phase === 'paused' || (phase === 'playing' && liveDashboardOpen)) && !runSettingsOpen && !pauseSoundtrackOpen ? (
        <ViewportOverlay>
        <div className={`${liveDashboardOpen ? 'pointer-events-none absolute inset-y-12 right-2 z-50 flex w-[min(78vw,420px)] items-start justify-end' : 'ui-fade-in absolute inset-0 z-50 flex items-center justify-center bg-black/72 p-3'}`} data-pad-scope data-testid="overlay-paused">
          <div className="ui-pop-in pointer-events-auto max-h-full w-full max-w-4xl overflow-y-auto border border-cyan-200/30 bg-[#050911]/95 p-3 shadow-[0_0_36px_rgba(34,211,238,.16)]">
            <div className="mb-3 flex items-center justify-between gap-3"><div><p className="font-mono text-[9px] uppercase tracking-[.25em] text-cyan-200">Tactical dashboard</p><h2 className="text-xl font-black uppercase text-white">{liveDashboardOpen ? 'Live view' : 'Paused'}</h2></div><div className="flex gap-2">{liveDashboardOpen ? <button type="button" onClick={() => { setLiveDashboardOpen(false); setPhaseBoth('paused'); }} className="border border-amber-300/40 px-3 py-2 font-mono text-[10px] uppercase text-amber-100">Pause</button> : null}<button type="button" onClick={() => liveDashboardOpen ? setLiveDashboardOpen(false) : setPhaseBoth('playing')} className="border border-white/25 px-3 py-2 font-mono text-[10px] uppercase text-white">{liveDashboardOpen ? 'Close' : 'Resume'}</button></div></div>
            {!liveDashboardOpen ? (
              <div className="mb-3 flex items-center gap-2 border border-cyan-200/20 bg-[#08111a] px-3 py-2" data-testid="pause-music-bar">
                <button
                  type="button"
                  onClick={music.previous}
                  disabled={!music.currentTrack}
                  className="grid h-7 w-7 shrink-0 place-items-center border border-white/20 text-white hover:border-cyan-300 hover:text-cyan-200 disabled:opacity-30"
                  aria-label="Previous track"
                  data-testid="button-pause-music-prev"
                >
                  <SkipBack className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={music.togglePlay}
                  disabled={!music.currentTrack}
                  className="grid h-7 w-7 shrink-0 place-items-center border border-white/20 text-white hover:border-cyan-300 hover:text-cyan-200 disabled:opacity-30"
                  aria-label={music.isPlaying ? 'Pause soundtrack' : 'Play soundtrack'}
                  data-testid="button-pause-music-toggle"
                >
                  {music.isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={music.next}
                  disabled={!music.currentTrack}
                  className="grid h-7 w-7 shrink-0 place-items-center border border-white/20 text-white hover:border-cyan-300 hover:text-cyan-200 disabled:opacity-30"
                  aria-label="Next track"
                  data-testid="button-pause-music-next"
                >
                  <SkipForward className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-0 flex-1 truncate font-mono text-[10px] uppercase tracking-wider text-white/70" title={music.currentTrack?.title}>
                  {music.currentTrack ? music.currentTrack.title : 'No track loaded'}
                </span>
                <Volume2 className="h-3.5 w-3.5 shrink-0 text-white/50" aria-hidden="true" />
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={music.volume}
                  onChange={(event) => music.setVolume(Number(event.target.value))}
                  className="h-1 w-16 shrink-0 accent-cyan-300"
                  aria-label="Soundtrack volume"
                  data-testid="input-pause-music-volume"
                />
              </div>
            ) : null}
            <div className="grid gap-3 md:grid-cols-[1.4fr_1fr]">
              {meta.pauseMapVisible ? <div className="min-h-44 border border-cyan-200/20 bg-[#08111a] p-3">{hud?.endless ? <div className="relative h-52 overflow-hidden"><Minimap map={hud.endless} expanded interactive={false} position={{x:0,y:0}} onPositionChange={() => undefined} onToggleExpanded={() => undefined} /></div> : <div className="grid h-44 place-items-center"><div className="relative h-32 w-52 border border-white/15 bg-[radial-gradient(circle_at_center,rgba(34,211,238,.16),transparent_55%)]"><span className="absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-cyan-300 shadow-[0_0_14px_#67e8f9]"/><span className="absolute left-2 top-2 font-mono text-[9px] uppercase text-white/45">{area.district}</span><span className="absolute bottom-2 right-2 font-mono text-[9px] uppercase text-white/45">{area.name}</span></div></div>}</div> : null}
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2 font-mono text-[10px] uppercase"><span className="border border-emerald-400/30 bg-emerald-400/5 p-2 text-emerald-300 shadow-[0_0_10px_rgba(52,211,153,.08)]">HP {Math.ceil(hud?.hp ?? 0)}/{Math.ceil(hud?.maxHp ?? 0)}</span><span className="border border-emerald-400/30 bg-emerald-400/5 p-2 text-emerald-300">Level {hud?.level ?? 1}</span><span className="border border-emerald-400/30 bg-emerald-400/5 p-2 text-emerald-300">Kills {hud?.kills ?? 0}</span><span className="border border-red-400/30 bg-red-400/5 p-2 text-red-300 shadow-[0_0_10px_rgba(248,113,113,.08)]">Threats {challenges.length}</span></div>
                <div><p className="mb-1 font-mono text-[9px] uppercase tracking-widest text-white/50">Weapons</p>{hud?.loadout.weapons.map((weapon) => <div key={weapon.id} className="flex justify-between border-b border-white/10 py-1 text-xs text-white"><span>{weapon.name}</span><span className="text-emerald-300">Lv {weapon.level}</span></div>)}</div>
                <div><p className="mb-1 font-mono text-[9px] uppercase tracking-widest text-white/50">Passives / buffs</p>{hud?.loadout.passives.length ? hud.loadout.passives.map((passive) => <div key={passive.id} className="flex justify-between border-b border-white/10 py-1 text-xs text-emerald-200"><span>{passive.name}</span><span>+{passive.stacks}</span></div>) : <p className="text-xs text-white/35">No passives yet</p>}</div>
                {challenges.map((challenge) => <p key={challenge.id} className="font-mono text-[10px] uppercase text-red-300 [text-shadow:0_0_8px_rgba(248,113,113,.6)]">Debuff · {challenge.name}</p>)}
              </div>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => liveDashboardOpen ? setLiveDashboardOpen(false) : setPhaseBoth('playing')}
              className="w-full rounded-sm border border-white/25 bg-white/10 px-4 py-3 font-bold uppercase tracking-widest text-white"
              data-pad-primary data-pad-back data-testid="button-resume"
            >
              {liveDashboardOpen ? 'Close dashboard' : 'Resume'}
            </button>
            <button
              type="button"
              onClick={() => { if (liveDashboardOpen) setPhaseBoth('paused'); setLiveDashboardOpen(false); setRunSettingsOpen(true); }}
              className="w-full rounded-sm border border-cyan-200/40 bg-cyan-300/10 px-4 py-3 font-bold uppercase tracking-widest text-cyan-100"
              data-testid="button-pause-settings"
            >
              Settings
            </button>
            {!liveDashboardOpen ? (
              <button
                type="button"
                onClick={() => openCrewOverlay()}
                className="w-full rounded-sm border border-emerald-200/40 bg-emerald-300/10 px-4 py-3 font-bold uppercase tracking-widest text-emerald-100"
                data-testid="button-pause-crew"
              >
                {tr('social.button')}
              </button>
            ) : null}
            {!liveDashboardOpen ? (
              <button
                type="button"
                onClick={() => setPauseSoundtrackOpen(true)}
                className="w-full rounded-sm border border-cyan-200/40 bg-cyan-300/10 px-4 py-3 font-bold uppercase tracking-widest text-cyan-100"
                data-testid="button-pause-soundtrack"
              >
                Soundtrack
              </button>
            ) : null}
            {area.endless && !liveDashboardOpen && (
              <button
                type="button"
                onClick={headHome}
                className="w-full rounded-sm border border-primary/50 bg-primary/10 px-4 py-3 font-bold uppercase tracking-widest text-primary"
                data-testid="button-head-home"
              >
                Head home
              </button>
            )}
            <button
              type="button"
              onClick={onAbort}
              className="w-full rounded-sm border border-white/15 px-4 py-3 font-mono text-xs uppercase tracking-widest text-white/70"
              data-testid="button-abandon"
            >
              Leave run
            </button>
            </div>
          </div>
        </div>
        </ViewportOverlay>
      ) : null}

      {phase === 'paused' && runSettingsOpen ? (
        <ViewportOverlay>
        <div className="absolute inset-0 z-[70] overflow-y-auto bg-background" data-pad-scope data-testid="overlay-run-settings">
          <SettingsPanel onBack={() => setRunSettingsOpen(false)} />
        </div>
        </ViewportOverlay>
      ) : null}

      {phase === 'paused' && pauseSoundtrackOpen ? (
        <ViewportOverlay>
        <div className="ui-fade-in absolute inset-0 z-[70] overflow-y-auto bg-background" data-pad-scope data-testid="overlay-pause-soundtrack">
          <MusicPanel onBack={() => setPauseSoundtrackOpen(false)} />
        </div>
        </ViewportOverlay>
      ) : null}

      {/* Loot box reel overlay */}
      {reel && !runSettingsOpen && !pauseSoundtrackOpen && phase !== 'paused' && !liveDashboardOpen ? (
        <ViewportOverlay>
        <div
          className={meta.liveModeEnabled ? 'absolute bottom-20 right-2 z-50 flex max-h-[42dvh] w-[min(58vw,220px)] flex-col items-center justify-center overflow-y-auto border border-blue-300/45 bg-black/90 p-2 shadow-[0_0_28px_rgba(96,165,250,.25)]' : 'absolute inset-0 z-50 flex max-h-dvh flex-col items-center justify-center overflow-y-auto bg-black/92 px-4 py-6'}
          data-pad-scope
          data-testid="overlay-reel"
        >
          <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.4em] text-white/50">Blue Box</p>
          <h2 className={`${meta.liveModeEnabled ? 'mb-2 text-lg' : 'mb-6 text-2xl'} font-black uppercase tracking-widest text-blue-300`}>
            {reel.phase === 'spinning' ? 'Spinning...' : 'You got'}
          </h2>

          {/* Reel strip — 3 faces scroll, then land */}
          <div className={`${meta.liveModeEnabled ? 'mb-2 gap-1.5' : 'mb-6 gap-3'} flex`}>
            {[0, 1, 2].map((col) => {
              const landed = reel.phase === 'landed';
              const face = landed ? REEL_FACES[reel.faceIndex] : REEL_FACES[(reel.faceIndex + col + 1) % REEL_FACES.length];
              return (
                <div
                  key={col}
                  className={`${meta.liveModeEnabled ? 'h-14 w-12 text-xl' : 'h-24 w-20 text-4xl'} flex flex-col items-center justify-center border-2 bg-black/80 font-black transition-all duration-500`}
                  style={{
                    borderColor: landed ? (face?.color ?? '#3b82f6') : '#334155',
                    color: landed ? (face?.color ?? '#3b82f6') : '#94a3b8',
                    boxShadow: landed ? `0 0 24px ${face?.color ?? '#3b82f6'}66` : 'none',
                  }}
                >
                  {landed ? face?.symbol : REEL_FACES[(reelTick + col) % REEL_FACES.length]?.symbol ?? '?'}
                  {landed && (
                    <span className="mt-1 font-mono text-[9px] uppercase tracking-widest opacity-70">
                      {face?.label}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {reel.phase === 'landed' ? (
            <div className="mb-6 text-center">
              <p
                className={`${meta.liveModeEnabled ? 'text-lg' : 'text-3xl'} font-black uppercase tracking-wide`}
                style={{ color: REEL_FACES[reel.faceIndex]?.color ?? '#3b82f6' }}
              >
                {reel.prize.label}
              </p>
              {reel.prize.lokPet ? (
                <div className={`${meta.liveModeEnabled ? 'mt-1 px-2 py-1 text-[8px]' : 'mt-3 px-4 py-3 text-[11px]'} border border-pink-400/30 bg-pink-400/5 text-left font-mono uppercase tracking-widest text-white/80`}>
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-black text-pink-200">{reel.prize.lokPet.rarityLabel} {reel.prize.lokPet.family} companion</span>
                    <span className="text-pink-300">{reel.prize.lokPet.elementLabel}</span>
                  </div>
                  <p className="mt-1 text-white">{reel.prize.lokPet.traitLabel}</p>
                  <p className="mt-1 text-[9px] text-pink-100/70">
                    {reel.prize.lokPet.stats.damage} dmg · {reel.prize.lokPet.stats.cooldownMs}ms cadence · {reel.prize.lokPet.stats.range} range · {Math.round(reel.prize.lokPet.stats.lifetimeMs / 1000)}s lifespan
                  </p>
                  {!meta.liveModeEnabled ? <p className="mt-1 text-[9px] text-white/50">{reel.prize.lokPet.description}</p> : null}
                </div>
              ) : null}
              <p className="mt-1 font-mono text-xs text-white/40">reel landed — added to this run</p>
            </div>
          ) : (
            <div className="mb-6 h-12" />
          )}

          <button
            type="button"
            onClick={dismissReel}
            className={`shrink-0 border border-white/20 bg-white/5 font-mono uppercase tracking-widest text-white/70 hover:bg-white/10 ${meta.liveModeEnabled ? 'px-4 py-1.5 text-[10px]' : 'px-8 py-3 text-xs'}`}
            data-testid="button-reel-skip"
          >
            {reel.phase === 'landed' ? 'Continue' : 'Skip'}
          </button>
        </div>
        </ViewportOverlay>
      ) : null}

      {celebration ? (
        <div className="pointer-events-none absolute inset-0 z-[55] overflow-hidden" aria-hidden="true">
          {celebrationMarks.map((mark, index) => (
            <span key={`${chestFlight}-${index}`} className="absolute font-black" style={{
              left: `${12 + index * 13}%`, top: `${32 + (index % 3) * 16}%`, color: [character.palette.accentBright, '#fde68a', '#67e8f9'][index % 3],
              animation: `celebration-pop ${prefersReducedMotion ? 500 : 1050}ms ease-out ${index * 45}ms both`,
            }}><GameIcon name={mark} size="1.5rem" /></span>
          ))}
        </div>
      ) : null}

      {/* Dungeon transition flash */}
      {dungeonTransition ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-24 z-40 flex justify-center">
          <p className="border border-white/20 bg-black/82 px-3 py-2 font-mono text-[9px] uppercase tracking-[0.28em] text-white/75 shadow-lg">
            {dungeonTransition === 'enter' ? 'Going down...' : 'Back on the block'}
          </p>
        </div>
      ) : null}

      {/* Outcome */}
      {phase === 'over' ? (
        <div className="ui-fade-in pointer-events-none absolute inset-0 flex items-center justify-center bg-black/50">
          <h2 className="ui-pop-in text-4xl font-black uppercase tracking-widest text-white drop-shadow" data-testid="text-outcome">
            {worldRef.current?.outcome === 'cleared'
              ? 'Block cleared'
              : worldRef.current?.deathCause === 'lethal-pothole'
                ? 'FELL THROUGH'
                : 'Down'}
          </h2>
          {overStuck ? (
            <button type="button" onClick={onAbort} data-testid="button-over-escape" className="pointer-events-auto absolute bottom-[18%] border border-white/40 bg-black/70 px-5 py-3 text-xs font-bold uppercase tracking-widest text-white">
              {tr('run.overEscape')}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export default RunScreen;
