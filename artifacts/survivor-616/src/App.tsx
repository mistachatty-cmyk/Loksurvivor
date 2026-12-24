import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AREAS } from '@/game/data/areas';
import { FirstWalkAlongPrompt } from '@/ui/WalkAlongPanel';
import { MusicBackdrop } from '@/ui/backdrop/MusicBackdrop';
import { backdropVisibleOn } from '@/ui/backdrop/backdropPrefs';
import { readPendingRun, retryRun } from '@/game/data/playerJourney';
import { SECTOR_MISSIONS_BY_ID } from '@/game/data/sectorMissions';
import { SECTOR_MAPS_BY_ID } from '@/game/data/sectorMaps';
import { nextMapAfter } from '@/game/data/nextMap';
import { getOfferNextMap } from '@/game/state/runFlowSettings';
import { AttractMode } from '@/ui/AttractMode';
import { CheatFxLayer } from '@/ui/CheatFxLayer';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { AppCrashBoundary } from '@/components/lok-crash-boundary';
import { setCrashScreen as setReportScreen } from '@/lib/lokErrorReport';
import { Toaster } from '@/components/ui/toaster';
import { MusicProvider } from '@/game/audio/musicPlayer';
import { useSfxPlayer } from '@/game/audio/useSfxPlayer';
import { useUiChromeLayout } from '@/game/state/uiChromeLayoutSetting';
import { Sparkles } from 'lucide-react';
import { getActiveSoundPackStyle } from '@/game/data/soundPacks';
import { AuthProvider } from '@/state/authStore';
import { LokWelcomeMount } from '@/components/LokWelcomeMount';
import { ListenTogetherProvider } from '@/state/listenTogether';
import { SocialProvider, useSocial, type Doing } from '@/state/socialStore';
import { CrewOverlay } from '@/ui/CrewOverlay';
import { CalibratePrompt } from '@/ui/CalibratePrompt';
import { PartyInviteToast } from '@/party/PartyLobby';
import { ListenInviteBanner } from '@/ui/ListenTogether';
import { SnapMoment } from '@/ui/SnapMoment';
import { CloudSyncProvider } from '@/state/cloudSyncStore';
import { PlaylistCloudSync } from '@/ui/PlaylistCloudSync';
import { CrewToasts } from '@/ui/CrewChat';
import { CrewRunController } from '@/ui/CrewRunSetup';
import { DelayedLoadingGame } from '@/ui/LoadingGame';
import { t as translate } from '@/lib/i18n';
import { CrewChatProvider } from '@/state/crewChat';
import { LokEconomyProvider, useLokEconomy } from '@/state/lokEconomyStore';
import { getEnemy } from '@/game/data/enemies';
import { restoreStudioAppearances } from '@/game/studio/v3Appearances';
import {
  FATIGUE_PER_RUN_PCT,
  getLokPetDiscoveries,
  MAX_FATIGUE_PCT,
  MetaProvider,
  activeUiThemeSwatchId,
  rewardCredMultiplier,
  startingWeaponLevel,
  useMeta,
} from '@/game/state/metaStore';
import { useVisitTheme, visitThemeStyle } from '@/lib/gsixVisitTheme';
import { advanceDailyContracts } from '@/game/data/contracts';
import { createRng } from '@/game/engine/math';
import {
  TRAVEL_ENCOUNTER_COOLDOWN_MS,
  TRAVEL_ENCOUNTER_MIN_TOTAL_RUNS,
  TRAVEL_ENCOUNTER_TRIGGERS,
  type TravelEncounterSource,
} from '@/game/data/travelEncounters';
import {
  pickTravelEncounterOpponent,
  resolveTravelEncounterOpponent,
  type ResolvedTravelEncounterOpponent,
} from '@/game/travelEncounter';
import type { AreaDef, RunResult, VendorItemCategory } from '@/game/types';
import type { ArenaSeat } from '@/game/arena/arenaWorld';
import type { ArenaNetRole } from '@/game/arena/arenaNet';
import { RoomWorld } from '@/ui/RoomWorld';
import { HubScreen, requestHideoutArrival, type HubPanel } from '@/ui/HubScreen';
import { IntroScreen } from '@/ui/IntroScreen';
import { SupporterBar } from '@/ui/SupporterBar';
import { PhotosensitivityNotice, photosensitivityNoticeHidden, photosensitivityNoticeSeenThisSession } from '@/ui/PhotosensitivityNotice';
import { grpdArmoryLocation } from '@/game/data/grpdArmory';
import { MusicNowPlaying } from '@/ui/MusicNowPlaying';
import { FocusWidgetMount } from '@/ui/FocusWidgetMount';
import { TravelEncounterOverlay } from '@/ui/TravelEncounterOverlay';
import { EncounterFightOverlay } from '@/ui/EncounterFightOverlay';
import { ChoiceEventOverlay } from '@/ui/ChoiceEventOverlay';
import { CHOICE_TRIGGERS } from '@/game/data/choiceEvents';
import { eventPetFor, pickChoiceEvent } from '@/game/engine/choiceEvents';
import { eventsLeftToday } from '@/game/engine/hideoutRewards';
import { getFightStyle, type FightStyle } from '@/game/state/fightStyleSetting';
import { GoToPalette } from '@/ui/GoToPalette';
import { setCrashScreen } from '@/lib/lokCrash';
import { prefetchWhenIdle } from '@/lib/idlePrefetch';
import { SETTINGS_FOCUS_KEY } from '@/lib/jukeboxPrefs';
import { CrashRecoveryPrompt } from '@/ui/CrashRecoveryPrompt';
import { SaveGuardBanner } from '@/ui/SaveGuardBanner';
import { ListeningTracker } from '@/ui/ListeningTracker';
import { MenuDock } from '@/ui/MenuDock';
import { ScreenSlide } from '@/ui/ScreenSlide';
import { LokChatHost } from '@/ui/LokChatHost';
import { readSelectedMap } from '@/lib/selectedMap';
import { readTutorialDone, writeTutorialDone } from '@/lib/tutorial';
import { StarterLokPetEncounter } from '@/ui/StarterLokPetEncounter';
import { markOnboardingDone } from '@/lib/onboardingStore';
import { createLokPetArchiveFixtureResult } from '@/test/lokpetArchiveFixture';
import { RELIC_BY_DISCOVERY_ID } from '@/game/data/relics';
import { customMapToArea } from '@/game/data/customMaps';
import { mayhemArea, isMayhemAreaId, MAYHEM_AREA_ID, MAYHEM_DAILY_PLAYS } from '@/game/data/coinMayhem';
import { bountyHuntArea, bountyIdFromHuntArea, huntAreaId, isHuntAreaId, mayhemPlaysToday } from '@/game/data/bounties';
import { inviteDestination, parseInvite } from '../../../lib/lok-universe/src/invite';
const ArchivePanel = lazy(() => import('@/ui/ArchivePanel').then((m) => ({ default: m.ArchivePanel })));
const DirectorTerminalPanel = lazy(() => import('@/ui/DirectorTerminalPanel').then((m) => ({ default: m.DirectorTerminalPanel })));
const BestiaryPanel = lazy(() => import('@/ui/BestiaryPanel').then((m) => ({ default: m.BestiaryPanel })));
const PersonalLockerV3 = lazy(() => import('@/ui/PersonalLockerV3').then((m) => ({ default: m.PersonalLockerV3 })));
const CharacterSelect = lazy(() => import('@/ui/CharacterSelect').then((m) => ({ default: m.CharacterSelect })));
const LokShopScreen = lazy(() => import('@/ui/LokShopScreen').then((m) => ({ default: m.LokShopScreen })));
const MusicPanel = lazy(() => import('@/ui/MusicPanel').then((m) => ({ default: m.MusicPanel })));
const RunSummary = lazy(() => import('@/ui/RunSummary').then((m) => ({ default: m.RunSummary })));
const RecoveryPanel = lazy(() => import('@/ui/RecoveryPanel').then((m) => ({ default: m.RecoveryPanel })));
const VendorPanel = lazy(() => import('@/ui/VendorPanel').then((m) => ({ default: m.VendorPanel })));
const WorkshopPanel = lazy(() => import('@/ui/WorkshopPanel').then((m) => ({ default: m.WorkshopPanel })));
const SettingsPanel = lazy(() => import('@/ui/SettingsPanel').then((m) => ({ default: m.SettingsPanel })));
const PaletteGalleryPanel = lazy(() => import('@/ui/PaletteGalleryPanel').then((m) => ({ default: m.PaletteGalleryPanel })));
const SoundBoothPanel = lazy(() => import('@/ui/SoundBoothPanel').then((m) => ({ default: m.SoundBoothPanel })));
const AccountPanel = lazy(() => import('@/ui/AccountPanel').then((m) => ({ default: m.AccountPanel })));
const FeedbackPanel = lazy(() => import('@/ui/FeedbackPanel').then((m) => ({ default: m.FeedbackPanel })));
const InventoryPanel = lazy(() => import('@/ui/InventoryPanel').then((m) => ({ default: m.InventoryPanel })));
const CardShopPanel = lazy(() => import('@/ui/CardShopPanel').then((m) => ({ default: m.CardShopPanel })));
const WeaponBansScreen = lazy(() => import('@/ui/WeaponBansScreen').then((m) => ({ default: m.WeaponBansScreen })));
const GrpdArmoryScreen = lazy(() => import('@/ui/GrpdArmoryScreen').then((m) => ({ default: m.GrpdArmoryScreen })));
const ThreatMatrixScreen = lazy(() => import('@/ui/ThreatMatrixScreen').then((m) => ({ default: m.ThreatMatrixScreen })));
const LokPetBattleScreen = lazy(() => import('@/ui/LokPetBattleScreen').then((m) => ({ default: m.LokPetBattleScreen })));
const DustMiteRancherPanel = lazy(() => import('@/ui/DustMiteRancherPanel').then((m) => ({ default: m.DustMiteRancherPanel })));
const MapBuilder = lazy(() => import('@/ui/MapBuilder').then((m) => ({ default: m.MapBuilder })));
const SectorCommandScreen = lazy(() => import('@/ui/SectorCommandScreen').then((m) => ({ default: m.SectorCommandScreen })));
const ArenaSetupScreen = lazy(() => import('@/ui/ArenaSetupScreen').then((m) => ({ default: m.ArenaSetupScreen })));
const ArenaJoinScreen = lazy(() => import('@/ui/ArenaJoinScreen').then((m) => ({ default: m.ArenaJoinScreen })));
const CrewRunScreen = lazy(() => import('@/game/CrewRunScreen').then((m) => ({ default: m.CrewRunScreen })));
const ArenaScreen = lazy(() => import('@/game/ArenaScreen').then((m) => ({ default: m.ArenaScreen })));
const RunSetupScreen = lazy(() => import('@/ui/RunSetupScreen').then((m) => ({ default: m.RunSetupScreen })));
const AreaSelect = lazy(() => import('@/ui/AreaSelect').then((m) => ({ default: m.AreaSelect })));
const JukeboxRoom = lazy(() => import('@/ui/JukeboxRoom'));
const StudioScreen = lazy(() => import('@/ui/StudioScreen').then(m => ({ default: m.StudioScreen })));
const RunScreen = lazy(() => import('@/game/RunScreen').then(m => ({ default: m.RunScreen })));
const LokDropScreen = lazy(() => import('@/party/LokDropScreen').then((m) => ({ default: m.LokDropScreen })));
const WeaponTrainingArenaScreen = lazy(() => import('@/ui/WeaponTrainingArenaScreen').then(m => ({ default: m.WeaponTrainingArenaScreen })));

