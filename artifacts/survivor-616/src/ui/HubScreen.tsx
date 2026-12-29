import { hideoutAdvice, recommendDistrict } from '@/game/data/playerJourney';
import { hasBranchToChoose } from '@/game/engine/petEvolution';
/**
 * The hideout. Room navigation plus entry points into every other surface.
 * Owned by the design pass -- keep the export name and props stable.
 */
import type { PromoTarget } from '@/game/data/promoSlides';
import { GameIcon } from './GameIcon';
import { LokPromoCycle } from './LokPromoCycle';
import { ELIXIR_CAP, isPrimeTakeoverActive, spurShowing, useMeta, describeUnlock } from '@/game/state/metaStore';
import { CREW_ACTIVITIES_BY_ID, preferredActivitiesForAlly } from '@/game/data/crewActivities';
import { getCrewRumor } from '@/game/data/crewRumors';
import { getCharacter } from '@/game/data/characters';
import { getHideoutScene, weatherClass } from '@/game/data/hideout';
import { allyRig, HUB_ROOMS_BY_ID } from '@/game/data/progression';
import { AREAS } from '@/game/data/areas';
import type { ChatContext } from '@/game/engine/lokChat';
import { deliver, logCrewLine, recordEvent, runScenes, startProactive } from '@/game/state/lokChatActions';
import { canHunt, mayhemPlaysToday, planBountyOffer, todayKey, unitHash } from '@/game/data/bounties';
import { MAYHEM_DAILY_PLAYS, isMayhemOfferId, mayhemOfferId } from '@/game/data/coinMayhem';
import { bountyText } from '@/game/data/bountyLines';
import { DIGI_BOUNTY_CHIEF_ID, chiefAvailable } from '@/game/data/digiBounty';
import { ENEMIES_BY_ID } from '@/game/data/enemies';
import { lokChatFeatureOn } from '@/lib/lokChatSetting';
import { crewSpeak } from '@/game/engine/crewSpeak';
import { getCrewTalkMode, getCrewTalkTone } from '@/game/state/crewTalkSetting';
import { RigPortrait } from './RigPortrait';
import { HideoutVignette } from './HideoutVignette';
import { FirstNightBoard } from './FirstNightBoard';
import { ContractBoard } from './ContractBoard';
import { NotificationToasts } from './NotificationToasts';
import { CollapsibleSection } from './CollapsibleSection';
import { HideoutPreview, type HideoutPetInfo, type HideoutPropInfo, type PlayCue, type StripNotice } from './HideoutPreview';
import { HideoutPlayBar } from './HideoutPlayBar';
import { MusicNowPlaying } from './MusicNowPlaying';
import { setUiChromeLayout, useUiChromeLayout } from '@/game/state/uiChromeLayoutSetting';
import { describeReward } from './hideoutRewardText';
import { HIDEOUT_PROPS_BY_ID, propReady, propsForRoom, resolvePropReward } from '@/game/data/hideoutProps';
import { activeEventBuff } from '@/game/data/eventBuffs';
import { AMBIENT_PICKUPS_BY_ID } from '@/game/data/hideoutAmbient';
import { ChestLatchScene, type ChestReveal } from './ChestLatchScene';
import { chestWindow, CHEST_WINDOW_MS, CHEST_TIERS } from '@/game/data/chestLoot';
import { CARD_COSMETICS_BY_ID } from '@/game/data/cardCosmetics';
import { CARD_MANIFESTS_BY_ID } from '@/game/data/cards';
import { chestStatus, openLuckyChest as previewLuckyChest } from '@/game/engine/chestOpen';
import { activeSkyBoost, skyAt, startSkyBoost } from '@/game/data/skyEvents';
import { JERAMY_FROGSTER, JEREMEY_FROGSTER, LUVITNOT_KEEPER, type NpcCastMember } from '@/game/data/npcCast';
import { bondLuck, eventsLeftToday, grantWithFallback } from '@/game/engine/hideoutRewards';
import { eventPetFor, pickChoiceEvent } from '@/game/engine/choiceEvents';
import { createRng } from '@/game/engine/math';
import { applyPetCare, PET_CARE_VERBS_BY_ID } from '@/game/data/petCare';
import { beatBus } from '@/game/audio/beatBus';
import { petEvolvedLook } from '@/game/engine/petEvolution';
import { bondDayKey, bondRankFor, petCallName } from '@/game/engine/petGrowth';
import { CurrencyGlossary } from './CurrencyGlossary';
import { motion, AnimatePresence } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Skull, Users, Music, Unlock, Lock, ArrowLeft, ArrowRight, Package, Settings2, Waves, SprayCan, Utensils, CloudRain, Snowflake, Sun, CloudFog, Building2, RadioTower, Trees, Compass, Map as MapIcon, Radio, ShieldCheck, ShieldAlert, Sparkles, PackageCheck, Bell, Magnet, Hammer, MonitorDot, Lamp, BookOpen, PartyPopper, KeyRound, Palette, Mail, MessageSquareHeart, Droplet, Coffee, Heart, Camera, Sunrise, Disc, Disc3, Flame, Book, Wrench, Zap, Calculator, Paintbrush, Scroll, Footprints, ShoppingBag, CreditCard, Swords, ScanEye, Dog, HelpCircle, Clapperboard, Bug } from 'lucide-react';
import { LorePopup } from './LorePopup';
import { useChatContextBuilder } from './LokChatHost';
import { useLokChatOpen } from '@/lib/lokChatOpen';
import type { CrewActivityIcon, HubPanel } from '@/game/types';
import { useMusicPlayer } from '@/game/audio/musicPlayer';
import { startHideoutAmbience, type AmbienceHandle } from '@/game/audio/ambience';
import { resolveCharacterCosmeticPalette } from '@/game/data/characterSkins';
import { DEFAULT_PALETTE_ID, getActivePalette } from '@/game/data/themedPalettes';
import { RENTABLE_GENERATORS } from '@/game/data/generators';
import { Coins } from 'lucide-react';
import { useStaggeredEntrance } from '@/anim/hooks/useAnime';
import { LokPetIcon } from './LokPetVariantSheet';
import { useAuth } from '@/state/authStore';
import { HIDEOUT_ONBOARDING_STEPS, type HideoutOnboardingStep } from '@/game/data/onboardingSteps';
import { useOnboarding } from '@/lib/onboardingStore';
import { nextOnboardingStep } from '../../../../lib/lok-universe/src/onboarding';
import { useLokEconomy } from '@/state/lokEconomyStore';
import { LOKPET_VARIANTS_BY_ID } from '@/game/data/lokPets';
import { useT, useLocale } from '@/lib/i18n';
import { grpdArmoryLocation, grpdAvailableSeals } from '@/game/data/grpdArmory';
import { travelLeadPet } from '@/game/data/travelEncounters';
import { HideoutArrivalOverlay } from './HideoutArrivalOverlay';
import { loadDailyNote } from '@/lib/dailyFeed';
import { PhotosensitivityNotice, photosensitivityNoticeHidden, photosensitivityNoticeSeenThisSession } from './PhotosensitivityNotice';
import { HideoutDirectionPanel } from './HideoutDirectionPanel';
import { HideoutEndgameDock } from './HideoutEndgameDock';

/** Module-level, not state: the arrival scene shows once per page load, not once per hub visit -- HubScreen remounts every time you return from a run. */
let hasShownHideoutArrivalThisSession = false;
let forceHideoutArrival = false;

/** The title screen calls this so the arrival scene always plays right after the intro, even if it already ran this page load or is switched off. */
export function requestHideoutArrival(): void {
  forceHideoutArrival = true;
}

export type { HubPanel };

export interface HubScreenProps {
  /** Currently displayed hideout room id. */
  roomId: string;
  onChangeRoom: (roomId: string) => void;
  onOpen: (panel: HubPanel) => void;
  onOpenMapEditor: () => void;
  /** Opens the playable tactical campaign from the Sanctum computer. */
  onOpenSectorCommand: () => void;
  /** Opens the LokPet battle arena & sparring sandbox in the Lit Corner. */
  onOpenLokPetBattle?: () => void;
  /** Opens the unlockable weapon test chamber. */
  onOpenTrainingArena?: () => void;
  /** Opens Lok Party (board game, minigames, online with friends). */
  onOpenLokParty?: () => void;
  /** Opens the LokSurvivorArena seat/area picker. */
  onOpenArena: () => void;
  /** Opens the walkable bedroom. */
  onOpenRooms?: () => void;
  /** Reopens the companion and visual setup screen without starting a run. */
  onOpenRunSetup: () => void;
  /** The ad slot: jump to a shop tab, an update, or a place in the player's account. */
  onPromo: (target: PromoTarget) => void;
  /** Opens a choice event scene (from a prop or the "something is happening" chip). */
  onStartChoiceEvent?: (eventId: string, propId?: string) => void;
  /** Returns to the cold-open title screen. */
  onBack?: () => void;
}

// Text for every room lives in locales/en.json under hub.room.<id>.label and .description.
const PANEL_CONFIG: Record<HubPanel, { icon: any; testId: string }> = {
  runs: { icon: ArrowRight, testId: 'button-open-runs' },
  roster: { icon: Users, testId: 'button-open-roster' },
  bestiary: { icon: Skull, testId: 'button-open-bestiary' },
  unlocks: { icon: Unlock, testId: 'button-open-unlocks' },
  music: { icon: Music, testId: 'button-open-music' },
  studio: { icon: RadioTower, testId: 'button-open-studio' },
  locker: { icon: Paintbrush, testId: 'button-open-locker' },
  recovery: { icon: Waves, testId: 'button-open-recovery' },
  vendor: { icon: Package, testId: 'button-open-vendor' },
  kennel: { icon: Dog, testId: 'button-open-kennel' },
  workshop: { icon: Hammer, testId: 'button-open-workshop' },
  'card-shop': { icon: CreditCard, testId: 'button-open-card-shop' },
  'weapon-bans': { icon: Clapperboard, testId: 'button-open-weapon-bans' },
  jukebox: { icon: Disc3, testId: 'button-open-jukebox' },
  'grpd-armory': { icon: ShieldCheck, testId: 'button-open-grpd-armory' },
  settings: { icon: Settings2, testId: 'button-open-settings' },
  'palette-store': { icon: Palette, testId: 'button-open-palette-store' },
  'sound-booth': { icon: Disc3, testId: 'button-open-sound-booth' },
  account: { icon: Mail, testId: 'button-open-account' },
  feedback: { icon: MessageSquareHeart, testId: 'button-open-feedback' },
  'threat-matrix': { icon: ShieldAlert, testId: 'button-open-threat-matrix' },
  'dust-mite-rancher': { icon: Bug, testId: 'button-open-dust-mite-rancher' },
  'frog-ranch': { icon: Zap, testId: 'button-open-frog-ranch' },
  'lok-shop': { icon: Sparkles, testId: 'button-open-lok-shop' },
  'director-terminal': { icon: ScanEye, testId: 'button-open-director-terminal' },
};

const WEATHER_ICONS = { rain: CloudRain, fog: CloudFog, snow: Snowflake, heat: Sun, clear: Sun } as const;
const ACTIVITY_ICONS = {
  utensils: Utensils,
  shield: ShieldCheck,
  package: PackageCheck,
  compass: Compass,
  map: MapIcon,
  radio: Radio,
  sparkles: Sparkles,
  music: Music,
  droplet: Droplet,
  coffee: Coffee,
  heart: Heart,
  camera: Camera,
  sunrise: Sunrise,
  disc: Disc,
  flame: Flame,
  book: Book,
  wrench: Wrench,
  zap: Zap,
  calculator: Calculator,
  paintbrush: Paintbrush,
  scroll: Scroll,
  footprints: Footprints,
  'shopping-bag': ShoppingBag,
  'book-open': BookOpen,
} satisfies Record<CrewActivityIcon, typeof Utensils>;
const RUMOR_ICONS: Record<string, typeof Bell> = {
  bell: Bell,
  'spray-can': SprayCan,
  utensils: Utensils,
  radio: Radio,
  magnet: Magnet,
};

const NPC_PROP_CAST: Record<string, NpcCastMember> = {
  'jeremey-frogster': JEREMEY_FROGSTER,
  'jeramy-frogster': JERAMY_FROGSTER,
  'luvitnot-keeper': LUVITNOT_KEEPER,
};