const queryClient = new QueryClient();

/** Full-screen moments where a persistent menu would intrude. */
const DOCK_HIDDEN_SCREENS = ['lok-party', 'jukebox', 'intro', 'photosensitivity-notice', 'starter-lokpet-encounter', 'run-setup', 'run', 'arena', 'crew-run', 'arena-setup', 'arena-join', 'summary', 'studio', 'map-editor', 'sector-command', 'lokpet-battle', 'weapon-training-arena'];

/** Screens with no payload that browser Back may return to. */
const HISTORY_SCREENS = new Set(['intro', 'hub', 'roster', 'areas', 'bestiary', 'archive', 'music', 'studio', 'locker', 'recovery', 'vendor', 'workshop', 'card-shop', 'inventory', 'lok-shop', 'weapon-bans', 'jukebox', 'settings', 'palette-store', 'sound-booth', 'account', 'feedback', 'weapon-training-arena']);

type Screen =
  | { name: 'intro' }
  | { name: 'photosensitivity-notice' }
  | { name: 'starter-lokpet-encounter' }
  | { name: 'hub' }
  | { name: 'rooms' }
  | { name: 'roster' }
  | { name: 'areas' }
  | { name: 'bestiary' }
  | { name: 'archive'; variantId?: string; chapter?: string; updateVersion?: string }
  | { name: 'music' }
  | { name: 'studio' }
  | { name: 'locker' }
  | { name: 'recovery' }
  | { name: 'vendor'; initialCategory?: VendorItemCategory }
  | { name: 'workshop' }
  | { name: 'inventory' }
  | { name: 'card-shop'; tab?: 'sleeve' | 'binder' | 'singles' }
  | { name: 'lok-shop' }
  | { name: 'weapon-bans' }
  | { name: 'jukebox' }
  | { name: 'grpd-armory' }
  | { name: 'settings' }
  | { name: 'palette-store' }
  | { name: 'sound-booth' }
  | { name: 'account' }
  | { name: 'feedback' }
  | { name: 'threat-matrix' }
  | { name: 'director-terminal' }
  | { name: 'dust-mite-rancher' }
  | { name: 'frog-ranch' }
  | { name: 'map-editor' }
  | { name: 'sector-command' }
  | { name: 'lokpet-battle'; initialTab?: 'league' | 'sparring' | 'kennel' }
  | { name: 'weapon-training-arena' }
  | { name: 'lok-party' }
  | { name: 'arena-setup' }
  | { name: 'arena-join'; initialCode?: string }
  | { name: 'arena'; area: AreaDef; seats: ArenaSeat[]; net?: ArenaNetRole }
  | { name: 'crew-run'; role: 'host' | 'guest'; crewId: string; characterId: string; areaId?: string }
  | { name: 'run-setup'; areaId?: string; challengeIds?: string[]; seed?: number; episodeId?: string; missionId?: string; destination: 'run' | 'hub' }
  | { name: 'run'; areaId: string; challengeIds?: string[]; seed?: number; episodeId?: string; missionId?: string; tutorial?: boolean }
  | { name: 'summary'; result: RunResult };

/** A choice event waiting on the player (from a trigger, a prop or the "something is happening" chip). */
interface PendingChoiceEvent {
  eventId: string;
  petId?: string;
  propId?: string;
  /** Runs once the scene is closed; for a trigger this is the navigation it interrupted. */
  onResolved: () => void;
}

/** Session-only breather between choice events, like the one travel fights have. */
const CHOICE_EVENT_COOLDOWN_MS = 60_000;

interface PendingTravelEncounter {
  opponent: ResolvedTravelEncounterOpponent;
  rng: () => number;
  label: string;
  /** Read once when the encounter starts, so flipping the setting never swaps a fight mid-round. */
  fightStyle: FightStyle;
  /** The navigation that was intercepted; run once the popup resolves (win/lose/flee). */
  onResolved: () => void;
}

/**
 * Lets a screen be opened directly (e.g. `?screen=areas`) so any part of the
 * game can be reached without replaying progress. Only honoured in dev.
 */
const RESUME_SCREENS = new Set(['hub', 'roster', 'areas', 'bestiary', 'archive', 'music', 'studio', 'recovery', 'vendor', 'workshop', 'card-shop', 'inventory', 'weapon-bans', 'settings', 'account', 'feedback']);

/** After the automatic reload that picks up a new build, return to where the player was (never the title screen). */
function resumeScreen(): Screen | null {
  try {
    const raw = window.sessionStorage.getItem('survivor616.reload-resume');
    if (!raw) return null;
    window.sessionStorage.removeItem('survivor616.reload-resume');
    const saved = JSON.parse(raw) as { screen?: string; at?: number };
    if (!saved.screen || !saved.at || Date.now() - saved.at > 20_000) return null;
    if (saved.screen === 'run') {
      const run = readPendingRun(window.sessionStorage.getItem('survivor616.pending-run'));
      return run ? { name: 'run', ...run } : { name: 'areas' };
    }
    return RESUME_SCREENS.has(saved.screen) ? ({ name: saved.screen } as Screen) : null;
  } catch {
    return null;
  }
}

/** Set when a link (`?hall=lok`, used by the Queens N Kings door) asks to land in the Lok hall. */
let deepLinkRoom: 'hall.lok' | null = null;

/** `?screen=card-shop`: the GSix LokDex sends collectors straight to the card shop, in every build. */
const wantsCardShop = () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('screen') === 'card-shop';

function initialScreen(): Screen {
  if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('hall') === 'lok') {
    deepLinkRoom = 'hall.lok';
    return { name: 'rooms' };
  }
  if (typeof window !== 'undefined') {
    const resumed = resumeScreen();
    if (resumed) return resumed;
  }
  // `?room=CODE` is the shareable arena-invite link -- honoured in every
  // build (not dev-only like the rest of this function), since it's how a
  // friend actually joins a LokSurvivorArena online room.
  // Any Lok invite link (`?go=room.CODE`, or the older `?room=CODE`): a room opens the
  // join screen; a mode only Queens N Kings has hops to that game with the same code.
  if (typeof window !== 'undefined') {
    const invite = parseInvite(window.location.search, 'survivor');
    if (invite) {
      const where = inviteDestination(invite, 'survivor');
      if (where.action === 'redirect') window.location.replace(where.url);
      else if (where.mode === 'room-join' && where.code) return { name: 'arena-join', initialCode: where.code };
    }
  }
  // Hidden preview of the Jukebox Room (`?jukebox`), honoured in every build
  // so it can be tried before the Arcade Box is found.
  if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('jukebox')) {
    return { name: 'jukebox' };
  }
  if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('screen') === 'lok-party') {
    return { name: 'lok-party' };
  }
  if (import.meta.env.DEV && typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const requested = params.get('screen');
    const areaId = params.get('area');
    if (requested === 'run' && areaId) return { name: 'run', areaId, ...(params.get('tutorial') === '1' ? { tutorial: true } : {}) };
    if (requested === 'summary' && params.get('fixture') === 'lokpet-archive') {
      return { name: 'summary', result: createLokPetArchiveFixtureResult() };
    }
    if (requested === 'run-setup') return { name: 'run-setup', destination: 'hub' };
    if (requested === 'lokpet-battle') return { name: 'lokpet-battle' };
    if (requested === 'weapon-training-arena') return { name: 'weapon-training-arena' };
    if (requested === 'starter-lokpet-encounter') return { name: 'starter-lokpet-encounter' };
    if (
      requested === 'hub' ||
      requested === 'roster' ||
      requested === 'areas' ||
      requested === 'bestiary' ||
      requested === 'archive' ||
      requested === 'music' ||
      requested === 'studio' ||
      requested === 'recovery' ||
      requested === 'vendor' ||
      requested === 'workshop' ||
      requested === 'card-shop' ||
      requested === 'inventory' ||
      requested === 'weapon-bans' ||
      requested === 'grpd-armory' ||
      requested === 'frog-ranch' ||
      requested === 'settings' ||
      requested === 'palette-store' ||
      requested === 'account' ||
      requested === 'feedback' ||
      requested === 'threat-matrix' ||
      requested === 'director-terminal'
    ) {
      return { name: requested };
    }
    if (requested === 'sector-command') return { name: 'sector-command' };
  }
  if (wantsCardShop() && photosensitivityNoticeHidden()) return { name: 'card-shop' };
  // Lok Services, GSIX, then this notice, then the title screen.
  return photosensitivityNoticeHidden() ? { name: 'intro' } : { name: 'photosensitivity-notice' };
}