export function HubScreen({ roomId, onChangeRoom, onOpen, onOpenMapEditor, onOpenSectorCommand, onOpenLokPetBattle, onOpenTrainingArena, onOpenLokParty, onOpenArena, onOpenRooms, onOpenRunSetup, onPromo, onStartChoiceEvent, onBack }: HubScreenProps) {
  const chromeLayout = useUiChromeLayout();
  const { unlockedRooms, lockedRooms, unlockedAreas, rescuedAllies, selectedCharacter, meta, lastRun, addBounty, respondBounty, celebrateBounties, buyGenerator, refreshGeneratorIncome, claimLegendaryPoliceDog, claimDailyLogin, careForLokPet, completeHideoutEvent, activateHideoutProp, playWithLokPet, lookThroughSpyglass, openLuckyChest, collectHideoutPickup, setHideoutSceneStyle, setHideoutSpeechBubbles } = useMeta();
  const { playTrackOnRepeat, ensureAudioContext } = useMusicPlayer();
  const t = useT();
  const locale = useLocale();
  const { session, available: authAvailable } = useAuth();
  // "What's next": one checklist chip on the hideout strip for a new player (never a pop-up; the standard lives in Lok-EcoSystsem docs).
  const { state: onboardingState, mark: markStep } = useOnboarding();
  const nextStep = nextOnboardingStep(HIDEOUT_ONBOARDING_STEPS, onboardingState, {
    signedIn: Boolean(session), sessions: meta.totalRuns, canInterrupt: true, totalRuns: meta.totalRuns, authAvailable,
  }) as HideoutOnboardingStep | null;
  function goToNextStep(step: HideoutOnboardingStep) {
    markStep(step, 'done');
    if (step.goal === 'card-shop') onOpen('card-shop');
    else if (step.goal === 'looks') onOpenRunSetup();
    else if (step.goal === 'run') onOpen('runs');
    else onPromo({ screen: 'account' });
  }

  const { balance: lokBalance } = useLokEconomy();
  // Memoized so the palette object identity stays stable across re-renders
  // (HubScreen re-renders on its own 15s generator-income poll, unrelated to
  // any of these inputs) -- HideoutPreview and RigPortrait both key their
  // baked-frame cache off this object's identity, so an unmemoized recompute
  // here silently defeated that cache and tore down HideoutPreview's canvas
  // effect every poll tick for no reason.
  // The pets that walk the strip beside the operator: the starter partner always, then the
  // selected loadout, capped for readability. Settings can narrow this to the partner or none.
  const hideoutPets = useMemo<HideoutPetInfo[]>(() => {
    if (meta.hideoutPets === 'off') return [];
    const starter = meta.savedLokPets.find((pet) => pet.starter);
    const loadout = meta.savedLokPets.filter((pet) => !pet.starter && meta.selectedLokPetIds.includes(pet.id));
    const walkers = meta.hideoutPets === 'companion' ? [starter ?? loadout[0]] : [starter, ...loadout];
    return walkers
      .filter((pet): pet is NonNullable<typeof pet> => Boolean(pet))
      .slice(0, 4)
      .map((pet) => {
        // A chosen evolution branch re-dresses the pet on the strip too.
        const look = petEvolvedLook(pet);
        return {
          id: pet.id,
          name: petCallName(pet),
          youName: pet.names?.callsYou,
          silhouette: pet.roll.silhouette,
          palette: look.palette,
          overlays: look.overlays,
          sizeScale: (pet.roll.sizeScale ?? 1) * look.scale,
          bondRank: bondRankFor(pet.bond).id,
          playedToday: pet.careDay === bondDayKey(Date.now()),
          history: pet.hideoutEvents,
        };
      });
  }, [meta.savedLokPets, meta.selectedLokPetIds, meta.hideoutPets]);
  const selectedCharacterPalette = useMemo(
    () => resolveCharacterCosmeticPalette(
      selectedCharacter,
      meta.characterSkinByCharacterId[selectedCharacter.id],
      meta.activePaletteId === DEFAULT_PALETTE_ID ? undefined : getActivePalette(meta.activePaletteId),
      meta.worldPaletteBlendEnabled,
    ),
    [selectedCharacter, meta.characterSkinByCharacterId, meta.activePaletteId, meta.worldPaletteBlendEnabled],
  );
  const activeRoomId = unlockedRooms.find((r) => r.id === roomId)?.id ?? unlockedRooms[0]?.id ?? roomId;
  const [ballOut, setBallOut] = useState(false);
  const [summonSeq, setSummonSeq] = useState(0);
  const [chestScene, setChestScene] = useState<{ window: number; seed: number } | null>(null);
  const chestSeed = useRef<{ window: number; seed: number } | null>(null);
  const [, setChestWindow] = useState(() => chestWindow(Date.now()));
  useEffect(() => {
    let timer: number | undefined;
    const refresh = () => {
      if (timer !== undefined) window.clearTimeout(timer);
      if (document.hidden) return;
      const now = Date.now();
      const current = chestWindow(now);
      setChestWindow(current);
      timer = window.setTimeout(refresh, (current + 1) * CHEST_WINDOW_MS - now + 25);
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  const chestAvailability = chestStatus(meta, Date.now());
  const [stripNotice, setStripNotice] = useState<StripNotice | undefined>(undefined);
  const [playCue, setPlayCue] = useState<PlayCue | undefined>(undefined);
  const [focusPetId, setFocusPetId] = useState<string | undefined>(undefined);
  const noticeSeqRef = useRef(0);
  const crewRecentRef = useRef(new Map<string, string[]>());
  // `anchor` (a prop id, `operator` or `pet:<id>`) draws the note as a speech bubble beside that
  // thing on the strip; without one it falls back to the small corner note.
  const showStripNotice = (title: string, line: string, anchor?: string) => {
    noticeSeqRef.current += 1;
    setStripNotice({ seq: noticeSeqRef.current, title, line, anchor });
  };
  // Once a day at most: today's note from lok-daily.json, as a line on the strip (see lib/dailyFeed).
  useEffect(() => {
    let live = true;
    const timer = window.setTimeout(() => {
      void loadDailyNote().then((note) => {
        if (live && note) showStripNotice(note.title, note.line);
      });
    }, 4000);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [crewSay, setCrewSay] = useState<{ seq: number; propId: string; line: string } | undefined>(undefined);
  // One line from a crew member's own voice. Used when you talk to them and when two of them chat.
  const crewLineFor = (allyId: string): string | undefined => {
    const ally = rescuedAllies.find((candidate) => candidate.id === allyId);
    if (!ally || !lokChatFeatureOn('strip')) return undefined;
    const seen = crewRecentRef.current.get(allyId) ?? [];
    const line = crewSpeak({
      allyId,
      roomName: activeRoom?.name ?? '',
      weather: getHideoutScene(activeRoomId).weather,
      crewNames: rescuedAllies.filter((other) => other.id !== allyId).map((other) => other.name),
      tone: getCrewTalkTone(),
      rng: Math.random,
      recent: seen,
      hour: new Date().getHours(),
    });
    crewRecentRef.current.set(allyId, [...seen, line].slice(-12));
    // Everything the crew say out loud is also kept in LOK Chat's #hideout channel.
    if (lokChatFeatureOn('chat')) logCrewLine(allyId, line, activeRoom?.name, Date.now());
    return line;
  };

  // LOK Chat: what a crew member knows when you message them.
  const lokChat = useLokChatOpen();
  const showLokChat = lokChat.open;
  const buildChatContext = useChatContextBuilder();

  // After a finished run there may be a bounty offer from the crew or the Chief (decided from the run, so it is the same every time).
  const offeredRunRef = useRef('');
  useEffect(() => {
    if (!lastRun || !lokChatFeatureOn('offers')) return;
    const runKey = `${lastRun.areaId}|${lastRun.survivedSec}|${lastRun.kills}`;
    if (offeredRunRef.current === runKey) return;
    offeredRunRef.current = runKey;
    const now = Date.now();
    const offer = planBountyOffer({
      state: meta.bountyState, result: lastRun, runKey, now,
      ctx: { rescuedIds: rescuedAllies.map((a) => a.id), chiefId: chiefAvailable(meta.totalRuns) ? DIGI_BOUNTY_CHIEF_ID : undefined },
    });
    // The Chief sometimes offers a Coin Mayhem bonus run after a clear (once a day, and only while today's plays are unused).
    if (lastRun.cleared && chiefAvailable(meta.totalRuns) && mayhemPlaysToday(meta.bountyState, now) < MAYHEM_DAILY_PLAYS && unitHash(runKey, 7) < 0.3) {
      const day = todayKey(now);
      let seen = false;
      try { seen = localStorage.getItem('survivor616.mayhemOffered') === day; if (!seen) localStorage.setItem('survivor616.mayhemOffered', day); } catch { /* the offer is only a convenience */ }
      if (!seen) setTimeout(() => deliver(DIGI_BOUNTY_CHIEF_ID, t('lokChat.mayhem.offer'), Date.now(), mayhemOfferId(day)), 1500);
    }
    if (!offer) return;
    addBounty(offer);
    deliver(offer.offeredBy, bountyText(offer, 'offer'), now, offer.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastRun]);

  // When a bounty is finished, the person who offered it says so, in their thread and in #hideout.
  useEffect(() => {
    const fresh = meta.bountyState.list.filter((b) => b.status === 'done' && !b.celebrated);
    if (fresh.length === 0) return;
    const now = Date.now();
    for (const b of fresh) {
      const text = bountyText(b, 'done');
      deliver(b.offeredBy, text, now);
      logCrewLine(b.offeredBy, text, undefined, now);
    }
    celebrateBounties(fresh.map((b) => b.id));
  }, [meta.bountyState, celebrateBounties]);

  const proactiveKeyRef = useRef('');
  const knownCrewRef = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (rescuedAllies.length === 0) return;
    const run = lastRun ? { key: `${lastRun.areaId}|${lastRun.survivedSec}|${lastRun.kills}`, cleared: lastRun.cleared } : undefined;
    const signature = `${rescuedAllies.map((ally) => ally.id).join(',')}|${run?.key ?? ''}`;
    if (proactiveKeyRef.current === signature) return;
    proactiveKeyRef.current = signature;
    const now = Date.now();
    const areaName = lastRun ? (AREAS.find((area) => area.id === lastRun.areaId)?.name ?? lastRun.areaId) : undefined;
    // Someone new joined since this screen opened: the crew will remember it.
    if (knownCrewRef.current) for (const ally of rescuedAllies) if (!knownCrewRef.current.has(ally.id)) recordEvent({ key: `rescued|${ally.id}`, kind: 'rescued', ref: ally.name, at: now });
    knownCrewRef.current = new Set(rescuedAllies.map((ally) => ally.id));
    // Things that happened, so the crew can bring them up later (each is logged once).
    if (lastRun && areaName) recordEvent({ key: `run|${run!.key}`, kind: lastRun.cleared ? 'cleared' : 'fell', ref: areaName, at: now });
    startProactive({ allyIds: rescuedAllies.map((ally) => ally.id), buildContext: buildChatContext, now, hour: new Date().getHours(), rng: Math.random, run });
    // The crew talk to each other too: today's scenes land in #hideout (once a day).
    runScenes({
      people: rescuedAllies.map((ally) => ({ id: ally.id, name: ally.name, role: ally.role, room: HUB_ROOMS_BY_ID[ally.room]?.name ?? ally.room })),
      weather: getHideoutScene(activeRoomId).weather,
      hour: new Date().getHours(),
      tone: getCrewTalkTone(),
      lastRun: lastRun && areaName ? { cleared: lastRun.cleared, areaName } : undefined,
      now,
    });
    // Rebuilt context reads current props; the signature above is what decides when to run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rescuedAllies, lastRun]);

  // The props standing in this room. Memoized so a poll tick does not rebuild them (the strip
  // reads them through a ref, but a new array each render would still churn the parent).
  const hideoutPropInfos = useMemo<HideoutPropInfo[]>(() => {
    if (!meta.hideoutPreviewEnabled) return [];
    const now = Date.now();
    // The cage can invite any rescued ally; the legacy block uses its room roster.
    // HideoutPreview schedules rare visits from this candidate pool.
    const crewHere = rescuedAllies.filter((ally) => meta.hideoutSceneStyle === 'cage' || ally.room === activeRoomId);
    const crewInfos: HideoutPropInfo[] = crewHere.map((ally, i) => ({
      id: `ally:${ally.id}`,
      // Spread across the middle of the strip with room for each to move; they roam from here.
      x: 0.2 + ((i + 0.5) / crewHere.length) * 0.6,
      art: 'npc',
      accent: ally.palette.accent,
      label: ally.name,
      ready: false,
      npc: { rig: allyRig(ally), palette: ally.palette },
    }));
    const roomProps = meta.hideoutInteractive ? propsForRoom(activeRoomId).filter(def => def.action.kind !== 'chest' || chestAvailability !== 'away').map((def) => {
      const npc = def.npcId ? NPC_PROP_CAST[def.npcId] : undefined;
      return {
        id: def.id,
        x: def.x,
        art: def.art,
        accent: def.accent,
        label: t(def.labelKey),
        ready: def.action.kind === 'chest' ? chestAvailability === 'out' : def.action.kind !== 'talk' && def.action.kind !== 'panel' ? propReady(def, meta.hideoutClaims, now) : false,
        npc: npc ? { rig: npc.rig, palette: npc.palette } : undefined,
      };
    }) : [];
    return [...roomProps, ...crewInfos];
  // `t` never changes identity, so the locale is what relabels the props.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRoomId, meta.hideoutInteractive, meta.hideoutPreviewEnabled, meta.hideoutSceneStyle, meta.hideoutClaims, rescuedAllies, locale, chestAvailability]);

  // The pet the play bar is about: the one you last tapped on the strip, else the first walker.
  const focusPet = meta.savedLokPets.find((pet) => pet.id === (hideoutPets.some((p) => p.id === focusPetId) ? focusPetId : hideoutPets[0]?.id));

  const handlePlay = (verbId: string) => {
    const def = PET_CARE_VERBS_BY_ID[verbId];
    if (!def || !focusPet) return;
    const now = Date.now();
    const seed = Math.floor(Math.random() * 0x7fffffff);
    const musicPlaying = beatBus.read().source !== 'none';
    // Same function the reducer runs, so the toast shows exactly what was paid.
    const outcome = applyPetCare(meta, focusPet.id, verbId, seed, { now, musicPlaying, elixirCap: ELIXIR_CAP });
    if (!outcome.ok) return;
    playWithLokPet(focusPet.id, verbId, seed, musicPlaying);
    const name = petCallName(focusPet);
    noticeSeqRef.current += 1;
    setPlayCue({ seq: noticeSeqRef.current, petId: focusPet.id, move: def.move, emote: def.emote, durationMs: def.durationMs });
    const line = t(outcome.rareTextKey ?? def.lineKeys[outcome.mood], { pet: name, you: focusPet.names?.callsYou?.trim() || 'you' });
    const found = describeReward(outcome.applied, t);
    showStripNotice(t(def.labelKey), found ? `${line} ${t('hideout.life.found', { items: found })}` : line, `pet:${focusPet.id}`);
  };

  const handlePickup = (kindId: string, _seed: number): boolean => {
    const def = AMBIENT_PICKUPS_BY_ID[kindId];
    if (!def) return false;
    const preview = grantWithFallback(meta, def.reward, undefined, { now: Date.now(), elixirCap: ELIXIR_CAP });
    if (!preview.paid) return false;
    collectHideoutPickup(kindId);
    showStripNotice(t('hideout.ambient.title'), t('hideout.ambient.found', { items: describeReward(preview.applied, t) }), 'operator');
    return true;
  };

  const finishChest = (): ChestReveal => {
    const now = Date.now();
    const title = t('hideout.prop.lucky-chest.label');
    const status = chestStatus(meta, now);
    if (!chestScene || chestScene.window !== chestWindow(now) || status !== 'out') {
      return { title, message: t(status === 'opened' ? 'chest.opened' : 'chest.away'), success: false };
    }
    const opening = previewLuckyChest(meta, now, chestScene.seed, ELIXIR_CAP);
    if (!opening) return { title, message: t('hideout.life.capped'), success: false };
    openLuckyChest(chestScene.seed, now);
    const { loot } = opening;
    const tierLabel = t((CHEST_TIERS.find(tier => tier.id === loot.tier)?.labelKey ?? 'chest.tier.common') as never);
    const message = loot.cardId
      ? t('chest.found.card', { name: CARD_MANIFESTS_BY_ID[loot.cardId]?.name ?? loot.cardId })
      : loot.cosmeticId
        ? t('chest.found.cosmetic', { name: CARD_COSMETICS_BY_ID[loot.cosmeticId]?.name ?? loot.cosmeticId })
        : t('hideout.life.found', { items: describeReward(opening.applied, t) });
    return { title: `${title} - ${tierLabel}`, message, success: true };
  };
  const handlePropUse = (propId: string) => {

    if (propId.startsWith('ally:')) {
      const ally = rescuedAllies.find((candidate) => candidate.id === propId.slice(5));
      if (!ally) return;
      const spoken = getCrewTalkMode() === 'blurb' ? ally.blurb : crewLineFor(ally.id);
      if (!spoken) return;
      noticeSeqRef.current += 1;
      setCrewSay({ seq: noticeSeqRef.current, propId, line: spoken });
      return;
    }
    const def = HIDEOUT_PROPS_BY_ID[propId];
    if (!def) return;
    // The bell calls someone over, whether or not it still pays today.
    if (propId === 'bell-cord') setSummonSeq((seq) => seq + 1);
    const title = t(def.labelKey);
    const line = t(def.lineKeys[Math.floor(Math.random() * def.lineKeys.length)] ?? def.lineKeys[0]!);
    const action = def.action;
    if (action.kind === 'talk') {
      showStripNotice(title, line, propId);
    } else if (action.kind === 'panel') {
      showStripNotice(title, line, propId);
      onOpen(action.panel);
    } else if (action.kind === 'reward') {
      const now = Date.now();
      if (!propReady(def, meta.hideoutClaims, now)) {
        showStripNotice(title, t('hideout.life.usedToday'), propId);
        return;
      }
      // Preview with the same seed the reducer will use, so the toast shows exactly what was paid.
      const seed = Math.floor(Math.random() * 0x7fffffff);
      const roll = resolvePropReward(def, createRng(seed), bondLuck(meta.savedLokPets));
      const preview = roll ? grantWithFallback(meta, roll.reward, roll.fallback, { now, rare: roll.rare, elixirCap: ELIXIR_CAP }) : null;
      if (!preview?.paid) {
        // The daily caps would swallow this grant: say so and keep the claim for later.
        showStripNotice(title, t('hideout.life.capped'), propId);
        return;
      }
      activateHideoutProp(propId, seed);
      const found = preview ? describeReward(preview.applied, t) : '';
      const text = roll && roll.rare && preview && !preview.usedFallback && roll.textKey ? t(roll.textKey) : line;
      showStripNotice(title, found ? `${text} ${t('hideout.life.found', { items: found })}` : text, propId);
    } else if (action.kind === 'chest') {
      const now = Date.now();
      const status = chestStatus(meta, now);
      if (status !== 'out') {
        showStripNotice(title, t(status === 'opened' ? 'chest.opened' : 'chest.away'), propId);
        return;
      }
      const window = chestWindow(now);
      if (chestSeed.current?.window !== window) chestSeed.current = { window, seed: Math.floor(Math.random() * 0x7fffffff) };
      setChestScene(chestSeed.current);
    } else if (action.kind === 'sky') {
      const sky = skyAt(Date.now());
      const started = startSkyBoost(meta.skyBoost, Date.now());
      const spur = spurShowing(meta, Date.now());
      if (started || spur) lookThroughSpyglass();
      const running = activeSkyBoost(started ?? meta.skyBoost, Date.now());
      const suffix = started ? t('sky.started') : running ? t('sky.running', { title: t(running.titleKey as never) }) : '';
      const spurLine = spur ? t('sky.spur', { name: spur.name }) : '';
      showStripNotice(t(sky.titleKey as never), `${t(sky.lineKey as never)} ${suffix} ${spurLine}`.replace(/\s+/g, ' ').trim(), propId);
    } else if (action.kind === 'event') {
      const now = Date.now();
      if (!propReady(def, meta.hideoutClaims, now)) {
        showStripNotice(title, t('hideout.life.usedToday'), propId);
        return;
      }
      const pet = eventPetFor(meta);
      const picked = eventsLeftToday(meta.hideoutLedger, now) > 0
        ? pickChoiceEvent(action.pool, meta.hideoutClaims, { now, pet, weather: getHideoutScene(activeRoomId).weather, musicPlaying: beatBus.read().source !== 'none' }, Math.random)
        : null;
      if (picked && onStartChoiceEvent) onStartChoiceEvent(picked.id, def.id);
      else showStripNotice(title, line, propId);
    } else {
      showStripNotice(title, line, propId);
    }
  };

  const roomNavRef = useRef<HTMLDivElement>(null);
  useStaggeredEntrance(roomNavRef, '[data-nav-item]');

  const enterRoom = (nextRoomId: string) => {
    onChangeRoom(nextRoomId);
    if (nextRoomId === 'rooftop-perch') playTrackOnRepeat('rbm');
  };

  const activeRoom = unlockedRooms.find(r => r.id === roomId) || unlockedRooms[0];
  const stationFound = unlockedRooms.some((room) => room.id === 'grpd-station');
  const armoryAnchor = grpdArmoryLocation(meta.grpdArmoryAnchor, stationFound);
  // Hideout rooms are the safe base; travel rooms are out in the city and can be ambushed on arrival.
  const hideoutRooms = unlockedRooms.filter((room) => room.kind === 'hideout');
  const travelRooms = unlockedRooms.filter((room) => room.kind === 'travel');
  const lockedHideoutRooms = lockedRooms.filter((room) => room.kind === 'hideout');
  const lockedTravelRooms = lockedRooms.filter((room) => room.kind === 'travel');
  const roomAllies = rescuedAllies.filter(ally => ally.room === activeRoom?.id);
  const newlyRescuedAlly = lastRun?.rescuedAllyId
    ? roomAllies.find((ally) => ally.id === lastRun.rescuedAllyId)
    : undefined;
  const activeRumor = meta.activeCrewRumor ? getCrewRumor(meta.activeCrewRumor.rumorId) : undefined;
  const rumorAlly = meta.activeCrewRumor
    ? rescuedAllies.find((ally) => ally.id === meta.activeCrewRumor?.allyId)
    : undefined;
  const RumorIcon = activeRumor ? (RUMOR_ICONS[activeRumor.icon] ?? Radio) : Radio;
  const scene = getHideoutScene(activeRoom?.id ?? roomId);
  const primeTakeoverActive = isPrimeTakeoverActive(meta, Date.now());
  const primePalette = primeTakeoverActive ? getCharacter('artisanvalor').palette : null;
  const [isPageVisible, setIsPageVisible] = useState(true);
  const [showCurrencyGlossary, setShowCurrencyGlossary] = useState(false);
  const [showArrival, setShowArrival] = useState(
    () => forceHideoutArrival || (meta.hideoutArrivalEnabled && !hasShownHideoutArrivalThisSession),
  );
  const [showNotice, setShowNotice] = useState(() => forceHideoutArrival && !photosensitivityNoticeHidden() && !photosensitivityNoticeSeenThisSession());
  const [showLorePopup, setShowLorePopup] = useState(false);
  // The nav bar belongs to the hideout itself, not to the arrival scene or the notice before it.
  useEffect(() => {
    if (!showArrival && !showNotice) return;
    document.body.setAttribute('data-hide-dock', '1');
    return () => document.body.removeAttribute('data-hide-dock');
  }, [showArrival, showNotice]);
  const [crewCommand, setCrewCommand] = useState<{ seq: number; kind: 'help' | 'encourage'; line: string } | undefined>();
  const commandCrew = (kind: 'help' | 'encourage') => {
    noticeSeqRef.current += 1;
    setCrewCommand({
      seq: noticeSeqRef.current,
      kind,
      line: t(kind === 'help' ? ('hideout.scene.helpReply' as never) : ('hideout.scene.encourageReply' as never)),
    });
  };
  const companion = travelLeadPet(meta);
  const nextDistrict = recommendDistrict(unlockedAreas, meta.clearedAreaIds);
  const advisorPet = meta.savedLokPets.find(p => meta.selectedLokPetIds.includes(p.id)) ?? meta.savedLokPets.find(p => p.starter);
  const advice = hideoutAdvice({
    evolutionReady: meta.savedLokPets.some(hasBranchToChoose),
    selected: meta.savedLokPets.some(p => p.stamina > 0 && meta.selectedLokPetIds.includes(p.id)),
    tired: Boolean(advisorPet && advisorPet.stamina <= 0),
    ready: meta.savedLokPets.some(p => p.stamina > 0),
    freshDistrict: Boolean(nextDistrict && !meta.clearedAreaIds.includes(nextDistrict.id)),
  });
  const legendaryPoliceDog = meta.savedLokPets.find((pet) => pet.roll.variantId === 'blue-616');
  const blue616 = LOKPET_VARIANTS_BY_ID['blue-616'];

  useEffect(() => {
    const updateVisibility = () => setIsPageVisible(document.visibilityState === 'visible');
    updateVisibility();
    document.addEventListener('visibilitychange', updateVisibility);
    return () => document.removeEventListener('visibilitychange', updateVisibility);
  }, []);

  useEffect(() => {
    refreshGeneratorIncome();
    const timer = window.setInterval(refreshGeneratorIncome, 15_000);
    return () => window.clearInterval(timer);
  }, [refreshGeneratorIncome]);

  // Once per hub mount -- claimDailyLogin itself is a no-op if today's bonus is already claimed.
  useEffect(() => {
    claimDailyLogin();
  }, [claimDailyLogin]);

  // Choice events that find you while you are in the hideout: a "something is happening" chip on
  // the strip (never a pop-up), and a nudge now and then after you have walked a good way.
  const [eventChip, setEventChip] = useState<string | null>(null);
  const eventChipRef = useRef<string | null>(null);
  eventChipRef.current = eventChip;
  const metaRef = useRef(meta);
  metaRef.current = meta;
  const lastWalkOfferRef = useRef(0);

  const offerChoiceEvent = (pool: string) => {
    const m = metaRef.current;
    const now = Date.now();
    if (eventChipRef.current || eventsLeftToday(m.hideoutLedger, now) <= 0) return;
    const pet = eventPetFor(m);
    const picked = pickChoiceEvent(pool, m.hideoutClaims, { now, pet, weather: getHideoutScene(activeRoomId).weather, musicPlaying: beatBus.read().source !== 'none' }, Math.random);
    if (picked) setEventChip(picked.id);
  };

  useEffect(() => {
    if (!meta.hideoutPreviewEnabled || meta.hideoutChoiceEvents === 'off' || showArrival) return undefined;
    const fast = import.meta.env.DEV && new URLSearchParams(window.location.search).has('fastPetEvents');
    const slow = meta.hideoutChoiceEvents === 'quiet' ? 3 : 1;
    let timer = 0;
    const schedule = (ms: number) => { timer = window.setTimeout(offer, ms); };
    const offer = () => {
      if (document.visibilityState === 'visible') offerChoiceEvent('idle');
      schedule((240_000 + Math.random() * 300_000) * slow);
    };
    schedule(fast ? 3000 : 90_000 * slow);
    return () => window.clearTimeout(timer);
    // The offer reads the latest meta through a ref, so only the settings restart the timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta.hideoutPreviewEnabled, meta.hideoutChoiceEvents, showArrival]);

  // A chip left alone fades after a minute, and a new room starts fresh.
  useEffect(() => {
    if (!eventChip) return undefined;
    const timer = window.setTimeout(() => setEventChip(null), 60_000);
    return () => window.clearTimeout(timer);
  }, [eventChip]);
  useEffect(() => { setEventChip(null); }, [activeRoomId]);

  const handleWalkBeat = () => {
    const m = metaRef.current;
    const now = Date.now();
    if (m.hideoutChoiceEvents === 'off' || now - lastWalkOfferRef.current < 180_000) return;
    lastWalkOfferRef.current = now;
    if (Math.random() < 0.3 * (m.hideoutChoiceEvents === 'quiet' ? 0.4 : 1)) offerChoiceEvent('walk');
  };

  /**
   * Optional procedural ambience for the room you are standing in. Off unless
   * the player turned it on, silent while the tab is hidden, and torn down on
   * every room change so two beds can never overlap.
   */
  const ambienceRef = useRef<AmbienceHandle | null>(null);
  useEffect(() => {
    // The arrival overlay owns its own (louder) ambience bed for as long as
    // it's showing -- starting this one too would run two beds at once.
    if (!meta.hideoutAmbienceEnabled || !isPageVisible || showArrival) return;
    const handle = startHideoutAmbience(ensureAudioContext(), scene, 0.35);
    if (!handle) return;
    ambienceRef.current = handle;
    return () => {
      handle.stop();
      ambienceRef.current = null;
    };
  }, [meta.hideoutAmbienceEnabled, isPageVisible, scene, ensureAudioContext, showArrival]);

  const weatherIcon = WEATHER_ICONS[scene.weather];
  const crewMoment = useMemo(
    () => scene.flavorLines[(roomAllies.length + (selectedCharacter.id.length % scene.flavorLines.length)) % scene.flavorLines.length],
    [roomAllies.length, scene.flavorLines, selectedCharacter.id],
  );

  if (!activeRoom) return null;

  if (showNotice) {
    return (
      <PhotosensitivityNotice
          onContinue={() => setShowNotice(false)}
          backdrop={
            <HideoutPreview
              rig={selectedCharacter.rig}
              palette={selectedCharacterPalette}
              height={200}
              className="w-full"
              pets={hideoutPets}
              weather="clear"
              biome={scene.biome}
              accent={scene.homeAccent}
              eventsMode="off"
              sceneStyle="block"
            />
          }
        />
      
    );
  }

  if (showArrival) {
    return (
      <HideoutArrivalOverlay
        character={selectedCharacter}
        palette={selectedCharacterPalette}
        scene={scene}
        ambienceEnabled={meta.hideoutAmbienceEnabled}
        ensureAudioContext={ensureAudioContext}
        onEnter={() => {
          hasShownHideoutArrivalThisSession = true;
          forceHideoutArrival = false;
          setShowArrival(false);
        }}
      />
    );
  }

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="min-h-[100dvh] bg-background text-foreground flex flex-col relative overflow-hidden"
    >
      <NotificationToasts />
      {chestScene && <ChestLatchScene key={chestScene.window} window={chestScene.window} onClose={() => setChestScene(null)} onOpenChest={finishChest} />}
      {chromeLayout === 'classic' ? <>
      {/* Classic corner controls remain available in Settings. */}
      <button
        type="button"
        onClick={() => setShowLorePopup(true)}
          aria-haspopup="dialog"
          aria-expanded={showLorePopup}
        className="fixed left-3 top-[calc(0.75rem+var(--lok-top,env(safe-area-inset-top,0px)))] z-50 inline-flex min-h-11 items-center gap-2 rounded-sm border border-red-500/80 bg-red-950/90 px-3.5 font-mono text-[10px] font-bold uppercase tracking-wider text-red-200 shadow-[0_0_15px_rgba(239,68,68,0.25)] backdrop-blur transition hover:border-red-400 hover:bg-red-900/90 hover:text-white sm:left-5 sm:top-[calc(1.25rem+var(--lok-top,env(safe-area-inset-top,0px)))]"
        data-testid="button-hub-mission-briefing"
        title={t('hub.missionBriefingTitle')}
      >
        <ShieldAlert className="h-4 w-4 text-red-400" />
        <span>{t('hub.missionBriefing')}</span>
      </button>

      {(meta.totalRuns > 0 || meta.devModeAllUnlocks) && (
        <button
          type="button"
          onClick={onOpenRunSetup}
          className="fixed right-[max(0.75rem,var(--safe-right))] top-[max(0.75rem,var(--safe-top))] z-50 inline-flex min-h-11 active:scale-95 items-center gap-2 border border-cyan-200/45 bg-slate-950/90 px-3 font-mono text-[10px] font-bold uppercase tracking-wider text-cyan-50 shadow-[0_6px_24px_rgba(0,0,0,.36)] backdrop-blur transition hover:border-cyan-100 hover:bg-slate-900 sm:right-5 sm:top-[calc(1.25rem+var(--lok-top,env(safe-area-inset-top,0px)))]"
          data-testid="button-open-run-setup"
          title={t('hub.looksLokpetsTitle')}
        >
          <Sparkles className="h-4 w-4 text-cyan-200" />
          <span>{t('common.looksLokpets')}</span>
        </button>
      )}
      {companion && (
        <div className="fixed right-[max(0.75rem,var(--safe-right))] top-[calc(4rem+var(--safe-top))] z-40 flex max-w-56 items-center gap-2 border border-pink-200/35 bg-slate-950/90 p-2 shadow-xl backdrop-blur sm:right-5 sm:top-[calc(5rem+var(--lok-top,env(safe-area-inset-top,0px)))]" data-testid="hideout-lokpet-companion">
          <LokPetIcon silhouette={companion.roll.silhouette} palette={petEvolvedLook(companion).palette} overlays={petEvolvedLook(companion).overlays} size={42} />
          <div className="min-w-0">
            <p className="truncate text-[10px] font-black uppercase text-pink-100">{companion.name ?? companion.roll.name}</p>
            <p className="font-mono text-[8px] uppercase tracking-wider text-white/55">
              {companion.stamina > 0 ? 'At your side' : meta.handheldDigiScopeOwned ? 'Resting in DigiScope' : 'Resting at the kennel'}
            </p>
          </div>
        </div>
      )}
      </> : null}
      <HideoutDirectionPanel
        hideoutRooms={hideoutRooms}
        travelRooms={travelRooms}
        lockedHideoutRooms={lockedHideoutRooms}
        lockedTravelRooms={lockedTravelRooms}
        roomId={roomId}
        onEnterRoom={enterRoom}
        travelEncountersEnabled={meta.travelEncountersEnabled}
      />
      <AnimatePresence mode="wait">
        <motion.div 
          key={activeRoom.id}
          initial={{ opacity: 0, scale: 1.05 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.5 }}
          className="absolute inset-0 z-0 pointer-events-none"
        >
          <div className="absolute inset-0 bg-background/90 z-10" />
          <div className="absolute inset-0 bg-gradient-to-t from-background via-background/80 to-transparent z-10" />
          {/* CSS background, not an <img>: reference art must never render as a
              raw document image if the stylesheet is missing. */}
          <div
            className="h-full w-full bg-cover bg-center opacity-40 mix-blend-luminosity grayscale scene-look-photo scene-look-original"
            style={{ backgroundImage: `url(${import.meta.env.BASE_URL}${activeRoom.backdrop})` }}
            aria-hidden="true"
          />
           <div
             // Bounded to one viewport, not `inset-0` against this screen's
             // full (much taller) scrollable height -- every child here uses
             // percentage positioning tuned for a viewport-height box. See
             // .agents/memory/hideout-ambiance.md for the bug this fixed.
             className={`hideout-ambient absolute inset-x-0 top-0 h-[100dvh] z-20 ${weatherClass(scene.weather)}`}
             style={{
               '--scene-accent': primePalette?.accent ?? scene.homeAccent,
               '--scene-sky': primePalette?.bodyDark ?? scene.skyAccent,
               animationPlayState: isPageVisible ? 'running' : 'paused',
             } as React.CSSProperties}
             aria-hidden="true"
           >
             <div className="hideout-sky-glow" />
             {meta.hideoutWeatherEnabled && (
               <>
                 <div className="hideout-cloud hideout-cloud-one" />
                 <div className="hideout-cloud hideout-cloud-two" />
                 <div className={`hideout-fliers hideout-fliers-${scene.motionKind}`}>
                   <span className="hideout-flier flier-one"><GameIcon name={scene.motionKind === 'motes' ? 'spark' : scene.motionKind === 'drones' ? 'diamond' : 'shock'} /></span>
                   <span className="hideout-flier flier-two">{scene.motionKind === 'motes' ? '·' : <GameIcon name={scene.motionKind === 'drones' ? 'diamondHollow' : 'shock'} />}</span>
                   <span className="hideout-flier flier-three"><GameIcon name={scene.motionKind === 'motes' ? 'spark' : scene.motionKind === 'drones' ? 'diamond' : 'shock'} /></span>
                 </div>
                 <div className="hideout-weather-particles" />
               </>
             )}
             <div className="hideout-home-art">
               {scene.biome === 'sanctum' && <div className="hideout-window-grid"><span /><span /><span /></div>}
               {scene.biome === 'rooftop' && <RadioTower className="h-20 w-20 opacity-40" />}
               {scene.biome === 'cellar' && <Trees className="h-20 w-20 opacity-35" />}
               {scene.biome === 'alley' && <Lamp className="h-20 w-20 opacity-40" />}
               {scene.biome === 'archive' && <BookOpen className="h-20 w-20 opacity-35" />}
             </div>
           </div>
        </motion.div>
      </AnimatePresence>

      <div className={`relative z-20 flex-1 flex flex-col p-6 pb-32 sm:pb-6 sm:pl-24`}>
        {chromeLayout === 'new' ? (
    <div className="hub-dock mb-3 flex flex-col gap-2 border border-white/15 bg-black/90 p-3 shadow-xl backdrop-blur sm:p-4 lg:flex-row lg:items-center lg:pr-56" data-testid="hub-control-dock">
      <div className="flex flex-wrap items-center gap-2">
        {onBack ? <button type="button" onClick={onBack} className="inline-flex min-h-10 items-center gap-1 border border-white/15 px-2 text-[10px] font-bold uppercase tracking-widest text-white/55 hover:border-white/40 hover:text-white" data-testid="button-hub-back-to-intro" aria-label={t('hubScreen.backToTitle')}><ArrowLeft className="h-4 w-4" /> {t('hubScreen.back')}</button> : null}
        <button type="button" onClick={() => setShowLorePopup(true)} aria-haspopup="dialog" aria-expanded={showLorePopup} className="inline-flex min-h-10 items-center gap-2 border border-red-500/60 bg-red-950/40 px-3 font-mono text-[10px] font-bold uppercase tracking-wider text-red-100 hover:border-red-300" data-testid="button-hub-mission-briefing" title={t('hub.missionBriefingTitle')}><ShieldAlert className="h-4 w-4 text-red-400" />{t('hub.missionBriefing')}</button>
        <HideoutEndgameDock onOpen={onOpen} compact />
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-2 lg:ml-auto lg:justify-end">
        {companion ? <div className="flex min-w-0 max-w-full items-center gap-2 border border-pink-200/35 bg-slate-950/80 p-2" data-testid="hideout-lokpet-companion"><LokPetIcon silhouette={companion.roll.silhouette} palette={petEvolvedLook(companion).palette} overlays={petEvolvedLook(companion).overlays} size={36} /><div className="min-w-0"><p className="truncate text-[10px] font-black uppercase text-pink-100">{companion.name ?? companion.roll.name}</p><p className="font-mono text-[8px] uppercase tracking-wider text-white/55">{companion.stamina > 0 ? 'At your side' : meta.handheldDigiScopeOwned ? 'Resting in DigiScope' : 'Resting at the kennel'}</p></div></div> : null}
        <MusicNowPlaying placement="inline" onOpenMusic={() => onOpen('music')} />
      </div>
    </div>
        ) : null}
        {chromeLayout === 'classic' ? <HideoutEndgameDock onOpen={onOpen} /> : null}
        {meta.hideoutPreviewEnabled && (
          <HideoutPreview
            rig={selectedCharacter.rig}
            palette={selectedCharacterPalette}
            height={meta.hideoutSceneStyle === 'cage' ? 220 : 176}
            className="mb-6 -mx-6 w-[calc(100%+3rem)]! max-w-none sm:mx-0 sm:w-full!"
            pets={hideoutPets}
            weather={scene.weather}
            biome={scene.biome}
            accent={scene.homeAccent}
            eventsMode={meta.hideoutEvents}
            onPetCare={careForLokPet}
            onPetEvent={completeHideoutEvent}
            firstEventDelayMs={import.meta.env.DEV && new URLSearchParams(window.location.search).has('fastPetEvents') ? 600 : undefined}
            props={hideoutPropInfos}
            interactive={meta.hideoutInteractive}
            keyboardActive={!showArrival && !showNotice && !showLorePopup && !showCurrencyGlossary && !showLokChat && !chestScene}
            notice={stripNotice}
            crewSpeak={crewLineFor}
            say={crewSay}
            crewCommand={crewCommand}
            sceneStyle={meta.hideoutSceneStyle}
            speechBubblesEnabled={meta.hideoutSpeechBubblesEnabled}
            summonSeq={summonSeq}
            onPickup={handlePickup}
            ball={{ present: ballOut && meta.ownsBall && meta.hideoutInteractive, themeId: meta.uiTheme }}
            cue={playCue}
            onPropUse={handlePropUse}
            onFocusPet={setFocusPetId}
            onWalkBeat={handleWalkBeat}
            eventChip={eventChip ? { label: t('hideout.life.eventChip'), aria: t('hideout.life.eventChipAria') } : null}
            onEventChip={() => {
              const id = eventChip;
              setEventChip(null);
              if (id) onStartChoiceEvent?.(id);
            }}
          />
        )}
        {activeRoomId === 'main-floor' && meta.hideoutInteractive && chestAvailability === 'out' ? (
          <button type="button" data-testid="button-inspect-lucky-chest" onClick={() => handlePropUse('lucky-chest')} className="mb-3 flex min-h-12 w-full items-center justify-between gap-3 border border-[#a17a42] bg-[#241d15] px-3 text-left text-[#ead4a8] hover:border-[#edc687]">
            <span className="flex items-center gap-2 text-xs font-black uppercase"><GameIcon name="lock" />{t('chest.latch.available')}</span>
            <span className="text-xs font-bold">{t('chest.latch.inspect')}</span>
          </button>
        ) : null}
        {nextStep ? (
          <div className="mb-3 flex flex-wrap items-center gap-2 border border-cyan-300/35 bg-cyan-300/5 px-3 py-2" data-testid="hideout-next-step" role="status">
            <span className="font-mono text-[10px] font-black uppercase tracking-[.2em] text-cyan-200">{t('hideout.next.label')}</span>
            <span className="min-w-0 flex-1 text-sm font-semibold text-white">{t(`hideout.next.${nextStep.id}` as Parameters<typeof t>[0])}</span>
            <button type="button" onClick={() => goToNextStep(nextStep)} className="min-h-11 bg-cyan-300 px-4 text-xs font-black uppercase tracking-widest text-black" data-testid="button-next-step-go">{t('hideout.next.go')}</button>
            <button type="button" onClick={() => markStep(nextStep, 'skipped')} className="min-h-11 px-3 font-mono text-[10px] font-bold uppercase tracking-widest text-white/55 hover:text-white" data-testid="button-next-step-later">{t('hideout.next.later')}</button>
          </div>
        ) : null}
        {!nextStep && meta.totalRuns > 0 ? (
          <section className="mb-4 flex flex-wrap items-center gap-3 border border-primary/30 bg-black/65 p-3 sm:p-4" data-testid="hideout-advisor">
            {advisorPet ? <LokPetIcon silhouette={advisorPet.roll.silhouette} palette={petEvolvedLook(advisorPet).palette} overlays={petEvolvedLook(advisorPet).overlays} size={48} /> : null}
            <div className="min-w-0 flex-1">
              <p className="font-mono text-[10px] font-black uppercase tracking-widest text-primary">{advisorPet ? petCallName(advisorPet) : t('journey.advisor.title')}</p>
              <p className="mt-1 text-sm leading-snug text-white/85">{t(`journey.advisor.${advice}`, { district: nextDistrict?.name ?? '' })}</p>
            </div>
            <button type="button" onClick={() => advice === 'equip' ? onOpenRunSetup() : onOpen(advice === 'evolve' || advice === 'rest' ? 'kennel' : 'runs')} className="min-h-11 border border-primary/60 bg-primary/10 px-4 py-2 text-xs font-black uppercase text-primary hover:bg-primary hover:text-primary-foreground active:scale-[.98] transition" data-testid="button-advisor-go">{t(advice === 'equip' ? 'journey.advisor.looks' : advice === 'evolve' || advice === 'rest' ? 'journey.advisor.kennel' : 'journey.advisor.maps')}</button>
          </section>
        ) : null}
        {meta.hideoutPreviewEnabled && meta.ownsBall && meta.hideoutInteractive ? (
          <div className="mb-3 -mt-3 flex items-center gap-3">
            <button
              type="button"
              onClick={() => setBallOut((out) => !out)}
              className="border border-border px-3 py-1.5 text-xs font-bold uppercase tracking-wide hover:bg-white/10"
              data-testid="button-toggle-ball"
            >
              {ballOut ? t('hideout.ball.putAway') : t('hideout.ball.putOut')}
            </button>
            {ballOut ? <span className="text-xs text-muted-foreground">{t('hideout.ball.hint')}</span> : null}
          </div>
        ) : null}
        {meta.hideoutPreviewEnabled && meta.hideoutPetPlay && focusPet && (meta.totalRuns > 0 || meta.devModeAllUnlocks) ? (
          <HideoutPlayBar
            pet={focusPet}
            others={hideoutPets.filter((pet) => pet.id !== focusPet.id).map((pet) => ({ id: pet.id, name: pet.name }))}
            onPlay={handlePlay}
            onSwitch={setFocusPetId}
          />
        ) : null}
        <div className="hub-rail mb-5 flex flex-wrap items-center gap-2 rounded border border-white/10 bg-black/50 px-3 py-2" data-testid="hideout-scene-controls">
          <span className="text-[10px] font-black uppercase tracking-widest text-primary">{t('hideout.scene.title' as never)}</span>
          {([['cage', 'hideout.scene.cage'], ['block', 'hideout.scene.oldBlock']] as const).map(([style, labelKey]) => (
            <button key={style} type="button" onClick={() => setHideoutSceneStyle(style)} aria-pressed={meta.hideoutSceneStyle === style} className={`rounded border px-2 py-1 text-[10px] font-bold uppercase tracking-wide transition-colors ${meta.hideoutSceneStyle === style ? 'border-primary bg-primary text-primary-foreground' : 'border-white/15 bg-white/5 text-white/70 hover:bg-white/15'}`} data-testid={`button-hideout-scene-${style}`}>{t(labelKey as never)}</button>
          ))}
          <span className="ml-2 text-[10px] font-black uppercase tracking-widest text-primary">{t('hideout.scene.chat' as never)}</span>
          {([true, false] as const).map((enabled) => (
            <button key={String(enabled)} type="button" onClick={() => setHideoutSpeechBubbles(enabled)} aria-pressed={meta.hideoutSpeechBubblesEnabled === enabled} className={`rounded border px-2 py-1 text-[10px] font-bold uppercase tracking-wide transition-colors ${meta.hideoutSpeechBubblesEnabled === enabled ? 'border-cyan-200 bg-cyan-100 text-slate-950' : 'border-white/15 bg-white/5 text-white/70 hover:bg-white/15'}`} data-testid={`button-hideout-chat-${enabled ? 'on' : 'off'}`}>{t(enabled ? ('settings.hideout.on' as never) : ('settings.hideout.off' as never))}</button>
          ))}
          <button type="button" disabled={!rescuedAllies.length} onClick={() => commandCrew('help')} className="rounded border border-amber-300/50 bg-amber-400/10 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-amber-100 enabled:hover:bg-amber-400/20 disabled:opacity-40" data-testid="button-hideout-call-help">{t('hideout.scene.callHelp' as never)}</button>
          <button type="button" disabled={!rescuedAllies.length} onClick={() => commandCrew('encourage')} className="rounded border border-pink-300/50 bg-pink-400/10 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-pink-100 enabled:hover:bg-pink-400/20 disabled:opacity-40" data-testid="button-hideout-encourage">{t('hideout.scene.encourage' as never)}</button>
          <button type="button" onClick={() => setUiChromeLayout(chromeLayout === 'new' ? 'classic' : 'new')} className="ml-auto border border-white/20 px-2 py-1 font-mono text-[9px] font-bold uppercase tracking-wide text-white/65 hover:border-primary hover:text-white" data-testid="button-toggle-hub-layout">{chromeLayout === 'new' ? 'Classic corners' : 'New control dock'}</button>
        </div>
        <header className="mb-4 sm:mb-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-4 sm:gap-4 sm:mb-8">
            <div>
              {onBack && chromeLayout === 'classic' && (
                <button
                  type="button"
                  onClick={onBack}
                  className="group mb-6 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-muted-foreground transition-colors hover:text-primary"
                  data-testid="button-hub-back-to-intro"
                >
                  <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-1" />
                  {t('common.back')}
                </button>
              )}
              <p className="text-primary text-xs uppercase tracking-[0.3em] font-bold mb-2">{t('hub.kicker')}</p>
              <h1 className="text-4xl md:text-5xl font-black text-white drop-shadow-md">{t('hub.title')}</h1>
            </div>
            <div className="text-left sm:text-right border-l-2 sm:border-l-0 sm:border-r-2 border-primary pl-4 sm:pl-0 sm:pr-4">
              <div className="mb-1 flex items-center gap-1.5 justify-start sm:justify-end">
                <p className="text-xs uppercase tracking-widest text-muted-foreground">{t('hub.sessionStats')}</p>
                <button
                  type="button"
                  onClick={() => setShowCurrencyGlossary((value) => !value)}
                  aria-expanded={showCurrencyGlossary}
                  aria-label={t('hubScreen.whatDoTheseCurrenciesMean')}
                  className="text-muted-foreground transition-colors hover:text-primary"
                  data-testid="button-toggle-currency-glossary"
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                </button>
              </div>
              <p
                className="flex items-center gap-1.5 justify-start sm:justify-end text-lg font-black text-amber-300"
                data-testid="text-cred-balance"
                title={t('hubScreen.credTheMainCurrencyEarned')}
              >
                <Coins className={`h-4 w-4 ${meta.ownedGeneratorIds.length > 0 ? 'hub-cred-pulse' : ''}`} />
                {meta.cred} cred
              </p>
              <p className="text-sm font-bold">
                <span className="text-white">{meta.totalRuns}</span> runs <span className="opacity-50">/</span> <span className="text-white">{meta.totalKills}</span> defeated
              </p>
              {meta.lootTokens > 0 && (
                <p
                  className="text-xs font-mono text-amber-400 mt-1"
                  title={t('hubScreen.lootTokensEarnedFromRuns')}
                >
                  <Package className="inline w-3 h-3 mr-1" />{meta.lootTokens} loot tokens
                </p>
              )}
              {meta.skeletonKeys > 0 && (
                <p
                  className="text-xs font-mono text-sky-400 mt-1"
                  title={t('hubScreen.skeletonKeysRarerDropsSpent')}
                >
                  <KeyRound className="inline w-3 h-3 mr-1" />{meta.skeletonKeys} skeleton keys
                </p>
              )}
              {session && lokBalance !== null && (
                <button
                  type="button"
                  onClick={() => onOpen('account')}
                  className="mt-1 flex items-center gap-1 text-xs font-mono text-violet-300 hover:text-violet-200 justify-start sm:justify-end w-full"
                  data-testid="button-lok-token-balance"
                  title={t('hubScreen.loktokensYourAccountlinkedBalanceTied')}
                >
                  <Sparkles className="inline w-3 h-3" />{lokBalance} LokTokens
                </button>
              )}
              {(roomId === 'main-floor' || roomId === 'the-back-room') && <button type="button" onClick={() => onOpen('locker')} className="mt-2 flex min-h-10 items-center gap-2 border border-primary/50 bg-primary/10 px-3 py-2 text-xs font-bold text-primary" data-testid="button-open-locker"><Paintbrush className="h-4 w-4" />{t('hubScreen.personalLocker')}</button>}
              {showCurrencyGlossary && <CurrencyGlossary />}
            </div>
          </div>

          <div className="mb-6">
            <CollapsibleSection
              title={t('hubScreen.resources')}
              subtitle={t('hubScreen.everythingYoureHolding')}
              defaultCollapsed={meta.hideoutSectionsCollapsedByDefault}
              testId="section-resources"
            >
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="resource-list">
                {([
                  { id: 'cred', name: 'Cred', value: meta.cred, color: 'text-amber-300' },
                  { id: 'lootTokens', name: 'Loot tokens', value: meta.lootTokens, color: 'text-amber-400' },
                  { id: 'skeletonKeys', name: 'Skeleton keys', value: meta.skeletonKeys, color: 'text-sky-400' },
                  { id: 'cardCredits', name: 'Card credits', value: meta.cardCredits, color: 'text-emerald-300' },
                  { id: 'lokPetTreats', name: 'Pet treats', value: meta.lokPetTreats, color: 'text-pink-300' },
                  { id: 'petElixirs', name: 'Pet elixirs', value: meta.petElixirs, color: 'text-fuchsia-300' },
                  { id: 'grpdSeals', name: 'GRPD seals', value: grpdAvailableSeals(meta.totalKills, meta.grpdSpentSeals), color: 'text-blue-300' },
                  ...(activeEventBuff(meta.eventBuff, Date.now()) ? [{ id: 'eventBuff', name: t('eventbuff.tile'), value: t(`eventbuff.${meta.eventBuff!.buffId}.name` as never), color: 'text-cyan-300' }] : []),
                  { id: 'runStreak', name: t('hub.resource.streak'), value: `${meta.runStreak} (${t('hub.resource.streakBest', { best: meta.bestRunStreak })})`, color: 'text-orange-300' },
                  ...(meta.rescuedAllyIds.length > 0 ? [{ id: 'crewMorale', name: t('hub.resource.morale'), value: meta.crewMorale > 0 ? `+${meta.crewMorale}` : meta.crewMorale, color: meta.crewMorale < 0 ? 'text-red-400' : 'text-lime-300' }] : []),
                  ...(session && lokBalance !== null ? [{ id: 'lokTokens', name: 'LokTokens', value: lokBalance, color: 'text-violet-300' }] : []),
                ]).map((r) => (
                  <div key={r.id} className="border border-border bg-black/20 p-2" data-testid={`resource-${r.id}`}>
                    <p className="truncate text-[10px] uppercase tracking-wide text-muted-foreground">{r.name}</p>
                    <p className={`font-mono text-sm font-black ${r.color}`}>{r.value}</p>
                  </div>
                ))}
              </div>
            </CollapsibleSection>
          </div>

          <div className="mb-6">
            <CollapsibleSection
              title={t('hubScreen.passiveIncome')}
              subtitle={t('hubScreen.rentItOnceItKeeps')}
              defaultCollapsed={meta.hideoutSectionsCollapsedByDefault}
              testId="section-generators"
            >
            <div className="grid gap-2 sm:grid-cols-3">
              {RENTABLE_GENERATORS.map((generator) => {
                const owned = meta.ownedGeneratorIds.includes(generator.id);
                const affordable = meta.cred >= generator.cost;
                return (
                  <div
                    key={generator.id}
                    className={`flex items-center justify-between gap-2 border p-2 ${owned ? 'border-amber-400/50 bg-amber-400/5' : 'border-border bg-black/20'}`}
                    data-testid={`generator-${generator.id}`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-bold uppercase text-white">{generator.name}</p>
                      <p className="text-[10px] text-muted-foreground">
                        {owned ? `+${generator.credPerMinute} cred/min` : `${generator.cost} cred · +${generator.credPerMinute}/min`}
                      </p>
                    </div>
                    {owned ? (
                      <Coins className="h-4 w-4 shrink-0 text-amber-300 hub-cred-pulse" />
                    ) : (
                      <button
                        type="button"
                        onClick={() => buyGenerator(generator.id)}
                        disabled={!affordable}
                        className="shrink-0 border border-amber-400/40 bg-amber-400/10 px-2 py-1 font-mono text-[9px] font-bold uppercase text-amber-200 disabled:opacity-30"
                        data-testid={`button-buy-generator-${generator.id}`}
                      >
                        Rent
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            </CollapsibleSection>
          </div>

          <div ref={roomNavRef} className="mb-6 grid gap-4 lg:grid-cols-2">
            {([
              { kind: 'hideout', title: t('hub.nav.hideout.title'), note: t('hub.nav.hideout.note'), rooms: hideoutRooms, locked: lockedHideoutRooms },
              { kind: 'travel', title: t('hub.nav.travel.title'), note: meta.travelEncountersEnabled ? t('hub.nav.travel.note') : t('hub.nav.travel.noteOff'), rooms: travelRooms, locked: lockedTravelRooms },
            ] as const).map((group) => (
              <section
                key={group.kind}
                aria-label={group.title}
                className={`border p-3 ${group.kind === 'travel' ? 'border-amber-400/30 bg-amber-950/10' : 'border-emerald-400/30 bg-emerald-950/10'}`}
                data-testid={`room-group-${group.kind}`}
              >
                <h2 className={`font-mono text-[10px] font-black uppercase tracking-[0.25em] ${group.kind === 'travel' ? 'text-amber-300' : 'text-emerald-300'}`}>{group.title}</h2>
                <p className="mb-3 mt-1 text-[11px] text-muted-foreground">{group.note}</p>
                <nav className="flex flex-wrap gap-2" aria-label={group.title}>
                  {group.rooms.map((room) => {
                    const isActive = room.id === roomId;
                    return (
                      <button
                        key={room.id}
                        type="button"
                        data-nav-item
                        onClick={() => enterRoom(room.id)}
                        className={`px-4 py-3 text-xs font-bold uppercase tracking-wider transition-all border ${
                          isActive
                            ? 'bg-primary text-primary-foreground border-primary'
                            : 'bg-card text-muted-foreground border-border hover:border-primary/50 hover:text-white'
                        }`}
                        data-active={isActive}
                        data-room-kind={room.kind}
                        data-testid={`button-room-${room.id}`}
                      >
                        {room.name}
                        {room.kind === 'travel' && meta.travelEncountersEnabled && (
                          <span className="ml-2 border border-amber-400/50 px-1 py-0.5 font-mono text-[8px] tracking-wider text-amber-300" data-testid={`badge-ambush-${room.id}`}>{t('hub.nav.travel.badge')}</span>
                        )}
                      </button>
                    );
                  })}
                </nav>
                {group.locked.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2" data-testid={`hideout-locked-rooms-${group.kind}`}>
                    {group.locked.map((room) => (
                      <div
                        key={room.id}
                        className="flex items-center gap-2 border border-dashed border-border px-4 py-3 text-xs uppercase tracking-wider text-muted-foreground/70"
                        title={describeUnlock(room.unlock)}
                        data-testid={`locked-room-${room.id}`}
                      >
                        <Lock className="h-3 w-3" />
                        <span>{room.name}</span>
                        <span className="hidden font-normal normal-case tracking-normal text-muted-foreground/60 sm:inline">
                          — {describeUnlock(room.unlock)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            ))}
          </div>

        <LokPromoCycle onOpen={onPromo} />
        <section className="mb-6">
          <div className="flex items-center gap-3 mb-6">
            <div className="h-px bg-border flex-1" />
            <p className="text-xs uppercase tracking-widest text-primary font-bold">{t('hubScreen.playingAs')} <span className="text-white">{selectedCharacter.name}</span></p>
            <div className="h-px bg-border flex-1" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {activeRoom.features.map(feature => {
              // 'allies' is rendered separately below, skip it here
              if (feature === 'allies') return null;
              
              const config = PANEL_CONFIG[feature as HubPanel];
              if (!config) return null;
              
              const Icon = config.icon;
              const isPrimary = feature === 'runs';

              return (
                <button 
                  key={feature}
                  type="button" 
                  onClick={() => onOpen(feature as HubPanel)} 
                  className={`group relative p-6 text-left border flex flex-col gap-4 transition-all overflow-hidden ${
                    isPrimary 
                      ? 'bg-primary text-primary-foreground border-primary hover:bg-white' 
                      : 'bg-card border-border hover:border-primary'
                  }`}
                  data-testid={config.testId}
                >
                  {isPrimary && (
                    <div className="absolute inset-0 bg-[linear-gradient(45deg,transparent_25%,rgba(255,255,255,0.2)_50%,transparent_75%)] bg-[length:250%_250%,100%_100%] animate-[shimmer_2s_infinite] pointer-events-none" />
                  )}
                  <Icon className={`w-8 h-8 ${isPrimary ? 'text-primary-foreground' : 'text-primary group-hover:text-white transition-colors'}`} />
                  <div className="relative z-10">
                    <h3 className={`text-2xl font-black uppercase tracking-tight ${isPrimary ? 'text-primary-foreground' : 'text-white'}`}>{t(`hub.room.${feature as HubPanel}.label`)}</h3>
                    <p className={`text-xs uppercase tracking-wider mt-1 ${isPrimary ? 'text-primary-foreground/80' : 'text-muted-foreground group-hover:text-gray-300'}`}>
                      {t(`hub.room.${feature as HubPanel}.description`)}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {(meta.threatMatrixUnlocked || (meta.vendorPurchases?.['threat-matrix-console'] ?? 0) > 0) && (
          <section className="mb-8 border border-cyan-500/40 bg-cyan-950/25 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-lg shadow-lg" data-testid="section-threat-matrix-banner">
            <div className="flex items-center gap-3">
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded border border-cyan-400/50 bg-cyan-900/40 text-cyan-300">
                <ShieldAlert className="h-6 w-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-400">{t('hubScreen.securityOverrideTerminal')}</span>
                  <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-cyan-200">ONLINE</span>
                </div>
                <h3 className="text-base font-black uppercase text-white tracking-wide">{t('hubScreen.threatMatrixQuarantineConsole')}</h3>
                <p className="text-xs text-cyan-200/70">
                  Override spawn tables, quarantine enemy specimens, or trigger Universal Cross-Map Incursions.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpen('threat-matrix')}
              className="flex shrink-0 items-center justify-center gap-2 rounded border border-cyan-400 bg-cyan-500/20 px-4 py-2 font-mono text-xs font-bold uppercase tracking-wider text-cyan-200 hover:bg-cyan-500/35 transition-all shadow-md"
            >
              Access Terminal
            </button>
          </section>
        )}

        {activeRoom.id === 'grpd-station' && (
          <section className="mb-8 border border-sky-300/40 bg-sky-950/30 p-4 sm:p-5" data-testid="section-grpd-armory">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div><p className="font-mono text-[10px] font-bold uppercase tracking-widest text-sky-200">{t('hubScreen.divisionStEvidenceRoom')}</p><h2 className="mt-1 text-xl font-black text-white">{t('hubScreen.grpdArmory')}</h2><p className="mt-1 text-sm text-sky-100/70">{armoryAnchor === 'station' ? 'Browse sealed designs, fabricate field prototypes, and choose which weapons may appear in future runs.' : 'The keeper hummed the Armory to the hideout. Its protected entrance is on the main floor until it returns.'}</p></div>
              {armoryAnchor === 'station' && <button type="button" onClick={() => onOpen('grpd-armory')} className="min-h-11 border border-sky-200/70 bg-sky-300/15 px-4 font-mono text-xs font-black uppercase text-sky-50 hover:bg-sky-300/25" data-testid="button-open-grpd-armory">{t('hubScreen.openArmory')}</button>}
            </div>
          </section>
        )}

        {activeRoom.id === 'grpd-vault' && blue616 && (
          <section className="mb-8 border border-sky-300/45 bg-sky-950/35 p-4 shadow-[0_0_36px_rgba(96,165,250,.12)] sm:p-6" data-testid="section-grpd-vault-k9">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
              <div className="grid h-28 w-28 shrink-0 place-items-center border border-sky-300/50 bg-slate-950/80">
                <LokPetIcon silhouette={blue616.silhouette} palette={blue616.palette} size={88} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="border border-amber-300/50 bg-amber-300/10 px-2 py-1 font-mono text-[10px] font-black uppercase tracking-[0.2em] text-amber-200">{t('hubScreen.legendaryK9')}</span>
                  <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-sky-200">{t('hubScreen.grpdCallSign616')}</span>
                </div>
                <h2 className="mt-2 text-3xl font-black uppercase tracking-tight text-white">{t('hubScreen.blue616')}</h2>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-sky-100/70">{t('hubScreen.theVaultGuardianHeldThe')}</p>
                <p className="mt-3 font-mono text-[10px] font-bold uppercase tracking-widest text-white/55">{t('hubScreen.heavyShotBluelineFrostLast')}</p>
              </div>
              {legendaryPoliceDog ? (
                <div className="flex shrink-0 flex-col items-stretch gap-2 sm:min-w-44">
                  <div className="flex items-center justify-center gap-2 border border-emerald-300/45 bg-emerald-400/10 px-4 py-3 font-mono text-xs font-black uppercase tracking-wider text-emerald-200" data-testid="status-blue-616-recovered">
                    <ShieldCheck className="h-4 w-4" /> Recovered
                  </div>
                  <button type="button" onClick={onOpenRunSetup} className="border border-sky-300/45 bg-sky-300/10 px-4 py-3 font-mono text-xs font-black uppercase tracking-wider text-sky-100 transition hover:bg-sky-300/20" data-testid="button-equip-blue-616">
                    Equip LokPet
                  </button>
                </div>
              ) : (
                <button type="button" onClick={claimLegendaryPoliceDog} className="flex shrink-0 items-center justify-center gap-2 border border-sky-200 bg-sky-300/15 px-5 py-4 font-mono text-xs font-black uppercase tracking-wider text-sky-50 transition hover:bg-sky-300/30 sm:min-w-44" data-testid="button-claim-blue-616">
                  <Dog className="h-5 w-5" /> Claim Blue 616
                </button>
              )}
            </div>
          </section>
        )}

         {newlyRescuedAlly && (
           <section className="mb-8 border border-emerald-300/40 bg-emerald-950/20 p-4 sm:p-5" data-testid="section-welcome-home">
             <div className="mb-3 flex items-center gap-2">
               <PartyPopper className="h-5 w-5 text-emerald-300" />
               <p className="text-xs font-bold uppercase tracking-[0.25em] text-emerald-300">{t('hubScreen.welcomeHome')}</p>
             </div>
             <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
               <HideoutVignette
                 left={{ name: selectedCharacter.name, rig: selectedCharacter.rig, palette: selectedCharacterPalette }}
                 right={{ name: newlyRescuedAlly.name, rig: allyRig(newlyRescuedAlly), palette: newlyRescuedAlly.palette }}
                 size={110}
               />
               <p className="text-sm text-white/80">
                 <span className="font-black uppercase text-white">{newlyRescuedAlly.name}</span> made it back with {selectedCharacter.name}.
                 {' '}{newlyRescuedAlly.boostLabel}
               </p>
             </div>
           </section>
         )}

          <div className="p-4 bg-card border border-border">
            <h2 className="text-xl font-bold text-white mb-1">{activeRoom.subtitle}</h2>
            <p className="text-sm text-muted-foreground">{activeRoom.description}</p>
          </div>
            <div className="mt-3">
            <CollapsibleSection
              title={t('hubScreen.sceneSanctumLinks')}
              subtitle={`${scene.weatherLabel} · ${scene.homeName}`}
              defaultCollapsed={meta.hideoutSectionsCollapsedByDefault}
              testId="hideout-scene"
            >
            <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
             <div className="flex min-w-0 items-center gap-3 border border-white/10 bg-black/30 p-3">
               <span className="grid h-10 w-10 place-items-center border border-primary/40 bg-primary/10 text-primary">
                 {(() => { const Icon = weatherIcon; return <Icon className="h-5 w-5" />; })()}
               </span>
               <div>
                 <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-primary">{scene.weatherLabel}</p>
                 <p className="text-xs text-muted-foreground">{scene.weatherDescription}</p>
               </div>
             </div>
                <div className="flex min-w-0 items-center gap-2 border border-white/10 bg-black/30 p-3">
                  <Building2 className="hidden h-4 w-4 text-primary sm:block" />
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white">{scene.homeName}</p>
                    <p className="text-[11px] text-muted-foreground">{scene.homeDescription}</p>
                  </div>
                </div>
            </div>
              <div className="grid min-w-0 gap-2 text-left sm:grid-cols-2 xl:grid-cols-3 [&>button]:min-w-0 [&>button]:w-full [&>button>span]:min-w-0 [&>button>svg]:shrink-0">
                {activeRoom.id === 'main-floor' && (
                  <button
                    type="button"
                    onClick={onOpenMapEditor}
                    data-testid="button-hideout-computer"
                    className="group flex items-center gap-3 border border-cyan-200/35 bg-cyan-950/30 px-3 py-2 text-left transition hover:border-cyan-200/80 hover:bg-cyan-950/60"
                  >
                    <MonitorDot className="h-5 w-5 text-cyan-200 transition group-hover:text-white" />
                    <span>
                      <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-cyan-100">{t('hubScreen.sanctumComputer')}</span>
                      <span className="block text-[10px] text-cyan-100/60">{t('hubScreen.openMapBuilder')}</span>
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-cyan-200/70" />
                  </button>
                )}
                {activeRoom.id === 'main-floor' && (
                  <button
                    type="button"
                    onClick={onOpenSectorCommand}
                    data-testid="button-hideout-sector-command"
                    className="group flex items-center gap-3 border border-amber-200/35 bg-amber-950/30 px-3 py-2 text-left transition hover:border-amber-200/80 hover:bg-amber-950/60"
                  >
                    <Radio className="h-5 w-5 text-amber-200 transition group-hover:text-white" />
                    <span>
                      <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-amber-100">{t('hubScreen.sectorCommand')}</span>
                      <span className="block text-[10px] text-amber-100/60">{t('hubScreen.directCapturedUnitsCampaign')}</span>
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-amber-200/70" />
                  </button>
                )}
                {onOpenLokParty && (
                  <button
                    type="button"
                    onClick={onOpenLokParty}
                    data-testid="button-hideout-lok-party"
                    className="group relative flex items-center gap-3 overflow-hidden border-2 border-amber-300/70 bg-gradient-to-r from-[#3b2a20] via-[#5a3a6e] to-[#1d1450] px-3 py-2 text-left shadow-[0_0_18px_rgba(255,207,60,0.25)] transition hover:border-amber-200 hover:shadow-[0_0_26px_rgba(255,207,60,0.45)]"
                  >
                    <PartyDoorGlyph />
                    <span>
                      <span className="block font-mono text-[11px] font-black uppercase tracking-widest text-amber-200">{t('lokParty.door.title')}</span>
                      <span className="block text-[10px] text-amber-100/80">{t('lokParty.door.sub')}</span>
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-amber-200/80" />
                  </button>
                )}
                {activeRoom.id === 'main-floor' && onOpenLokPetBattle && (
                  <button
                    type="button"
                    onClick={onOpenLokPetBattle}
                    data-testid="button-hideout-lokpet-battle"
                    className="group flex items-center gap-3 border border-pink-400/40 bg-pink-950/40 px-3 py-2 text-left transition hover:border-pink-300 hover:bg-pink-950/70"
                  >
                    <Swords className="h-5 w-5 text-pink-300 transition group-hover:text-white" />
                    <span>
                      <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-pink-200">{t('hubScreen.litCornerBattleArena')}</span>
                      <span className="block text-[10px] text-pink-200/70">Experimental · LokPet Battles · Sparring & League</span>
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-pink-300/80" />
                  </button>
                )}
                {activeRoom.id === 'main-floor' && (meta.trainingWeaponRackOwned || meta.devModeAllUnlocks) ? (
                  <button
                    type="button"
                    onClick={onOpenTrainingArena}
                    data-testid="button-hideout-training-arena"
                    className="group flex items-center gap-3 border border-cyan-300/45 bg-cyan-950/45 px-3 py-2 text-left transition hover:border-cyan-200 hover:bg-cyan-950/75"
                  >
                    <Swords className="h-5 w-5 text-cyan-200 transition group-hover:text-white" />
                    <span>
                      <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-cyan-100">{t('training.hub.title')}</span>
                      <span className="block text-[10px] text-cyan-100/70">{t('training.hub.open')}</span>
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-cyan-200/80" />
                  </button>
                ) : activeRoom.id === 'main-floor' ? (
                  <div className="flex items-center gap-3 border border-white/10 bg-black/25 px-3 py-2 opacity-70" data-testid="training-arena-locked">
                    <Swords className="h-5 w-5 text-white/35" />
                    <span className="min-w-0 flex-1">
                      <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-white/55">{t('training.hub.locked')}</span>
                      <span className="block text-[10px] text-white/40">{t('training.hub.shopHint')}</span>
                    </span>
                    <button type="button" onClick={() => onOpen('lok-shop')} className="border border-violet-300/40 px-2 py-1 font-mono text-[8px] font-bold uppercase tracking-widest text-violet-200 hover:bg-violet-200/10" data-testid="button-training-arena-shop">{t('training.hub.shop')}</button>
                  </div>
                ) : null}
                {activeRoom.id === 'main-floor' && (
                  <button
                    type="button"
                    onClick={() => onOpen('dust-mite-rancher')}
                    data-testid="button-hideout-dust-mite-rancher"
                    className="group flex items-center gap-3 border border-amber-400/40 bg-amber-950/40 px-3 py-2 text-left transition hover:border-amber-300 hover:bg-amber-950/70"
                  >
                    <Bug className="h-5 w-5 text-amber-400 transition group-hover:text-white" />
                    <span>
                      <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-amber-200">{t('hubScreen.dustMiteRancher')}</span>
                      <span className="block text-[10px] text-amber-200/70">Barnaby’s pure data-pet ranch · adopt & feed</span>
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-amber-300/80" />
                  </button>
                )}
                {activeRoom.id === 'main-floor' && (
                  <button
                    type="button"
                    onClick={() => onOpen('frog-ranch')}
                    data-testid="button-hideout-frog-ranch"
                    className="group flex items-center gap-3 border border-emerald-300/40 bg-emerald-950/40 px-3 py-2 text-left transition hover:border-emerald-200 hover:bg-emerald-950/70"
                  >
                    <Zap className="h-5 w-5 text-emerald-300 transition group-hover:text-white" />
                    <span>
                      <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-emerald-100">{t('hubScreen.circuitFrogRanch')}</span>
                      <span className="block text-[10px] text-emerald-100/70">{t('hubScreen.meetJeremeyFrogsterAdoptAnd')}</span>
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-emerald-300/80" />
                  </button>
                )}
                {activeRoom.id === 'main-floor' && armoryAnchor === 'hideout' && (
                  <button type="button" onClick={() => onOpen('grpd-armory')} data-testid="button-hideout-grpd-armory"
                    className="group flex items-center gap-3 border border-sky-200/50 bg-sky-950/50 px-3 py-2 text-left transition hover:border-amber-200 hover:bg-sky-950/80">
                    <ShieldCheck className="h-5 w-5 text-amber-200" />
                    <span><span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-sky-100">{stationFound ? t('hub.armory.relocatedEntrance') : t('hub.armory.hideoutEntrance')}</span><span className="block text-[10px] text-sky-100/70">{t('hub.armory.hideoutEntranceBlurb')}</span></span>
                    <ArrowRight className="h-3.5 w-3.5 text-sky-200/80" />
                  </button>
                )}
                {activeRoom.id === 'main-floor' && onOpenRooms && (
                  <button
                    type="button"
                    onClick={onOpenRooms}
                    data-testid="button-hideout-rooms"
                    className="group flex items-center gap-3 border border-cyan-200/35 bg-cyan-950/30 px-3 py-2 text-left transition hover:border-cyan-200/80 hover:bg-cyan-950/60"
                  >
                    <span>
                      <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-cyan-100">{t('room.view.open')}</span>
                      <span className="block text-[10px] text-cyan-100/60">{t('room.view.sub')}</span>
                    </span>
                  </button>
                )}
                {activeRoom.id === 'main-floor' && (
                  <button
                    type="button"
                    onClick={onOpenArena}
                    data-testid="button-hideout-arena"
                    className="group flex items-center gap-3 border border-violet-200/35 bg-violet-950/30 px-3 py-2 text-left transition hover:border-violet-200/80 hover:bg-violet-950/60"
                  >
                    <Users className="h-5 w-5 text-violet-200 transition group-hover:text-white" />
                    <span>
                      <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-violet-100">LokSurvivorArena</span>
                      <span className="block text-[10px] text-violet-100/60">{t('hubScreen.experimental24PlayersMostKills')}</span>
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-violet-200/70" />
                  </button>
                )}
              </div>
            </div>
            </CollapsibleSection>
            </div>
        </header>

        <div className="mb-8">
        <CollapsibleSection
          title={t('hubScreen.rumorForTheRoad')}
          subtitle={activeRumor ? activeRumor.name : 'No rumor active'}
          defaultCollapsed={meta.hideoutSectionsCollapsedByDefault}
          testId="section-crew-rumor"
        >
          {activeRumor && meta.activeCrewRumor && rumorAlly ? (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
              <div
                className="grid h-20 w-20 shrink-0 place-items-center border-2 bg-black/60"
                style={{ borderColor: activeRumor.accent, color: activeRumor.accent, boxShadow: `0 0 24px ${activeRumor.accent}33` }}
              >
                <RumorIcon className="h-10 w-10" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <p className="text-xs font-bold uppercase tracking-[0.25em]" style={{ color: activeRumor.accent }}>{t('hubScreen.rumorForTheRoad')}</p>
                  <span className="border border-[#fbbf24]/40 bg-[#fbbf24]/10 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest text-[#fbbf24]">{t('hubScreen.activeNextRun')}</span>
                </div>
                <h2 className="mt-1 text-2xl font-black uppercase text-white">{activeRumor.name}</h2>
                <p className="mt-1 font-mono text-xs uppercase tracking-widest text-white/60">Brought by {rumorAlly.name}</p>
                <p className="mt-3 max-w-2xl text-sm italic leading-relaxed text-muted-foreground">“{activeRumor.story}”</p>
                <div className="mt-3 border-l-2 pl-3" style={{ borderColor: activeRumor.accent }}>
                  <p className="text-xs font-bold uppercase tracking-widest text-white">{activeRumor.effectLabel}</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{activeRumor.effectDescription}</p>
                </div>
              </div>
            </div>
          ) : rescuedAllies.length === 0 ? (
            <div className="flex items-center gap-3" data-testid="text-rumor-no-crew">
              <Radio className="h-7 w-7 shrink-0 text-muted-foreground" />
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.25em] text-muted-foreground">{t('hubScreen.rumorBoardQuiet')}</p>
                <p className="mt-1 text-sm text-muted-foreground">{t('hubScreen.rescueSomeoneFromTheStreets')}</p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3" data-testid="text-rumor-quiet">
              <Radio className="h-7 w-7 shrink-0 text-muted-foreground" />
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.25em] text-muted-foreground">{t('hubScreen.noRumorActive')}</p>
                <p className="mt-1 text-sm text-muted-foreground">{t('hubScreen.theCrewHasNothingStrange')}</p>
              </div>
            </div>
          )}
        </CollapsibleSection>
        </div>

        <div className="mb-8">
        <CollapsibleSection
          title={t('hubScreen.firstNightContracts')}
          subtitle={t('hubScreen.dailyBoardsAndTheCrews')}
          defaultCollapsed={meta.hideoutSectionsCollapsedByDefault}
          testId="section-first-night-contracts"
        >
          <FirstNightBoard compact />
          {meta.loginStreakCount > 0 ? (
            <div
              className="mt-3 flex items-center gap-2 border border-amber-400/40 bg-amber-500/[0.08] px-4 py-2 text-xs font-bold uppercase tracking-widest text-amber-200"
              data-testid="login-streak-chip"
            >
              <Flame className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
              Day {meta.loginStreakCount} streak
            </div>
          ) : null}
          <div className="mt-3">
            <ContractBoard onHeadOut={() => onOpen('runs')} />
          </div>
        </CollapsibleSection>
        </div>

         {activeRoom.features.includes('allies') && (
          <section className="mt-auto">
            <h2 className="text-sm font-bold uppercase tracking-widest text-muted-foreground mb-4">
              Crew in room ({roomAllies.length})
            </h2>
            {roomAllies.length === 0 ? (
               <div className="border border-dashed border-border bg-card/30 p-4">
                 <p className="text-sm italic text-muted-foreground">{t('hubScreen.nobodyIsHereRightNow')}</p>
                 <p className="mt-1 text-xs uppercase tracking-widest text-primary/80">{t('hubScreen.theRoomIsWaitingFor')}</p>
               </div>
            ) : (
               <>
               <p className="mb-3 border-l-2 border-primary/60 pl-3 text-xs italic text-muted-foreground" data-testid="crew-moment">{crewMoment}</p>
              <ul className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {roomAllies.map((ally) => {
                  const activity = CREW_ACTIVITIES_BY_ID[meta.crewActivityByAlly[ally.id]];
                  const preferences = preferredActivitiesForAlly(ally.id);
                  const ActivityIcon = activity ? ACTIVITY_ICONS[activity.icon] : Users;
                  return (
                    <li key={ally.id} className="flex gap-3 border border-border bg-card/60 p-3" data-testid={`crew-activity-${ally.id}`}>
                      <div className="grid h-20 w-20 shrink-0 place-items-center border border-primary/40 bg-primary/10">
                        <RigPortrait
                          rig={allyRig(ally)}
                          palette={ally.palette}
                          anim="idle"
                          size={72}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-black uppercase tracking-wide text-white text-sm">{ally.name}</span>
                          <ActivityIcon className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden="true" />
                        </div>
                        {activity ? (
                          <>
                            <p className="mt-1 text-xs font-bold uppercase tracking-widest text-primary">{activity.name}</p>
                            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{activity.description}</p>
                            <p className="mt-1 font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-300">{activity.benefitLabel}</p>
                          </>
                        ) : (
                          <p className="mt-1 text-xs italic text-muted-foreground">{t('hubScreen.stillDecidingWhatSoundsGood')}</p>
                        )}
                        <span className="mt-2 block border-t border-border/50 pt-2 text-[10px] text-muted-foreground">{ally.boostLabel}</span>
                        {preferences.length > 1 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {preferences.map((preference) => {
                              const PreferenceIcon = ACTIVITY_ICONS[preference.icon];
                              const isPicked = preference.id === activity?.id;
                              return (
                                <div
                                  key={preference.id}
                                  className={`flex items-center gap-1 border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ${
                                    isPicked ? 'border-primary/70 bg-primary/15 text-white' : 'border-border text-muted-foreground'
                                  }`}
                                  data-picked={isPicked}
                                >
                                  <PreferenceIcon className="h-2.5 w-2.5" aria-hidden="true" />
                                  {preference.name}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
               </>
            )}
          </section>
        )}

        {/* Token balance — opens the existing customization shop. */}
        {meta.lootTokens > 0 && (
          <button type="button" onClick={() => onOpen('palette-store')} className="mt-6 w-full border border-amber-900/40 bg-amber-950/20 px-5 py-3 flex items-center gap-3 text-left transition-colors hover:border-amber-400/50 hover:bg-amber-950/35" data-testid="section-tokens">
            <Package className="w-4 h-4 text-amber-400 shrink-0" />
            <div>
              <span className="font-mono text-sm text-amber-300 font-bold">{meta.lootTokens}</span>
              <span className="ml-1.5 font-mono text-xs text-muted-foreground uppercase tracking-widest">{t('hubScreen.lootTokensOpenCustomizationShop')}</span>
            </div>
          </button>
        )}

        {meta.skeletonKeys > 0 && (
          <button
            type="button"
            onClick={() => onOpen('vendor')}
            className="mt-3 w-full border border-sky-900/40 bg-sky-950/20 px-5 py-3 flex items-center gap-3 text-left transition-colors hover:border-sky-500/50 hover:bg-sky-950/35"
            data-testid="section-skeleton-keys"
          >
            <KeyRound className="w-4 h-4 text-sky-400 shrink-0" />
            <div>
              <span className="font-mono text-sm text-sky-300 font-bold">{meta.skeletonKeys}</span>
              <span className="ml-1.5 font-mono text-xs text-muted-foreground uppercase tracking-widest">{t('hubScreen.skeletonKeysSpendAtThe')}</span>
            </div>
          </button>
        )}
      </div>

      <AnimatePresence>
        {showLorePopup && <LorePopup onClose={() => setShowLorePopup(false)} />}
      </AnimatePresence>
    </motion.div>
  );
}

export default HubScreen;

/** Original Lok Party door glyph: a crown over two owl eyes (no stock icon). */
function PartyDoorGlyph() {
  return (
    <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true" className="shrink-0 transition group-hover:scale-110">
      <path d="M5 13 L5 6 L10 10 L15 3 L20 10 L25 6 L25 13 Z" fill="#ffcf3c" stroke="#3b2a20" strokeWidth="1.5" strokeLinejoin="round" />
      <rect x="5" y="11" width="20" height="3" fill="#d98f12" stroke="#3b2a20" strokeWidth="1" />
      <circle cx="10.5" cy="21" r="5" fill="#ffcf3c" stroke="#3b2a20" strokeWidth="1.5" />
      <circle cx="19.5" cy="21" r="5" fill="#ffcf3c" stroke="#3b2a20" strokeWidth="1.5" />
      <circle cx="11" cy="21" r="2.2" fill="#120a06" />
      <circle cx="20" cy="21" r="2.2" fill="#120a06" />
      <path d="M13.5 25 L15 28 L16.5 25 Z" fill="#ffb03c" />
    </svg>
  );
}