function Game() {
  useEffect(() => { void restoreStudioAppearances().catch(() => {}); }, []);
  const { meta, markOnboarded, selectedCharacter, completeRun, completeSectorMission, enterHideout, unlockedAreas, unlockedRooms } = useMeta();
  const [screen, setScreen] = useState<Screen>(() => initialScreen());
  // True while the notice is the opening screen: Continue then leads to the title, not into the hideout.
  const [beforeTitle, setBeforeTitle] = useState(() => screen.name === 'photosensitivity-notice');
  useEffect(() => { setReportScreen(screen.name); return setCrashScreen(screen.name); }, [screen.name]);
  // On the hub, quietly load the screens most likely to be opened next (skipped while saving power).
  const onHub = screen.name === 'hub';
  useEffect(() => {
    if (!onHub) return undefined;
    return prefetchWhenIdle([
      () => import('@/ui/SettingsPanel'),
      () => import('@/ui/CharacterSelect'),
      () => import('@/ui/RunSetupScreen'),
      () => import('@/ui/CardShopPanel'),
      () => import('@/ui/MusicPanel'),
      () => import('@/ui/VendorPanel'),
      () => import('@/game/RunScreen'),
    ]);
  }, [onHub]);
  const chromeLayout = useUiChromeLayout();
  const looksReturnRef = useRef<Screen | null>(null);
  const screenRef = useRef<Screen>(screen);
  const [roomId, setRoomId] = useState('main-floor');
  const [travelEncounter, setTravelEncounter] = useState<PendingTravelEncounter | null>(null);
  const [choiceEvent, setChoiceEvent] = useState<PendingChoiceEvent | null>(null);
  const sfx = useSfxPlayer(getActiveSoundPackStyle(meta.activeSoundPackId), meta.sfxEnabled);
  const { earn: earnLokTokens } = useLokEconomy();

  const fromRoomsRef = useRef(false);
  const roomRef = useRef<'room.616' | 'hall.lok'>(deepLinkRoom ?? 'room.616');

  const goHub = useCallback(() => {
    sfx.play('uiNav');
    enterHideout();
    // Daily cap of 1 (per lok_earn_rules) makes repeat hub visits the same
    // day a safe no-op server-side; the date-scoped idemKey below just keeps
    // the ledger's ref readable, it isn't what prevents double-crediting.
    earnLokTokens('daily_login', { refType: 'day', refId: new Date().toISOString().slice(0, 10) });
    if (fromRoomsRef.current) { setScreen({ name: 'rooms' }); return; }
    setScreen({ name: 'hub' });
  }, [enterHideout, sfx, earnLokTokens]);

  const openLooks = useCallback(() => {
    looksReturnRef.current = screen;
    setScreen({ name: 'run-setup', destination: 'hub' });
  }, [screen]);

  const returnFromLooks = useCallback(() => {
    const previous = looksReturnRef.current;
    looksReturnRef.current = null;
    if (previous) setScreen(previous);
    else goHub();
  }, [goHub]);

  /** A hunt map for a bounty that is still open (the same rule for the run and its summary/retry). */
  const huntAreaFor = useCallback((areaId: string) => {
    if (isMayhemAreaId(areaId)) return mayhemPlaysToday(meta.bountyState, Date.now()) < MAYHEM_DAILY_PLAYS ? mayhemArea() : undefined;
    if (!isHuntAreaId(areaId)) return undefined;
    const b = meta.bountyState.list.find((x) => x.id === bountyIdFromHuntArea(areaId) && x.status === 'active' && Date.now() <= x.expiresAt);
    return (b && bountyHuntArea(b)) ?? undefined;
  }, [meta.bountyState]);

  const prepareRun = useCallback((run: Omit<Extract<Screen, { name: 'run' }>, 'name'>) => {
    // Looks & LokPets is a persistent preference surface, not a mandatory
    // pre-match interruption. The floating hideout control can reopen it.
    try {
      window.sessionStorage.setItem('survivor616.pending-run', JSON.stringify(run));
    } catch {
      /* resume just falls back to the map list */
    }
    sfx.play('uiNav');
    setScreen({ name: 'run', ...run });
  }, [sfx]);

  const openPanel = useCallback((panel: HubPanel) => {
    sfx.play('uiNav');
    fromRoomsRef.current = false;
    switch (panel) {
      case 'runs':
        setScreen({ name: 'areas' });
        break;
      case 'roster':
        setScreen({ name: 'roster' });
        break;
      case 'bestiary':
        setScreen({ name: 'bestiary' });
        break;
      case 'unlocks':
        setScreen({ name: 'archive' });
        break;
      case 'music':
        setScreen({ name: 'music' });
        break;
      case 'studio':
        setScreen({ name: 'studio' });
        break;
      case 'locker':
        setScreen({ name: 'locker' });
        break;
      case 'recovery':
        setScreen({ name: 'recovery' });
        break;
      case 'vendor':
        setScreen({ name: 'vendor' });
        break;
      case 'kennel':
        setScreen({ name: 'vendor', initialCategory: 'lokpet' });
        break;
      case 'workshop':
        setScreen({ name: 'workshop' });
        break;
      case 'card-shop':
        setScreen({ name: 'card-shop' });
        break;
      case 'lok-shop':
        setScreen({ name: 'lok-shop' });
        break;
      case 'weapon-bans':
        setScreen({ name: 'weapon-bans' });
        break;
      case 'jukebox':
        setScreen({ name: 'jukebox' });
        break;
      case 'grpd-armory':
        setScreen({ name: 'grpd-armory' });
        break;
      case 'settings':
        setScreen({ name: 'settings' });
        break;
      case 'palette-store':
        setScreen({ name: 'palette-store' });
        break;
      case 'sound-booth':
        setScreen({ name: 'sound-booth' });
        break;
      case 'account':
        setScreen({ name: 'account' });
        break;
      case 'feedback':
        setScreen({ name: 'feedback' });
        break;
      case 'threat-matrix':
        setScreen({ name: 'threat-matrix' });
        break;
      case 'dust-mite-rancher':
        setScreen({ name: 'dust-mite-rancher' });
        break;
      case 'frog-ranch':
        setScreen({ name: 'frog-ranch' });
        break;
      case 'director-terminal':
        setScreen({ name: 'director-terminal' });
        break;
    }
  }, [sfx]);

  const handleFinish = useCallback(
    (result: RunResult) => {
      // Bookkeeping must never strand the player on the closing screen: if any step throws, still show the summary.
      const fatigueBefore = meta.fatigueByCharacter[result.characterId] ?? 0;
      const fatigueAfter = Math.min(MAX_FATIGUE_PCT, fatigueBefore + FATIGUE_PER_RUN_PCT);
      const dailyContracts = advanceDailyContracts(
        {
          dayKey: meta.dailyContractDayKey,
          progressById: meta.dailyContractProgressById,
          completedIds: meta.completedDailyContractIds,
        },
        result,
      );
      let resultWithFatigue: RunResult = result;
      try {
      resultWithFatigue = {
        ...result,
        fieldCreatureSeed: result.cleared && !result.missionId && !meta.clearedAreaIds.includes(result.areaId)
          ? `field:${result.areaId}`
          : undefined,
        fatigueAddedPct: fatigueAfter - fatigueBefore,
        fatigueAfterPct: fatigueAfter,
        lokPetDiscoveries: getLokPetDiscoveries(meta.lokPetCatalog, result.lokPets),
        newlyDiscoveredRelicIds: result.cleared && result.discoveryId && RELIC_BY_DISCOVERY_ID[result.discoveryId] &&
          !meta.knownRelicIds.includes(RELIC_BY_DISCOVERY_ID[result.discoveryId]!.id)
          ? [RELIC_BY_DISCOVERY_ID[result.discoveryId]!.id]
          : [],
        completedDailyContracts: dailyContracts.completed.map((contract) => ({
          id: contract.id,
          name: contract.name,
          rewardCred: contract.rewardCred,
          rewardTokens: contract.rewardTokens,
          rewardKeys: contract.rewardKeys,
        })),
      };
      completeRun(resultWithFatigue);
      // Campaign credit follows the mission's own objectives, not the run's
      // generic `cleared` -- otherwise idling out the clock banks the mission.
      if (result.missionId && result.missionComplete) completeSectorMission(result.missionId);

      const runRef = { refType: 'run', refId: `${result.areaId}-${Date.now()}` };
      earnLokTokens('run_complete', runRef);
      if (result.cleared) earnLokTokens('area_cleared', runRef);
      const killedBoss = Object.keys(result.killsByEnemy).some(
        (enemyId) => getEnemy(enemyId).family === 'Boss',
      );
      if (killedBoss) earnLokTokens('boss_kill', runRef);
      } catch (error) {
        console.error('run bookkeeping failed', error);
      }

      setScreen({ name: 'summary', result: resultWithFatigue });
    },
    [completeRun, completeSectorMission, meta.fatigueByCharacter, meta.knownRelicIds, earnLokTokens],
  );

  const lastTravelEncounterAtRef = useRef(0);
  const lastChoiceEventAtRef = useRef(0);

  /** Starts a travel fight when one fires; returns whether it did. */
  const tryTravelFight = useCallback(
    (source: TravelEncounterSource, targetRoomId: string | undefined, proceed: () => void): boolean => {
      // Never ambush a brand-new player before they've finished a real run
      // and learned the basics, and never fire back-to-back within a
      // session -- both gaps in the original v1 rollout.
      if (
        !meta.travelEncountersEnabled ||
        meta.totalRuns < TRAVEL_ENCOUNTER_MIN_TOTAL_RUNS ||
        Date.now() - lastTravelEncounterAtRef.current < TRAVEL_ENCOUNTER_COOLDOWN_MS
      ) {
        return false;
      }
      const trigger = TRAVEL_ENCOUNTER_TRIGGERS.find(
        (candidate) => candidate.source === source && (source !== 'hub-room' || candidate.roomId === targetRoomId),
      );
      if (!trigger || Math.random() >= trigger.chance) return false;
      lastTravelEncounterAtRef.current = Date.now();
      const rng = createRng(Date.now());
      const opponent = resolveTravelEncounterOpponent(pickTravelEncounterOpponent(rng), rng);
      setTravelEncounter({ opponent, rng, label: trigger.label, fightStyle: getFightStyle(), onResolved: proceed });
      return true;
    },
    [meta.travelEncountersEnabled, meta.totalRuns],
  );

  /**
   * Offers a choice event on the same navigation points as the travel fights (never both for one
   * move). It has its own switch in Settings, its own session breather and a daily limit, and a
   * missed or closed scene costs nothing.
   */
  const tryChoiceEvent = useCallback(
    (source: TravelEncounterSource, targetRoomId: string | undefined, proceed: () => void): boolean => {
      const now = Date.now();
      if (
        meta.hideoutChoiceEvents === 'off' ||
        meta.totalRuns < TRAVEL_ENCOUNTER_MIN_TOTAL_RUNS ||
        now - lastChoiceEventAtRef.current < CHOICE_EVENT_COOLDOWN_MS ||
        eventsLeftToday(meta.hideoutLedger, now) <= 0
      ) {
        return false;
      }
      const trigger = CHOICE_TRIGGERS.find(
        (candidate) => candidate.source === source && (source !== 'hub-room' || candidate.roomId === targetRoomId),
      );
      if (!trigger || Math.random() >= trigger.chance * (meta.hideoutChoiceEvents === 'quiet' ? 0.4 : 1)) return false;
      const pet = eventPetFor(meta);
      const picked = pickChoiceEvent(trigger.pool, meta.hideoutClaims, { now, pet }, Math.random);
      if (!picked) return false;
      lastChoiceEventAtRef.current = now;
      setChoiceEvent({ eventId: picked.id, petId: pet?.id, onResolved: proceed });
      return true;
    },
    [meta],
  );

  const attemptTravelEncounter = useCallback(
    (source: TravelEncounterSource, targetRoomId: string | undefined, proceed: () => void) => {
      if (tryTravelFight(source, targetRoomId, proceed)) return;
      if (tryChoiceEvent(source, targetRoomId, proceed)) return;
      proceed();
    },
    [tryTravelFight, tryChoiceEvent],
  );

  // Browser/OS Back support: screens without a payload get a history entry, so Back walks the
  // player through the menus they visited instead of leaving the site. Screens that carry
  // state (a run in progress, a summary) are never re-entered from history.
  const lastPushedScreen = useRef<string | null>(null);
  useEffect(() => {
    const onPop = (event: PopStateEvent) => {
      const name = (event.state as { screen?: string } | null)?.screen;
      lastPushedScreen.current = name ?? null;
      if (screenRef.current.name === 'run' || screenRef.current.name === 'arena' || screenRef.current.name === 'crew-run') {
        // Never abandon a live run on a stray Back press.
        window.history.pushState({ screen: screenRef.current.name }, '');
        return;
      }
      if (name && HISTORY_SCREENS.has(name)) setScreen({ name } as Screen);
      else if (name === 'photosensitivity-notice' || name === 'starter-lokpet-encounter') {
        // One-time screens are not places to return to: Back from the hideout lands on the title screen.
        setScreen({ name: 'intro' });
      } else if (name === undefined) goHub();
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [goHub]);
  useEffect(() => {
    screenRef.current = screen;
    setReportScreen(screen.name);
    setCrashScreen(screen.name);
    if (lastPushedScreen.current === screen.name) return;
    const isFirst = lastPushedScreen.current === null;
    lastPushedScreen.current = screen.name;
    // The first screen replaces the entry the browser opened with, so Back from the title leaves the site.
    if (isFirst) window.history.replaceState({ screen: screen.name }, '');
    else window.history.pushState({ screen: screen.name }, '');
  }, [screen]);

  const unlockedFeatures = useMemo(() => new Set<string>(unlockedRooms.flatMap((room) => room.features)), [unlockedRooms]);
  const goToScreen = useCallback(
    (id: string) => {
      sfx.play('uiNav');
      if (id === 'hub') goHub();
      else if (id === 'looks') openLooks();
      else if (id === 'areas') setScreen({ name: 'areas' });
      else setScreen({ name: id } as Screen);
    },
    [goHub, openLooks, sfx],
  );

  /** Head out from the nav bar: straight into the selected map, or the map list when none is picked. */
  const headOut = useCallback(() => {
    sfx.play('uiNav');
    const id = readSelectedMap();
    const playable = id && (unlockedAreas.some((area) => area.id === id) || meta.customMaps.some((map) => map.id === id));
    if (playable) attemptTravelEncounter('run-launch', undefined, () => prepareRun({ areaId: id, challengeIds: [] }));
    else setScreen({ name: 'areas' });
  }, [attemptTravelEncounter, meta.customMaps, prepareRun, sfx, unlockedAreas]);

  /** Where the title screen leads once the player is ready: the starter pet meeting, or the hideout. */
  function enterAfterIntro() {
    if (!meta.starterLokPetOnboardingComplete && meta.totalRuns === 0 && meta.savedLokPets.length === 0) {
      setScreen({ name: 'starter-lokpet-encounter' });
    } else {
      goHub();
    }
  }

  function renderScreen(): ReactNode {
  switch (screen.name) {
    case 'intro':
      return (
        <IntroScreen
          onBegin={() => {
            markOnboarded();
            // The Outside-the-hideout scene always follows the intro; the photosensitivity notice comes right after it, just before the hideout.
            requestHideoutArrival();
            // A brand-new player meets their starter LokPet first, so the notice goes right here, straight after the title screen.
            // Everyone else sees it in the hideout flow, with their own operator and LokPets faintly behind it.
            const newPlayer = !meta.starterLokPetOnboardingComplete && meta.totalRuns === 0 && meta.savedLokPets.length === 0;
            if (newPlayer && !photosensitivityNoticeHidden() && !photosensitivityNoticeSeenThisSession()) setScreen({ name: 'photosensitivity-notice' });
            else enterAfterIntro();
          }}
          onSignIn={() => {
            markOnboarded();
            setScreen({ name: 'account' });
          }}
        />
      );

    case 'photosensitivity-notice':
      return <PhotosensitivityNotice onContinue={beforeTitle ? () => { setBeforeTitle(false); setScreen(wantsCardShop() ? { name: 'card-shop' } : { name: 'intro' }); } : enterAfterIntro} />;

    case 'starter-lokpet-encounter':
      return (
        <StarterLokPetEncounter
          onEnterHideout={() => {
            writeTutorialDone();
            markOnboardingDone({ id: 'first-packs', version: 1 }); // the skip route lands in the card shop, so the packs step is already met
            enterHideout();
            setScreen({ name: 'card-shop' });
          }}
          onStartTutorial={
            readTutorialDone()
              ? undefined
              : () => {
                  // First real match: Monroe Strip with guided cards and the player's graphics preference.
                  enterHideout();
                  prepareRun({ areaId: 'monroe-strip', challengeIds: [], tutorial: true });
                }
          }
        />
      );

    case 'rooms':
      return (
        <RoomWorld
          character={selectedCharacter}
          initialRoom={roomRef.current}
          onRoomChange={(r) => { roomRef.current = r; }}
          onOpenPanel={(p) => { openPanel(p as HubPanel); fromRoomsRef.current = true; }}
          onExit={() => { fromRoomsRef.current = false; roomRef.current = 'room.616'; setScreen({ name: 'hub' }); }}
        />
      );

    case 'hub':
      return (
        <HubScreen
          onOpenRooms={() => { fromRoomsRef.current = true; setScreen({ name: 'rooms' }); }}
          onPromo={(target) => {
            sfx.play('uiNav');
            switch (target.screen) {
              case 'update': setScreen({ name: 'archive', chapter: 'updates', updateVersion: target.version }); break;
              case 'card-shop': setScreen({ name: 'card-shop', tab: target.tab }); break;
              case 'lok-shop': setScreen({ name: 'lok-shop' }); break;
              case 'palette-store': setScreen({ name: 'palette-store' }); break;
              case 'account': setScreen({ name: 'account' }); break;
            }
          }}
          roomId={roomId}
          onChangeRoom={(nextRoomId) => {
            if (nextRoomId === 'the-storefront') {
              attemptTravelEncounter('hub-room', nextRoomId, () => {
                sfx.play('uiNav');
                setScreen({ name: 'card-shop' });
              });
              return;
            }
            if (nextRoomId === 'studio-28') {
              attemptTravelEncounter('hub-room', nextRoomId, () => {
                sfx.play('uiNav');
                setScreen({ name: 'weapon-bans' });
              });
              return;
            }
            if (nextRoomId === 'jukebox-room') {
              attemptTravelEncounter('hub-room', nextRoomId, () => {
                sfx.play('uiNav');
                setScreen({ name: 'jukebox' });
              });
              return;
            }
            attemptTravelEncounter('hub-room', nextRoomId, () => { sfx.play('uiNav'); setRoomId(nextRoomId); });
          }}
          onOpen={openPanel}
          onOpenMapEditor={() => setScreen({ name: 'map-editor' })}
          onOpenSectorCommand={() => setScreen({ name: 'sector-command' })}
          onOpenLokPetBattle={() => setScreen({ name: 'lokpet-battle' })}
          onOpenTrainingArena={() => setScreen({ name: 'weapon-training-arena' })}
          onOpenLokParty={() => setScreen({ name: 'lok-party' })}
          onOpenArena={() => setScreen({ name: 'arena-setup' })}
          onOpenRunSetup={openLooks}
          onStartChoiceEvent={(eventId, propId) => {
            lastChoiceEventAtRef.current = Date.now();
            setChoiceEvent({ eventId, propId, petId: eventPetFor(meta)?.id, onResolved: () => undefined });
          }}
          onBack={() => setScreen({ name: 'intro' })}
        />
      );

    case 'lokpet-battle':
      return <LokPetBattleScreen onReturnToHub={goHub} initialTab={screen.initialTab} />;

    case 'lok-party':
      return (
        <Suspense fallback={<div className="min-h-dvh bg-[#07061a]" />}>
          <LokDropScreen onBack={goHub} />
        </Suspense>
      );

    case 'weapon-training-arena':
      return (
        <Suspense fallback={<div className="grid min-h-dvh place-items-center bg-black font-mono text-xs uppercase tracking-[.25em] text-cyan-200">Opening the training chamber…</div>}>
          <WeaponTrainingArenaScreen onBack={goHub} />
        </Suspense>
      );

    case 'arena-setup':
      return (
        <ArenaSetupScreen
          onBack={goHub}
          onLaunch={(area, seats, net) => setScreen({ name: 'arena', area, seats, net })}
          onJoinOnline={() => setScreen({ name: 'arena-join' })}
        />
      );

    case 'arena-join':
      return (
        <ArenaJoinScreen
          initialCode={screen.initialCode}
          onBack={goHub}
          onLaunch={(area, seats, net) => setScreen({ name: 'arena', area, seats, net })}
        />
      );

    case 'crew-run':
      return <CrewRunScreen role={screen.role} crewId={screen.crewId} characterId={screen.characterId} areaId={screen.areaId} onExit={goHub} />;

    case 'arena':
      return <ArenaScreen area={screen.area} seats={screen.seats} net={screen.net} onExit={goHub} />;

    case 'sector-command':
      return (
        <SectorCommandScreen
          onBack={goHub}
          onLaunch={(missionId) => prepareRun({ areaId: missionId, missionId })}
        />
      );

    case 'map-editor':
      return <MapBuilder onBack={goHub} onLaunch={(mapId) => prepareRun({ areaId: mapId })} />;

    case 'roster':
      return (
        <CharacterSelect
          onBack={goHub}
          onConfirm={() => setScreen({ name: 'areas' })}
          onLaunchEpisode={(episodeId, areaId) => prepareRun({ areaId, episodeId })}
        />
      );

    case 'areas':
      return (
        <AreaSelect
          onBack={goHub}
          onLaunch={(areaId, challengeIds, seed) =>
            attemptTravelEncounter('run-launch', undefined, () => prepareRun({ areaId, challengeIds, seed }))
          }
        />
      );

    case 'run-setup':
      return (
        <RunSetupScreen
          intent={screen.destination === 'run' ? 'launch' : 'manage'}
          areaId={screen.areaId}
          challengeIds={screen.challengeIds}
          onBack={screen.destination === 'hub' ? returnFromLooks : goHub}
          onComplete={() => {
            if (screen.destination === 'hub' || !screen.areaId) {
              returnFromLooks();
              return;
            }
            prepareRun({ areaId: screen.areaId, challengeIds: screen.challengeIds, seed: screen.seed, episodeId: screen.episodeId, missionId: screen.missionId });
          }}
        />
      );

    case 'bestiary':
      return <BestiaryPanel onBack={goHub} />;

    case 'locker':
      return <PersonalLockerV3 onBack={goHub} />;

    case 'archive':
      return <ArchivePanel onBack={goHub} focusVariantId={screen.variantId} initialChapter={screen.chapter} focusUpdateVersion={screen.updateVersion} />;

    case 'music':
      return <MusicPanel onBack={goHub} />;

    case 'studio':
      return (
        <Suspense fallback={<div style={{ padding: '2rem', textAlign: 'center' }}>Loading studio...</div>}>
          <StudioScreen onBack={goHub} />
        </Suspense>
      );

    case 'recovery':
      return <RecoveryPanel onBack={goHub} />;

    case 'vendor':
      return <VendorPanel initialCategory={screen.initialCategory} onBack={goHub} onOpenThreatMatrix={() => setScreen({ name: 'threat-matrix' })} />;

    case 'workshop':
      return <WorkshopPanel onBack={goHub} />;

    case 'inventory':
      return <InventoryPanel onBack={goHub} onOpenCardShop={() => setScreen({ name: 'card-shop' })} />;

    case 'card-shop':
      return <CardShopPanel onBack={goHub} initialTab={screen.tab} onSignIn={() => setScreen({ name: 'account' })} />;

    case 'lok-shop':
      return <LokShopScreen onBack={goHub} onOpenCosmetics={() => setScreen({ name: 'palette-store' })} onSignIn={() => setScreen({ name: 'account' })} />;

    case 'weapon-bans':
      return <WeaponBansScreen onBack={goHub} />;

    case 'jukebox':
      return (
        <Suspense fallback={null}>
          <JukeboxRoom
            onClose={goHub}
            onOpenMusic={() => goToScreen('music')}
            onOpenSettings={() => {
              try {
                window.sessionStorage.setItem(SETTINGS_FOCUS_KEY, 'settings-jukebox');
              } catch {
                /* storage blocked */
              }
              goToScreen('settings');
            }}
          />
        </Suspense>
      );

    case 'grpd-armory':
      return <GrpdArmoryScreen onBack={() => { setRoomId(grpdArmoryLocation(meta.grpdArmoryAnchor, unlockedRooms.some((room) => room.id === 'grpd-station')) === 'hideout' ? 'main-floor' : 'grpd-station'); goHub(); }} />;

    case 'settings':
      return <SettingsPanel onBack={goHub} onOpenScreen={goToScreen} />;

    case 'palette-store':
      return <PaletteGalleryPanel onBack={goHub} onSignIn={() => setScreen({ name: 'account' })} />;

    case 'sound-booth':
      return <SoundBoothPanel onBack={goHub} />;

    case 'account':
      return <AccountPanel onBack={goHub} />;

    case 'feedback':
      return <FeedbackPanel onBack={goHub} />;

    case 'threat-matrix':
      return <ThreatMatrixScreen onBack={goHub} />;

    case 'dust-mite-rancher':
      return <DustMiteRancherPanel onBack={goHub} onOpenLokPetBattle={() => setScreen({ name: 'lokpet-battle' })} />;

    case 'frog-ranch':
      return <DustMiteRancherPanel initialCategory="frogs" onBack={goHub} onOpenLokPetBattle={() => setScreen({ name: 'lokpet-battle' })} />;

    case 'director-terminal':
      return <DirectorTerminalPanel onBack={goHub} />;

    case 'run':
      {
        const customMap = meta.customMaps.find((map) => map.id === screen.areaId);
        const huntArea = huntAreaFor(screen.areaId);
        if ((screen.areaId.startsWith('custom-') && !customMap) || ((isHuntAreaId(screen.areaId) || isMayhemAreaId(screen.areaId)) && !huntArea)) {
          return <AreaSelect onBack={goHub} onLaunch={(areaId, challengeIds, seed) => prepareRun({ areaId, challengeIds, seed })} />;
        }
        return (
          <Suspense fallback={<div className="grid min-h-dvh place-items-center bg-black font-mono text-xs uppercase tracking-[0.25em] text-blue-200">Loading block…</div>}>
            <RunScreen
              key={`${screen.areaId}-${selectedCharacter.id}-${screen.episodeId ?? 'standard'}-${(screen.challengeIds ?? []).join('-')}-${screen.seed ?? 'own'}`}
              areaId={screen.areaId}
              areaOverride={huntArea ?? (customMap ? customMapToArea(customMap) : undefined)}
              missionId={screen.missionId}
              characterId={selectedCharacter.id}
              challengeIds={screen.challengeIds}
              seed={screen.seed}
              episodeId={screen.episodeId}
              startingWeaponLevel={startingWeaponLevel(meta)}
              utilityRewardMultiplier={rewardCredMultiplier(meta)}
              physicsObjectClicksEnabled={meta.physicsObjectClicksEnabled}
              tutorial={screen.tutorial}
              onTutorialDone={writeTutorialDone}
              onAbort={() => {
                if (screen.tutorial) writeTutorialDone();
                goHub();
              }}
              onFinish={(result) => {
                if (screen.tutorial) writeTutorialDone();
                handleFinish(result);
              }}
            />
          </Suspense>
        );
      }

    case 'summary': {
      // If the run unlocked the next district, retry should still work.
      const mission = screen.result.missionId ? SECTOR_MISSIONS_BY_ID[screen.result.missionId] : undefined;
      const missionMap = mission ? SECTOR_MAPS_BY_ID[mission.mapId] : undefined;
      const canRetry = Boolean(missionMap) || unlockedAreas.some((a) => a.id === screen.result.areaId) || huntAreaFor(screen.result.areaId) !== undefined ||
        meta.customMaps.some((map) => map.id === screen.result.areaId);
      // Offer the next map beside Run it back (toggle: Settings > Gameplay > Next map offer).
      const nextMap =
        getOfferNextMap() && !screen.result.missionId && !screen.result.episode && !meta.customMaps.some((map) => map.id === screen.result.areaId)
          ? nextMapAfter(screen.result.areaId, AREAS, unlockedAreas, meta.clearedAreaIds)
          : null;
      return (
        <RunSummary
          result={screen.result}
          nextMap={nextMap ? { name: nextMap.name, onPlay: () => prepareRun({ areaId: nextMap.id }) } : undefined}
          areaOverride={(missionMap ? customMapToArea(missionMap) : undefined) ?? (isMayhemAreaId(screen.result.areaId) ? mayhemArea() : undefined) ?? huntAreaFor(screen.result.areaId) ?? (meta.customMaps.find((map) => map.id === screen.result.areaId) ? customMapToArea(meta.customMaps.find((map) => map.id === screen.result.areaId)!) : undefined)}
          onReturnToHub={goHub}
          onOpenArchive={(variantId) => setScreen({ name: 'archive', variantId })}
          onOpenAccount={() => setScreen({ name: 'account' })}
          onOpenLokShop={() => setScreen({ name: 'lok-shop' })}
          onRetry={canRetry ? () => prepareRun(retryRun(screen.result)) : undefined}
        />
      );
    }

    default:
      return null;
  }
  }

  return (
    <>
      <MusicBackdrop visible={backdropVisibleOn(screen.name)} />
      <ScreenSlide
        screenName={screen.name}
        dockVisible={!DOCK_HIDDEN_SCREENS.includes(screen.name)}
        swipeEnabled={!DOCK_HIDDEN_SCREENS.includes(screen.name) && !choiceEvent && !travelEncounter}
        onSwipe={goToScreen}
      >
        <Suspense fallback={['run', 'crew-run', 'arena'].includes(screen.name) ? <DelayedLoadingGame title={translate('loading.title')} status={translate('loading.status')} /> : <div className="min-h-dvh bg-background" aria-busy="true" />}>{renderScreen()}</Suspense>
      </ScreenSlide>
      {screen.name === 'hub' && <FirstWalkAlongPrompt />}
      <CrashRecoveryPrompt />
      <SaveGuardBanner />
      <ListeningTracker />
      <CrewPresenceSync screenName={screen.name} />
      <LokWelcomeMount screenName={screen.name} onOpenAccount={() => setScreen({ name: 'account' })} />
      <CalibratePrompt screenName={screen.name} />
      <CrewRunController screenName={screen.name} onLaunch={(launch) => setScreen({ name: 'crew-run', ...launch })} />
      <LokChatHost
        onStartHunt={(bountyId) => { sfx.play('uiNav'); prepareRun({ areaId: huntAreaId(bountyId) }); }}
        onStartMayhem={() => { sfx.play('uiNav'); prepareRun({ areaId: MAYHEM_AREA_ID }); }}
      />
      {!(screen.name === 'hub' && chromeLayout === 'new') && screen.name !== 'jukebox' && screen.name !== 'photosensitivity-notice' && screen.name !== 'weapon-training-arena' && screen.name !== 'lok-party' && <MusicNowPlaying placement={['intro', 'hub', 'run', 'arena', 'crew-run'].includes(screen.name) ? 'default' : 'menu'} onOpenMusic={['music', 'run', 'arena', 'crew-run'].includes(screen.name) ? undefined : () => goToScreen('music')} />}
      <GoToPalette
        unlockedFeatures={unlockedFeatures}
        disabled={['jukebox', 'intro', 'photosensitivity-notice', 'starter-lokpet-encounter', 'run-setup', 'run', 'arena', 'crew-run'].includes(screen.name)}
        showButton={screen.name === 'hub'}
        onGo={goToScreen}
      />
      {!DOCK_HIDDEN_SCREENS.includes(screen.name) && <MenuDock screenName={screen.name} onGo={goToScreen} onHeadOut={headOut} />}
      {!['jukebox', 'photosensitivity-notice', 'intro', 'run-setup', 'run', 'arena', 'crew-run', 'starter-lokpet-encounter', 'weapon-training-arena', 'lok-party'].includes(screen.name) &&
        (screen.name !== 'hub' || meta.totalRuns > 0 || meta.devModeAllUnlocks) && (
          <div
            className="fixed right-[max(0.75rem,var(--safe-right))] top-[max(0.75rem,var(--safe-top))] z-[110] flex items-center gap-1.5"
            data-testid="global-looks-cluster"
          >
            <button type="button" onClick={openLooks} aria-label="Looks & LokPets" className="inline-flex min-h-11 min-w-11 active:scale-95 items-center justify-center gap-2 border border-cyan-200/35 bg-slate-950/85 px-3 font-mono text-[10px] font-bold uppercase tracking-wider text-cyan-50 shadow-xl backdrop-blur transition hover:border-cyan-100" data-testid="button-global-looks-lokpets"><Sparkles className="h-4 w-4 text-cyan-200" /><span className="hidden sm:inline">Looks & LokPets</span></button>
          </div>
        )}
      {choiceEvent && (
        <ChoiceEventOverlay
          eventId={choiceEvent.eventId}
          petId={choiceEvent.petId}
          propId={choiceEvent.propId}
          onClose={() => {
            const proceed = choiceEvent.onResolved;
            setChoiceEvent(null);
            proceed();
          }}
        />
      )}
      {travelEncounter && (() => {
        const close = () => {
          const proceed = travelEncounter.onResolved;
          setTravelEncounter(null);
          proceed();
        };
        if (travelEncounter.fightStyle === 'classic') {
          return (
            <TravelEncounterOverlay
              opponent={travelEncounter.opponent}
              rng={travelEncounter.rng}
              label={travelEncounter.label}
              onClose={close}
            />
          );
        }
        return (
          <EncounterFightOverlay
            style={travelEncounter.fightStyle}
            opponent={travelEncounter.opponent}
            rng={travelEncounter.rng}
            label={travelEncounter.label}
            onClose={close}
          />
        );
      })()}
    </>
  );
}

/** Tells friends where this player is (menus, a run, the Jukebox Room) while they are shown as online. */
function CrewPresenceSync({ screenName }: { screenName: string }) {
  const { setDoing } = useSocial();
  useEffect(() => {
    // The crew run screen announces itself (it knows whether it is hosting an open room).
    if (screenName === 'crew-run') return;
    const doing: Doing = screenName === 'run' || screenName === 'arena' ? 'run' : screenName === 'jukebox' ? 'theater' : 'menu';
    setDoing(doing);
  }, [screenName, setDoing]);
  return null;
}

/** Tells the save which supporter tier is active right now, so tier-included cosmetics follow the account (and stop when a tier lapses). */
function SupporterTierBridge() {
  const { activeSupporterTier } = useLokEconomy();
  const { setSupporterTier } = useMeta();
  useEffect(() => { setSupporterTier(activeSupporterTier); }, [activeSupporterTier, setSupporterTier]);
  return null;
}

function Providers({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MetaProvider>
          <CloudSyncProvider>
            <LokEconomyProvider>
              <MusicProvider>
                <SupporterTierBridge />
                <SocialProvider>
                  <ListenTogetherProvider>
                    <CrewChatProvider>
                      {children}
                      <CrewOverlay />
                      <PartyInviteToast />
                      <ListenInviteBanner />
                      <SnapMoment />
                      <CrewToasts />
                    </CrewChatProvider>
                  </ListenTogetherProvider>
                </SocialProvider>
                <PlaylistCloudSync />
                <FocusWidgetMount />
                <CheatFxLayer />
              </MusicProvider>
            </LokEconomyProvider>
          </CloudSyncProvider>
        </MetaProvider>
      </AuthProvider>
      <Toaster />
    </QueryClientProvider>
  );
}

/** Theme attributes live above every screen, including the canvas run. */
function ThemedGame() {
  const { meta } = useMeta();
  const visitTheme = useVisitTheme();
  return (
    <div
      style={visitTheme ? visitThemeStyle(visitTheme) : undefined}
      data-ui-theme={meta.uiTheme}
      data-ui-swatch={activeUiThemeSwatchId(meta)}
      data-lokpet-art-style={meta.lokPetArtStyle}
      data-ui-border-style={meta.uiBorderStyle}
      data-lokpet-border-style={meta.lokPetBorderStyle}
      data-character-border-style={meta.characterBorderStyle}
      className="min-h-[100dvh]"
    >
      <Game />
      <SupporterBar />
      <div id="viewport-overlays" className="pointer-events-none fixed inset-0 z-[200]" />
    </div>
  );
}

function App() {
  if (new URLSearchParams(location.search).get("embed") === "card") return <div className="fixed inset-0 overflow-hidden bg-black"><AttractMode card /></div>;
  return (
    <AppCrashBoundary>
      <Providers>
        <ThemedGame />
      </Providers>
    </AppCrashBoundary>
  );
}

export default App;
