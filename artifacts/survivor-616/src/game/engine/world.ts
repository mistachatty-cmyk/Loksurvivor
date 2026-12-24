import { cuePrimaryAttackAnimation } from '@/game/sprites/characterMotion';
/**
 * The run simulation.
 *
 * Fixed-behaviour physics: circles for actors, axis-aligned boxes for
 * scenery, impulse-based knockback with friction, and a uniform grid so
 * hundreds of enemies can separate from each other without melting a phone.
 *
 * Nothing in here reaches into React. `RunScreen` steps the world and reads
 * snapshots out of it.
 */

import { MAYHEM_RUN_CRED_CAP } from '@/game/data/coinMayhem';
import { CALL_INS, CALL_IN_COOLDOWN_MS, CALL_IN_FIRST_READY_MS } from '@/game/data/crewCallIns';
import { BURST_TOKENS_BY_KIND, RING_STYLES, RING_TRACK_GATE_RADIUS, burstTokenCount, rollBurstToken } from '@/game/data/ringRuns';
import { streetLifeForChunk } from '@/game/data/streetLife';
import { MILESTONE_STATS, milestoneForBlockCount } from '@/game/data/streetLife/milestones';
import { ringHash } from '@/game/data/ringRuns';
import { STREET_EVENTS_BY_ID, streetEventDelayMs, streetEventFor } from '@/game/data/streetLife/events';
import type { StreetEventDef, StreetEventMods } from '@/game/data/streetLife/events';
import type { BurstTokenKind, RingKind } from '@/game/data/ringRuns';
import { BLACKOUT_STALKERS, RELAY_STORM_DRIFT_PX_PER_SEC, RELAY_STORM_MAX_INSIDE_MS, RELAY_STORM_RADIUS, RELAY_STORM_SLOW, BLOCK_PARTY_NEEDED_MS, BLOCK_PARTY_RADIUS, RUN_EVENTS_BY_ID, scheduleRunEvents, type RunEventId, type ScheduledRunEvent } from '@/game/data/runEvents';
import { QUIRK_SURGE_LORE } from '@/game/data/quirkSurgeLore';
import { ENEMY_QUIRKS, ENEMY_QUIRKS_BY_ID, QUIRK_SURGE_MS, quirkHash, quirkSurgeScheduled, quirkSurgeStart, rollEnemyQuirk, type QuirkSurgeMode } from '@/game/data/enemyQuirks';
import type { DropStyle } from '@/game/data/dropPacks';
import { getEnemy, ENEMIES, ENEMIES_BY_ID } from '@/game/data/enemies';
import { CASCADE_STACK_PER_ENEMY, CASCADE_STACK_STEP, DAMAGE_TIERS, cascadeLifeMs, damageTier, type DamageNumberStyle } from '@/game/data/damageNumbers';
import { AMBIENT_KINDS } from '@/game/data/ambient';
import { BEE_WEAPON_IDS, DEATH_STYLES, MAX_STYLED_DEATHS, pickDeathStyle, type DeathStyle } from '@/game/data/enemyDeaths';
import { walkAlongFor } from '@/game/data/walkAlongs';
import { EMPOWERED_MULT, NEUTRAL_HP, NEUTRAL_HURT_COOLDOWN_MS, NEUTRAL_REPLACE_CAP, NEUTRAL_REPLACE_CHANCE, NEUTRAL_REPLACE_DELAY_MS } from '@/game/engine/walkAlongs';
import { NEUTRAL_DEATH_MS } from '@/game/render/neutralDeaths';
import { CURSES, TWIST_CURSE_MS, TWIST_CURSE_PRIZE_COINS, TWIST_WAGON_MS, WAGON_OFFERS, TWIST_GRAVITY_MS, TWIST_ECHO_MS, TWIST_ECHO_DELAY_MS, TWIST_ECHO_MAX_PENDING, type CurseKind, type WagonOfferId } from '@/game/data/twists';
import { TWIST_BEAT_MS, TWIST_RELAY_HITS_NEEDED, TWIST_RELAY_WINDOW_MS, TWIST_GAMBLE_HP_MULT, TWIST_GAMBLE_COIN_CAP, planTwists, type TwistPlan } from '@/game/data/twists';
import { LOK_BOTS_BY_ID, LOK_BOT_RAIN_COINS, LOK_BOT_RAIN_GEMS, LOK_BOT_RUN_CHANCE, lokBotTapCoins, pickLokBot, type LokBotBuff, type LokBotDef } from '@/game/data/lokBots';
import { DUNGEON_ERAS } from '@/game/data/dungeonEras';
import { EVOLUTIONS, EVOLUTIONS_BY_ID } from '@/game/data/evolutions';
import { PASSIVES, PASSIVES_BY_ID } from '@/game/data/passives';
import { UPGRADES, ALLIES_BY_ID } from '@/game/data/progression';
import { WEAPONS_BY_ID } from '@/game/data/weapons';
import { claimMilestones, everyNth, milestoneEffects, surgeActive } from '@/game/engine/milestones';
import { grpdOfferWeight, isGrpdPlayableWeapon } from '@/game/data/grpdArmory';
import { rollPrize } from '@/game/data/prizes';
import { LOKPET_ELEMENT_COLORS, getLokPetEvolutionStage, rollLokPet } from '@/game/data/lokPets';
import { evolvedLook } from '@/game/engine/petEvolution';
import { OBJECTIVES } from '@/game/data/objectives';
import { STATUS_EFFECTS_BY_ID } from '@/game/data/statusEffects';
import { SECTOR_STRUCTURES_BY_ID } from '@/game/data/sectorStructures';
import { SECTOR_UNITS_BY_ENEMY_ID } from '@/game/data/sectorUnits';
import { getCrewRumor } from '@/game/data/crewRumors';
import { getFirstNightChapter } from '@/game/data/firstNight';
import { DIRECTORS } from '@/game/data/directors';
import { getFaction } from '@/game/data/factions';
import { RELIC_RECIPES, RELIC_RECIPES_BY_ID } from '@/game/data/relics';
import { chooseDistrictIncursion, DISTRICT_INCURSIONS_BY_ID } from '@/game/data/incursions';
import { ENDLESS_BANDS, ENDLESS_BANDS_BY_ID, getEndlessBand, getEndlessBandById, getEndlessBandsForTheme } from '@/game/data/endlessBands';
import type { ActiveCardEffects } from '@/game/data/passiveCards';
import {
  HORDE_SPIN_ACTIVE_MS_PER_STEP,
  HORDE_SPIN_BASE_CLUSTER,
  HORDE_SPIN_INTERVAL_MS,
  HORDE_SPIN_RESULT_MS,
  HORDE_SPIN_SPIN_MS,
  getHordeSpinTier,
  pickHordeSpinTier,
} from '@/game/data/hordeSpin';
import { SILENT_FRAME, msFromNearestBeat, type AudioFrame } from '@/game/audio/beatBus';
import type { SfxCueId, SfxEvent } from '@/game/audio/sfxCues';
import { reactionIntensity, reactionMultiplier, type BeatReaction, type ReactionTarget } from '@/game/data/reactivity';
import type { MusicEventEffect } from '@/game/data/musicEvents';
import { THEMED_PALETTES } from '@/game/data/themedPalettes';
import { CellGrid } from '@/game/engine/cellGrid';
import { millionHordeActorCap, millionHordePopulationCap, millionHordeSweepBudget } from '@/game/performanceProfile';
import { HordeField } from '@/game/engine/hordeField';
import type {
  PowerStateId,
  ActiveCrewRumor,
  AreaDef,
  BaseStats,
  CardPackId,
  CharacterEpisodeDef,
  ChallengeContractDef,
  CharacterDef,
  CompletedObjective,
  DashSkillDef,
  DistrictIncursionState,
  DirectorRunState,
  EnemyDef,
  EndlessState,
  EvolutionBehavior,
  EvolutionDef,
  HudSnapshot,
  HatStyle,
  HordeSpinTierId,
  LootPrizeDef,
  LokPetInstance,
  LokPetRoll,
  ObjectiveDef,
  RunObjective,
  RunResult,
  RunAuraStyle,
  RunModifiers,
  RunPassive,
  RunWeapon,
  StatusEffectInstance,
  UpgradeDef,
  WeaponDef,
  ObstacleDef,
  ImpactIntensity,
  PotholeTrigger,
  PaletteEffectDef,
  PropVariant,
  RelicRecipeDef,
  StealthAbilityConfig,
  StormCloudMode,
  WheelSpinState,
  SpritePalette,
  FreezeThrowConfig,
  MissionBeatDef,
  MissionObjectiveDef,
  SectorMissionDef,
  SectorStructureDef,
  ThreatCalibrations,
  RuntimePerformanceTier,
} from '@/game/types';

import {
  clamp,
  createRng,
  dist2,
  randRange,
  resolveCircleBox,
  type Aabb,
} from './math';
import { ICE_PROP_FRICTION, ICE_TRAIL_MIN_SPEED, slipVelocity } from './iceSlip';
import {
  BUILDING_PREFABS,
  CHUNK_SIZE,
  buildingSupplyPoint,
  buildingWallObstacles,
  chunkKey,
  chunkOrigin,
  generateChunk,
  getBuildingPrefab,
  worldToChunkCoords,
  type BuildingPrefabId,
} from './chunks';

/* ------------------------------------------------------------------ */
/* Entities                                                            */
/* ------------------------------------------------------------------ */

export type AnimState = 'idle' | 'walk' | 'attack' | 'hurt' | 'death';

export interface Actor {
  /** Carried velocity while sliding on ice (see engine/iceSlip.ts). Unset on solid ground. */
  slipVx?: number;
  slipVy?: number;
  uid: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Knockback velocity, decays separately from steering. */
  kx: number;
  ky: number;
  radius: number;
  hp: number;
  maxHp: number;
  facing: 1 | -1;
  anim: AnimState;
  animStartedAt: number;
  hitFlashUntil: number;
  /** Set for the readable fall beat before a lethal pothole resolves. */
  falling: boolean;
  fallStartedAt: number;
}

export interface PlayerActor extends Actor {
  invulnUntil: number;
  lastDamageAt: number;
  dashDirectionX: number;
  dashDirectionY: number;
  dashUntil: number;
  dashReadyAt: number;
  dashStartedAt: number;
  dashHitUids: Set<number>;
  /** Lil Buzbèè pollen: movement/healing buff, including the 1.5s linger. */
  pollenSpeedUntil?: number;
  pollenHealingUntil?: number;
}

/**
 * LokSurvivorArena: an additional local/networked player sharing the host's
 * `World`, outside the normal single-player weapon/leveling system -- see
 * `arena/` for the movement/attack loop that drives these. Only ever
 * non-empty when `World.arenaMode` is set; the campaign path never
 * constructs one.
 */
export interface GuestPlayerActor extends Actor {
  id: string;
  /** Fixed for the whole match -- guests don't level up or evolve weapons, see arena/arenaWorld.ts. */
  character: CharacterDef;
  attackReadyAt: number;
}

/** A fancy death playing where an enemy fell. Looks only: the enemy itself retires on the usual timer. */
export interface Corpse {
  uid: number;
  style: DeathStyle;
  at: number;
  def: EnemyDef;
  x: number;
  y: number;
  facing: 1 | -1;
  sizeRatio: number;
}

export interface EnemyActor extends Actor {
  defId: string;
  def: EnemyDef;
  speed: number;
  damage: number;
  xp: number;
  mass: number;
  contactReadyAt: number;
  /** Charger wind-up / dash bookkeeping. */
  chargeReadyAt: number;
  chargeUntil: number;
  /** Spitter fire timer. */
  fireReadyAt: number;
  /** Drifters weave around their heading. */
  weave: number;
  /** Per-instance phase seed for `traits.wobbleMs`'s sine offset -- kept
   *  separate from `weave` because 'tracker' (this family's behavior)
   *  already uses `weave` for its narrowing lock-cone half-angle. */
  wobblePhase: number;
  specialReadyAt: number;
  telegraphUntil: number;
  specialUntil: number;
  specialRadius: number;
  specialKind: 'shockwave' | 'current' | null;
  ghostUntil: number;
  burstUntil: number;
  baseRadius: number;
  convertedUntil: number;
  convertedAttackReadyAt: number;
  dying: boolean;
  deathAt: number;
  activeEffects: StatusEffectInstance[];
  /** Set only for the Training Arena target; bypasses normal death behavior in practice modes. */
  trainingDummyMode?: 'durability' | 'nonlethal' | 'infinite';
  /** Last weapon to damage this actor, used when its defeat is committed to a run. */
  lastDamageWeaponId?: string;
  /** Bee hits taken, and when the last one landed (the swarm death and the buzzing). */
  beeHits?: number;
  lastBeeAt?: number;
  /** Set for a fancy death; unset dies with the quick dissolve. */
  deathStyle?: DeathStyle;
  /** wraith: undamageable and unrendered while `w.now < invisibleUntil`. */
  invisibleUntil: number;
  /** wraith: w.now this circling phase ends and the next teleport fires.
   *  tracker: one-time init flag for the narrowing half-angle (weave spawns
   *  randomized, so it can't double as its own "not yet set up" sentinel).
   *  commander: w.now the current phase (shielded-and-searching, or locked)
   *  ends. */
  phaseUntil: number;
  /** commander: undamageable (still rendered, still able to contact-damage
   *  the player) while `w.now < shieldedUntil` -- its "heavy shield". */
  shieldedUntil: number;
  /** commander: true while it currently has the player found and is
   *  buffing nearby allies; false while shielded and searching to relock. */
  commanderLocked: boolean;
  /** Rush-hour stampede: runs a straight line at this velocity (px/s) until `until`, ignoring normal AI. */
  stampede?: { until: number; vx: number; vy: number };
  /** Zero Day: frozen "stone" and fully inert (no AI, no contact damage, undamageable) while `w.now < frozenUntil`. */
  frozenUntil: number;
  /** Zero Day: true while inside the player's active drag-select box and still frozen. Render-only outside of throwSelectedFrozenEnemies. */
  selectedForThrow: boolean;
  /** Temporarily carried by the DigiFrog tongue; other weapons can still hit it. */
  frogHeldUntil?: number;
  /**
   * Sector Command: permanently captured and fighting for the player. Distinct
   * from the legacy `convertedUntil` timer (the allymaker weapon), which stays
   * exactly as it was -- only `commanded` units are excluded from player
   * targeting, take hostile contact damage, and obey move orders.
   */
  commanded: boolean;
  /** Sector Command: the standing order a commanded unit walks to and holds. */
  orderKind: 'none' | 'move' | 'hold' | 'attack-move';
  orderX: number;
  orderY: number;
  /** Sector Command: inside the current command-mode drag box. */
  selectedForCommand: boolean;
  /**
   * Sector Command: primed for capture until this timestamp. While primed, the
   * enemy cannot be killed by player damage -- see `damageEnemy`. This is what
   * makes capture a decision instead of a reflex test.
   */
  capturableUntil: number;
  /** Llamá Máma: mesmerized with heart eyes and bubbles, trailing baby llamas */
  cutifiedUntil?: number;
  cutifiedTargetUid?: number;
  /** Veteran enemy system: higher tier variant with special affix badge, amplified stats and unique drops */
  isVeteran?: boolean;
  veteranAffix?: 'armored' | 'overclocked' | 'incendiary' | 'vampiric' | 'magnetic';
  veteranTitle?: string;
  veteranColor?: string;
  /** Gen Fitters per-style scratch state: a saved or landing point and a phase timer. */
  fightX?: number;
  fightY?: number;
  fightPhase?: number;
  /** Random spawn quirk id from `data/enemyQuirks.ts`. */
  quirk?: string;
  /** Set once `traits.enrage` has triggered. */
  enraged?: boolean;
  /** A bounty target that showed up mid-run: marked, tougher, and pays out on the spot. */
  wanted?: boolean;
  /** Firefly spiker pulse sequence tracking */
  spikerPulseCount?: number;
  spikerPulseCooldown?: number;
  /** Firefly cannon heavy shot timer */
  cannonCooldownUntil?: number;
  cannonTelegraphUntil?: number;
}

/** A free-roaming detection circle released by a 'commander' enemy. See `updateRoamingDetectors`. */
export interface RoamingDetector {
  uid: number;
  /** EnemyActor.uid of the commander that spawned it; removed when that enemy dies. */
  ownerUid: number;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  speed: number;
  radius: number;
  effectKind: 'pull' | 'slow' | 'chill' | 'burn' | 'shock';
  stickyMs: number;
  slowPct: number;
  tickDamagePerSec: number;
  /** w.now before this drone can mark the player again after a hit. */
  cooldownUntil: number;
}

export interface Projectile {
  uid: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  impactIntensity: ImpactIntensity;
  fromPlayer: boolean;
  /** Which enemy type fired this, so a death can be traced back to it. */
  ownerDefId?: string;
  expiresAt: number;
  /** Homing projectiles steer toward this enemy. */
  targetUid: number | null;
  turnRate: number;
  color: string;
  trail: Array<{ x: number; y: number }>;
  pierce: number;
  hitUids: Set<number>;
  /** Obstacles already reflected from, preventing a single frame from looping. */
  obstacleUids?: Set<number>;
  obstacleInteraction?: 'block' | 'reflect';
  statusEffectId?: string;
  /** Ground-impact tag forwarded to pothole activation. */
  impactTrigger?: PotholeTrigger;
  /** Pet shots can detonate into a second area hit on contact. */
  explosionRadius?: number;
  explosionDamage?: number;
  evolutionBehavior?: EvolutionBehavior;
  /** Resonance Bell reverses once so a reflected tone can cross its route again. */
  reverseAt?: number;
  reversed?: boolean;
  pausedUntil?: number;
  /** Zero Day: when set, this projectile IS a thrown frozen enemy (that uid), resolved by resolveThrownEnemyImpact instead of the normal hit path. */
  carriedEnemyUid?: number;
  /** Custom projectile kind, such as the retro DVD bouncing screensaver icon, cascading solitaire windows, nyan cat, popup ad, dom tag, byte block, golden cookie. */
  customKind?: 'dvd-logo' | 'solitaire' | 'baby-llama' | 'elemental-llama' | 'nyan-cat' | 'popup-window' | 'dom-tag' | 'byte-block' | 'golden-cookie' | 'firefly' | 'firefly-cannon-ball' | 'pyro-firefly-shot';
  weaponId?: string;
  bounceCount?: number;
  trampleNextAt?: number;
  hasRefracted?: boolean;
  isElementalLlama?: boolean;
  popupTitle?: string;
  popupText?: string;
  popupKind?: 'warn' | 'ipod' | 'million' | 'hot' | 'error';
  tagText?: string;
  tagPair?: 'open' | 'close';
  sinePhase?: number;
  sineBaseX?: number;
  sineBaseY?: number;
}

export type EffectKind = 'slash' | 'nova' | 'aura' | 'spark' | 'ring' | 'wave' | 'laser' | 'hazard' | 'teleport' | 'impact'
  /** A thin ambient connector line between two points -- no damage, purely a "you're webbed in" visual. */
  | 'web'
  /** Glitch / 4th-wall desktop marquee selection and CRT corruption box. */
  | 'glitch'
  /** Real-time stereo audio oscilloscope waveform ribbons. */
  | 'waveform'
  /** Hypnotic 8-bit retro dance floor with floating musical notes. */
  | 'rickroll-disco'
  /** Authentic full-screen cobalt blue BSOD CRT crash. */
  | 'bsod-crash'
  /** 56k dial-up baud audio carrier wave. */
  | 'dialup-carrier'
  /** Real-time digital terminal matrix green phosphor code rain. */
  | 'matrix-rain';

export interface Effect {
  uid: number;
  kind: EffectKind;
  weaponId?: string;
  bsodErrorText?: string;
  discoBeat?: number;
  x: number;
  y: number;
  radius: number;
  /** Slash arcs use these. */
  angle: number;
  spread: number;
  bornAt: number;
  expiresAt: number;
  color: string;
  /** Effects that damage over their lifetime re-check on a cadence. */
  damage: number;
  impactIntensity: ImpactIntensity;
  impactTrigger?: PotholeTrigger;
  hitUids: Set<number>;
  followPlayer: boolean;
  nextTickAt?: number;
  hurtsPlayer?: boolean;
  statusEffectId?: string;
  evolutionBehavior?: EvolutionBehavior;
  /** Elemental-synergy bonus: extra damage when the target already carries this status. */
  bonusVsStatusId?: string;
  bonusVsStatusMult?: number;
  /** Persistent inward force used by gravity-well fields. */
  pullStrength?: number;
  pausedUntil?: number;
}

export interface Orbiter {
  weaponId: string;
  angle: number;
  radius: number;
  damage: number;
  cooldowns: Map<number, number>;
}

/** An enemy queued to detonate a beat after a dash-pushed hit sends it flying. */
export interface PendingLandExplosion {
  /** Enemy uid to re-check for a fresher position; falls back to x/y if it died first. */
  uid: number;
  x: number;
  y: number;
  readyAt: number;
  damage: number;
  radius: number;
}

/**
 * A telegraphed strike queued to land on the ground later -- the 'meteor'
 * weapon kind. Purely data; `drawPendingMeteors` derives the warning
 * reticle and falling comet from these timestamps with no separate visual
 * entity to keep in sync. See run-presentation.md.
 */
export interface PendingMeteor {
  uid: number;
  x: number;
  y: number;
  /** w.now when the warning reticle first appeared. */
  telegraphAt: number;
  /** w.now the strike actually lands. */
  impactAt: number;
  radius: number;
  damage: number;
  impactIntensity: ImpactIntensity;
  statusEffectId?: string;
  color: string;
}

/** Per-run bookkeeping for a character's `dashSkill`. */
export interface DashSkillRuntime {
  def: DashSkillDef;
  /** pulse-shield: next-ready timestamp for each currently unlocked direction slot. */
  slotReadyAt: number[];
  /** directional-wall: next-ready timestamp for the passive wall tick. */
  wallReadyAt: number;
  /** directional-wall: dash-pushed enemies waiting to detonate after landing. */
  pendingLandings: PendingLandExplosion[];
}

function createDashSkillRuntime(def: DashSkillDef | undefined): DashSkillRuntime | null {
  if (!def) return null;
  return { def, slotReadyAt: [0], wallReadyAt: 0, pendingLandings: [] };
}

export type PickupKind =
  | 'xp'
  | 'health'
  | 'cred'
  | 'sweep'
  | 'loot-box'
  | 'card-pack'
  | 'coin'
  | 'glitch-cache'
  | 'relic-vault-chest'
  | 'firefly-amber-chest'
  | 'mimic-chest'
  | 'phosphor-ore'
  | 'silicon-alloy'
  | 'cyber-resin'
  | 'prism-quartz'
  | 'water-flask'
  | 'rootglass-cell'
  | 'magnet-coil'
  /** Dropped by a Poison Lok Bot: leave it alone, picking it up hurts. */
  | 'poison-coin';

export interface Pickup {
  uid: number;
  kind: PickupKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
  bornAt: number;
  /** Lok Bot coins: height above the ground and its speed, so they arc and bounce. */
  z?: number;
  vz?: number;
  bounce?: true;
}

/** A Lok Bot crossing the arena. Tapped, never shot. */
export interface LokBotActor {
  uid: number;
  defId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  bornAt: number;
  leaveAt: number;
  taps: number;
  need: number;
  tapPulseAt: number;
  dropsLeft: number;
  nextDropAt: number;
}

/** A timed drop from a Lok Bot that goes off near the player. */
/** Rare mid-run moments (see data/twists.ts); their own rng so no other roll shifts. */
export interface TwistState {
  rng: () => number;
  plan: TwistPlan;
  wantedIds: string[];
  wantedEnemy: EnemyActor | null;
  gate: { x: number; y: number; bornAt: number; expiresAt: number; insideMs: number } | null;
  gambleUntil: number;
  gambleCoins: number;
  relay: { x: number; y: number; bornAt: number; expiresAt: number; hits: number; flashAt: number; flashGood: boolean } | null;
  relayBuffUntil: number;
  chest: { x: number; y: number; bornAt: number; expiresAt: number; insideMs: number; curse: CurseKind } | null;
  curse: { kind: CurseKind; until: number } | null;
  wagon: { x: number; y: number; bornAt: number; expiresAt: number } | null;
  gravity: { until: number; x: number; y: number } | null;
  echoUntil: number;
  echoes: Array<{ uid: number; at: number; amount: number; x: number; y: number }>;
}

export interface LokBotHazard {
  x: number;
  y: number;
  kind: 'blast' | 'shock';
  bornAt: number;
  fuseAt: number;
  radius: number;
}

interface LokBotBuffRecord {
  uid: number;
  kind: LokBotBuff;
  until: number;
}

/** A burst of key pickups shown as one short stack above the player. */
export interface KeyStack {
  count: number;
  startedAt: number;
  lastAt: number;
}

/** Keys collected closer together than this share one stack. */
export const KEY_STACK_JOIN_MS = 1100;
/** How long a stack lingers after the last key before it is gone. */
export const KEY_STACK_LIFE_MS = 1000;
const KEY_ALERT_COOLDOWN_MS = 8000;
const KEY_SFX_COOLDOWN_MS = 120;
const LOCKED_HINT_COOLDOWN_MS = 1800;

/**
 * Skeleton key pickup. Several keys at once (a magnet pull, a prop cluster) merge into one
 * stacking effect instead of a popup, alert and sound per key.
 */
export function collectSkeletonKey(w: World, value: number) {
  w.skeletonKeysGained += value;
  const stack = w.keyStack;
  if (stack && w.now - stack.lastAt <= KEY_STACK_JOIN_MS) {
    stack.count += value;
    stack.lastAt = w.now;
  } else {
    w.keyStack = { count: value, startedAt: w.now, lastAt: w.now };
  }
  if (w.now - w.lastKeyAlertAt > KEY_ALERT_COOLDOWN_MS) {
    pushAlert(w, 'Skeleton key found');
    w.lastKeyAlertAt = w.now;
  }
  if (w.now - w.lastKeySfxAt > KEY_SFX_COOLDOWN_MS) {
    pushSfx(w, 'pickupKey');
    w.lastKeySfxAt = w.now;
  }
}

export interface Popup {
  x: number;
  y: number;
  text: string;
  color: string;
  bornAt: number;
  vy: number;
  /** Cascade style only: damage tier (see `data/damageNumbers.ts`), which sets size and glow. */
  tier?: number;
  /** Cascade style only: how long the number lives. Classic popups last 700 ms. */
  lifeMs?: number;
  /** Cascade style only: the enemy that was hit, so its numbers stack. */
  ownerUid?: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  bornAt: number;
  lifeMs: number;
}

export interface Follower {
  uid: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  baseRadius: number;
  damage: number;
  bornAt: number;
  expiresAt: number;
  growAfterMs: number;
  maxRadius: number;
  orbitAngle: number;
  orbitRadius: number;
  color: string;
  weaponId: string;
  readyAt?: number;
}

/**
 * Background city life (civilians, cats). Cosmetic only: never added to the
 * enemy grid, never collided with, never damaged. Driven by its own RNG
 * stream so adding or tuning ambient life can't shift gameplay rolls.
 */
export interface AmbientActor {
  uid: number;
  kindId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  anim: AnimState;
  animStartedAt: number;
  /** Current wander destination. */
  targetX: number;
  targetY: number;
  /** Timestamp at which a new wander destination is picked. */
  nextWanderAt: number;
  hp: number;
  hurtUntil: number;
  /** Set when killed; the body plays its death animation, then is removed. */
  diedAt?: number;
  /** Which of the kind's three death animations plays. */
  deathStyle?: number;
}

export interface WalkAlongState {
  kindId: string;
  empowered: boolean;
  x: number;
  y: number;
  facing: 1 | -1;
  moving: boolean;
  /** `w.now` when the buff next fires. */
  nextAt: number;
  /** Bubble Guard is up. */
  shield: boolean;
}

export interface RescueState {
  status: 'pending' | 'available' | 'freeing' | 'freed';
  x: number;
  y: number;
  /** 0..1 progress while the player stands in the ring. */
  progress: number;
  appearAtSec: number;
  allyId?: string;
  /** `w.now` when the survivor was freed; the renderer plays the bars-flying-apart burst from it. */
  freedAt?: number;
  /** `w.now` when the digitization hold appeared; ARCHON-616 siphons the survivor's Soul Sparks from then on. */
  appearedAt?: number;
}

/** How long ARCHON-616 takes to siphon a held survivor down to a glitching silhouette (Zero-Sum Deletion risk). */
export const RESCUE_SIPHON_MS = 90_000;

/** 0 = the hold just appeared, 1 = the survivor is nearly drained. Pure function of the run clock. */
export function rescueSiphon(w: Pick<World, 'now' | 'rescue'>): number {
  const r = w.rescue;
  if ((r.status !== 'available' && r.status !== 'freeing') || r.appearedAt === undefined) return 0;
  return Math.min(1, Math.max(0, (w.now - r.appearedAt) / RESCUE_SIPHON_MS));
}

export type RunOutcome = 'running' | 'cleared' | 'dead';

export interface Alert {
  text: string;
  bornAt: number;
}

/** One breakable damaged (or destroyed) by an area hit. Drained by the page overlay; capped so an undrained log cannot grow. */
export interface PropHit {
  uid: number;
  x: number;
  y: number;
  radius: number;
  amount: number;
  intensity: number;
  kill: boolean;
  at: number;
}

/** One sizeable area impact, whether or not it touched a breakable (so craters can carve blank page). */
export interface ImpactEvent {
  x: number;
  y: number;
  radius: number;
  amount: number;
  intensity: number;
  at: number;
}

export const PROP_HIT_CAP = 64;
export const IMPACT_CAP = 32;
/** Smallest blast radius (world units) that is logged as an impact; a projectile's 5-unit contact is not one. */
export const IMPACT_MIN_RADIUS = 24;

export interface BreakableObstacle extends Aabb {
  uid: number;
  kind: ObstacleDef['kind'];
  artAssetId?: string;
  propVariant: PropVariant | undefined;
  /** Page overlay only: copied from the ObstacleDef so the host can find its DOM element. */
  domId?: number;
  /** Copied from the ObstacleDef; see `Aabb.soft`. */
  soft?: boolean;
  /** Most recent damage this block took: when (run ms), where the blast was centred, and how much. For hit feedback. */
  lastHitAt?: number;
  lastHitX?: number;
  lastHitY?: number;
  lastDamage?: number;
  /** Where recent hits landed (flattened x, y pairs, oldest first, capped): glass and ice grow their cracks from these. */
  hitMarks?: number[];
  /** Ice blocks: next time a sliding block may lay another patch of icy trail. */
  nextTrailAt?: number;
  hp: number;
  maxHp: number;
  vx: number;
  vy: number;
  mass: number;
  friction: number;
  breakable: boolean;
  movable: boolean;
  impactIntensity: ImpactIntensity;
  nextImpactDamageAt: number;
  broken: boolean;
  brokenAt: number;
  /** 0..1 visible corruption caused by raw-data decay and Data-Gob bites. */
  rawDataBreakage: number;
  contacts: number;
  /** The most recent direction this prop was hit from by the player. */
  lastPlayerImpactX: number;
  lastPlayerImpactY: number;
  /** A click primes the next player hit for a boosted reverse launch. */
  clickPrimed: boolean;
  clickPrimedAt: number;
  impactVelocityMultiplier: number;
  /** Enemy-prop impact chain state. */
  chainActive: boolean;
  chainCycles: number;
  chainVelocityBudget: number;
  chainBoostPending: boolean;
  /** Enemies that have already provided the launch beat for this chain. */
  chainContactUids: Set<number>;
  chainHitUids: Set<number>;
  nextEnemyImpactAt: number;
  landedHeatActive: boolean;
  heatNextTickAt: number;
  /** Falling light-pole state. */
  fallAngle?: number;
  hazardUntil?: number;
  hazardNextTickAt?: number;
}

/**
 * A one-off, world-level sighting. The Running Man is deliberately not an
 * EnemyActor: nothing can target, damage, capture, or count him as a kill.
 */
export interface RunningManState {
  phase: 'waiting' | 'warning' | 'running' | 'complete';
  /** Rare deterministic eligibility time; Infinity means this run has no sighting. */
  triggerAt: number;
  warningStartedAt: number;
  startedAt: number;
  endsAt: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  directionX: number;
  directionY: number;
  lastProgress: number;
  pushedEnemyUids: Set<number>;
  pushedPropUids: Set<number>;
}

/**
 * Storm Chaser's draggable elemental cloud. `x`/`y` is where it's actually
 * drawn and where its effect radius applies; `targetX`/`targetY` is where
 * it's headed -- either a hover offset near the player (default) or wherever
 * the player last dragged it to (`dragging`). Position always lerps toward
 * the target rather than snapping, so a drag release doesn't teleport it.
 * `autoCycle` starts true (cycles rain -> fire -> acid -> frost on its own)
 * and flips permanently false the moment the player picks a mode directly
 * via `setStormCloudMode` -- manual choice always wins over the timer.
 * See run-presentation.md.
 */
export interface StormCloud {
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  dragging: boolean;
  mode: StormCloudMode;
  modeStartedAt: number;
  nextTickAt: number;
  autoCycle: boolean;
}

/**
 * Sector Command runtime state; null outside the campaign mode.
 * Selection mirrors `FreezeThrowState`'s shape deliberately -- same marquee
 * grammar, same uid-list contract -- but targets commanded units instead of
 * frozen enemies.
 */
export interface SectorCommandState {
  /** Max total `SectorUnitDef.squadCost` the player may hold at once. */
  squadCap: number;
  /** True while the player has command mode on: drag selects, tap orders. */
  commandMode: boolean;
  selecting: boolean;
  selectionStart: { x: number; y: number } | null;
  selectionEnd: { x: number; y: number } | null;
  selectedUids: number[];
  /** Mission bookkeeping: units taken and units lost across the mission. */
  captures: number;
  losses: number;
  /**
   * Control groups, as uid lists. Three, because that is how many chips fit
   * within thumb reach -- there is no keyboard here, so groups are buttons.
   * Pruned of dead units on read rather than on death.
   */
  groups: number[][];
  /** Which order a tap issues: plain move, or attack-move. */
  orderMode: 'move' | 'attack-move';
}

/** One objective's live progress. Progress is derived from world state each frame. */
export interface MissionObjectiveRuntime {
  def: MissionObjectiveDef;
  progress: number;
  /** Seconds banked for time-based objectives (hold-marker). */
  accumulator: number;
  done: boolean;
  doneAt: number;
}

export interface MissionBeatRuntime {
  def: MissionBeatDef;
  fired: boolean;
  firedAt: number;
}

/**
 * Tier 2 economy: a placed reinforcement beacon.
 *
 * Mortal on purpose -- hostiles that reach it break it and the reinforcements
 * stop, so a beacon is ground worth holding rather than a free tap.
 */
export interface BeaconActor {
  uid: number;
  def: SectorStructureDef;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  nextSpawnAt: number;
  broken: boolean;
  hitFlashUntil: number;
}

/**
 * Fog of war: a coarse visibility grid.
 *
 * Deliberately *not* built on the renderer's shadow caster, which is a
 * per-frame lighting effect over nearby breakables and cannot answer "has the
 * player seen this cell". A grid can, costs a few KB at mission scale, and is
 * cheap to stamp.
 *
 * Cells hold 0 = never seen, 1 = explored (terrain remembered, actors hidden),
 * 2 = currently visible. This is read by the renderer only -- see
 * `SectorMissionDef.fogOfWar`.
 */
export interface FogState {
  cols: number;
  rows: number;
  cell: number;
  /** Row-major, `cols * rows` entries. */
  cells: Uint8Array;
  nextUpdateAt: number;
}

/** Sector Command mission runtime; null outside a mission. */
export interface MissionRuntime {
  def: SectorMissionDef;
  objectives: MissionObjectiveRuntime[];
  beats: MissionBeatRuntime[];
  /** Objective-marker positions lifted off the authored map. */
  markers: Array<{ assetId: string; x: number; y: number }>;
  complete: boolean;
  /**
   * Set when the clock runs out with a required objective outstanding. The run
   * still ends through the ordinary timed-clear path -- `RunOutcome` stays
   * `'running' | 'cleared' | 'dead'`, because widening it would ripple through
   * summary, contracts, episodes and relics for no gain. Mission success is
   * carried separately, on the mission and on `RunResult`.
   */
  failed: boolean;
  /** Guards the squad-wiped beat so it cannot fire before you ever had a squad. */
  everHadUnits: boolean;
  lastBeatLine: string | null;
  lastBeatAt: number;
}

/** Zero Day's freeze-then-throw runtime state. See createFreezeCone/updateFreezeSelection/throwSelectedFrozenEnemies. */
export interface FreezeThrowState {
  lastCastAt: number;
  /** True while the player is actively dragging a selection box. */
  selecting: boolean;
  selectionStart: { x: number; y: number } | null;
  selectionEnd: { x: number; y: number } | null;
  /** Frozen enemy uids currently inside the (locked-in or in-progress) selection box. */
  selectedUids: number[];
}

/** Artiste's bounded freeform route. Null for every other character. */
export interface ArtisteDrawState {
  armed: boolean;
  drawing: boolean;
  points: Array<{ x: number; y: number }>;
  pathLength: number;
  nextReadyAt: number;
  /** Keeps the completed paint trail visible briefly after the dodge resolves. */
  visibleUntil: number;
}

/**
 * Ground-hazard liquids. Never solid -- always kept out of `w.obstacles`.
 * `water`/`oil`/`coolant`/`runoff` spawn from breaking certain obstacles
 * (fire hydrant, car-wreck, ac-unit, dumpster); `fire-storm`/`acid-storm`/
 * `frost` are Storm Chaser's painted weather stains (see `StormCloudMode`)
 * -- the ground-level record of "what's been painted here", separate from
 * the status effect a standing enemy carries. `water` washes the latter
 * three away wherever it overlaps them, and off any enemy standing in it.
 */
export type FluidKind = 'water' | 'oil' | 'burning-oil' | 'coolant' | 'runoff' | 'fire-storm' | 'acid-storm' | 'frost' | 'ice';

export interface FluidTile {
  uid: number;
  kind: FluidKind;
  x: number;
  y: number;
  /** Current footprint; grows from a fraction of maxRadius toward it after spawning. */
  radius: number;
  maxRadius: number;
  spawnedAt: number;
  expiresAt: number;
  nextTickAt: number;
  sourceUid?: number;
}

export type PotholeState = 'dormant' | 'opening' | 'open' | 'resolved';

export interface PotholeObstacle extends Aabb {
  uid: number;
  state: PotholeState;
  trigger: PotholeTrigger;
  warningMs: number;
  openingMs: number;
  lethalRadius: number;
  openingStartedAt: number;
  openedAt: number;
  resolvedAt: number;
}

interface ObstacleWeightProfile {
  /** Physics bucket -- also drives mass/friction/movability in propProfile(). */
  variant: PropVariant;
  /** Hit points before the obstacle breaks; omitted means indestructible. */
  hp?: number;
}

/**
 * Single source of truth for how tough an obstacle kind is and how heavy it
 * is once pushed or launched. HP and mass used to live in two separate
 * lookups (a flat HP table plus an ad hoc kind-matching chain for physics
 * variant) that could disagree -- e.g. `cover` had the highest HP of any
 * breakable but the same mass as a `car`. Heavier variants (higher mass)
 * already travel less/slower per hit via resolveImpactTravel(); HP values
 * here are scaled up from the original table so props survive more hits
 * and more being thrown around, while keeping the same relative toughness
 * order (crate breaks fastest, cover/car-wreck are toughest).
 */
const OBSTACLE_WEIGHT_PROFILES: Partial<Record<ObstacleDef['kind'], ObstacleWeightProfile>> = {
  crate: { variant: 'light-breakable', hp: 60 },
  'crate-breakable': { variant: 'light-breakable', hp: 60 },
  'street-lamp': { variant: 'light-breakable', hp: 85 },
  'neon-sign': { variant: 'light-breakable', hp: 90 },
  barrel: { variant: 'light-breakable', hp: 120 },
  'fuse-box': { variant: 'light-breakable', hp: 150 },
  dumpster: { variant: 'medium-movable', hp: 135 },
  car: { variant: 'medium-movable', hp: 180 },
  'car-wreck': { variant: 'medium-movable', hp: 225 },
  cover: { variant: 'medium-movable', hp: 270 },
  'metal-box': { variant: 'heavy-metal' },
  bench: { variant: 'fixed-bench' },
  'trash-can': { variant: 'light-breakable', hp: 40 },
  mailbox: { variant: 'light-breakable', hp: 70 },
  'fire-hydrant': { variant: 'light-breakable', hp: 95 },
  'parking-meter': { variant: 'light-breakable', hp: 55 },
  /** Promoted from indestructible-by-omission so it can emit coolant on break. */
  'ac-unit': { variant: 'light-breakable', hp: 100 },
  /** Wonky sentry block: tough, pushable, and armed. See oddity-arenas.md. */
  'attack-block': { variant: 'heavy-metal', hp: 220 },
  /** Null Sector only: overloads into an AoE burst on break. See null-sector.md. */
  'server-rack': { variant: 'light-breakable', hp: 110 },
  /** Tree Null map: tough cybernetic digital tree with dense foliage. */
  'tree-digital': { variant: 'heavy-metal', hp: 800 },
  'data-pipe': { variant: 'light-breakable', hp: 105 },
  'digi-arch': { variant: 'heavy-metal', hp: 360 },
  'pressure-door': { variant: 'heavy-metal', hp: 300 },
  /** Page overlay: an element of a live web page. Immovable; callers pass a per-block hp. */
  'page-block': { variant: 'fixed-breakable', hp: 60 },
  /** A pane of glass: fixed, cracks in stages, shatters. */
  'glass-block': { variant: 'fixed-breakable', hp: 70 },
  /** A block of ice: shoved across the floor it slides far and leaves a slick trail. */
  'ice-block': { variant: 'medium-movable', hp: 150 },
  /** Street Life: a roller that never breaks, and a crumbler that wears away into a reward. */
  boulder: { variant: 'medium-movable' },
  'boulder-crumbler': { variant: 'medium-movable', hp: 260 },
};
const PROJECTILE_BLOCKING_KINDS = new Set<ObstacleDef['kind']>([
  'crate-breakable', 'crate', 'barrel', 'street-lamp', 'cover', 'reflective-surface', 'metal-box', 'bench', 'server-rack', 'tree-digital',
  'data-pipe', 'digi-arch', 'pressure-door', 'page-block', 'glass-block', 'ice-block', 'boulder', 'boulder-crumbler',
]);

/** Small street-flavor breakables: bonus drops and rare-currency odds are scoped to just these four. */
const NEW_STREET_PROP_KINDS = new Set<ObstacleDef['kind']>(['trash-can', 'mailbox', 'fire-hydrant', 'parking-meter']);
const NEW_PROP_BONUS_DROP_CHANCE = 0.35;
const NEW_PROP_BONUS_DROP_ENDLESS_MULT = 1.6;
const RARE_CURRENCY_BASE_CHANCE = 0.02;
const RARE_CURRENCY_ENDLESS_MULT = 3;

const FLUID_SPAWN_GROW_MS = 900;
const FLUID_TICK_MS = 420;
const FLUID_LIFETIMES: Record<FluidKind, number> = {
  water: 9000,
  oil: 11000,
  'burning-oil': 5000,
  coolant: 8000,
  runoff: 10000,
  'fire-storm': 6000,
  'acid-storm': 7000,
  frost: 7000,
  /** A sliding ice block's trail, or the slick left by a shattered one. Refreshed while blocks keep sliding over it. */
  ice: 9000,
};
const FLUID_MAX_RADIUS: Record<FluidKind, number> = {
  water: 84,
  oil: 78,
  'burning-oil': 78,
  coolant: 70,
  runoff: 82,
  'fire-storm': 74,
  'acid-storm': 74,
  frost: 74,
  ice: 40,
};
/** Immediate, position-based speed multiplier per fluid kind. Omitted kinds (runoff, fire-storm, acid-storm) don't change speed directly. */
const FLUID_SPEED_MULTIPLIERS: Partial<Record<FluidKind, number>> = {
  water: 0.85,
  oil: 1.12,
  'burning-oil': 1.12,
  coolant: 0.4,
  frost: 0.45,
};

interface PropPhysicsProfile {
  variant: PropVariant;
  mass: number;
  friction: number;
  breakable: boolean;
  movable: boolean;
}

function propProfile(obstacle: Pick<ObstacleDef, 'kind' | 'propVariant' | 'hp'>): PropPhysicsProfile {
  const entry = OBSTACLE_WEIGHT_PROFILES[obstacle.kind];
  const variant = obstacle.propVariant ?? entry?.variant ?? 'fixed-bench';
  const breakable = entry?.hp !== undefined || (obstacle.kind === 'map-prop' && obstacle.hp !== undefined);
  if (variant === 'light-breakable') {
    return { variant, mass: 0.8, friction: 0.82, breakable, movable: true };
  }
  if (obstacle.kind === 'boulder' || obstacle.kind === 'boulder-crumbler') {
    // Round and heavy, but it rolls: one good shove carries it a long way through a crowd.
    return { variant, mass: obstacle.kind === 'boulder' ? 1.7 : 1.4, friction: BOULDER_FRICTION, breakable, movable: true };
  }
  if (obstacle.kind === 'ice-block') {
    // Heavy enough to plough through a crowd, slick enough to coast a long way.
    return { variant, mass: 2.2, friction: ICE_PROP_FRICTION, breakable, movable: true };
  }
  if (variant === 'medium-movable') {
    return { variant, mass: 2.6, friction: 0.88, breakable, movable: true };
  }
  if (variant === 'heavy-metal') {
    return { variant, mass: 8, friction: 0.94, breakable, movable: true };
  }
  if (variant === 'fixed-breakable') {
    return { variant, mass: Number.POSITIVE_INFINITY, friction: 1, breakable, movable: false };
  }
  return { variant, mass: Number.POSITIVE_INFINITY, friction: 1, breakable: false, movable: false };
}

const BOULDER_FRICTION = 0.972;
const BOULDER_DUST_MIN_SPEED = 70;
const CRUMBLER_BASE_SIZE = new WeakMap<object, { w: number; h: number }>();
const POWER_STATE_MS: Record<PowerStateId, number> = { gilded: 12000, supersonic: 10000 };

/** Start (or refresh) a power state. States never stack: a new one replaces the old. */
export function grantPowerState(w: World, id: PowerStateId, durationMs = POWER_STATE_MS[id]) {
  w.powerState = { id, until: w.now + durationMs };
  pushAlert(w, id === 'gilded' ? 'GILDED' : 'SUPERSONIC');
  pushSfx(w, 'ultimate');
  spawnParticles(w, w.player.x, w.player.y, id === 'gilded' ? '#ffd36b' : '#7ff5ff', 22, 190);
  spawnParticles(w, w.player.x, w.player.y, '#ffffff', 8, 120);
}

function powerStateActive(w: World, id: PowerStateId): boolean {
  return !!w.powerState && w.powerState.id === id && w.now < w.powerState.until;
}

/** Wear a crumbler down a step: it shrinks with its health and sheds dust and chips. */
function shrinkCrumbler(w: World, b: BreakableObstacle) {
  let base = CRUMBLER_BASE_SIZE.get(b);
  if (!base) {
    base = { w: b.w, h: b.h };
    CRUMBLER_BASE_SIZE.set(b, base);
  }
  const ratio = clamp(b.hp / b.maxHp, 0, 1);
  const scale = 0.5 + 0.5 * ratio;
  b.w = base.w * scale;
  b.h = base.h * scale;
  b.mass = 1.4 * (0.55 + 0.45 * ratio);
  spawnParticles(w, b.x, b.y, '#d9b27a', 5, 90);
  spawnParticles(w, b.x, b.y, '#ffd36b', 2, 120);
}

/** The crumbler's payout when it finally breaks. */
function crumblerReward(w: World, b: BreakableObstacle) {
  const roll = w.rng();
  const spread = () => randRange(w.rng, -16, 16);
  const drop = (kind: 'cred' | 'health' | 'xp', value: number) => w.pickups.push({ uid: uid(w), kind, x: b.x + spread(), y: b.y + spread(), vx: 0, vy: 0, value, bornAt: w.now });
  spawnParticles(w, b.x, b.y, '#ffd36b', 18, 170);
  spawnParticles(w, b.x, b.y, '#fff2b8', 8, 130);
  if (roll < 0.04) {
    // Jackpot: a gilded boulder core.
    grantPowerState(w, 'gilded', 16000);
    for (let i = 0; i < 6; i += 1) drop('cred', 20);
    pushAlert(w, 'GOLDEN CORE');
  } else if (roll < 0.30) {
    grantPowerState(w, 'supersonic');
  } else if (roll < 0.52) {
    grantPowerState(w, 'gilded');
  } else if (roll < 0.74) {
    drop('health', 24);
    for (let i = 0; i < 4; i += 1) drop('xp', 10);
  } else {
    for (let i = 0; i < 5; i += 1) drop('cred', 14);
    for (let i = 0; i < 3; i += 1) drop('xp', 10);
  }
  // LokPet Collectors get a little extra from every boulder: a chance at a floor Lock Pack.
  const collector = w.character.lokPetCollector;
  if (collector && w.rng() < 0.12 + collector.floorPackChance * 12) {
    w.pickups.push({ uid: uid(w), kind: 'card-pack', x: b.x, y: b.y, vx: 0, vy: 0, value: 1, bornAt: w.now });
    pushAlert(w, collector.rank + ' cracked a Lock Pack out of the rock');
  }
}

/* ------------------------------------------------------------------ */
/* Street Life: rings, Ring Runs and Victory Tokens                      */
/* ------------------------------------------------------------------ */

export interface LiveRing {
  id: string;
  chunkKey: string;
  x: number;
  y: number;
  r: number;
  kind: RingKind;
  taken: boolean;
  takenAt: number;
}

export interface LiveRival {
  name: string;
  color: string;
  /** Speed as a fraction of the runner's base speed. */
  speedMult: number;
  dist: number;
  x: number;
  y: number;
  trail: Array<{ x: number; y: number }>;
  nextTrailAt: number;
  lastDamageAt: number;
  finished: boolean;
}

export interface LiveTrack {
  id: string;
  chunkKey: string;
  gates: Array<{ x: number; y: number; kind: RingKind }>;
  coins: Array<{ x: number; y: number; taken: boolean }>;
  /** Cumulative path length at each gate. */
  cum: number[];
  length: number;
  state: 'ready' | 'running' | 'done' | 'failed';
  next: number;
  startedAt: number;
  gateDeadline: number;
  failedAt: number;
  mult: number;
  earned: number;
  place: 0 | 1 | 2 | 3;
  rivals: LiveRival[];
}

export interface BurstToken {
  uid: number;
  kind: BurstTokenKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  bornAt: number;
  magnetAt: number;
}

const RING_COMBO_WINDOW_MS = 3200;
const RING_BOOST_MS = 2600;
const RING_BOOST_MULT = 1.35;
const TRACK_GATE_WINDOW_MS = 4600;
const TRACK_RETRY_MS = 5000;
const TRACK_ACTIVE_RANGE = 1000;
const TOKEN_MAGNET_DELAY_MS = 750;
const TOKEN_LIFETIME_MS = 22000;
const OVERSHIELD_MS = 25000;

function trackPoint(track: LiveTrack, dist: number): { x: number; y: number; dx: number; dy: number } {
  const d = clamp(dist, 0, track.length);
  let i = 1;
  while (i < track.cum.length - 1 && track.cum[i]! < d) i += 1;
  const a = track.gates[i - 1]!;
  const b = track.gates[i]!;
  const segLen = Math.max(1, track.cum[i]! - track.cum[i - 1]!);
  const t = clamp((d - track.cum[i - 1]!) / segLen, 0, 1);
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, dx: (b.x - a.x) / segLen, dy: (b.y - a.y) / segLen };
}

/** Count a newly entered block and hand out a block milestone when it lands on one. */
function noteBlockEntered(w: World, key: string) {
  if (w.visitedBlocks.size === 0) {
    w.visitedBlocks.add(key);
    return;
  }
  if (w.visitedBlocks.has(key)) return;
  w.visitedBlocks.add(key);
  w.blocksCrossed += 1;
  const milestone = milestoneForBlockCount(w.blocksCrossed);
  if (!milestone) return;
  const seed = w.endless?.rngSeed ?? w.rngSeed;
  const pick = MILESTONE_STATS[Math.floor(ringHash(seed, w.blocksCrossed, 0, 77) * MILESTONE_STATS.length)]!;
  const add = pick.add * milestone.stepMult;
  const p = w.player;
  if (pick.stat === 'maxHp') {
    w.stats.maxHp += add;
    p.maxHp += add;
    p.hp = Math.min(p.maxHp, p.hp + add);
  } else if (pick.stat === 'armor') {
    w.stats.armor = Math.min(0.6, w.stats.armor + add);
  } else {
    w.stats[pick.stat] += add;
  }
  pushAlert(w, `BLOCK ${w.blocksCrossed}: ${pick.label} UP`);
  pushSfx(w, 'ringPassHigh');
  spawnParticles(w, p.x, p.y, '#7fe8ff', 10, 120);
  if (milestone.tokens) burstTokens(w, p.x, p.y, milestone.tokens, 0.1);
}

function loadRingsForChunk(w: World, key: string, cx: number, cy: number, originX: number, originY: number, axis: 'horizontal' | 'vertical') {
  const e = w.endless;
  if (!e) return;
  const layout = streetLifeForChunk(cx, cy, e.rngSeed, axis);
  layout.free.forEach((g, i) => {
    const id = `${key}:r${i}`;
    if (w.claimedRingIds.has(id)) return;
    w.rings.push({ id, chunkKey: key, x: originX + g.x, y: originY + g.y, r: g.r, kind: g.kind, taken: false, takenAt: 0 });
  });
  if (layout.track) {
    const id = `${key}:track`;
    if (w.claimedRingIds.has(id)) return;
    const gates = layout.track.gates.map((g) => ({ x: originX + g.x, y: originY + g.y, kind: g.kind }));
    const cum = [0];
    for (let i = 1; i < gates.length; i += 1) cum.push(cum[i - 1]! + Math.hypot(gates[i]!.x - gates[i - 1]!.x, gates[i]!.y - gates[i - 1]!.y));
    w.ringTracks.push({
      id, chunkKey: key, gates, coins: layout.track.coins.map((c) => ({ x: originX + c.x, y: originY + c.y, taken: false })),
      cum, length: cum[cum.length - 1]!, state: 'ready', next: 0, startedAt: 0, gateDeadline: 0, failedAt: 0, mult: 1, earned: 0, place: 0,
      rivals: [
        { name: 'Cyan', color: '#46e6ff', speedMult: 0.92, dist: 0, x: gates[0]!.x, y: gates[0]!.y, trail: [], nextTrailAt: 0, lastDamageAt: 0, finished: false },
        { name: 'Magenta', color: '#ff4fd8', speedMult: 1.16, dist: 0, x: gates[0]!.x, y: gates[0]!.y, trail: [], nextTrailAt: 0, lastDamageAt: 0, finished: false },
      ],
    });
  }
}

function unloadRingsForChunk(w: World, key: string) {
  w.rings = w.rings.filter((r) => r.chunkKey !== key);
  w.ringTracks = w.ringTracks.filter((t) => t.chunkKey !== key || t.state === 'running');
}

function ringCredit(w: World, amount: number) {
  w.cred += Math.max(1, Math.round(amount * streetMod(w, 'credMult')));
}

/** The multiplier a running street event applies (1 when none is running). */
export function streetMod(w: World, key: keyof StreetEventMods): number {
  if (!w.streetEvent) return 1;
  const def = STREET_EVENTS_BY_ID[w.streetEvent.id];
  return def?.mods?.[key] ?? 1;
}

function startStreetEvent(w: World, def: StreetEventDef) {
  w.streetEvent = { id: def.id, endsAt: w.now + def.durationMs };
  pushAlert(w, def.startText);
  pushSfx(w, 'ringFinish');
  const p = w.player;
  if (def.freezeEnemiesMs) for (const enemy of w.enemies) enemy.frozenUntil = Math.max(enemy.frozenUntil, w.now + def.freezeEnemiesMs);
  if (def.enemyHpMult) for (const enemy of w.enemies) enemy.hp = Math.max(1, enemy.hp * def.enemyHpMult);
  if (def.healFraction) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * def.healFraction);
  spawnParticles(w, p.x, p.y, def.color, 16, 150);
}

function updateStreetEvents(w: World) {
  if (w.outcome !== 'running' || !w.area.endless || !w.endless) return;
  const seed = w.endless.rngSeed;
  if (w.streetEvent) {
    if (w.now < w.streetEvent.endsAt) return;
    const def = STREET_EVENTS_BY_ID[w.streetEvent.id];
    w.streetEvent = null;
    w.streetEventIndex += 1;
    w.nextStreetEventAt = w.now + streetEventDelayMs(seed, w.streetEventIndex);
    if (def) {
      pushAlert(w, def.doneText);
      if (def.endTokens) burstTokens(w, w.player.x, w.player.y, def.endTokens.count, def.endTokens.luck);
    }
    return;
  }
  if (w.now >= w.nextStreetEventAt) startStreetEvent(w, streetEventFor(seed, w.streetEventIndex));
}

function comboStep(w: World, x: number, y: number) {
  w.ringCombo = w.now < w.ringComboUntil ? w.ringCombo + 1 : 1;
  w.ringComboUntil = w.now + RING_COMBO_WINDOW_MS;
  const c = w.ringCombo;
  pushSfx(w, c >= 5 ? 'ringPassHigh' : 'ringPass');
  if (c === 5 || c === 10 || c === 15) {
    ringCredit(w, c * 4);
    pushAlert(w, `RING CHAIN x${c}`);
    spawnParticles(w, x, y, '#ffe08a', 14, 150);
  }
  if (c === 8) grantPowerState(w, 'supersonic', 5000);
  if (c === 12) grantPowerState(w, 'gilded', 6000);
  if (c === 16) burstTokens(w, w.player.x, w.player.y, 8, 0.2);
}

function takeFreeRing(w: World, ring: LiveRing) {
  ring.taken = true;
  ring.takenAt = w.now;
  w.claimedRingIds.add(ring.id);
  comboStep(w, ring.x, ring.y);
  const style = RING_STYLES[ring.kind];
  spawnParticles(w, ring.x, ring.y, style.color, 12, 140);
  spawnParticles(w, ring.x, ring.y, style.glow, 5, 90);
  if (ring.kind === 'speed') {
    w.ringBoostUntil = w.now + RING_BOOST_MS;
  } else if (ring.kind === 'coin') {
    ringCredit(w, 5 * (1 + w.ringCombo * 0.3));
    w.popups.push({ x: ring.x, y: ring.y - 10, text: '+CRED', color: style.color, bornAt: w.now, vy: 30 });
  } else {
    w.ringBoostUntil = w.now + 1600;
    w.player.hp = Math.min(w.player.maxHp, w.player.hp + w.player.maxHp * 0.04);
    gainXp(w, 10);
    w.popups.push({ x: ring.x, y: ring.y - 10, text: 'SURGE', color: style.color, bornAt: w.now, vy: 30 });
  }
}

function startTrack(w: World, t: LiveTrack) {
  t.state = 'running';
  t.next = 1;
  t.startedAt = w.now;
  t.gateDeadline = w.now + TRACK_GATE_WINDOW_MS + 1500;
  t.mult = 1;
  t.earned = 0;
  t.place = 0;
  for (const c of t.coins) c.taken = false;
  for (const r of t.rivals) {
    r.dist = 0; r.finished = false; r.trail.length = 0; r.x = t.gates[0]!.x; r.y = t.gates[0]!.y;
  }
  pushSfx(w, 'waveStart');
  pushAlert(w, 'RING RUN: GO');
  spawnParticles(w, t.gates[0]!.x, t.gates[0]!.y, '#ffffff', 14, 160);
}

function finishTrack(w: World, t: LiveTrack) {
  const beaten = t.rivals.filter((r) => !r.finished).length;
  const place = (3 - beaten) as 1 | 2 | 3;
  t.place = place;
  t.state = 'done';
  w.claimedRingIds.add(t.id);
  const bonus = Math.round((60 + t.earned * 0.5) * t.mult * (place === 1 ? 2.5 : place === 2 ? 1.5 : 1));
  ringCredit(w, bonus);
  pushSfx(w, 'ringFinish');
  pushAlert(w, place === 1 ? `RING RUN: FIRST. +${bonus} CRED` : place === 2 ? `RING RUN: SECOND. +${bonus} CRED` : `RING RUN: DONE. +${bonus} CRED`);
  burstTokens(w, w.player.x, w.player.y, burstTokenCount(place), place === 1 ? 0.5 : place === 2 ? 0.25 : 0);
}

/** The big explosion: tokens fly out in every direction and are drawn back in. */
export function burstTokens(w: World, x: number, y: number, count: number, luck: number) {
  pushSfx(w, 'tokenBlast');
  spawnParticles(w, x, y, '#ffffff', 26, 260);
  spawnParticles(w, x, y, '#ffd36b', 22, 220);
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2 + w.rng() * 0.5;
    const speed = randRange(w.rng, 160, 430);
    w.burstTokens.push({
      uid: uid(w), kind: rollBurstToken(w.rng(), luck), x, y,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      bornAt: w.now, magnetAt: w.now + TOKEN_MAGNET_DELAY_MS + w.rng() * 500,
    });
  }
}

function collectBurstToken(w: World, tk: BurstToken) {
  const p = w.player;
  const def = BURST_TOKENS_BY_KIND[tk.kind];
  pushSfx(w, 'tokenGet');
  spawnParticles(w, tk.x, tk.y, def.color, 6, 90);
  w.popups.push({ x: p.x, y: p.y - 14, text: def.popup, color: def.color, bornAt: w.now, vy: 34 });
  switch (tk.kind) {
    case 'gold':
      ringCredit(w, 12 + Math.round(w.rng() * 10));
      break;
    case 'red':
      w.damageBuffUntil = Math.max(w.damageBuffUntil, w.now) + 40000;
      if (w.rng() < 0.1) { w.stats.power *= 1.02; pushAlert(w, 'PERMANENT ATTACK UP'); }
      break;
    case 'purple':
      w.stats.power *= 1.015;
      w.stats.area *= 1.015;
      w.stats.speed *= 1.015;
      w.stats.magnet += 3;
      break;
    case 'teal':
      grantPowerState(w, 'gilded', 8000);
      ringCredit(w, 60);
      gainXp(w, 40);
      break;
    case 'green':
      p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.35);
      break;
    case 'blue':
      w.overshield = { hp: 40 + p.maxHp * 0.4, until: w.now + OVERSHIELD_MS };
      pushAlert(w, 'OVERSHIELD');
      break;
    case 'white':
      w.lootTokensGained += 1;
      break;
  }
}

function updateRings(w: World, dt: number) {
  const p = w.player;
  if (w.outcome !== 'running') return;
  if (w.now >= w.ringComboUntil && w.ringCombo > 0) w.ringCombo = 0;
  if (w.overshield && w.now >= w.overshield.until) w.overshield = null;

  for (const ring of w.rings) {
    if (ring.taken) continue;
    if (Math.abs(ring.x - p.x) > ring.r + 40 || Math.abs(ring.y - p.y) > ring.r + 40) continue;
    if (dist2(ring.x, ring.y, p.x, p.y) <= (ring.r + p.radius * 0.4) ** 2) takeFreeRing(w, ring);
  }
  if (w.rings.length > 0 && w.rings.some((r) => r.taken && w.now - r.takenAt > 900)) {
    w.rings = w.rings.filter((r) => !r.taken || w.now - r.takenAt <= 900);
  }

  for (const t of w.ringTracks) {
    if (t.state === 'done') continue;
    const first = t.gates[0]!;
    if (Math.hypot(first.x - p.x, first.y - p.y) > TRACK_ACTIVE_RANGE && t.state !== 'running') continue;
    const gateR = RING_TRACK_GATE_RADIUS + p.radius * 0.4;
    if (t.state === 'failed' && w.now - t.failedAt > TRACK_RETRY_MS) t.state = 'ready';
    if (t.state === 'ready') {
      if (dist2(first.x, first.y, p.x, p.y) <= gateR * gateR) startTrack(w, t);
      continue;
    }
    if (t.state !== 'running') continue;

    // Rivals race along the path, laying lasers that hurt enemies.
    const base = w.stats.speed;
    for (const r of t.rivals) {
      if (!r.finished) {
        r.dist += base * r.speedMult * dt;
        if (r.dist >= t.length) { r.dist = t.length; r.finished = true; }
      }
      const pt = trackPoint(t, r.dist);
      r.x = pt.x - pt.dy * (r.name === 'Cyan' ? 34 : -34);
      r.y = pt.y + pt.dx * (r.name === 'Cyan' ? 34 : -34);
      if (w.now >= r.nextTrailAt) {
        r.nextTrailAt = w.now + 45;
        r.trail.push({ x: r.x, y: r.y });
        if (r.trail.length > 22) r.trail.shift();
      }
      if (!r.finished && w.now >= r.lastDamageAt + 160) {
        r.lastDamageAt = w.now;
        forEachNearby(w, r.x, r.y, 40, (enemy) => {
          if (dist2(enemy.x, enemy.y, r.x, r.y) <= (24 + enemy.radius) ** 2) damageEnemy(w, enemy, 7 * w.stats.power, 1, r.x, r.y);
        });
      }
    }

    // Coins along the path.
    for (const c of t.coins) {
      if (c.taken) continue;
      if (Math.abs(c.x - p.x) > 30 || Math.abs(c.y - p.y) > 30) continue;
      if (dist2(c.x, c.y, p.x, p.y) <= 22 * 22) {
        c.taken = true;
        const value = Math.max(1, Math.round(2 * t.mult));
        t.earned += value;
        ringCredit(w, value);
        pushSfx(w, 'pickupCred');
        w.popups.push({ x: c.x, y: c.y - 8, text: `+${value}`, color: '#ffd36b', bornAt: w.now, vy: 28 });
      }
    }

    const gate = t.gates[t.next]!;
    if (dist2(gate.x, gate.y, p.x, p.y) <= gateR * gateR) {
      t.mult = Math.min(4, t.mult + 0.25);
      comboStep(w, gate.x, gate.y);
      spawnParticles(w, gate.x, gate.y, RING_STYLES[gate.kind].color, 12, 140);
      if (gate.kind === 'speed') w.ringBoostUntil = w.now + RING_BOOST_MS;
      t.next += 1;
      t.gateDeadline = w.now + TRACK_GATE_WINDOW_MS;
      if (t.next >= t.gates.length) finishTrack(w, t);
    } else if (w.now > t.gateDeadline) {
      t.state = 'failed';
      t.failedAt = w.now;
      t.mult = 1;
      pushAlert(w, 'RING RUN LOST: step back into the start ring to retry');
      pushSfx(w, 'playerHurt');
    }
  }

  // Victory tokens: scatter, then get pulled in.
  if (w.burstTokens.length > 0) {
    const keep: BurstToken[] = [];
    for (const tk of w.burstTokens) {
      if (w.now - tk.bornAt > TOKEN_LIFETIME_MS) continue;
      const drag = Math.pow(0.9, dt * 60);
      tk.vx *= drag; tk.vy *= drag;
      if (w.now >= tk.magnetAt) {
        const dx = p.x - tk.x, dy = p.y - tk.y;
        const d = Math.max(1, Math.hypot(dx, dy));
        const pull = 380 + (w.now - tk.magnetAt) * 0.25;
        tk.vx += (dx / d) * pull * dt * 6;
        tk.vy += (dy / d) * pull * dt * 6;
      }
      tk.x += tk.vx * dt;
      tk.y += tk.vy * dt;
      if (w.now >= tk.magnetAt - 300 && dist2(tk.x, tk.y, p.x, p.y) <= 26 * 26) {
        collectBurstToken(w, tk);
        continue;
      }
      keep.push(tk);
    }
    w.burstTokens = keep;
  }
}

export const LANDED_HEAT_RADIUS = 116;

const PROP_CHAIN_MIN_CYCLES = 3;
const PROP_CHAIN_MAX_SPEED = 1800;
const PROP_CHAIN_STOP_SPEED = 24;
const PROP_CHAIN_CONTACT_COOLDOWN_MS = 180;
const PROP_CHAIN_FIRST_HIT_DELAY_MS = 180;
const PROP_CHAIN_HIT_COOLDOWN_MS = 120;
const PROP_CHAIN_FRICTION = 0.975;
const PROP_HEAT_TICK_MS = 360;
const PROP_HEAT_DAMAGE = 11;

/** Convert authored impact into travel speed after mass and resistance. */
export function resolveImpactTravel(intensity: number, mass: number, resistance = 0): number {
  if (intensity <= 0 || !Number.isFinite(mass)) return 0;
  const resistanceFactor = 1 + clamp(resistance, 0, 0.8);
  return (intensity * 78) / Math.max(0.35, mass) / resistanceFactor;
}

function enemyImpactResistance(enemy: EnemyActor): number {
  // Heavy enemies still feel hits when they omit authored resistance, but
  // their mass provides a gentle fallback rather than a second mass penalty.
  return enemy.def.impactResistance ?? clamp((enemy.mass - 1) * 0.06, 0, 0.32);
}

function weaponImpact(weapon: Pick<WeaponDef, 'impactIntensity'>): ImpactIntensity {
  return weapon.impactIntensity ?? 1;
}

/* ------------------------------------------------------------------ */
/* World                                                               */
/* ------------------------------------------------------------------ */

interface FrogSwing {
  targetUid: number;
  startedAt: number;
  releaseAt: number;
  angle: number;
  reach: number;
  damage: number;
  level: number;
  evolved: boolean;
}

interface FrogThrow {
  targetUid: number;
  expiresAt: number;
  damage: number;
  level: number;
  hitUids: Set<number>;
}

interface RewindMark {
  targetUid: number;
  x: number;
  y: number;
  readyAt: number;
  damage: number;
  evolved: boolean;
}

export interface World {
  area: AreaDef;
  character: CharacterDef;
  /** Live stats after upgrades. */
  stats: BaseStats;

  /** Seconds since the run started. */
  time: number;
  /** Milliseconds since the run started -- used for all timers. */
  now: number;
  /**
   * Day/night clock. `phase` is 0..1 and driven purely by `now` (no
   * wall-clock) -- 0/1 is midnight, 0.5 is neutral daylight.
   */
  cycle: { phase: number; cycleMs: number };

  player: PlayerActor;
  /**
   * LokSurvivorArena: additional local/networked players sharing this world.
   * Always empty outside arena mode -- the campaign path never touches this.
   */
  guests: GuestPlayerActor[];
  /** LokSurvivorArena: gates every arena-only branch in stepWorld/draw. */
  arenaMode: boolean;
  /** LokSurvivorArena: kills attributed to each guest by id. The host's own kills stay in `kills`, unchanged. */
  guestKills: Record<string, number>;
  /** Short deterministic route history used only by Tidal Memory. */
  playerTrail: Array<{ x: number; y: number; at: number }>;
  nextPlayerTrailAt: number;
  enemies: EnemyActor[];
  corpses: Corpse[];
  projectiles: Projectile[];
  effects: Effect[];
  /** 'meteor' weapon kind: telegraphed strikes queued to land later. */
  pendingMeteors: PendingMeteor[];
  /** Storm Chaser's draggable cloud; null for every other character. */
  stormCloud: StormCloud | null;
  /** Zero Day's freeze-then-throw runtime state; null for every other character. */
  freezeThrow: FreezeThrowState | null;
  /** Artiste's draw-to-dodge runtime state; null for every other character. */
  artisteDraw: ArtisteDrawState | null;
  /** Sector Command runtime state; null outside the campaign mode. */
  sectorCommand: SectorCommandState | null;
  /** Tier 2 economy: reinforcement beacons authored onto the mission's map. */
  beacons: BeaconActor[];
  /** Fog of war; null unless the mission asked for it. */
  fog: FogState | null;
  /** Sector Command mission objectives/beats; null outside a mission. */
  mission: MissionRuntime | null;
  /** Fragmented Backup vendor item: a lethal hit restores 25% HP once per run instead of ending it. */
  extraLifeAvailable: boolean;
  extraLifeUsed: boolean;
  /** Active world-color theme, when full recolor is enabled; undefined otherwise. */
  worldColorPalette?: SpritePalette;
  /** Settings toggle: also blend `worldColorPalette` into enemy sprites and environment colors, not just the player's own sprite. */
  worldColorFullRecolor?: boolean;
  /**
   * Runtime-only palette override from a `musicEvents` `'palette'` effect.
   * Never set from settings; takes priority over `worldColorPalette` in
   * `render/draw.ts` when present, so a music event never clobbers the
   * player's own theme choice -- it just layers over it.
   */
  musicColorOverride?: SpritePalette;
  orbiters: Orbiter[];
  weapons: RunWeapon[];
  /** Synchronous damage attribution while a weapon activation is being resolved. */
  currentWeaponDamageId?: string;
  frogSwing: FrogSwing | null;
  frogThrows: FrogThrow[];
  rewindMarks: RewindMark[];
  /** Runtime bookkeeping for the character's dash skill, when it has one. */
  dashSkill: DashSkillRuntime | null;
  /** Account-wide signature evolution active for the selected character. */
  activeEvolution?: EvolutionDef;
  /** Relic knowledge carried into this run; recipes are still earned in-run. */
  knownRelicIds: string[];
  /** One relic recipe can be applied per run through a level-up card. */
  activeRelicRecipe?: RelicRecipeDef;
  appliedRelicRecipeIds: Set<string>;
  passives: RunPassive[];
  pickups: Pickup[];
  mapActivated: Set<string>;
  mapFindIds: Set<string>;
  unlockedMapFindIds: string[];
  rootglassUntil: number;
  /** Magnet coil: coins, gems and hearts are pulled from four times as far until this time. */
  magnetUntil: number;
  popups: Popup[];
  particles: Particle[];
  followers: Follower[];
  /** Cosmetic background life; never collided with or damaged. */
  ambient: AmbientActor[];
  /** Neutrals lost this run, replacements sent, and when the next one may run in. */
  neutralsDied: number;
  neutralsReplaced: number;
  neutralReplaceAt: number[];
  safeHaven: boolean;
  walkAlong: WalkAlongState | null;
  /** Rare tap-only runners (see data/lokBots.ts). Separate rng so gameplay rolls never shift. */
  twists: TwistState;
  lokBots: LokBotActor[];
  lokBotRng: () => number;
  lokBotPlan: { atSec: number; defId: string } | null;
  lokBotHazards: LokBotHazard[];
  lokBotBuffs: LokBotBuffRecord[];
  lokBotTaps: number;
  lokPoison: { until: number; nextTickAt: number };
  lokPets: LokPetInstance[];
  /** Dynamic companion cap: normal four in-run companions plus Collector slots. */
  maxLokPets: number;
  /** All LokPets generated this run, including companions that have expired. */
  lokPetHistory: LokPetInstance[];
  /** Llamá Máma passive & mechanics */
  llamaMamaEnraged?: boolean;
  llamaMamaRageUntil?: number;
  llamaMamaLastBlastAt?: number;
  llamaEgoScore?: number;

  obstacles: Aabb[];
  breakables: BreakableObstacle[];
  potholes: PotholeObstacle[];
  /** area.randomDrops: w.now the next ambient item spawns. Infinity when the area has no random drops. */
  nextAmbientDropAt: number;
  /** Ground-hazard fluids spawned by breaking certain obstacles (fire hydrant, car-wreck, ac-unit, dumpster). */
  fluids: FluidTile[];
  bounds: { w: number; h: number };

  camera: { x: number; y: number };
  shake: number;

  /**
   * What the music is doing this frame. Set once at the top of `stepWorld`
   * from the value the run loop read off `beatBus`; never read the bus from
   * inside the simulation, or catch-up substeps would each see a different
   * frame and double-trigger beat reactions.
   */
  audio: AudioFrame;
  /** 1 -> 0 envelopes retriggered on each beat / downbeat / transient. */
  beatPulse: number;
  downbeatPulse: number;
  onsetPulse: number;
  /** Last integer beat the world has already reacted to. */
  lastBeatIndex: number;
  /** Hits landed inside the on-beat window this run, for the summary screen. */
  onBeatHits: number;

  level: number;
  xp: number;
  /** Multiplier on experience gained this run. */
  xpMult: number;
  xpToNext: number;
  pendingLevelUps: number;
  /** Level-up rerolls left this run, spent via `consumeReroll`. */
  rerollsRemaining: number;

  weaponLevel: number;
  weaponCount: number;
  ultCooldownMult: number;

  weaponReadyAt: number;
  ultReadyAt: number;
  ultActiveUntil: number;
  /** Street Life rings, Ring Run tracks and the token explosion after a win. */
  rings: LiveRing[];
  /** Street event now running (Endless), and when the next one is due. */
  streetEvent: { id: string; endsAt: number } | null;
  streetEventIndex: number;
  nextStreetEventAt: number;
  /** Endless blocks entered for the first time (the start block does not count), for block milestones. */
  blocksCrossed: number;
  visitedBlocks: Set<string>;
  ringTracks: LiveTrack[];
  claimedRingIds: Set<string>;
  ringCombo: number;
  ringComboUntil: number;
  ringBoostUntil: number;
  burstTokens: BurstToken[];
  overshield: { hp: number; until: number } | null;
  damageBuffUntil: number;
  /** Street Life power state (Gilded or Supersonic), or null. Replaced, never stacked. */
  powerState: { id: PowerStateId; until: number } | null;

  kills: number;
  killsByEnemy: Record<string, number>;
  /** Run-end attribution for kills credited to the final weapon hit. */
  weaponKills: Record<string, number>;
  /** Training Arena measurement counters (zero in ordinary runs). */
  trainingDamage: number;
  trainingHits: number;
  trainingCriticalHits: number;
  trainingLargestHit: number;
  /** Kills of quirked enemies this run, by quirk id. */
  killsByQuirk: Record<string, number>;
  /** Quirk Surge progress: 0 waiting, 1 running, 2 paid out. */
  quirkSurgePhase: 0 | 1 | 2;
  /** The 10-second countdown alert has fired. */
  quirkSurgeWarned: boolean;
  /** How often this run gets a Quirk Surge, decided by the player's progress. */
  quirkSurgeMode: QuirkSurgeMode;
  /** Director beats for this run and where the current one stands. */
  runEvents: {
    schedule: ScheduledRunEvent[];
    /** Index of the next or current beat. */
    index: number;
    phase: 'wait' | 'warn' | 'active';
    phaseAt: number;
    /** World point the beat is about (drop zone, or the gap's anchor). */
    x: number;
    y: number;
    /** Unit direction a stampede travels, for the HUD marker. */
    dirX: number;
    dirY: number;
    /** Tremor shock pulses already fired in the current beat. */
    pulses: number;
    /** Block party: ms the player has spent inside the ring, and the last time it was counted. */
    zoneMs: number;
    lastAt: number;
    survived: RunEventId[];
  };
  /** Crew call-ins: who can be called (in rescue order), who is next, and when the next is ready. */
  callIns: { roster: string[]; index: number; readyAt: number; used: number };
  /** Quirks already announced this run, so each is explained once. */
  quirkAnnounced: Record<string, true>;
  /** Next time the taken Spawn Shield quirk can block a hit. */
  quirkShieldReadyAt: number;
  /** Next time the taken Frame Skip quirk can hop. */
  quirkSkipReadyAt: number;
  cred: number;

  rescue: RescueState;
  alerts: Alert[];
  /**
   * Gameplay-SFX cues raised this tick, drained and played once per rendered
   * frame in `RunScreen` (same pattern as `pendingReel`/`pendingLevelUps` --
   * never read mid-substep, or a slow frame would retrigger a cue several
   * times).
   */
  sfxEvents: SfxEvent[];
  outcome: RunOutcome;
  deathCause?: RunResult['deathCause'];
  /** The enemy that landed the hit that downed the player (contact, slam, burst or its projectile), if any. */
  killedByEnemyId?: string;

  upgradeStacks: Record<string, number>;
  spawnCredit: number[];
  /** Per-`area.musicEvents` entry cooldown tracker, `w.now` of the next allowed fire. */
  musicEventCooldownUntil: number[];
  nextUid: number;
  rng: () => number;
  /**
   * Separate stream for cosmetic ambiance. Kept apart from `rng` so tuning
   * background life never shifts wave/objective/loot rolls for a given seed.
   */
  ambientRng: () => number;
  /** Rebuilt every frame for enemy separation. */
  grid: CellGrid<EnemyActor>;
  /** Rebuilt every frame from `obstacles` so per-actor collision only tests nearby boxes. */
  obstacleGrid: CellGrid<Aabb>;
  /** True once `obstacleGrid` needs rebuilding (obstacles are static, so this only flips on add/break). */
  obstacleGridDirty: boolean;
  /** Page overlay hit feedback: see `PropHit` / `ImpactEvent`. Drained by the host each frame. */
  propHits: PropHit[];
  impacts: ImpactEvent[];
  /**
   * uid -> enemy, rebuilt alongside `grid` every frame (and kept in sync by
   * the mid-frame spawn/removal sites) so uid-based lookups (homing-target
   * refresh, thrown/carried enemy resolution, commanded-unit selection)
   * don't have to linear-scan `w.enemies` -- that scan was O(enemies) per
   * lookup, called per projectile/unit per frame, and dominated frame time
   * once enemy counts got into the hundreds.
   */
  enemiesByUid: Map<number, EnemyActor>;

  /** Seed used to create rng; also forwarded to endless chunk generation. */
  rngSeed: number;
  /** Present only when area.endless === true. */
  endless?: EndlessState;
  /** Whether pointer clicks can prime movable props during this run. */
  physicsObjectClicksEnabled: boolean;
  /** Extra world units added to the physics-object click/tap radius, from Grabby Hands stacks. */
  physicsObjectClickRadiusBonus: number;
  /** 2 once Colossus Frame is owned; scales the player's collision radius and sprite. */
  playerSizeMult: number;
  /** Resolved Ghost Cloak config from the vendor tree, or null when the ability isn't owned. */
  stealthConfig: StealthAbilityConfig | null;
  /** "Let Me Hold This" owned: hazard weapons never hurt whoever's holding them, native character or not. */
  hazardImmune: boolean;
  /** Characters reached through progression; gates their associated hazard weapons in normal loot. */
  unlockedCharacterIds: string[];
  /** "Low-Light Optics" owned: draw.ts cuts the night-time screen tint down instead of applying it in full. */
  nightVisionEnabled: boolean;
  /** Timestamp (w.now) the current cloak activation ends; 0 or in the past when not cloaked. */
  stealthUntil: number;
  /** Timestamp (w.now) the cloak is next allowed to activate. */
  stealthReadyAt: number;
  /** Player position frozen at cloak activation -- enemies chase this instead of the live position while cloaked. */
  stealthAnchorX: number;
  stealthAnchorY: number;
  /** Quartermaster minimap recon tiers, resolved once at run start. */
  minimapEnemyRadar: boolean;
  minimapLootSense: boolean;
  minimapHazardSense: boolean;
  /** When false, birds and fireflies stay visible through rain/fog instead of sheltering. */
  wildlifeSheltersInRain: boolean;
  /** Procedural player aura selected in the hideout; visual only. */
  runAuraStyle: RunAuraStyle;
  /** Floating headwear selected in the hideout; visual only. */
  hatStyle: HatStyle;
  /** Optional animated flourish supplied by the active palette; visual only. */
  paletteEffect?: PaletteEffectDef;
  paletteEffectColors?: SpritePalette;
  /** Reduce cosmetic impact motion when the player or OS asks for less animation. */
  effectMotionEnabled: boolean;
  /** Optional difficulty contracts selected before the run. */
  challenges: ChallengeContractDef[];
  /** One bounded hideout rumor carried into this run. */
  activeCrewRumor: ActiveCrewRumor | null;
  /** Whether the carried rumor has fired its gameplay effect yet. */
  rumorTriggered: boolean;
  /** w.now at which rumorTriggered flipped true; used to fade the HUD banner after firing. */
  rumorTriggeredAt: number;
  /** Human-readable outcome used by the run HUD and summary. */
  rumorOutcome: string;
  rumorSpeedUntil: number;
  rumorPantryAvailable: boolean;
  rumorBroadcastAvailable: boolean;
  /** Beacon/commander cone effects: timestamp (w.now) the current debuff ends. A
   *  non-sticky beam refreshes this every frame the player stays inside it; a
   *  sticky one (traits.colorCone.stickyMs / traits.commander.stickyMs) sets a
   *  flat duration on first contact that keeps ticking after they leave. */
  playerConeUntil: number;
  playerConeKind: 'slow' | 'chill' | 'burn' | 'shock' | null;
  /** slow/chill: fraction of move speed removed. burn/shock: damage per tick. */
  playerConeMag: number;
  /** burn/shock only: w.now the next damage tick fires. */
  playerConeNextTickAt: number;
  /** Free-roaming detector circles released by 'commander' enemies -- wander the
   *  arena independent of their owner, marking the player with a sticky cone
   *  effect on contact. Cleared when the owning commander dies. */
  roamingDetectors: RoamingDetector[];
  rumorMagnetNextAt: number;
  /** Authored opening-campaign cue for this area, when one exists. */
  firstNightChapter?: ReturnType<typeof getFirstNightChapter>;
  firstNightBeatTriggered: boolean;
  /** w.now at which firstNightBeatTriggered flipped true; used to fade the HUD banner after it fires. */
  firstNightBeatTriggeredAt: number;
  /** Optional, short landmark encounter selected for this run. */
  districtIncursion?: DistrictIncursionState;
  /** Run-wide toggles picked on the Roster screen. See `RunModifiers`. */
  modifiers: RunModifiers;
  /** Capability tier detected once at launch; only bounds Million Horde's fully simulated near field. */
  runtimePerformanceTier: RuntimePerformanceTier;
  /** Million Horde run totals; the crowd itself lives in `hordeField`. */
  millionHorde: {
    peakPopulation: number;
    defeatedPopulation: number;
  } | null;
  /** Millions of real crowd members as typed arrays; null outside Million Horde. */
  hordeField: HordeField | null;
  /** Camera-derived radii the crowd layer works to; the run loop refines them via `setHordeView`. */
  hordeView: { hold: number; ky: number; drawHalfW: number; drawHalfH: number };
  /** Crowd members added so far this step, to bound spawn cost per step. */
  hordeFedThisStep: number;
  /**
   * Player's persistent graphics preference (Settings), read once at
   * creation. Render-only -- affects decorative density (particles, damage
   * popups, enemy outlines/shadows), never difficulty or rewards.
   */
  graphicsQuality: 'high' | 'balanced' | 'performance';
  /** Settings: enhanced (default) or classic drop art. Render-only. */
  dropStyle: DropStyle;
  /** LokShop Rider Saddle owned: the lead LokPet rides on the player's back. */
  riderSaddle: boolean;
  /** Settings: which damage-number style to draw. Render-only; never affects damage. */
  damageNumberStyle: DamageNumberStyle;
  /** Periodic HordeSpin wheel state; null unless `modifiers.hordeSpinEnabled`. */
  wheelSpin: WheelSpinState | null;
  /** Director escalation state (see `data/directors.ts`); always present, one encounter per run. */
  director: DirectorRunState;
  /** Rare invincible cross-screen runner event; never enters `enemies`. */
  runningMan: RunningManState;
  /**
   * Which `DirectorDef` actually fires, chosen at the Digital Archive
   * terminal (`MetaState.activeDirectorPersonalityId`). Null/unknown id
   * falls back to `DIRECTORS[0]` in `updateDirector`.
   */
  activeDirectorPersonalityId: string | null;

  /* ---- Loot box system ---- */
  /** Kill counts at which a milestone box has already dropped (prevent double-drops). */
  lootBoxMilestonesHit: Set<number>;
  /** Prizes queued for the reel overlay; each entry is consumed by RunScreen. */
  pendingReel: LootPrizeDef[];
  /** Claim guard for reel rewards. Individual boxes may roll the same prize. */
  claimedLootPrizes: WeakSet<LootPrizeDef>;
  /** Total blue boxes opened this run. */
  lootBoxesOpened: number;
  /** Label of each prize collected this run. */
  openedPrizes: string[];
  /** Loot tokens earned (prizes + objective rewards). */
  lootTokensGained: number;
  /** Rare currency (skeleton keys) earned this run, found by breaking street props. */
  skeletonKeysGained: number;
  /** Keys picked up within the last second or so, drawn as one stacking effect (no per-key popups). */
  keyStack: KeyStack | null;
  /** w.now of the last 'Skeleton key found' alert, and of the last key sfx / locked-chest hint (spam guards). */
  lastKeyAlertAt: number;
  lastKeySfxAt: number;
  lockedHintAt: number;
  cardPacksFound: import('@/game/types').CardPackId[];
  cardEffects: ActiveCardEffects;

  /* ---- Objective system ---- */
  objectives: RunObjective[];
  completedObjectives: CompletedObjective[];
  /** Active character episode and its persisted starting progress. */
  episode?: {
    def: CharacterEpisodeDef;
    startingProgress: number;
  };
  /* ---- Threat Matrix & Special mechanics ---- */
  disabledEnemyIds?: string[];
  disabledWeaponIds?: string[];
  grpdActiveWeaponIds: string[];
  grpdSpawnTierByWeaponId: Record<string, number>;
  grpdCareerKills: number;
  grpdAutoIncreaseEnabled: boolean;
  endgameEvolutionsEnabled: boolean;
  /** End-game Enemy quirks feature: off unless the run is set up with it. */
  enemyQuirks: { enabled: boolean; disabled: ReadonlySet<string>; everywhere: string[]; taken: ReadonlySet<string> };
  disabledPassiveIds?: string[];
  threatCalibrations?: ThreatCalibrations;
  threatEventTimers?: {
    nextEmpAt: number;
    nextGravityAt: number;
    nextGlitchAt: number;
    glitchActiveUntil: number;
    nextSolarAt: number;
    nextSwarmAt: number;
    swarmActiveUntil: number;
  };
  threatUpgrades?: Record<string, boolean>;
  dvdEasterEggUnlocked?: boolean;
  bubbleWash?: BubbleWashState;
  electricChains?: ElectricChain[];
  /** Full-screen chromatic/flash effect (e.g. from Firefly Cannon impact) */
  screenFlash?: { color: string; maxAlpha: number; startedAt: number; until: number; durationMs: number };
  /** Relic crafting materials collected during this run */
  craftingMaterialsCollected: Record<string, number>;
  /** Key items in inventory active during this run */
  ownedKeyItemIds?: string[];
  /** Real crafted relics active during this run */
  craftedRelicIds?: string[];
}

export interface BubbleWashState {
  nextSurgeAt: number;
  warningStartedAt: number;
  surgeActiveUntil: number;
  direction: -1 | 1;
  state: 'idle' | 'warning' | 'surging';
  foamParticles: Array<{ x: number; y: number; vx: number; vy: number; r: number; color: string; bornAt: number }>;
}

export interface ElectricChain {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  bornAt: number;
  expiresAt: number;
  style?: 'catenary';
}

export const NORMAL_ENEMY_CAP = 190;
export const UNLEASHED_ENEMY_CAP = 1000;
export const MILLION_HORDE_REPRESENTATION_PER_SPAWN = 2048;
export const MILLION_HORDE_MAX_POPULATION = 10_000_000;
const UNLEASHED_PROJECTILE_BUDGET = 260;
const UNLEASHED_ENEMY_EFFECT_BUDGET = 180;
/**
 * Ground pickups have no expiry and no per-mode budget gate -- unlike
 * projectiles/effects, rejecting a new one would mean a kill silently pays
 * no XP/cred, which reads as a bug, not a density limit. Instead this trims
 * the *oldest* excess pickups each frame (evicting presumably-abandoned
 * drops, never the one a kill just paid out) once the array is long enough
 * that scanning it in `updatePickups` would otherwise grow without bound --
 * e.g. a player who kills through a horde without backtracking to collect.
 */
const PICKUP_CAP = 600;
const CELL = 48;

/** Kill counts that drop a blue loot box (each fires once per run). */
const LOOT_BOX_MILESTONES = [15, 30, 50, 75, 100, 150, 200];

/** Return the subset of objectives valid for the given run mode. */
function validObjectivesForArea(endless: boolean): ObjectiveDef[] {
  return OBJECTIVES.filter((o) => {
    // walk-blocks requires the endless distance tracker; exclude from timed runs.
    if (o.kind === 'walk-blocks' && !endless) return false;
    return true;
  });
}

/** Roll 2 random starting objectives for a run. */
function rollStartingObjectives(rng: () => number, endless: boolean): RunObjective[] {
  const pool = [...validObjectivesForArea(endless)];
  const picks: RunObjective[] = [];
  while (picks.length < 2 && pool.length > 0) {
    const i = Math.floor(rng() * pool.length);
    const def = pool.splice(i, 1)[0]!;
    picks.push({ def, progress: 0, completed: false });
  }
  return picks;
}

/** Pick a fresh objective that isn't already active and hasn't been completed. */
function rollNextObjective(
  rng: () => number,
  active: RunObjective[],
  completed: CompletedObjective[],
  endless: boolean,
): RunObjective | null {
  const usedIds = new Set([
    ...active.map((o) => o.def.id),
    ...completed.map((c) => c.id),
  ]);
  const pool = validObjectivesForArea(endless).filter((o) => !usedIds.has(o.id));
  if (pool.length === 0) return null;
  const def = pool[Math.floor(rng() * pool.length)]!;
  return { def, progress: 0, completed: false };
}

function xpForLevel(level: number): number {
  return Math.round(6 + level * 5 + Math.pow(level, 1.55) * 2);
}

export function createWorld(
  area: AreaDef,
  character: CharacterDef,
  stats: BaseStats,
  seed = Date.now() % 100000,
  challenges: ChallengeContractDef[] = [],
  startingWeaponLevel = 1,
  physicsObjectClicksEnabled = true,
  activeCrewRumor: ActiveCrewRumor | null = null,
  setup: {
    unlockedEvolutionIds?: string[];
    knownRelicIds?: string[];
    episode?: CharacterEpisodeDef;
    episodeProgress?: number;
    districtIncursionId?: string;
    wildlifeSheltersInRain?: boolean;
    safeHaven?: boolean;
    walkAlong?: { kindId: string; empowered: boolean } | null;
    physicsObjectClickRadiusBonus?: number;
    sizeMult?: number;
    /** Multiplier on experience gained this run (1 = normal). */
    xpMult?: number;
    stealth?: StealthAbilityConfig | null;
    hazardImmune?: boolean;
    unlockedCharacterIds?: string[];
    nightVisionEnabled?: boolean;
    minimapEnemyRadar?: boolean;
    minimapLootSense?: boolean;
    minimapHazardSense?: boolean;
    runAuraStyle?: RunAuraStyle;
    hatStyle?: HatStyle;
    paletteEffect?: PaletteEffectDef;
    paletteEffectColors?: SpritePalette;
    effectMotionEnabled?: boolean;
    /** Progression-aware rescue selected by the meta layer. Undefined means this route is complete. */
    rescueAllyId?: string | undefined;
    startingLokPets?: LokPetRoll[];
    modifiers?: RunModifiers;
    graphicsQuality?: 'high' | 'balanced' | 'performance';
    dropStyle?: DropStyle;
    damageNumberStyle?: DamageNumberStyle;
    runtimePerformanceTier?: RuntimePerformanceTier;
    worldColorPalette?: SpritePalette;
    worldColorFullRecolor?: boolean;
    /** Which Director personality to spawn for the Director encounter -- see `MetaState.activeDirectorPersonalityId`. */
    activeDirectorPersonalityId?: string | null;
    /** Grants this weapon at run start, once, from the SWAT Sauna's reward hole -- see `MetaState.pendingSaunaReward`. */
    bonusWeaponId?: string;
    unlockedMapFindIds?: string[];
    extraLifeAvailable?: boolean;
    /** Sector Command: squad cap for this mission. Presence of this enables the mode. */
    sectorSquadCap?: number;
    /** Sector Command: where the authored map's player spawn point puts you. */
    playerStart?: { x: number; y: number };
    /** Sector Command: the mission being played, and its map's objective markers. */
    mission?: SectorMissionDef;
    missionMarkers?: Array<{ assetId: string; x: number; y: number }>;
    /** Tier 2 economy: beacon placements lifted off the authored map. */
    missionBeacons?: Array<{ beaconId: string; x: number; y: number }>;
    cardEffects?: ActiveCardEffects;
    disabledEnemyIds?: string[];
    disabledWeaponIds?: string[];
    grpdActiveWeaponIds?: string[];
    grpdSpawnTierByWeaponId?: Record<string, number>;
    grpdCareerKills?: number;
    grpdAutoIncreaseEnabled?: boolean;
    endgameEvolutionsEnabled?: boolean;
    quirkSurgeMode?: QuirkSurgeMode;
    /** Standard maps cleared, and beats the player switched off. Omitted = no run events. */
    runEvents?: { mapsCleared: number; disabledIds?: string[] };
    /** Enemy ids of the player's live revenge bounties: one can show up mid-run as a Wanted elite. */
    wantedEnemyIds?: string[];
    /** Rescued allies, in rescue order; those with a call-in can be called mid-run. */
    callInAllyIds?: string[];
    enemyQuirks?: { enabled: boolean; disabledIds: string[]; everywhereIds?: string[]; takenIds?: string[] };
    disabledPassiveIds?: string[];
    threatCalibrations?: ThreatCalibrations;
    threatUpgrades?: Record<string, boolean>;
    dvdEasterEggUnlocked?: boolean;
    ownedKeyItemIds?: string[];
    craftedRelicIds?: string[];
    buildingEntryStyle?: 'seamless' | 'classic';
    /** LokShop Rider Saddle: the lead LokPet rides on the player's back and attacks faster. */
    riderSaddle?: boolean;
  } = {},
): World {
  const sizeMult = setup.sizeMult ?? 1;
  const quirkSetup = { enabled: setup.enemyQuirks?.enabled ?? false };
  const takenQuirks: ReadonlySet<string> = new Set(quirkSetup.enabled ? (setup.enemyQuirks?.takenIds ?? []).filter((id) => !setup.enemyQuirks?.disabledIds.includes(id)) : []);
  if (takenQuirks.has('oversized')) stats = { ...stats, maxHp: Math.round(stats.maxHp * 1.4) };
  if (takenQuirks.has('shrunken')) stats = { ...stats, maxHp: Math.max(1, Math.round(stats.maxHp * 0.75)) };
  const modifiers = setup.modifiers ?? {};
  // Opt-in stat swaps. Applied once, before the player and `w.stats` are built from `stats`.
  if (modifiers.glassCannonMode) stats = { ...stats, power: stats.power * 1.6, maxHp: Math.max(1, Math.round(stats.maxHp * 0.5)) };
  if (modifiers.frenzyMode) stats = { ...stats, haste: stats.haste * 1.3 };
  // `invertedMap` mirrors the area's authored obstacle layout left-to-right;
  // area coordinates are centered at (0,0) (bounds are half-extents), so
  // flipping is just negating x. All three of obstacles/breakables/potholes
  // below are independently derived from `area.obstacles`, so the mirrored
  // copy is built once here and reused for all three.
  const obstacleDefs = modifiers.invertedMap
    ? area.obstacles.map((o) => ({ ...o, x: -o.x }))
    : area.obstacles;
  const player: PlayerActor = {
    uid: 1,
    // Sector Command missions start you on the map's authored player spawn
    // point; every other mode starts at the origin as it always has.
    x: setup.playerStart?.x ?? area.playerStart?.x ?? 0,
    y: setup.playerStart?.y ?? area.playerStart?.y ?? 0,
    vx: 0,
    vy: 0,
    kx: 0,
    ky: 0,
    radius: 12 * sizeMult * (takenQuirks.has('oversized') ? 1.25 : 1) * (takenQuirks.has('shrunken') ? 0.75 : 1),
    hp: stats.maxHp,
    maxHp: stats.maxHp,
    facing: 1,
    anim: 'idle',
    animStartedAt: 0,
    hitFlashUntil: 0,
    falling: false,
    fallStartedAt: 0,
    invulnUntil: 0,
    lastDamageAt: -9999,
    dashDirectionX: 0,
    dashDirectionY: 0,
    dashUntil: 0,
    dashReadyAt: 0,
    dashStartedAt: 0,
    dashHitUids: new Set(),
  };

  const rng = createRng(seed);
  // Lok Bots roll on their own stream, so whether one shows up never shifts any other roll for this seed.
  const twistRng = createRng(seed + 0x7a11);
  const twistPlan = planTwists(twistRng, area.endless ? 180 : Math.min(area.durationSec, 300), (setup.wantedEnemyIds ?? []).length > 0 && !area.coinMayhem, !area.coinMayhem && !area.id.startsWith('hunt-'));
  const lokBotRng = createRng(seed + 0xb07);
  const lokBotPlan: { atSec: number; defId: string } | null = !area.coinMayhem && lokBotRng() < LOK_BOT_RUN_CHANCE
    ? { atSec: 15 + lokBotRng() * Math.max(10, (area.endless ? 150 : Math.min(area.durationSec, 240) * 0.6)), defId: pickLokBot(lokBotRng).id }
    : null;
  const selectedIncursion = chooseDistrictIncursion(area.id, rng, setup.districtIncursionId);
  // Keep this rare event on its own deterministic stream so adding/tuning its
  // presentation can never shift normal enemy, loot, or objective rolls.
  const runningManRng = createRng(seed ^ 0x6164a11);
  const runningManEligible = runningManRng() < 0.08;
  const runningManAngle = runningManRng() * Math.PI * 2;
  const evolved = EVOLUTIONS.find((candidate) =>
    candidate.characterId === character.id &&
    candidate.baseWeaponId === character.weapon.id &&
    setup.unlockedEvolutionIds?.includes(candidate.id),
  );
  const signatureWeapon = evolved?.result ?? character.weapon;

  const world: World = {
    area,
    character,
    stats: { ...stats },
    time: 0,
    now: 0,
    // Start at the neutral midpoint so a fresh run looks like it always
    // did; cycleMs (~7 real minutes) is long relative to a typical timed
    // run, so most runs see at most one transition.
    cycle: { phase: 0.5, cycleMs: 420000 },
    player,
    playerTrail: [{ x: player.x, y: player.y, at: 0 }],
    nextPlayerTrailAt: 100,
    enemies: [],
    corpses: [],
    projectiles: [],
    effects: [],
    pendingMeteors: [],
    stormCloud: character.stormCloud
      ? {
          x: player.x, y: player.y - 50, targetX: player.x, targetY: player.y - 50,
          dragging: false, mode: 'rain', modeStartedAt: 0, nextTickAt: 0, autoCycle: true,
        }
      : null,
    freezeThrow: character.freezeThrow
      ? { lastCastAt: Number.NEGATIVE_INFINITY, selecting: false, selectionStart: null, selectionEnd: null, selectedUids: [] }
      : null,
    artisteDraw: character.artisteDraw
      ? { armed: false, drawing: false, points: [], pathLength: 0, nextReadyAt: 0, visibleUntil: 0 }
      : null,
    extraLifeAvailable: setup.extraLifeAvailable ?? false,
    extraLifeUsed: false,
    fog: setup.mission?.fogOfWar
      ? (() => {
          const cell = FOG_CELL;
          const cols = Math.ceil(area.bounds.w / cell) + 2;
          const rows = Math.ceil(area.bounds.h / cell) + 2;
          return { cols, rows, cell, cells: new Uint8Array(cols * rows), nextUpdateAt: 0 };
        })()
      : null,
    beacons: (setup.mission?.economyTier === 'beacon' ? setup.missionBeacons ?? [] : [])
      .map((placement, index): BeaconActor | null => {
        const def = SECTOR_STRUCTURES_BY_ID[placement.beaconId];
        if (!def) return null;
        return {
          uid: 90000 + index,
          def,
          x: placement.x,
          y: placement.y,
          hp: def.hp,
          maxHp: def.hp,
          // Stagger the first trickle so a map with several beacons does not
          // hand you a whole squad on one tick.
          nextSpawnAt: def.spawnIntervalSec * 1000 * (0.5 + index * 0.25),
          broken: false,
          hitFlashUntil: 0,
        };
      })
      .filter((beacon): beacon is BeaconActor => beacon !== null),
    sectorCommand: setup.sectorSquadCap
      ? {
          squadCap: setup.sectorSquadCap,
          commandMode: false,
          selecting: false,
          selectionStart: null,
          selectionEnd: null,
          selectedUids: [],
          captures: 0,
          losses: 0,
          groups: [[], [], []],
          orderMode: 'move',
        }
      : null,
    mission: setup.mission
      ? {
          def: setup.mission,
          objectives: setup.mission.objectives.map((objective) => ({
            def: objective, progress: 0, accumulator: 0, done: false, doneAt: 0,
          })),
          beats: setup.mission.beats.map((beat) => ({ def: beat, fired: false, firedAt: 0 })),
          markers: setup.missionMarkers ?? [],
          complete: false,
          everHadUnits: false,
          failed: false,
          lastBeatLine: null,
          lastBeatAt: 0,
        }
      : null,
    worldColorPalette: setup.worldColorPalette,
    worldColorFullRecolor: setup.worldColorFullRecolor,
    activeDirectorPersonalityId: setup.activeDirectorPersonalityId ?? null,
    orbiters: [],
    weapons: [{ def: signatureWeapon, level: startingWeaponLevel, count: signatureWeapon.count ?? 1, readyAt: 400 }],
    frogSwing: null,
    frogThrows: [],
    rewindMarks: [],
    dashSkill: createDashSkillRuntime(character.dashSkill),
    activeEvolution: evolved,
    knownRelicIds: [...new Set(setup.knownRelicIds ?? [])],
    activeRelicRecipe: undefined,
    appliedRelicRecipeIds: new Set(),
    passives: [],
    pickups: [],
    mapActivated: new Set(),
    mapFindIds: new Set(),
    unlockedMapFindIds: setup.unlockedMapFindIds ?? [],
    rootglassUntil: 0,
    magnetUntil: 0,
    popups: [],
    particles: [],
    followers: [],
    ambient: [],
    twists: { rng: twistRng, plan: twistPlan, wantedIds: setup.wantedEnemyIds ?? [], wantedEnemy: null, gate: null, gambleUntil: 0, gambleCoins: 0, relay: null, relayBuffUntil: 0, chest: null, curse: null, wagon: null, gravity: null, echoUntil: 0, echoes: [] },
    lokBots: [],
    lokBotRng: lokBotRng,
    lokBotPlan: lokBotPlan,
    lokBotHazards: [],
    lokBotBuffs: [],
    lokBotTaps: 0,
    lokPoison: { until: 0, nextTickAt: 0 },
    lokPets: [],
    maxLokPets: 4 + (character.lokPetCollector?.extraTeamSlots ?? 0),
    lokPetHistory: [],
    obstacles: obstacleDefs
      .filter((o) => o.kind !== 'pothole')
      .map((o) => ({ x: o.x, y: o.y, w: o.w, h: o.h })),
    breakables: [],
    potholes: [],
    nextAmbientDropAt: area.randomDrops ? 2500 : Number.POSITIVE_INFINITY,
    fluids: [],
    bounds: area.bounds,
    guests: [],
    arenaMode: false,
    guestKills: {},
    camera: { x: 0, y: 0 },
    shake: 0,
    audio: SILENT_FRAME,
    beatPulse: 0,
    downbeatPulse: 0,
    onsetPulse: 0,
    lastBeatIndex: 0,
    onBeatHits: 0,
    level: 1,
    xp: 0,
    xpMult: Math.max(0, (setup.xpMult ?? 1) * (modifiers.jackpotMode ? 1.5 : 1)),
    xpToNext: xpForLevel(1),
    pendingLevelUps: 0,
    rerollsRemaining: LEVEL_UP_REROLLS_PER_RUN,
    weaponLevel: startingWeaponLevel,
    weaponCount: signatureWeapon.count ?? 1,
    ultCooldownMult: 1,
    weaponReadyAt: 400,
    ultReadyAt: 4000,
    ultActiveUntil: -1,
    powerState: null,
    rings: [],
    streetEvent: null,
    streetEventIndex: 0,
    nextStreetEventAt: streetEventDelayMs(seed, 0),
    blocksCrossed: 0,
    visitedBlocks: new Set<string>(),
    ringTracks: [],
    claimedRingIds: new Set<string>(),
    ringCombo: 0,
    ringComboUntil: 0,
    ringBoostUntil: 0,
    burstTokens: [],
    overshield: null,
    damageBuffUntil: 0,
    kills: 0,
    killsByEnemy: {},
    weaponKills: {},
    trainingDamage: 0,
    trainingHits: 0,
    trainingCriticalHits: 0,
    trainingLargestHit: 0,
    killsByQuirk: {},
    quirkAnnounced: {},
    quirkSurgePhase: 0,
    quirkSurgeWarned: false,
    quirkSurgeMode: setup.quirkSurgeMode ?? 'off',
    callIns: { roster: (setup.callInAllyIds ?? []).filter((id) => id in CALL_INS), index: 0, readyAt: CALL_IN_FIRST_READY_MS, used: 0 },
    runEvents: {
      schedule: setup.runEvents ? scheduleRunEvents(seed, setup.runEvents.mapsCleared, setup.runEvents.disabledIds) : [],
      index: 0, phase: 'wait', phaseAt: 0, x: 0, y: 0, dirX: 1, dirY: 0, pulses: 0, zoneMs: 0, lastAt: 0, survived: [],
    },
    quirkShieldReadyAt: 0,
    quirkSkipReadyAt: 0,
    cred: 0,
    rescue: {
      status: ('rescueAllyId' in setup ? setup.rescueAllyId : area.rescueAllyId) ? 'pending' : 'freed',
      x: 0,
      y: 0,
      progress: 0,
      appearAtSec: Math.round(area.durationSec * 0.35),
      allyId: 'rescueAllyId' in setup ? setup.rescueAllyId : area.rescueAllyId,
    },
    alerts: [],
    sfxEvents: [],
    outcome: 'running',
    upgradeStacks: {},
    spawnCredit: area.waves.map(() => 0),
    musicEventCooldownUntil: (area.musicEvents ?? []).map(() => 0),
    nextUid: 100,
    rng,
    ambientRng: createRng(seed + 0x5eed),
    grid: new CellGrid<EnemyActor>(),
    obstacleGrid: new CellGrid<Aabb>(),
    obstacleGridDirty: true,
    propHits: [],
    impacts: [],
    enemiesByUid: new Map(),
    rngSeed: seed,
    endless: undefined,
    physicsObjectClicksEnabled,
    physicsObjectClickRadiusBonus: setup.physicsObjectClickRadiusBonus ?? 0,
    playerSizeMult: sizeMult,
    stealthConfig: setup.stealth ?? null,
    hazardImmune: setup.hazardImmune ?? false,
    unlockedCharacterIds: [...new Set(setup.unlockedCharacterIds ?? [])],
    nightVisionEnabled: setup.nightVisionEnabled ?? false,
    stealthUntil: 0,
    stealthReadyAt: setup.stealth ? 4000 : Number.POSITIVE_INFINITY,
    stealthAnchorX: 0,
    stealthAnchorY: 0,
    minimapEnemyRadar: setup.minimapEnemyRadar ?? false,
    minimapLootSense: setup.minimapLootSense ?? false,
    minimapHazardSense: setup.minimapHazardSense ?? false,
    wildlifeSheltersInRain: setup.wildlifeSheltersInRain !== false,
    neutralsDied: 0,
    neutralsReplaced: 0,
    neutralReplaceAt: [],
    safeHaven: setup.safeHaven ?? false,
    walkAlong: setup.walkAlong
      ? { ...setup.walkAlong, x: -28, y: 0, facing: 1, moving: false, nextAt: 4000, shield: false }
      : null,
    runAuraStyle: setup.runAuraStyle ?? 'street-halo',
    hatStyle: setup.hatStyle ?? 'none',
    paletteEffect: setup.paletteEffect,
    paletteEffectColors: setup.paletteEffectColors,
    effectMotionEnabled: setup.effectMotionEnabled ?? true,
    challenges: [...challenges],
    activeCrewRumor: activeCrewRumor ? { ...activeCrewRumor } : null,
    rumorTriggered: activeCrewRumor?.rumorId === 'painted-shortcut',
    rumorTriggeredAt: activeCrewRumor?.rumorId === 'painted-shortcut' ? 0 : Number.POSITIVE_INFINITY,
    rumorOutcome: activeCrewRumor?.rumorId === 'painted-shortcut'
      ? 'Painted Shortcut boosted movement at run start.'
      : activeCrewRumor
        ? 'Rumor waiting for its first opening.'
        : '',
    rumorSpeedUntil: activeCrewRumor?.rumorId === 'painted-shortcut' ? 6500 : 0,
    rumorPantryAvailable: activeCrewRumor?.rumorId === 'pantry-surge',
    rumorBroadcastAvailable: activeCrewRumor?.rumorId === 'basement-broadcast',
    playerConeUntil: 0,
    playerConeKind: null,
    playerConeMag: 0,
    playerConeNextTickAt: 0,
    roamingDetectors: [],
    rumorMagnetNextAt: activeCrewRumor?.rumorId === 'magnet-parade' ? 8500 : Number.POSITIVE_INFINITY,
    firstNightChapter: getFirstNightChapter(area.id),
    firstNightBeatTriggered: false,
    firstNightBeatTriggeredAt: Number.POSITIVE_INFINITY,
    districtIncursion: selectedIncursion
      ? {
          id: selectedIncursion.id,
          kind: selectedIncursion.kind,
          title: selectedIncursion.title,
          landmark: selectedIncursion.landmark,
          objectiveLabel: selectedIncursion.objectiveLabel,
          phase: 'pending',
          progress: 0,
          target: selectedIncursion.target,
          accent: selectedIncursion.accent,
          startedAt: 0,
          endsAt: 0,
          endedAt: 0,
          cycle: -1,
          nextPulseAt: 0,
          nextHazardTickAt: 0,
          outsideSafeSince: 0,
          startingKills: 0,
          rewardCred: selectedIncursion.rewardCred,
          rewardTokens: selectedIncursion.rewardTokens,
          rewardGranted: false,
          propUids: [],
        }
      : undefined,
    modifiers,
    runtimePerformanceTier: setup.runtimePerformanceTier ?? 'high-mobile',
    millionHorde: modifiers.millionHordeMode
      ? { peakPopulation: 0, defeatedPopulation: 0 }
      : null,
    hordeField: modifiers.millionHordeMode
      ? new HordeField(millionHordePopulationCap(setup.runtimePerformanceTier ?? 'high-mobile'))
      : null,
    hordeView: { hold: 520, ky: 1.4, drawHalfW: 580, drawHalfH: 380 },
    hordeFedThisStep: 0,
    graphicsQuality: setup.graphicsQuality ?? 'high',
    dropStyle: setup.dropStyle ?? 'classic',
    riderSaddle: setup.riderSaddle === true,
    damageNumberStyle: setup.damageNumberStyle ?? 'classic',
    wheelSpin: modifiers.hordeSpinEnabled
      ? {
          phase: 'idle',
          nextSpinAt: HORDE_SPIN_INTERVAL_MS,
          spinStartedAt: 0,
          resultAt: 0,
          resultTierId: undefined,
          activeEndsAt: 0,
          rewardGranted: false,
          spinsThisRun: 0,
          colorFluctuation: false,
        }
      : null,
    director: {
      phase: 'pending',
      nextRollAt: 0,
      activeDirectorId: null,
      bossUid: null,
      victorious: false,
    },
    runningMan: {
      phase: 'waiting',
      triggerAt: runningManEligible ? 55_000 + runningManRng() * 45_000 : Number.POSITIVE_INFINITY,
      warningStartedAt: 0,
      startedAt: 0,
      endsAt: 0,
      startX: 0,
      startY: 0,
      endX: 0,
      endY: 0,
      directionX: Math.cos(runningManAngle),
      directionY: Math.sin(runningManAngle),
      lastProgress: 0,
      pushedEnemyUids: new Set(),
      pushedPropUids: new Set(),
    },
    lootBoxMilestonesHit: new Set(),
    pendingReel: [],
    claimedLootPrizes: new WeakSet(),
    lootBoxesOpened: 0,
    openedPrizes: [],
    lootTokensGained: 0,
    skeletonKeysGained: 0,
    keyStack: null,
    lastKeyAlertAt: -Infinity,
    lastKeySfxAt: -Infinity,
    lockedHintAt: -Infinity,
    cardPacksFound: [],
    cardEffects: setup.cardEffects ?? { statMults: {}, lokPetDamageMult: 1, lokPetHasteMult: 1, magnetMult: 1, creditMult: 1, packDropBonus: 0, propBounceMult: 1, unbreakableProps: false, allElementLokPets: false, clockworkSlow: false, enemyHpMult: 1 },
    disabledEnemyIds: setup.disabledEnemyIds ?? [],
    disabledWeaponIds: setup.disabledWeaponIds ?? [],
    grpdActiveWeaponIds: setup.grpdActiveWeaponIds ?? [],
    grpdSpawnTierByWeaponId: setup.grpdSpawnTierByWeaponId ?? {},
    grpdCareerKills: setup.grpdCareerKills ?? 0,
    grpdAutoIncreaseEnabled: setup.grpdAutoIncreaseEnabled ?? true,
    endgameEvolutionsEnabled: setup.endgameEvolutionsEnabled ?? false,
    enemyQuirks: {
      enabled: quirkSetup.enabled,
      disabled: new Set(setup.enemyQuirks?.disabledIds ?? []),
      everywhere: quirkSetup.enabled ? (setup.enemyQuirks?.everywhereIds ?? []) : [],
      taken: takenQuirks,
    },
    disabledPassiveIds: setup.disabledPassiveIds ?? [],
    threatCalibrations: setup.threatCalibrations,
    threatEventTimers: {
      nextEmpAt: 7000,
      nextGravityAt: 12000,
      nextGlitchAt: 15000,
      glitchActiveUntil: 0,
      nextSolarAt: 20000,
      nextSwarmAt: 25000,
      swarmActiveUntil: 0,
    },
    threatUpgrades: setup.threatUpgrades ?? {},
    dvdEasterEggUnlocked: setup.dvdEasterEggUnlocked ?? false,
    bubbleWash: area.id === 'bubbleWash' ? {
      nextSurgeAt: 20000,
      warningStartedAt: 0,
      surgeActiveUntil: 0,
      direction: 1,
      state: 'idle',
      foamParticles: [],
    } : undefined,
    electricChains: [],
    objectives: rollStartingObjectives(rng, !!area.endless),
    completedObjectives: [],
    craftingMaterialsCollected: {},
    ownedKeyItemIds: setup.ownedKeyItemIds ? [...setup.ownedKeyItemIds] : [],
    craftedRelicIds: setup.craftedRelicIds ? [...setup.craftedRelicIds] : [],
    episode: setup.episode && setup.episode.characterId === character.id && setup.episode.areaId === area.id
      ? {
          def: setup.episode,
          startingProgress: Math.min(
            setup.episode.objective.targetCount,
            Math.max(0, Math.floor(setup.episodeProgress ?? 0)),
          ),
        }
      : undefined,
  };

  // Seed fog before the first simulation step so Sector Command does not
  // render the countdown as a fully black map.
  updateFog(world);

  world.breakables = obstacleDefs.filter((o) => o.kind !== 'pothole').map((o) => createBreakable(world, o));
  world.potholes = obstacleDefs.filter((o) => o.kind === 'pothole').map((o) => createPothole(world, o));
  for (const placed of area.mapPickups ?? []) {
    if (!['health', 'cred', 'cyber-resin', 'rootglass-cell'].includes(placed.kind)) continue;
    world.pickups.push({ uid: uid(world), kind: placed.kind as PickupKind, x: placed.x, y: placed.y, vx: 0, vy: 0, value: placed.value ?? 1, bornAt: 0 });
  }

  if (area.endless) {
    const initialBand = getEndlessBand(0, area.endlessTheme);
    world.endless = {
      maxDistancePx: 0,
      currentBandId: initialBand.id,
      discoveredBandIds: new Set([initialBand.id]),
      discoveredRouteEventIds: new Set(),
      routeEvent: null,
      hazardNextAt: 0,
      dungeonDepth: 0,
      inDungeon: false,
      inBuilding: false,
      buildingEntryStyle: setup.buildingEntryStyle ?? 'seamless',
      walkInBuildingId: null,
      claimedBuildingSupplies: new Set(),
      buildingLabel: '',
      buildingPrefabId: null,
      buildingCenterX: 0,
      buildingCenterY: 0,
      buildingReturnX: 0,
      buildingReturnY: 0,
      dungeonRoom: 0,
      dungeonBossDefeated: false,
      dungeonChest: null,
      dungeonEraIndex: -1, // will be incremented to 0 on first entry
      dungeonBounds: { w: 560, h: 440 },
      streetReturnX: 0,
      streetReturnY: 0,
      dungeonCenterX: 0,
      dungeonCenterY: 0,
      lastLandmarkKey: null,
      exitZone: null,
      dungeonEntrances: [],
      consumedEntranceChunks: new Set(),
      chunkObstacles: new Map(),
      spawnBudget: 0,
      rngSeed: seed,
      pendingTransition: null,
      cityBlocks: [],
      riverSegments: [],
      buildingEntrances: [],
      buildings: [],
    };
    // The endless area bounds sentinel won't be used for clamping, but the
    // rescue system reads durationSec.  Keep rescue disabled in endless mode.
    world.rescue.status = 'freed';
  }

  if (signatureWeapon.kind === 'orbit') {
    rebuildOrbiters(world);
  }
  if (signatureWeapon.follower?.lifetimeMs === 0) spawnFollowers(world, signatureWeapon);
  for (const pet of setup.startingLokPets ?? []) spawnLokPet(world, pet, 'loadout');
  if (setup.bonusWeaponId) {
    const bonusDef = WEAPONS_BY_ID[setup.bonusWeaponId];
    if (bonusDef && grpdWeaponEligible(world, bonusDef.id) && !world.weapons.some((entry) => entry.def.id === bonusDef.id)) {
      const bonusWeapon = { def: bonusDef, level: 1, count: bonusDef.count ?? 1, readyAt: 400 };
      world.weapons.push(bonusWeapon);
      if (bonusDef.kind === 'orbit') rebuildOrbiters(world, bonusWeapon);
    }
  }
  return world;
}

/**
 * LokSurvivorArena: turns a freshly-created single-player `World` into an
 * arena one by adding a guest sharing it with the host `player`. Call once
 * per extra local/networked player (2-4 total including the host) right
 * after `createWorld`, before the first `stepWorld` -- see
 * `game/arena/arenaWorld.ts` for the actual match-setup call site. Never
 * called from the campaign path, so campaign `World`s never carry guests.
 */
export function addGuestPlayer(
  w: World,
  id: string,
  character: CharacterDef,
  x: number,
  y: number,
): GuestPlayerActor {
  w.arenaMode = true;
  const guest: GuestPlayerActor = {
    uid: uid(w),
    id,
    character,
    x,
    y,
    vx: 0,
    vy: 0,
    kx: 0,
    ky: 0,
    radius: 12,
    hp: character.stats.maxHp,
    maxHp: character.stats.maxHp,
    facing: 1,
    anim: 'idle',
    animStartedAt: 0,
    hitFlashUntil: 0,
    falling: false,
    fallStartedAt: 0,
    attackReadyAt: 0,
  };
  w.guests.push(guest);
  return guest;
}

/**
 * Crew runs: a player dropped out. Their kill count stays on the scoreboard; nothing else of theirs is left in
 * the world. Safe to call for an id that is not there.
 */
export function removeGuestPlayer(w: World, id: string): boolean {
  const before = w.guests.length;
  w.guests = w.guests.filter((guest) => guest.id !== id);
  return w.guests.length !== before;
}

function uid(w: World): number {
  w.nextUid += 1;
  return w.nextUid;
}

function createBreakable(w: World, obstacle: ObstacleDef): BreakableObstacle {
  const profile = propProfile(obstacle);
  const hp = profile.breakable
    ? (obstacle.hp ?? OBSTACLE_WEIGHT_PROFILES[obstacle.kind]?.hp ?? 60)
    : Number.POSITIVE_INFINITY;
  return {
    ...obstacle,
    uid: uid(w),
    kind: obstacle.kind,
    propVariant: profile.variant,
    hp,
    maxHp: hp,
    vx: 0,
    vy: 0,
    mass: profile.mass,
    friction: profile.friction,
    breakable: profile.breakable,
    movable: profile.movable,
    impactIntensity: 0,
    nextImpactDamageAt: 0,
    broken: false,
    brokenAt: 0,
    rawDataBreakage: 0,
    contacts: 0,
    lastPlayerImpactX: 0,
    lastPlayerImpactY: 0,
    clickPrimed: false,
    clickPrimedAt: 0,
    impactVelocityMultiplier: 1,
    chainActive: false,
    chainCycles: 0,
    chainVelocityBudget: 0,
    chainBoostPending: false,
    chainContactUids: new Set(),
    chainHitUids: new Set(),
    nextEnemyImpactAt: 0,
    landedHeatActive: false,
    heatNextTickAt: 0,
  };
}

function createPothole(w: World, obstacle: ObstacleDef): PotholeObstacle {
  const config = obstacle.pothole;
  return {
    x: obstacle.x,
    y: obstacle.y,
    w: obstacle.w,
    h: obstacle.h,
    uid: uid(w),
    state: 'dormant',
    trigger: config?.trigger ?? 'stomp',
    warningMs: config?.warningMs ?? 760,
    openingMs: config?.openingMs ?? 520,
    lethalRadius: config?.lethalRadius ?? Math.min(obstacle.w, obstacle.h) * 0.42,
    openingStartedAt: 0,
    openedAt: 0,
    resolvedAt: 0,
  };
}

function pushAlert(w: World, text: string) {
  w.alerts.push({ text, bornAt: w.now });
  if (w.alerts.length > 4) w.alerts.shift();
}

/**
 * Queues a gameplay-SFX cue. `onBeat` is read from `isOnBeat(w)` here so
 * every call site gets beat-reactivity for free -- same on-beat-bonus idiom
 * `damageEnemy`'s crit check already uses, never a fresh alternative. The
 * length cap is a safety net (`RunScreen` drains this every rendered frame,
 * so it should never approach 24), not a normal-path limit.
 */
function pushSfx(w: World, cue: SfxCueId, onBeat: boolean = isOnBeat(w)) {
  w.sfxEvents.push({ cue, onBeat });
  if (w.sfxEvents.length > 24) w.sfxEvents.shift();
}

/**
 * How long a one-shot story/event banner (first night beat, a fired rumor,
 * a finished district incursion) stays on the HUD before it fades. Past
 * this window the outcome is history, not something the player still needs
 * on screen — keeping it up forever crowds out live gameplay HUD elements.
 */
const HUD_STORY_BEAT_MS = 6000;

/* ------------------------------------------------------------------ */
/* Derived stats                                                       */
/* ------------------------------------------------------------------ */

function ultActive(w: World): boolean {
  return w.now < w.ultActiveUntil;
}

function damageMult(w: World): number {
  const ult = ultActive(w) ? (w.character.ultimate.effect.damageMult ?? 1) : 1;
  const isLlamaSovereign = w.character.id === 'llama-mama' || w.character.id === 'llama-overlord';
  const ego = (isLlamaSovereign && w.llamaEgoScore) ? (1 + Math.min(2.5, w.llamaEgoScore * 0.05)) : 1;
  return w.stats.power * ult * ego * (powerStateActive(w, 'gilded') ? 1.35 : 1) * (w.now < w.damageBuffUntil ? 1.3 : 1) * streetMod(w, 'damageMult') * (w.now < w.twists.relayBuffUntil ? 1.25 : 1);
}

function areaMult(w: World): number {
  const isLlamaSovereign = w.character.id === 'llama-mama' || w.character.id === 'llama-overlord';
  const ego = (isLlamaSovereign && w.llamaEgoScore) ? (1 + Math.min(1.0, w.llamaEgoScore * 0.03)) : 1;
  return w.stats.area * ego;
}

function speedMult(w: World): number {
  const ult = ultActive(w) ? (w.character.ultimate.effect.speedMult ?? 1) : 1;
  const isLlamaSovereign = w.character.id === 'llama-mama' || w.character.id === 'llama-overlord';
  const ego = (isLlamaSovereign && w.llamaEgoScore) ? (1 + Math.min(0.6, w.llamaEgoScore * 0.025)) : 1;
  return ult * (w.modifiers.speedMode ? 1.35 : 1) * ego * (powerStateActive(w, 'supersonic') ? 1.6 : 1) * (w.now < w.ringBoostUntil ? RING_BOOST_MULT : 1) * streetMod(w, 'playerSpeedMult');
}

/**
 * Flat hp multiplier from run modifiers, internally bounded (max 1.5 * 3 =
 * 4.5x) so timed-area callers can apply it directly. Endless-mode's own
 * `Math.min(1.7, ...)` cap must still compose this *inside* the min per
 * endless-mode-engine.md -- see `updateEndlessSpawning`.
 */
function modifierHpMult(w: World): number {
  let mult = 1;
  if (w.modifiers.doubleMode) mult *= 1.5;
  if (w.modifiers.scalerMode) mult *= Math.min(3, 1 + (w.level - 1) * 0.06);
  if (w.modifiers.jackpotMode) mult *= 1.25;
  if (w.modifiers.paperHordeMode) mult *= 0.55;
  return mult;
}

/** Enemy movement multiplier from run modifiers (Speed Mode and Frenzy stack). */
function modifierEnemySpeed(w: World): number {
  return (w.modifiers.speedMode ? 1.25 : 1) * (w.modifiers.frenzyMode ? 1.15 : 1);
}

/** Flat spawn-rate multiplier from run modifiers. See `modifierHpMult` for the endless-cap caveat. */
function modifierSpawnMult(w: World): number {
  if (w.modifiers.millionHordeMode) return 16;
  if (w.modifiers.unleashedMode) return 8;
  if (w.modifiers.quadSpawnMode) return 4;
  return (w.modifiers.doubleMode ? 2 : 1) * (w.modifiers.paperHordeMode ? 1.6 : 1);
}

function selectedDirector(w: World): (typeof DIRECTORS)[number] | undefined {
  return DIRECTORS.find((director) => director.id === w.activeDirectorPersonalityId);
}

function directorHpMult(w: World): number {
  const effect = selectedDirector(w)?.effect;
  return effect?.kind === 'spawnBias' ? effect.hpMult : 1;
}

function directorWaveSpawnMult(w: World, factionName?: string): number {
  const effect = selectedDirector(w)?.effect;
  if (!effect || effect.kind === 'none') return 1;
  if (effect.kind === 'spawnBias') return effect.spawnRateMult;
  return getFaction(effect.favoredFactionId).name === factionName ? effect.spawnRateMult : 1;
}

function enemyCap(w: World): number {
  if (w.modifiers.millionHordeMode) {
    // This is a hardware safety ceiling, so challenge density may fill it
    // faster but must never expand it.
    return millionHordeActorCap(w.runtimePerformanceTier, w.graphicsQuality);
  }
  const base = w.modifiers.unleashedMode ? UNLEASHED_ENEMY_CAP : NORMAL_ENEMY_CAP;
  const densityMult = w.threatCalibrations?.densityMult ?? 1;
  return Math.round(base * densityMult);
}

function canSpawnEnemyProjectile(w: World): boolean {
  return !(w.modifiers.unleashedMode || w.modifiers.millionHordeMode) || w.projectiles.length < UNLEASHED_PROJECTILE_BUDGET;
}

function canSpawnEnemyEffect(w: World): boolean {
  return !(w.modifiers.unleashedMode || w.modifiers.millionHordeMode) || w.effects.length < UNLEASHED_ENEMY_EFFECT_BUDGET;
}

/**
 * Whether decorative spawn budgets (particles, damage popups) should start
 * trimming right now. At 'high' (default) this is unchanged from the
 * original Unleashed-only gate: unaffected outside Unleashed mode, and only
 * kicks in past 300 enemies within it. 'balanced'/'performance' trim earlier
 * and apply regardless of Unleashed, since a slower device can want the
 * headroom even at the normal 190-enemy cap.
 */
function isDenseForQuality(w: World): boolean {
  const count = w.enemies.length;
  if (w.graphicsQuality === 'performance') return count >= 80;
  if (w.graphicsQuality === 'balanced') return count >= 150;
  return Boolean(w.modifiers.unleashedMode || w.modifiers.millionHordeMode) && count >= 300;
}

function cooldownMult(w: World): number {
  const ult = ultActive(w) ? (w.character.ultimate.effect.cooldownMult ?? 1) : 1;
  return w.stats.haste * ult * (w.now < w.rootglassUntil ? 0.85 : 1) * (w.now < w.twists.relayBuffUntil ? 0.85 : 1);
}

function weaponDamage(w: World): number {
  const weapon = w.weapons[0]?.def ?? w.character.weapon;
  const levelBonus = 1 + ((w.weapons[0]?.level ?? w.weaponLevel) - 1) * weapon.levelDamageScale;
  return weapon.damage * levelBonus * damageMult(w);
}

function runWeaponDamage(w: World, weapon: RunWeapon): number {
  return weapon.def.damage * (1 + (weapon.level - 1) * weapon.def.levelDamageScale) * damageMult(w);
}

function weaponEvolutionBehavior(w: World, weapon: WeaponDef): EvolutionBehavior | undefined {
  if (w.activeEvolution?.result.id === weapon.id) return w.activeEvolution.behavior;
  if (w.activeRelicRecipe?.result.id === weapon.id) return w.activeRelicRecipe.behavior;
  return undefined;
}

/* ------------------------------------------------------------------ */
/* Spatial grid                                                        */
/* ------------------------------------------------------------------ */

function cellKey(x: number, y: number): number {
  const cx = Math.floor(x / CELL) + 512;
  const cy = Math.floor(y / CELL) + 512;
  return cx * 4096 + cy;
}

function rebuildGrid(w: World) {
  w.grid.clear();
  w.enemiesByUid.clear();
  for (const enemy of w.enemies) {
    w.enemiesByUid.set(enemy.uid, enemy);
    if (enemy.dying) continue;
    w.grid.add(cellKey(enemy.x, enemy.y), enemy);
  }
}

/**
 * An obstacle can be larger than one cell (a building wall, a city block),
 * so it's registered in every cell its bounding box touches -- unlike the
 * point-sample enemy grid above, which only ever needs one cell per actor.
 */
function rebuildObstacleGrid(w: World) {
  if (!w.obstacleGridDirty) return;
  w.obstacleGridDirty = false;
  w.obstacleGrid.clear();
  for (const box of w.obstacles) {
    const minCx = Math.floor((box.x - box.w / 2) / CELL);
    const maxCx = Math.floor((box.x + box.w / 2) / CELL);
    const minCy = Math.floor((box.y - box.h / 2) / CELL);
    const maxCy = Math.floor((box.y + box.h / 2) / CELL);
    for (let cx = minCx; cx <= maxCx; cx += 1) {
      for (let cy = minCy; cy <= maxCy; cy += 1) {
        w.obstacleGrid.add((cx + 512) * 4096 + (cy + 512), box);
      }
    }
  }
}

function forEachNearby(w: World, x: number, y: number, radius: number, fn: (e: EnemyActor) => void) {
  const cells = Math.ceil(radius / CELL);
  const baseX = Math.floor(x / CELL);
  const baseY = Math.floor(y / CELL);
  for (let ix = -cells; ix <= cells; ix += 1) {
    for (let iy = -cells; iy <= cells; iy += 1) {
      const bucket = w.grid.get((baseX + ix + 512) * 4096 + (baseY + iy + 512));
      if (!bucket) continue;
      for (const enemy of bucket) fn(enemy);
    }
  }
}

/* ------------------------------------------------------------------ */
/* Spawning                                                            */
/* ------------------------------------------------------------------ */

function computeSpawnAngle(w: World): number {
  const mode = w.threatCalibrations?.angleMode ?? 'standard';
  if (mode === 'pincer') {
    const base = w.rng() < 0.5 ? 0 : Math.PI;
    return base + randRange(w.rng, -0.35, 0.35);
  }
  if (mode === 'cardinal') {
    const cardinals = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
    const pick = cardinals[Math.floor(w.rng() * 4)]!;
    return pick + randRange(w.rng, -0.15, 0.15);
  }
  if (mode === 'corners') {
    const corners = [Math.PI / 4, (3 * Math.PI) / 4, -(3 * Math.PI) / 4, -Math.PI / 4];
    const pick = corners[Math.floor(w.rng() * 4)]!;
    return pick + randRange(w.rng, -0.15, 0.15);
  }
  if (mode === 'spiral') {
    return (w.now * 0.0018 + w.enemies.length * 0.45) % (Math.PI * 2);
  }
  return w.rng() * Math.PI * 2;
}

/** Crowd members one step may add, so a huge spawn rate cannot spike a single frame. */
const HORDE_FEED_BUDGET_PER_STEP = 40_960;
/** Live actors promoted out of the crowd per step. */
const HORDE_PROMOTIONS_PER_STEP = 48;

/**
 * Add `perTick` real crowd members of `def` just outside the camera (or around
 * a wave's fixed spawn point). Returns how many fit in the field.
 */
function feedHorde(w: World, def: EnemyDef, hpMult: number, perTick: number, at?: { x: number; y: number }): number {
  const field = w.hordeField;
  if (!field) return 0;
  const speed = def.speed * modifierEnemySpeed(w);
  const kind = field.registerKind(def, hpMult, speed);
  const view = w.hordeView;
  let cx: number;
  let cy: number;
  if (at) {
    cx = at.x;
    cy = at.y;
  } else {
    const angle = computeSpawnAngle(w);
    const distance = view.hold + field.shellDepth(view.hold) + 180;
    // Deliberately not clamped to the arena: in a small arena the waiting
    // shell sits past the walls (the crowd pressing in from outside) rather
    // than being squeezed inside the camera where nothing could hit it.
    cx = w.player.x + Math.cos(angle) * distance;
    cy = w.player.y + (Math.sin(angle) * distance) / view.ky;
  }
  const added = field.addBatch(kind, perTick, cx, cy, 320, 320, Math.floor(w.rng() * 0x7fffffff), w.now);
  w.hordeFedThisStep += added;
  return added;
}

/**
 * Million Horde per-step upkeep: advance the crowd's fixed sweep budget, then
 * promote members that reached the waiting shell into live actors while there
 * are actor slots. Combat only ever sees the promoted actors.
 */
function updateHorde(w: World) {
  const field = w.hordeField;
  if (!field || !w.millionHorde) return;
  const view = w.hordeView;
  field.sweep(
    w.now,
    { px: w.player.x, py: w.player.y, hold: view.hold, ky: view.ky, drawHalfW: view.drawHalfW, drawHalfH: view.drawHalfH },
    millionHordeSweepBudget(w.runtimePerformanceTier),
  );
  const free = enemyCap(w) - w.enemies.length;
  const promote = Math.min(free, HORDE_PROMOTIONS_PER_STEP, field.candidateCount);
  if (promote > 0) {
    field.sortCandidatesDescending();
    for (let k = 0; k < promote; k += 1) {
      const i = field.candidates[k]!;
      if (i >= field.count) continue;
      const kind = field.kinds[field.kind[i]!]!;
      const dx = field.x[i]! - w.player.x;
      const dy = (field.y[i]! - w.player.y) * view.ky;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      // Keep the member's bearing but enter at the shell's inner edge, never mid-screen.
      const r = Math.min(d, view.hold + 50);
      field.removeAt(i);
      spawnEnemy(w, kind.def, kind.hpMult, { x: w.player.x + (dx / d) * r, y: w.player.y + ((dy / d) * r) / view.ky });
    }
  }
  const live = field.count + w.enemies.length;
  if (live > w.millionHorde.peakPopulation) w.millionHorde.peakPopulation = live;
}

/**
 * The run loop reports the camera's half extents (world units) so the waiting
 * shell always sits just outside what the player can see.
 */
export function setHordeView(w: World, halfW: number, halfH: number) {
  if (!Number.isFinite(halfW) || !Number.isFinite(halfH) || halfW <= 0 || halfH <= 0) return;
  // The shell's inner edge sits a hair inside the camera box on every side,
  // so the crowd is visibly massed at the screen edge rather than all hidden
  // beyond it; the +/-ARRIVE slack keeps a walking player from re-stepping it.
  w.hordeView.hold = halfW - 12;
  w.hordeView.ky = halfW / halfH;
  w.hordeView.drawHalfW = halfW + 90;
  w.hordeView.drawHalfH = halfH + 90;
}

function spawnEnemy(
  w: World,
  incomingDef: EnemyDef,
  hpMult: number,
  position?: { x: number; y: number },
) {
  if (w.enemies.length >= enemyCap(w)) return;
  // Booster enemy HP stacks here outside endless areas. Endless spawning composes it inside its own Math.min(1.7, ...) cap instead (see endless-mode-engine.md), so it is never applied twice.
  if (!w.area.endless) hpMult *= w.cardEffects.enemyHpMult;
  if (w.now < w.twists.gambleUntil) hpMult *= TWIST_GAMBLE_HP_MULT;

  let def = incomingDef;
  if (w.disabledEnemyIds && w.disabledEnemyIds.includes(incomingDef.id)) {
    // If quarantined by threat matrix console, substitute with an enabled enemy or abort
    const enabledPool = ENEMIES.filter((e) => !w.disabledEnemyIds?.includes(e.id));
    if (enabledPool.length === 0) return;
    def = enabledPool[Math.floor(w.rng() * enabledPool.length)]!;
  } else if (w.threatUpgrades?.['universal-incursion'] && w.rng() < 0.22) {
    const enabledPool = ENEMIES.filter((e) => !w.disabledEnemyIds?.includes(e.id));
    if (enabledPool.length > 0) {
      def = enabledPool[Math.floor(w.rng() * enabledPool.length)]!;
    }
  }

  let x = 0;
  let y = 0;

  if (position) {
    x = position.x;
    y = position.y;
  } else if (w.area.endless) {
    // No arena walls — spawn on a ring around the player, clamped only inside dungeon rooms.
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const angle = computeSpawnAngle(w);
      const radius = randRange(w.rng, 310, 430);
      x = w.player.x + Math.cos(angle) * radius;
      y = w.player.y + Math.sin(angle) * radius;
      if (dist2(x, y, w.player.x, w.player.y) > 220 * 220) break;
    }
    if (w.endless?.inDungeon || w.endless?.inBuilding) {
      const e = w.endless;
      const hw = e.dungeonBounds.w / 2 - 30;
      const hh = e.dungeonBounds.h / 2 - 30;
      x = clamp(x, e.dungeonCenterX - hw, e.dungeonCenterX + hw);
      y = clamp(y, e.dungeonCenterY - hh, e.dungeonCenterY + hh);
    }
  } else {
    const halfW = w.bounds.w / 2;
    const halfH = w.bounds.h / 2;
    // Spawn on a ring outside the player's view but inside the arena.
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const angle = computeSpawnAngle(w);
      const radius = randRange(w.rng, 310, 430);
      x = clamp(w.player.x + Math.cos(angle) * radius, -halfW + 24, halfW - 24);
      y = clamp(w.player.y + Math.sin(angle) * radius, -halfH + 24, halfH - 24);
      if (dist2(x, y, w.player.x, w.player.y) > 220 * 220) break;
    }
  }

  // Per-instance randomization: this spawn gets its own cloned def with a
  // random subset of trait fragments merged in and a random palette, so
  // repeated spawns of the same enemy id don't all look/act the same.
  // `def` is reassigned here (never mutating `incomingDef`/`ENEMIES`) so
  // every read below -- hp, palette, traits -- sees the randomized copy.
  if (def.traitRandomizer) {
    const { traitPool, paletteVariants } = def.traitRandomizer;
    const pickCount = Math.min(traitPool.length, 1 + Math.floor(w.rng() * 3));
    const pool = [...traitPool];
    const picked: NonNullable<EnemyDef['traits']>[] = [];
    for (let i = 0; i < pickCount && pool.length > 0; i += 1) {
      const index = Math.floor(w.rng() * pool.length);
      picked.push(pool.splice(index, 1)[0]!);
    }
    const palette = paletteVariants.length > 0
      ? paletteVariants[Math.floor(w.rng() * paletteVariants.length)]!
      : def.palette;
    def = {
      ...def,
      traits: Object.assign({}, def.traits, ...picked),
      palette,
    };
  }

  // modifierHpMult lives here (not folded into any per-mode cap) so it
  // applies to every spawn path uniformly -- incursions and the endless
  // dungeon boss/elite rotation call spawnEnemy directly with their own
  // hpMult and would otherwise never see doubleMode/scalerMode at all. This
  // mirrors how w.challenges' enemyHealthMultiplier already stacks on top of
  // endless mode's own Math.min(1.7, ...) cap uncapped -- see run-modifiers.md.
  const calHpMult = w.threatCalibrations?.hpMult ?? 1;
  const calMassMult = w.threatCalibrations?.massMult ?? 1;
  const baseHp = def.hp * hpMult * modifierHpMult(w) * directorHpMult(w) * w.challenges.reduce((multiplier, challenge) => multiplier * challenge.enemyHealthMultiplier, 1) * calHpMult;

  // Veteran enemy system: chance to promote standard enemies into formidable veteran variants
  const isVeteranCandidate = def.family !== 'Boss' && def.sizeClass !== 'giant' && (w.now > 25000 || w.area.threat === 'severe');
  const isVeteran = isVeteranCandidate && w.rng() < 0.12;
  const affixes: Array<'armored' | 'overclocked' | 'incendiary' | 'vampiric' | 'magnetic'> = ['armored', 'overclocked', 'incendiary', 'vampiric', 'magnetic'];
  const affix = isVeteran ? affixes[Math.floor(w.rng() * affixes.length)] : undefined;
  const hp = isVeteran ? Math.round(baseHp * (affix === 'armored' ? 2.0 : 1.6)) : baseHp;
  const finalSpeed = isVeteran ? def.speed * modifierEnemySpeed(w) * (affix === 'overclocked' ? 1.35 : 1.12) : def.speed * modifierEnemySpeed(w);
  const finalDamage = isVeteran ? Math.round(def.damage * 1.3) * w.challenges.reduce((multiplier, challenge) => multiplier * challenge.enemyDamageMultiplier, 1) : def.damage * w.challenges.reduce((multiplier, challenge) => multiplier * challenge.enemyDamageMultiplier, 1);
  const finalXp = isVeteran ? Math.round(def.xp * 2.5) : def.xp;

  const enemy: EnemyActor = {
    uid: uid(w),
    defId: def.id,
    def,
    x,
    y,
    vx: 0,
    vy: 0,
    kx: 0,
    ky: 0,
    radius: isVeteran ? def.radius * 1.12 : def.radius,
    hp,
    maxHp: hp,
    facing: 1,
    anim: 'walk',
    animStartedAt: w.now,
    hitFlashUntil: 0,
    speed: finalSpeed,
    damage: finalDamage,
    xp: finalXp,
    mass: (isVeteran ? def.mass * 1.4 : def.mass) * calMassMult,
    isVeteran,
    veteranAffix: affix,
    contactReadyAt: 0,
    chargeReadyAt: w.now + randRange(w.rng, 800, 2600),
    chargeUntil: 0,
    fireReadyAt: w.now + randRange(w.rng, 600, 2400),
    weave: w.rng() * Math.PI * 2,
    // Only draws from the seeded RNG when this instance actually has
    // traits.wobbleMs (including one picked by traitRandomizer above) --
    // an unconditional draw here would shift every other enemy's RNG
    // stream and change unrelated deterministic-seed test outcomes.
    wobblePhase: def.traits?.wobbleMs ? w.rng() * Math.PI * 2 : 0,
    specialReadyAt: w.now + randRange(w.rng, 1400, 3200),
    telegraphUntil: 0,
    specialUntil: 0,
    specialRadius: 0,
    specialKind: null,
    ghostUntil: 0,
    burstUntil: 0,
    baseRadius: def.radius,
    convertedUntil: 0,
    convertedAttackReadyAt: 0,
    dying: false,
    deathAt: 0,
    activeEffects: [],
    falling: false,
    fallStartedAt: 0,
    invisibleUntil: def.traits?.revealMs ? w.now + def.traits.revealMs : 0,
    phaseUntil: 0,
    shieldedUntil: 0,
    commanderLocked: false,
    frozenUntil: 0,
    selectedForThrow: false,
    commanded: false,
    orderKind: 'none',
    orderX: 0,
    orderY: 0,
    selectedForCommand: false,
    capturableUntil: 0,
  };
  const surgeOn = quirkSurgeActive(w);
  const featureOn = w.enemyQuirks.enabled;
  const surgeIds = ENEMY_QUIRKS.map((q) => q.id).filter((id) => !(featureOn && w.enemyQuirks.disabled.has(id)));
  const forcedIds = featureOn && w.enemyQuirks.everywhere.length > 0 ? w.enemyQuirks.everywhere : surgeOn ? surgeIds : undefined;
  const quirk = featureOn || surgeOn
    ? rollEnemyQuirk(def, w.now, w.rngSeed, enemy.uid, featureOn ? w.enemyQuirks.disabled : undefined, forcedIds)
    : undefined;
  if (quirk) {
    enemy.quirk = quirk;
    if (!w.quirkAnnounced[quirk]) {
      w.quirkAnnounced[quirk] = true;
      const quirkDef = ENEMY_QUIRKS_BY_ID[quirk];
      if (quirkDef) pushAlert(w, `${quirkDef.name.toUpperCase()}: ${quirkDef.description}`);
    }
    if (quirk === 'oversized') {
      enemy.radius *= 1.35; enemy.baseRadius = enemy.radius;
      enemy.hp = enemy.maxHp = Math.round(enemy.maxHp * 1.4);
      enemy.mass *= 1.5; enemy.xp = Math.round(enemy.xp * 1.5);
    } else if (quirk === 'shrunken') {
      enemy.radius *= 0.72; enemy.baseRadius = enemy.radius;
      enemy.hp = enemy.maxHp = Math.max(1, Math.round(enemy.maxHp * 0.7));
      enemy.speed *= 1.3;
    } else if (quirk === 'gilded') {
      enemy.hp = enemy.maxHp = Math.round(enemy.maxHp * 1.3);
    } else if (quirk === 'spawn-shield') {
      enemy.shieldedUntil = w.now + 1500;
    }
  }
  w.enemies.push(enemy);
  w.enemiesByUid.set(enemy.uid, enemy);

  if (def.behavior === 'commander' && def.traits?.commander) {
    const cmd = def.traits.commander;
    for (let i = 0; i < cmd.droneCount; i += 1) {
      w.roamingDetectors.push({
        uid: uid(w),
        ownerUid: enemy.uid,
        x: enemy.x + randRange(w.rng, -80, 80),
        y: enemy.y + randRange(w.rng, -80, 80),
        targetX: enemy.x,
        targetY: enemy.y,
        speed: cmd.droneSpeed,
        radius: cmd.droneRadius,
        effectKind: cmd.effectKind,
        stickyMs: cmd.stickyMs,
        slowPct: cmd.slowPct ?? 0.35,
        tickDamagePerSec: cmd.tickDamagePerSec ?? 6,
        cooldownUntil: 0,
      });
    }
  }

  if (
    w.activeCrewRumor?.rumorId === 'basement-broadcast' &&
    w.rumorBroadcastAvailable &&
    (def.family === 'Elite' || def.family === 'Boss')
  ) {
    w.rumorBroadcastAvailable = false;
    w.rumorTriggered = true;
    w.rumorTriggeredAt = w.now;
    w.rumorOutcome = `Basement Broadcast warned about ${def.name} before the arrival.`;
    pushAlert(w, `RUMOR — ${def.name} on the air`);
  }

  if (def.family === 'Boss') {
    pushAlert(w, `${def.name} has arrived`);
    w.shake = Math.max(w.shake, 16);
  }
}

function formationPositions(w: World, formation: NonNullable<import('@/game/types').WaveDef['formation']>, count: number) {
  const positions: Array<{ x: number; y: number }> = [];
  const angle = w.rng() * Math.PI * 2;
  const distance = 300;
  for (let i = 0; i < count; i += 1) {
    const t = i / Math.max(1, count - 1);
    let x = Math.cos(angle) * distance;
    let y = Math.sin(angle) * distance;
    if (formation === 'ring') {
      const a = angle + (Math.PI * 2 * i) / count;
      x = Math.cos(a) * distance;
      y = Math.sin(a) * distance;
    } else if (formation === 'wedge') {
      const side = i % 2 === 0 ? -1 : 1;
      const spread = (Math.floor(i / 2) + 1) * 34;
      x += Math.cos(angle + side * 0.55) * spread;
      y += Math.sin(angle + side * 0.55) * spread;
    } else if (formation === 'pincer') {
      const side = i % 2 === 0 ? 0 : Math.PI;
      const offset = (Math.floor(i / 2) - Math.floor(count / 4)) * 36;
      const armAngle = angle + side;
      x = Math.cos(armAngle) * distance + Math.cos(armAngle + Math.PI / 2) * offset;
      y = Math.sin(armAngle) * distance + Math.sin(armAngle + Math.PI / 2) * offset;
    } else if (formation === 'wall') {
      x += Math.cos(angle + Math.PI / 2) * ((t - 0.5) * 260);
      y += Math.sin(angle + Math.PI / 2) * ((t - 0.5) * 260);
    } else if (formation === 'file' || formation === 'escort') {
      x += Math.cos(angle) * (i * 42);
      y += Math.sin(angle) * (i * 42);
    } else if (formation === 'bait') {
      const bait = i === 0 ? 0.6 : 1;
      x *= bait; y *= bait;
    } else if (formation === 'spiral') {
      const a = angle + i * 0.45;
      const r = 180 + i * (180 / Math.max(1, count));
      x = Math.cos(a) * r;
      y = Math.sin(a) * r;
    } else if (formation === 'phalanx') {
      const cols = Math.ceil(count / 2);
      const row = Math.floor(i / cols);
      const col = i % cols;
      const colOffset = (col - (cols - 1) / 2) * 34;
      const rowOffset = row * 38;
      x = Math.cos(angle) * (distance + rowOffset) + Math.cos(angle + Math.PI / 2) * colOffset;
      y = Math.sin(angle) * (distance + rowOffset) + Math.sin(angle + Math.PI / 2) * colOffset;
    } else if (formation === 'crossfire') {
      const quadrant = i % 4;
      const qAngle = angle + quadrant * (Math.PI / 2);
      const spread = (Math.floor(i / 4) - 1) * 32;
      x = Math.cos(qAngle) * distance + Math.cos(qAngle + Math.PI / 2) * spread;
      y = Math.sin(qAngle) * distance + Math.sin(qAngle + Math.PI / 2) * spread;
    } else if (formation === 'vortex') {
      const arm = i % 2 === 0 ? 1 : -1;
      const a = angle + arm * (i * 0.35);
      const r = 220 + (i % 3) * 45;
      x = Math.cos(a) * r;
      y = Math.sin(a) * r;
    }
    positions.push({ x: w.player.x + x, y: w.player.y + y });
  }
  return positions;
}

function updateSpawning(w: World, dt: number) {
  applyMusicEvents(w);
  const waves = w.area.waves;
  const baseSpawnMult = modifierSpawnMult(w);
  const infiniteMode = Boolean(w.modifiers.infiniteMode);
  // Several authored areas' climaxes are multiple waves tied at the same
  // (highest) toSec rather than one wave that happens to sit last in the
  // array -- e.g. bar-siege has three waves ending at 180 but its last
  // array entry ends at 141. Extending "the last array entry" would keep an
  // arbitrary earlier-ending wave alive instead of the actual finale, so
  // infiniteMode instead extends every wave tied at the area's max toSec.
  const maxToSec = infiniteMode && waves.length > 0 ? Math.max(...waves.map((candidate) => candidate.toSec)) : 0;
  for (let i = 0; i < waves.length; i += 1) {
    const wave = waves[i]!;
    // `infiniteMode` keeps the run going past `durationSec` (see the run-end
    // check in stepWorld); without this the finale wave(s)' `toSec` window
    // would close and spawning would simply stop. Escalation is capped the
    // same way endless mode caps its own difficulty (endless-mode-engine.md).
    const infiniteActive = infiniteMode && wave.toSec === maxToSec && w.time > wave.toSec;
    if (!infiniteActive && (w.time < wave.fromSec || w.time > wave.toSec)) continue;
    // Edge-trigger: this substep is the one that crossed into the wave's
    // spawn window. `w.time - dt` puts the previous substep still outside it.
    if (!infiniteActive && w.time - dt < wave.fromSec) pushSfx(w, 'waveStart');
    const infiniteTier = infiniteActive ? Math.floor((w.time - wave.toSec) / 20) : 0;
    const infiniteHpMult = infiniteActive ? Math.min(1.7, 1 + infiniteTier * 0.07) : 1;
    const infiniteSpawnMult = infiniteActive ? Math.min(2.4, 1 + infiniteTier * 0.12) : 1;
    const contractSpawnMultiplier = w.challenges.reduce((multiplier, challenge) => multiplier * challenge.enemySpawnMultiplier, 1);
    const densityMult = w.threatCalibrations?.densityMult ?? 1;
    const spawnMultiplier = contractSpawnMultiplier * baseSpawnMult * infiniteSpawnMult * densityMult * directorWaveSpawnMult(w, wave.faction);
    w.spawnCredit[i] = (w.spawnCredit[i] ?? 0) + wave.ratePerSec * spawnMultiplier * dt;
    if (w.hordeField) {
      // Million Horde: each spawn tick adds real crowd members. They are
      // promoted into live actors by `updateHorde` as slots open up.
      const ids = [wave.enemyId, ...(wave.group ?? [])];
      const hpMult = (wave.hpMult ?? 1) * infiniteHpMult;
      while ((w.spawnCredit[i] ?? 0) >= 1 && w.hordeFedThisStep < HORDE_FEED_BUDGET_PER_STEP) {
        w.spawnCredit[i] = (w.spawnCredit[i] ?? 0) - 1;
        let added = 0;
        for (let b = 0; b < wave.burst; b += 1) {
          for (const id of ids) added += feedHorde(w, getEnemy(id), hpMult, MILLION_HORDE_REPRESENTATION_PER_SPAWN, wave.spawnAt);
        }
        if (added === 0) {
          // The field is full: discard the backlog instead of spinning on it.
          w.spawnCredit[i] = Math.min(w.spawnCredit[i] ?? 0, 1);
          break;
        }
      }
      // Backlog beyond this step's budget is throttled, never hoarded.
      w.spawnCredit[i] = Math.min(w.spawnCredit[i] ?? 0, 64);
      continue;
    }
    while ((w.spawnCredit[i] ?? 0) >= 1) {
      w.spawnCredit[i] = (w.spawnCredit[i] ?? 0) - 1;
      const def = getEnemy(wave.enemyId);
      const ids = [wave.enemyId, ...(wave.group ?? [])];
      const total = wave.burst * ids.length;
      const positions = wave.spawnAt
        ? Array.from({ length: total }, (_, index) => ({ x: wave.spawnAt!.x + (index % 3 - 1) * 28, y: wave.spawnAt!.y + Math.floor(index / 3) * 28 }))
        : w.area.hostileEntries?.length
          ? Array.from({ length: total }, (_, index) => {
              const entry = w.area.hostileEntries![(i + index) % w.area.hostileEntries!.length]!;
              return { x: entry.x + (index % 3 - 1) * 28, y: entry.y + Math.floor(index / 3) * 28 };
            })
          : wave.formation ? formationPositions(w, wave.formation, total) : [];
      let positionIndex = 0;
      // modifierHpMult isn't applied here -- spawnEnemy applies it to every
      // caller uniformly (see its own comment for why).
      const hpMult = (wave.hpMult ?? 1) * infiniteHpMult;
      for (let b = 0; b < wave.burst; b += 1) {
        spawnEnemy(w, def, hpMult, positions[positionIndex++]);
        for (const groupEnemyId of wave.group ?? []) {
          spawnEnemy(w, getEnemy(groupEnemyId), hpMult, positions[positionIndex++]);
        }
      }
    }
  }
}

/* ------------------------------------------------------------------ */
/* Music-driven gameplay events                                       */
/*                                                                     */
/* A threshold on the soundtrack's loudness/frequency-band energy      */
/* (`w.audio`) triggers a one-shot spawn/palette action -- discrete    */
/* and edge-cooldown-gated, unlike `musicMultiplier`'s continuous       */
/* per-actor multipliers. Never touches audio playback itself; only    */
/* ever reads `w.audio`/`w.now`/`w.area`, so `stepWorld` stays a pure   */
/* function of its `StepInput`. See data/musicEvents.ts and             */
/* .agents/memory/music-reactivity.md.                                 */
/* ------------------------------------------------------------------ */

function applyMusicEvents(w: World) {
  const events = w.area.musicEvents;
  if (!events || events.length === 0 || w.audio.source === 'none') return;
  for (let i = 0; i < events.length; i += 1) {
    const event = events[i]!;
    if (w.now < (w.musicEventCooldownUntil[i] ?? 0)) continue;
    const intensity = reactionIntensity(event.trigger, w.audio, audioPulses(w));
    if (intensity < event.trigger.threshold) continue;
    w.musicEventCooldownUntil[i] = w.now + event.trigger.cooldownMs;
    fireMusicEvent(w, event.effect);
  }
}

function fireMusicEvent(w: World, effect: MusicEventEffect) {
  switch (effect.kind) {
    case 'squad':
      spawnMusicSquad(w, effect.factionId, effect.formation ?? 'ring', effect.hpMult ?? 1);
      break;
    case 'burst': {
      const def = getEnemy(effect.enemyId);
      const positions = effect.formation ? formationPositions(w, effect.formation, effect.count) : [];
      for (let i = 0; i < effect.count; i += 1) spawnEnemy(w, def, effect.hpMult ?? 1, positions[i]);
      break;
    }
    case 'palette': {
      const palette = THEMED_PALETTES.find((theme) => theme.id === effect.paletteId)?.palette;
      if (palette) w.musicColorOverride = palette;
      break;
    }
  }
}

/**
 * Dedicated squad spawn for music events -- deliberately not
 * `spawnDirectorSquad` below, which is coupled to `DIRECTORS`/boss tracking
 * this feature has no use for.
 */
function spawnMusicSquad(
  w: World,
  factionId: string,
  formation: NonNullable<import('@/game/types').WaveDef['formation']>,
  hpMult: number,
) {
  const faction = getFaction(factionId);
  const positions = formationPositions(w, formation, faction.roster.length);
  faction.roster.forEach((enemyId, i) => spawnEnemy(w, getEnemy(enemyId), hpMult, positions[i]));
}

/* ------------------------------------------------------------------ */
/* District setpiece incursions                                        */
/* ------------------------------------------------------------------ */

function incursionEffect(
  w: World,
  x: number,
  y: number,
  radius: number,
  color: string,
  lifetimeMs = 760,
) {
  w.effects.push({
    uid: uid(w),
    kind: 'hazard',
    x,
    y,
    radius,
    angle: 0,
    spread: Math.PI,
    bornAt: w.now,
    expiresAt: w.now + lifetimeMs,
    color,
    damage: 0,
    impactIntensity: 0,
    hitUids: new Set(),
    followPlayer: false,
  });
}

function incursionAnchor() {
  return { x: 0, y: -150 };
}

function startDistrictIncursion(w: World, state: DistrictIncursionState) {
  const def = DISTRICT_INCURSIONS_BY_ID[state.id];
  if (!def || state.phase !== 'warning') return;

  state.phase = 'active';
  state.startedAt = w.now;
  state.endsAt = w.now + def.durationSec * 1000;
  state.startingKills = w.kills;
  state.nextPulseAt = w.now;
  state.nextHazardTickAt = w.now;
  state.outsideSafeSince = 0;
  state.cycle = -1;
  pushAlert(w, `${def.title} — ${def.activeText}`);
  spawnParticles(w, 0, -150, def.accent, 22, 150);
  w.shake = Math.max(w.shake, 8);

  const anchor = incursionAnchor();
  if (state.kind === 'flood-surge') {
    for (const offset of [-260, -120, 120, 260]) {
      spawnEnemy(w, getEnemy('river-wraith'), 1.08, { x: anchor.x + offset, y: anchor.y + 40 });
    }
  } else if (state.kind === 'market-bell') {
    const crowd = [
      ['belfry-bat', -210, -50],
      ['belfry-bat', -120, 40],
      ['corner-cutter', -250, 90],
      ['corner-cutter', 210, 90],
      ['belfry-bat', 120, 40],
      ['belfry-bat', 210, -50],
      ['bloodhound', -70, 110],
      ['bloodhound', 70, 110],
    ] as const;
    for (const [enemyId, x, y] of crowd) {
      spawnEnemy(w, getEnemy(enemyId), 1.12, { x: anchor.x + x, y: anchor.y + y });
    }
  } else if (state.kind === 'freight-arrival') {
    for (const [enemyId, x, y] of [
      ['lightless-prowler', -250, -120],
      ['bloodhound', 250, -120],
      ['river-wraith', -260, 120],
      ['crypt-bouncer', 250, 120],
    ] as const) {
      spawnEnemy(w, getEnemy(enemyId), enemyId === 'crypt-bouncer' ? 0.78 : 1.08, {
        x: anchor.x + x,
        y: anchor.y + y,
      });
    }
    for (const [index, x] of [-230, 0, 230].entries()) {
      const freight = createBreakable(w, {
        x,
        y: anchor.y + (index - 1) * 72,
        w: 156,
        h: 46,
        kind: 'car-wreck',
        propVariant: 'medium-movable',
      });
      freight.vx = index % 2 === 0 ? 130 : -130;
      state.propUids.push(freight.uid);
      w.breakables.push(freight);
    }
    syncObstacleAabbs(w);
  } else if (state.kind === 'fountain-ritual') {
    for (const [enemyId, x, y] of [
      ['ring-scribe', -250, -80],
      ['ring-scribe', 250, -80],
      ['ash-wisp', -220, 120],
      ['ash-wisp', 220, 120],
      ['corner-cutter', 0, 190],
    ] as const) {
      spawnEnemy(w, getEnemy(enemyId), 1.1, { x: anchor.x + x, y: anchor.y + y });
    }
    // Reuse plaza planters as the ritual's rearranging cover. If an authored
    // layout has fewer than four, supplement it with the same live prop type.
    const existing = w.breakables.filter((prop) => prop.kind === 'planter').slice(0, 4);
    state.propUids.push(...existing.map((prop) => prop.uid));
    for (let i = existing.length; i < 4; i += 1) {
      const planter = createBreakable(w, {
        x: 0,
        y: -150,
        w: 52,
        h: 52,
        kind: 'planter',
        propVariant: 'fixed-bench',
      });
      state.propUids.push(planter.uid);
      w.breakables.push(planter);
    }
    syncObstacleAabbs(w);
  }
}

function finishDistrictIncursion(w: World, completed: boolean) {
  const state = w.districtIncursion;
  if (!state || (state.phase !== 'active' && state.phase !== 'warning')) return;
  const def = DISTRICT_INCURSIONS_BY_ID[state.id];
  if (!def) return;

  state.phase = completed ? 'complete' : 'failed';
  state.endedAt = w.now;
  if (completed && !state.rewardGranted) {
    state.rewardGranted = true;
    w.cred += state.rewardCred;
    w.lootTokensGained += state.rewardTokens;
    pushAlert(w, def.completeText);
    spawnParticles(w, 0, -150, def.accent, 18, 120);
  } else if (!completed) {
    pushAlert(w, def.failureText);
  }
  if (state.kind === 'freight-arrival') {
    for (const prop of w.breakables) {
      if (state.propUids.includes(prop.uid)) {
        prop.vx = 0;
        prop.vy = 0;
      }
    }
  }
}

function incursionSafeLane(state: DistrictIncursionState): number {
  return ((state.cycle + 1) % 3 - 1) * 180;
}

function incursionSafeSector(state: DistrictIncursionState): number {
  return Math.PI / 2 + (state.cycle % 4) * (Math.PI / 2);
}

function inSafeSector(w: World, state: DistrictIncursionState): boolean {
  const anchor = incursionAnchor();
  const dx = w.player.x - anchor.x;
  const dy = w.player.y - anchor.y;
  const distance = Math.hypot(dx, dy);
  if (distance > 330) return false;
  const angle = Math.atan2(dy, dx);
  let diff = angle - incursionSafeSector(state);
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return Math.abs(diff) <= 0.88;
}

function updateDistrictIncursion(w: World, dt: number) {
  const state = w.districtIncursion;
  if (!state) return;
  const def = DISTRICT_INCURSIONS_BY_ID[state.id];
  if (!def) return;

  if (state.phase === 'pending' && w.time >= def.triggerAtSec - def.warningLeadSec) {
    state.phase = 'warning';
    pushAlert(w, `${def.title} — ${def.warningText}`);
    spawnParticles(w, 0, -150, def.accent, 10, 80);
  }
  if (state.phase === 'warning' && w.time >= def.triggerAtSec) startDistrictIncursion(w, state);
  if (state.phase !== 'active') return;

  const elapsed = Math.max(0, (w.now - state.startedAt) / 1000);
  state.cycle = Math.floor(elapsed / (state.kind === 'fountain-ritual' ? 3.6 : state.kind === 'flood-surge' ? 4 : 5));

  if (state.kind === 'market-bell') {
    state.progress = Math.min(state.target, Math.max(0, w.kills - state.startingKills));
    if (w.now >= state.nextPulseAt) {
      state.nextPulseAt = w.now + 3000;
      const anchor = incursionAnchor();
      incursionEffect(w, anchor.x, anchor.y, 160, state.accent, 580);
      for (const enemy of w.enemies) {
        if (enemy.dying) continue;
        const dx = enemy.x - anchor.x;
        const dy = enemy.y - anchor.y;
        const distance = Math.hypot(dx, dy);
        if (distance > 220) continue;
        const length = distance || 1;
        const force = 180 * Math.max(0.25, 1 - distance / 220);
        enemy.kx += (dx / length) * force;
        enemy.ky += (dy / length) * force;
      }
      spawnParticles(w, anchor.x, anchor.y, state.accent, 8, 90);
      pushAlert(w, 'BELL PULSE — crowd pushed back');
    }
  } else if (state.kind === 'freight-arrival') {
    for (const [index, prop] of state.propUids.map((uid) => w.breakables.find((candidate) => candidate.uid === uid)).entries()) {
      if (!prop || prop.broken) continue;
      const direction = state.cycle % 2 === 0 ? 1 : -1;
      prop.vx = direction * (120 + index * 18);
      prop.vy = 0;
      if (prop.x > w.bounds.w / 2 - 110 || prop.x < -w.bounds.w / 2 + 110) prop.vx *= -1;
    }
    const covered = state.propUids.some((propUid) => {
      const prop = w.breakables.find((candidate) => candidate.uid === propUid);
      return prop && !prop.broken && dist2(w.player.x, w.player.y, prop.x, prop.y) < 125 * 125;
    });
    if (covered) state.progress = Math.min(state.target, state.progress + dt);
  } else {
    const safe = state.kind === 'flood-surge'
      ? Math.abs(w.player.x - incursionSafeLane(state)) <= 92
      : inSafeSector(w, state);
    if (safe) {
      state.progress = Math.min(state.target, state.progress + dt);
      state.outsideSafeSince = 0;
    } else {
      if (state.outsideSafeSince === 0) state.outsideSafeSince = w.now;
      if (w.now >= state.nextHazardTickAt) {
        state.nextHazardTickAt = w.now + 760;
        // Floodwater should push an exposed player farther out of the lit
        // lane. The previous source point sat outside the player and knocked
        // them inward, accidentally resetting the failure timer.
        const hazardSourceX = state.kind === 'flood-surge'
          ? w.player.x - (w.player.x >= 0 ? 90 : -90)
          : w.player.x + (w.player.x >= 0 ? 90 : -90);
        damagePlayer(w, state.kind === 'flood-surge' ? 5 : 4, hazardSourceX, w.player.y);
      }
      if (w.now - state.outsideSafeSince > 4600) {
        finishDistrictIncursion(w, false);
        return;
      }
    }
    if (w.now >= state.nextPulseAt) {
      state.nextPulseAt = w.now + (state.kind === 'flood-surge' ? 4000 : 3600);
      const anchor = incursionAnchor();
      incursionEffect(w, state.kind === 'flood-surge' ? incursionSafeLane(state) : anchor.x, anchor.y, 125, state.accent, 900);
      spawnParticles(w, anchor.x, anchor.y, state.accent, 7, 90);
    }
  }

  if (state.progress >= state.target) {
    finishDistrictIncursion(w, true);
  } else if (w.now >= state.endsAt) {
    finishDistrictIncursion(w, false);
  }
}

/* ------------------------------------------------------------------ */
/* Damage                                                              */
/* ------------------------------------------------------------------ */

function spawnParticles(w: World, x: number, y: number, color: string, count: number, power = 90) {
  const denseUnleashed = isDenseForQuality(w);
  const budget = denseUnleashed ? 160 : 320;
  const emitted = denseUnleashed ? Math.max(1, Math.ceil(count * 0.35)) : count;
  for (let i = 0; i < emitted; i += 1) {
    const angle = w.rng() * Math.PI * 2;
    const speed = randRange(w.rng, power * 0.3, power);
    w.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: randRange(w.rng, 1.5, 3.5),
      color,
      bornAt: w.now,
      lifeMs: randRange(w.rng, 220, 520),
    });
  }
  if (w.particles.length > budget) w.particles.splice(0, w.particles.length - budget);
}

function spawnFollower(w: World, weapon: WeaponDef, index: number) {
  const spec = weapon.follower;
  if (!spec || w.followers.length >= 18) return;
  const angle = (Math.PI * 2 * index) / Math.max(1, spec.count) + w.rng() * 0.35;
  const radius = spec.radius;
  w.followers.push({
    uid: uid(w),
    x: w.player.x + Math.cos(angle) * (radius + 18),
    y: w.player.y + Math.sin(angle) * (radius + 18),
    vx: 0,
    vy: 0,
    radius: 7,
    baseRadius: 7,
    damage: weapon.damage,
    bornAt: w.now,
    expiresAt: spec.lifetimeMs ? w.now + spec.lifetimeMs : Number.POSITIVE_INFINITY,
    growAfterMs: spec.growAfterMs ?? 0,
    maxRadius: spec.maxRadius ?? 12,
    orbitAngle: angle,
    orbitRadius: radius,
    color: weapon.color ?? w.character.palette.accent,
    weaponId: weapon.id,
  });
}

function spawnFollowers(w: World, weapon: WeaponDef) {
  const spec = weapon.follower;
  if (!spec) return;
  for (let i = 0; i < spec.count; i += 1) spawnFollower(w, weapon, i);
  spawnParticles(w, w.player.x, w.player.y, weapon.color ?? w.character.palette.accent, Math.min(10, spec.count * 2), 70);
}

const LOKPET_GHOST_AFTER_MS = 60_000;

function lokPetStatusId(pet: LokPetInstance, w?: World): string | undefined {
  if (w?.cardEffects.allElementLokPets) return ['burning', 'freeze', 'slow'][Math.floor(w.now / 900) % 3];
  if (w?.cardEffects.clockworkSlow && pet.silhouette === 'clockwork') return 'slow';
  if (pet.element === 'fire') return 'burning';
  if (pet.element === 'freeze') return 'freeze';
  if (pet.element === 'slow') return 'slow';
  if (pet.element === 'volt') return 'chilled';
  if (pet.element === 'glitch') return 'corrupted';
  return undefined;
}

function lokPetDamage(w: World, pet: LokPetInstance): number {
  const attackMultiplier = pet.attackKind === 'rapid-shot'
    ? 0.55
    : pet.attackKind === 'heavy-shot'
      ? 1.8
      : pet.attackKind === 'explosion'
        ? 0.95
        : 1;
  return Math.max(1, pet.stats.damage * attackMultiplier * damageMult(w) * w.cardEffects.lokPetDamageMult);
}

function showLokPetBurst(
  w: World,
  x: number,
  y: number,
  radius: number,
  damage: number,
  color: string,
  statusEffectId?: string,
  explosive = false,
) {
  novaDamage(w, x, y, radius, damage, explosive ? 4 : 2, statusEffectId);
  damageBreakable(w, x, y, radius, damage, explosive ? 4 : 2, x, y);
  w.effects.push({
    uid: uid(w),
    kind: 'nova',
    x,
    y,
    radius,
    angle: 0,
    spread: 0,
    bornAt: w.now,
    expiresAt: w.now + 380,
    color,
    damage: 0,
    impactIntensity: 0,
    hitUids: new Set(),
    followPlayer: false,
  });
  spawnParticles(w, x, y, color, explosive ? 12 : 6, explosive ? 130 : 80);
  if (explosive) w.shake = Math.max(w.shake, 5);
}

function fireLokPetShot(w: World, pet: LokPetInstance, target: EnemyActor) {
  const dx = target.x - pet.x;
  const dy = target.y - pet.y;
  const distance = Math.hypot(dx, dy) || 1;
  const speed = pet.stats.projectileSpeed;
  const explosion = pet.attackKind === 'explosion';
  w.projectiles.push({
    uid: uid(w),
    x: pet.x,
    y: pet.y,
    vx: (dx / distance) * speed,
    vy: (dy / distance) * speed,
    radius: pet.attackKind === 'heavy-shot' ? 7 : 5,
    damage: lokPetDamage(w, pet),
    impactIntensity: pet.attackKind === 'heavy-shot' ? 4 : 1,
    fromPlayer: true,
    expiresAt: w.now + 1900,
    targetUid: target.uid,
    turnRate: pet.attackKind === 'rapid-shot' ? 5.5 : 3.8,
    color: pet.palette.accent,
    trail: [],
    pierce: pet.attackKind === 'heavy-shot' ? 1 : 0,
    hitUids: new Set(),
    obstacleInteraction: 'block',
    statusEffectId: lokPetStatusId(pet, w),
    explosionRadius: explosion ? pet.stats.explosionRadius : undefined,
    explosionDamage: explosion ? lokPetDamage(w, pet) : undefined,
  });
  spawnParticles(w, pet.x, pet.y, pet.palette.glow, 2, 40);
}

/** Spawn one generated chest companion, replacing the oldest at the mobile-safe cap. */
export function spawnLokPet(w: World, roll: LokPetRoll, origin: LokPetInstance['origin'] = 'chest'): LokPetInstance {
  if (w.lokPets.length >= w.maxLokPets) {
    const oldest = w.lokPets.shift();
    if (oldest) spawnParticles(w, oldest.x, oldest.y, oldest.palette.glow, 6, 65);
    pushAlert(w, 'LokPet orbit rotated');
  }
  const index = w.lokPets.length;
  const orbitAngle = (Math.PI * 2 * index) / w.maxLokPets + w.rng() * 0.2;
  const starterPartner = roll.specialAbility === 'cutify-getaway' || roll.specialAbility === 'null-consume' || roll.specialAbility === 'buzbee-pollen';
  // One rule for every caller: the same stage the arena and kennel show.
  const evolutionStage = getLokPetEvolutionStage(roll.level ?? 1, starterPartner);
  // A chosen evolution branch (stage 2 and up) re-dresses the pet; no branch means the natural look.
  const look = evolvedLook({
    variantId: roll.variantId,
    family: roll.family,
    name: roll.name,
    palette: roll.palette,
    level: roll.level,
    starter: starterPartner,
    branchId: roll.evolutionBranchId,
  });
  const pet: LokPetInstance = {
    ...roll,
    palette: look.palette,
    ...(look.overlays.length > 0 ? { evolutionOverlays: look.overlays } : {}),
    sizeScale: (roll.sizeScale ?? 1) * (1 + (evolutionStage - 1) * 0.18) * look.scale,
    origin,
    uid: uid(w),
    x: w.player.x + Math.cos(orbitAngle) * (40 + index * 6),
    y: w.player.y + Math.sin(orbitAngle) * (40 + index * 6),
    vx: 0,
    vy: 0,
    orbitAngle,
    orbitRadius: 40 + index * 6,
    bornAt: w.now,
    ghostAt: starterPartner && origin === 'loadout' ? Number.POSITIVE_INFINITY : w.now + LOKPET_GHOST_AFTER_MS,
    expiresAt: starterPartner && origin === 'loadout' ? Number.POSITIVE_INFINITY : w.now + roll.stats.lifetimeMs,
    ghost: false,
    readyAt: w.now + 500,
    nextPulseAt: w.now + 500,
    specialReadyAt: w.now + 1800,
    specialActiveUntil: 0,
    hp: roll.stats.health,
    maxHp: roll.stats.health,
  };
  w.lokPets.push(pet);
  w.lokPetHistory.push(pet);
  spawnParticles(w, pet.x, pet.y, pet.palette.glow, 10, 85);
  pushAlert(w, `${pet.name} joined the run`);
  return pet;
}

function showLokPetSpecial(w: World, pet: LokPetInstance, label: string, radius: number) {
  w.effects.push({
    uid: uid(w), kind: 'ring', x: pet.x, y: pet.y, radius, angle: 0, spread: 0,
    bornAt: w.now, expiresAt: w.now + 460, color: pet.palette.glow,
    damage: 0, impactIntensity: 0, hitUids: new Set(), followPlayer: false,
  });
  spawnParticles(w, pet.x, pet.y, pet.palette.glow, 10, 90);
  pushAlert(w, `${pet.name} — ${label}`);
}

function triggerSpecialLokPetAbility(w: World, pet: LokPetInstance) {
  if (!pet.specialAbility || w.now < pet.specialReadyAt || pet.ghost) return;

  if (pet.specialAbility === 'prism-collect') {
    const candidates = w.pickups
      .filter((pickup) => dist2(pickup.x, pickup.y, pet.x, pet.y) <= 360 ** 2)
      .sort((a, b) => dist2(a.x, a.y, pet.x, pet.y) - dist2(b.x, b.y, pet.x, pet.y))
      .slice(0, 4);
    for (const pickup of candidates) {
      const dx = w.player.x - pickup.x; const dy = w.player.y - pickup.y; const length = Math.hypot(dx, dy) || 1;
      pickup.vx += (dx / length) * 760;
      pickup.vy += (dy / length) * 760;
      spawnParticles(w, pickup.x, pickup.y, pet.palette.accent, 3, 45);
    }
    showLokPetSpecial(w, pet, 'SPECTRUM SWEEP', 92);
    pet.specialReadyAt = w.now + 3200;
  } else if (pet.specialAbility === 'void-fetch') {
    const pickup = w.pickups
      .filter((candidate) => candidate.kind !== 'loot-box')
      .sort((a, b) => dist2(a.x, a.y, w.player.x, w.player.y) - dist2(b.x, b.y, w.player.x, w.player.y))[0];
    if (pickup) {
      pickup.x = w.player.x + 12;
      pickup.y = w.player.y;
      pickup.vx = 0; pickup.vy = 0;
    }
    showLokPetBurst(w, pet.x, pet.y, 118, lokPetDamage(w, pet) * 0.55, pet.palette.glow, 'slow');
    showLokPetSpecial(w, pet, 'EVENTIDE FETCH', 118);
    pet.specialReadyAt = w.now + 4200;
  } else if (pet.specialAbility === 'ember-rescue') {
    const heal = 4;
    w.player.hp = Math.min(w.player.maxHp, w.player.hp + heal);
    const missed = [...w.pickups].sort((a, b) => a.bornAt - b.bornAt)[0];
    if (missed && w.now - missed.bornAt > 2400) {
      missed.x = w.player.x + 14;
      missed.y = w.player.y + 4;
      missed.vx = 0; missed.vy = 0;
    }
    w.popups.push({ x: w.player.x, y: w.player.y + 28, text: `+${heal} WARM CURRENT`, color: pet.palette.glow, bornAt: w.now, vy: 26 });
    showLokPetSpecial(w, pet, 'LAST CATCH', 106);
    pet.specialReadyAt = w.now + 4800;
  } else if (pet.specialAbility === 'solar-flare') {
    const heal = 3;
    w.player.hp = Math.min(w.player.maxHp, w.player.hp + heal);
    showLokPetBurst(w, pet.x, pet.y, 150, lokPetDamage(w, pet) * 0.85, pet.palette.glow, 'fire');
    w.popups.push({ x: w.player.x, y: w.player.y + 28, text: `+${heal} DAWN SUNBURST`, color: pet.palette.glow, bornAt: w.now, vy: 26 });
    showLokPetSpecial(w, pet, 'SOLAR FLARE', 150);
    pet.specialReadyAt = w.now + 4400;
  } else if (pet.specialAbility === 'mantis-slice') {
    const target = nearestEnemy(w, pet.x, pet.y, 340);
    if (target) {
      const baseAngle = Math.atan2(target.y - pet.y, target.x - pet.x);
      for (let i = -1.5; i <= 1.5; i += 1) {
        const spreadAngle = baseAngle + i * 0.18;
        w.projectiles.push({
          uid: uid(w),
          x: pet.x,
          y: pet.y,
          vx: Math.cos(spreadAngle) * 440,
          vy: Math.sin(spreadAngle) * 440,
          radius: 10,
          damage: lokPetDamage(w, pet) * 0.9,
          impactIntensity: 4,
          fromPlayer: true,
          expiresAt: w.now + 650,
          targetUid: target.uid,
          turnRate: 0,
          color: pet.palette.glow,
          trail: [],
          pierce: 1,
          hitUids: new Set(),
          obstacleInteraction: 'block',
          statusEffectId: 'freeze',
        });
      }
    }
    showLokPetSpecial(w, pet, 'MANTIS SCYTHE', 130);
    pet.specialReadyAt = w.now + 3800;
  } else if (pet.specialAbility === 'phase-dash') {
    showLokPetBurst(w, pet.x, pet.y, 130, lokPetDamage(w, pet) * 0.75, pet.palette.glow, 'slow');
    const pickups = w.pickups
      .filter((p) => p.kind !== 'loot-box' && dist2(p.x, p.y, pet.x, pet.y) <= 320 ** 2)
      .slice(0, 4);
    for (const p of pickups) {
      const dx = w.player.x - p.x; const dy = w.player.y - p.y; const len = Math.hypot(dx, dy) || 1;
      p.vx += (dx / len) * 720; p.vy += (dy / len) * 720;
    }
    showLokPetSpecial(w, pet, 'PHASE STEP', 130);
    pet.specialReadyAt = w.now + 4000;
  } else if (pet.specialAbility === 'polar-pull') {
    showLokPetBurst(w, pet.x, pet.y, 145, lokPetDamage(w, pet) * 0.9, pet.palette.glow, 'none');
    for (const pickup of w.pickups) {
      if (pickup.kind === 'loot-box') continue;
      const d2 = dist2(pickup.x, pickup.y, pet.x, pet.y);
      if (d2 <= 400 ** 2) {
        const dx = pet.x - pickup.x; const dy = pet.y - pickup.y; const len = Math.hypot(dx, dy) || 1;
        pickup.vx += (dx / len) * 820;
        pickup.vy += (dy / len) * 820;
      }
    }
    showLokPetSpecial(w, pet, 'POLAR GRAVITON', 145);
    pet.specialReadyAt = w.now + 4500;
  } else if (pet.specialAbility === 'cutify-getaway') {
    const level = Math.max(1, Math.min(99, pet.level ?? 1));
    const maxTargets = Math.min(6, 1 + Math.floor(level / 20));
    const crowd = w.enemies
      .filter((enemy) => !enemy.dying && dist2(enemy.x, enemy.y, pet.x, pet.y) <= 230 ** 2)
      .sort((a, b) => dist2(a.x, a.y, pet.x, pet.y) - dist2(b.x, b.y, pet.x, pet.y));
    for (const enemy of crowd.slice(0, maxTargets)) {
      enemy.cutifiedUntil = w.now + 2800 + level * 22;
      enemy.cutifiedTargetUid = pet.uid;
      const dx = enemy.x - pet.x; const dy = enemy.y - pet.y; const len = Math.hypot(dx, dy) || 1;
      enemy.kx += (dx / len) * (210 + level * 2.2);
      enemy.ky += (dy / len) * (210 + level * 2.2);
      spawnParticles(w, enemy.x, enemy.y, '#fb7185', 6, 65);
    }
    const getawayThreshold = Math.max(3, 7 - Math.floor(level / 22));
    if (crowd.length >= getawayThreshold) {
      showLokPetBurst(w, pet.x, pet.y, 128 + level * 0.7, lokPetDamage(w, pet) * 0.45, pet.palette.glow, 'slow');
      showLokPetSpecial(w, pet, 'CUTIFY + GETAWAY', 128);
    } else {
      showLokPetSpecial(w, pet, 'CUTIFY', 96);
    }
    pet.specialReadyAt = w.now + Math.max(4300, 9000 - level * 45);
  } else if (pet.specialAbility === 'null-consume') {
    const level = Math.max(1, Math.min(99, pet.level ?? 1));
    const radius = 112 + level * 0.75;
    const tithe = w.player.hp > 1 ? 1 : 0;
    w.player.hp = Math.max(1, w.player.hp - tithe);
    showLokPetBurst(w, pet.x, pet.y, radius, lokPetDamage(w, pet) * (0.8 + level / 120), pet.palette.glow, 'freeze');
    w.popups.push({ x: w.player.x, y: w.player.y + 28, text: tithe ? '-1 DATA TITHE' : 'TITHE REFUSED', color: pet.palette.accent, bornAt: w.now, vy: 26 });
    showLokPetSpecial(w, pet, level >= 99 ? 'NOMAD-EATER ECHO' : 'DATA FEAST', radius);
    pet.specialReadyAt = w.now + Math.max(3300, 5900 - level * 24);
  } else if (pet.specialAbility === 'buzbee-pollen') {
    const level = Math.max(1, Math.min(99, pet.level ?? 1));
    const capacity = level >= 99 ? Number.POSITIVE_INFINITY : 2 + Math.floor(level / 12);
    const pickups = w.pickups
      .filter((pickup) => pickup.kind !== 'loot-box' && dist2(pickup.x, pickup.y, pet.x, pet.y) <= 520 ** 2)
      .sort((a, b) => dist2(a.x, a.y, pet.x, pet.y) - dist2(b.x, b.y, pet.x, pet.y))
      .slice(0, capacity);
    for (const pickup of pickups) {
      const dx = w.player.x - pickup.x; const dy = w.player.y - pickup.y; const len = Math.hypot(dx, dy) || 1;
      pickup.vx += (dx / len) * 900;
      pickup.vy += (dy / len) * 900;
    }
    // The pollen is dropped directly on the orbit path around the player;
    // three seconds in-field plus a 1.5s linger keeps the touch interaction readable.
    w.player.pollenSpeedUntil = w.now + 4500;
    w.player.pollenHealingUntil = w.now + 4500;
    showLokPetSpecial(w, pet, level >= 99 ? 'ROYAL POLLEN SWEEP' : 'BOOST POLLEN', 104);
    pet.specialReadyAt = w.now + Math.max(3900, 6500 - level * 22);
  } else {
    const pauseUntil = w.now + 850;
    for (const projectile of w.projectiles) {
      if (!projectile.fromPlayer) projectile.pausedUntil = Math.max(projectile.pausedUntil ?? 0, pauseUntil);
    }
    for (const effect of w.effects) {
      if (effect.hurtsPlayer) effect.pausedUntil = Math.max(effect.pausedUntil ?? 0, pauseUntil);
    }
    for (const enemy of w.enemies) {
      enemy.chargeReadyAt += 850;
      enemy.fireReadyAt += 850;
      enemy.specialReadyAt += 850;
    }
    for (const weapon of w.weapons) weapon.readyAt = Math.max(w.now, weapon.readyAt - 520);
    pet.specialActiveUntil = pauseUntil;
    showLokPetSpecial(w, pet, 'BORROWED MOMENT', 128);
    pet.specialReadyAt = w.now + 5600;
  }
}

/** How far above the player's centre a riding pet sits, and how much faster it attacks. */
const RIDER_LIFT = 14;
const RIDER_COOLDOWN_MULT = 0.8;

function updateLokPets(w: World, dt: number) {
  for (let i = w.lokPets.length - 1; i >= 0; i -= 1) {
    const pet = w.lokPets[i]!;
    if (w.now >= pet.expiresAt) {
      spawnParticles(w, pet.x, pet.y, pet.palette.glow, 8, 55);
      w.lokPets.splice(i, 1);
      continue;
    }

    if (!pet.ghost && w.now >= pet.ghostAt) {
      pet.ghost = true;
      spawnParticles(w, pet.x, pet.y, '#dbeafe', 14, 95);
      pushAlert(w, `${pet.name} crossed into ghost phase`);
    }

    pet.orbitAngle += dt * (pet.ghost ? 1.35 : 1.8);
    // Rider Saddle: the lead pet sits on the player's back instead of orbiting.
    const riding = w.riderSaddle && i === 0;
    const tx = riding ? w.player.x : w.player.x + Math.cos(pet.orbitAngle) * pet.orbitRadius;
    const ty = riding ? w.player.y - RIDER_LIFT : w.player.y + Math.sin(pet.orbitAngle) * pet.orbitRadius;
    const dx = tx - pet.x;
    const dy = ty - pet.y;
    const len = Math.hypot(dx, dy) || 1;
    const speed = pet.stats.moveSpeed * (len > 120 ? 1.35 : 1);
    pet.vx += (dx / len * speed - pet.vx) * Math.min(1, dt * 7);
    pet.vy += (dy / len * speed - pet.vy) * Math.min(1, dt * 7);
    pet.x += pet.vx * dt;
    pet.y += pet.vy * dt;

    triggerSpecialLokPetAbility(w, pet);

    // Target search is read-only; do it only when the next attack can fire.
    if (w.now < pet.readyAt) continue;
    const target = nearestEnemy(w, pet.x, pet.y, pet.stats.range);
    if (!target) continue;

    if (pet.attackKind === 'pulse') {
      showLokPetBurst(
        w,
        pet.x,
        pet.y,
        pet.stats.pulseRadius,
        lokPetDamage(w, pet),
        pet.palette.glow,
        lokPetStatusId(pet, w),
      );
      pet.nextPulseAt = w.now + pet.stats.cooldownMs * w.cardEffects.lokPetHasteMult * (riding ? RIDER_COOLDOWN_MULT : 1);
      pet.readyAt = pet.nextPulseAt;
    } else {
      fireLokPetShot(w, pet, target);
      pet.readyAt = w.now + pet.stats.cooldownMs * w.cardEffects.lokPetHasteMult * (riding ? RIDER_COOLDOWN_MULT : 1);
    }
  }
}

function updateFollowers(w: World, dt: number) {
  for (let i = w.followers.length - 1; i >= 0; i -= 1) {
    const follower = w.followers[i]!;
    if (w.now >= follower.expiresAt) {
      spawnParticles(w, follower.x, follower.y, follower.color, 4, 45);
      w.followers.splice(i, 1);
      continue;
    }
    const age = w.now - follower.bornAt;
    const growth = follower.growAfterMs > 0 ? clamp((age - follower.growAfterMs) / 900, 0, 1) : 1;
    follower.radius = follower.baseRadius + (follower.maxRadius - follower.baseRadius) * growth;
    follower.orbitAngle += dt * (follower.maxRadius > follower.baseRadius ? 1.7 : 3.2);
    const target = nearestEnemy(w, follower.x, follower.y, 240);
    const tx = target ? target.x : w.player.x + Math.cos(follower.orbitAngle) * follower.orbitRadius;
    const ty = target ? target.y : w.player.y + Math.sin(follower.orbitAngle) * follower.orbitRadius;
    const dx = tx - follower.x;
    const dy = ty - follower.y;
    const len = Math.hypot(dx, dy) || 1;
    const speed = target ? 145 : 95;
    follower.vx += (dx / len * speed - follower.vx) * Math.min(1, dt * 7);
    follower.vy += (dy / len * speed - follower.vy) * Math.min(1, dt * 7);
    follower.x += follower.vx * dt;
    follower.y += follower.vy * dt;
    if (target && dist2(target.x, target.y, follower.x, follower.y) <= (target.radius + follower.radius) ** 2) {
      const cooldown = follower.readyAt ?? 0;
      if (w.now >= cooldown) {
        follower.readyAt = w.now + 620;
        damageEnemy(w, target, follower.damage * damageMult(w), WEAPONS_BY_ID[follower.weaponId]?.impactIntensity ?? 1, follower.x, follower.y, undefined, 0, undefined, follower.weaponId);
        spawnParticles(w, follower.x, follower.y, follower.color, 3, 55);
      }
    }
  }
}

/* ------------------------------------------------------------------ */
/* Ambient background life                                             */
/* ------------------------------------------------------------------ */

/** Background actors kept alive at once -- enough to feel lived-in, cheap to step. */
const AMBIENT_POPULATION = 7;
/** Endless mode recycles anyone this far from the player back into view. */
const AMBIENT_RECYCLE_DISTANCE = 1100;
/** Ambient actors never spawn closer than this to the player. */
const AMBIENT_SPAWN_CLEARANCE = 150;

function ambientRange(w: World, min: number, max: number): number {
  return min + w.ambientRng() * (max - min);
}

/** No street life under a roof: authored interiors, dungeon rooms, buildings. */
function ambientSuppressed(w: World): boolean {
  return w.area.sky === 'roofed' || Boolean(w.endless?.inDungeon || w.endless?.inBuilding);
}

/**
 * A spot clear of props and away from the player. Ambient actors are never
 * collided with, so this only keeps them from *starting* inside a wall --
 * it is placement, not physics.
 */
function pickAmbientSpot(w: World): { x: number; y: number } {
  let fallbackX = w.player.x;
  let fallbackY = w.player.y;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    let x: number;
    let y: number;
    if (w.area.endless) {
      const angle = w.ambientRng() * Math.PI * 2;
      const radius = ambientRange(w, 430, 780);
      x = w.player.x + Math.cos(angle) * radius;
      y = w.player.y + Math.sin(angle) * radius;
    } else {
      const halfW = Math.max(20, w.bounds.w / 2 - 44);
      const halfH = Math.max(20, w.bounds.h / 2 - 44);
      x = ambientRange(w, -halfW, halfW);
      y = ambientRange(w, -halfH, halfH);
    }
    fallbackX = x;
    fallbackY = y;
    if (dist2(x, y, w.player.x, w.player.y) < AMBIENT_SPAWN_CLEARANCE ** 2) continue;
    const insideProp = w.obstacles.some(
      (box) => Math.abs(x - box.x) < box.w / 2 + 14 && Math.abs(y - box.y) < box.h / 2 + 14,
    );
    if (!insideProp) return { x, y };
  }
  return { x: fallbackX, y: fallbackY };
}

function spawnAmbientActor(w: World): AmbientActor {
  const kind = AMBIENT_KINDS[Math.floor(w.ambientRng() * AMBIENT_KINDS.length)] ?? AMBIENT_KINDS[0]!;
  const spot = pickAmbientSpot(w);
  const target = pickAmbientSpot(w);
  return {
    uid: w.nextUid++,
    kindId: kind.id,
    x: spot.x,
    y: spot.y,
    vx: 0,
    vy: 0,
    facing: w.ambientRng() < 0.5 ? -1 : 1,
    anim: 'idle',
    animStartedAt: w.now,
    targetX: target.x,
    targetY: target.y,
    nextWanderAt: w.now + ambientRange(w, 900, 4200),
    hp: NEUTRAL_HP,
    hurtUntil: 0,
  };
}

/**
 * Civilians and cats wander until the player gets close, then bolt away.
 * Deliberately outside every collision/damage path: they are scenery that
 * happens to move.
 */
// ---- Twists: Wanted, Gamble Gate, Rhythm Relay -------------------------------------------------------------------------
function twistSpot(w: World, distance: number): { x: number; y: number } {
  const a = w.twists.rng() * Math.PI * 2;
  let x = w.player.x + Math.cos(a) * distance;
  let y = w.player.y + Math.sin(a) * distance;
  if (!w.area.endless) {
    x = clamp(x, -w.bounds.w / 2 + 60, w.bounds.w / 2 - 60);
    y = clamp(y, -w.bounds.h / 2 + 60, w.bounds.h / 2 - 60);
  }
  return { x, y };
}

/** Distance in ms from the nearest beat of the relay's fixed pulse. */
export const relayBeatOffsetMs = (bornAt: number, now: number): number => {
  const phase = (now - bornAt) % TWIST_BEAT_MS;
  return Math.min(phase, TWIST_BEAT_MS - phase);
};

/** A tap on the Rhythm Relay ring. True when it landed on the ring (so the tap is used up). */
export function tapRelay(w: World, worldX: number, worldY: number): boolean {
  const r = w.twists.relay;
  if (!r || w.outcome !== 'running' || dist2(r.x, r.y, worldX, worldY) > 64 * 64) return false;
  const good = relayBeatOffsetMs(r.bornAt, w.now) <= TWIST_RELAY_WINDOW_MS;
  r.flashAt = w.now;
  r.flashGood = good;
  if (good) {
    r.hits += 1;
    w.popups.push({ x: r.x, y: r.y - 34, text: `ON BEAT ${r.hits}/${TWIST_RELAY_HITS_NEEDED}`, color: '#67e8f9', bornAt: w.now, vy: 36 });
    spawnParticles(w, r.x, r.y, '#67e8f9', 6, 80);
    pushSfx(w, 'pickupXp');
    if (r.hits >= TWIST_RELAY_HITS_NEEDED) {
      w.twists.relayBuffUntil = w.now + 15000;
      w.twists.relay = null;
      pushAlert(w, 'RELAY LOCKED: STRONGER AND FASTER');
      spawnParticles(w, w.player.x, w.player.y, '#67e8f9', 24, 200);
    }
  } else {
    w.popups.push({ x: r.x, y: r.y - 34, text: 'off beat', color: '#94a3b8', bornAt: w.now, vy: 30 });
  }
  return true;
}


/** Wagon buttons sit in a row above the wagon: world-space rectangles for drawing and tapping. */
export function wagonButtons(wagon: { x: number; y: number }): Array<{ id: WagonOfferId; x: number; y: number; w: number; h: number; label: string; cost: number }> {
  return WAGON_OFFERS.map((o, i) => ({ id: o.id, label: o.label, cost: o.cost, x: wagon.x - 99 + i * 68, y: wagon.y - 64, w: 62, h: 26 }));
}

/** A tap on a Trade Wagon button; spends cred and never more than the player has. */
export function tapWagon(w: World, worldX: number, worldY: number): boolean {
  const wg = w.twists.wagon;
  if (!wg || w.outcome !== 'running') return false;
  for (const b of wagonButtons(wg)) {
    if (worldX < b.x || worldX > b.x + b.w || worldY < b.y || worldY > b.y + b.h) continue;
    if (dist2(wg.x, wg.y, w.player.x, w.player.y) > 140 * 140) {
      w.popups.push({ x: wg.x, y: wg.y - 80, text: 'step closer', color: '#94a3b8', bornAt: w.now, vy: 28 });
      return true;
    }
    if (w.cred < b.cost) {
      w.popups.push({ x: wg.x, y: wg.y - 80, text: 'not enough cred', color: '#f87171', bornAt: w.now, vy: 28 });
      return true;
    }
    w.cred -= b.cost;
    if (b.id === 'heal') w.player.hp = clamp(w.player.hp + w.player.maxHp * 0.4, 0, w.player.maxHp);
    else if (b.id === 'level') w.pendingLevelUps += 1;
    else gainXp(w, w.xpToNext * 0.25);
    w.popups.push({ x: wg.x, y: wg.y - 80, text: `${b.label.split(' ')[0]}!`, color: '#fde047', bornAt: w.now, vy: 36 });
    spawnParticles(w, wg.x, wg.y - 20, '#fde047', 8, 90);
    pushSfx(w, 'pickupCred');
    return true;
  }
  return false;
}

/** Any tap-played moment: a Lok Bot or the Rhythm Relay. */
export function tapWorldMoment(w: World, worldX: number, worldY: number): boolean {
  return tapWagon(w, worldX, worldY) || tapLokBot(w, worldX, worldY) || tapRelay(w, worldX, worldY);
}

function updateTwists(w: World, dt: number) {
  if (w.outcome !== 'running') return;
  const t = w.twists;
  const sec = w.now / 1000;
  const plan = t.plan;

  if (plan.wantedAtSec !== null && sec >= plan.wantedAtSec && t.wantedIds.length > 0) {
    plan.wantedAtSec = null;
    const id = t.wantedIds[Math.floor(t.rng() * t.wantedIds.length)]!;
    const def = ENEMIES_BY_ID[id];
    if (def) {
      const at = twistSpot(w, 380);
      const before = w.enemies.length;
      spawnEnemy(w, def, 3, at);
      if (w.enemies.length > before) {
        const e = w.enemies[w.enemies.length - 1]!;
        e.wanted = true;
        e.radius *= 1.15; e.baseRadius = e.radius;
        t.wantedEnemy = e;
        pushAlert(w, `WANTED: ${def.name.toUpperCase()} IS HERE. TAKE IT DOWN`);
      }
    }
  }
  if (t.wantedEnemy && (t.wantedEnemy.dying || t.wantedEnemy.hp <= 0)) t.wantedEnemy = null;

  if (plan.gateAtSec !== null && sec >= plan.gateAtSec && !t.gate) {
    plan.gateAtSec = null;
    const at = twistSpot(w, 260);
    t.gate = { ...at, bornAt: w.now, expiresAt: w.now + 18000, insideMs: 0 };
    pushAlert(w, 'GAMBLE GATE: STAND IN IT FOR DOUBLE OR NOTHING');
  }
  if (t.gate) {
    if (w.now >= t.gate.expiresAt) t.gate = null;
    else if (dist2(t.gate.x, t.gate.y, w.player.x, w.player.y) < 64 * 64) {
      t.gate.insideMs += 33;
      if (t.gate.insideMs >= 1000) {
        t.gambleUntil = w.now + 20000;
        spawnParticles(w, t.gate.x, t.gate.y, '#fbbf24', 22, 200);
        pushAlert(w, 'DOUBLE OR NOTHING: TOUGHER ENEMIES, DOUBLE COINS');
        t.gate = null;
      }
    } else t.gate.insideMs = Math.max(0, t.gate.insideMs - 16);
  }

  if (plan.relayAtSec !== null && sec >= plan.relayAtSec && !t.relay) {
    plan.relayAtSec = null;
    const at = twistSpot(w, 200);
    t.relay = { ...at, bornAt: w.now, expiresAt: w.now + 14000, hits: 0, flashAt: -1e9, flashGood: false };
    pushAlert(w, 'RHYTHM RELAY: TAP THE RING ON THE BEAT');
  }
  if (t.relay && w.now >= t.relay.expiresAt) t.relay = null;

  // Cursed Chest: the curse is shown up front; standing in the ring for a second takes the deal.
  if (plan.curseAtSec !== null && sec >= plan.curseAtSec && !t.chest) {
    plan.curseAtSec = null;
    const kinds = Object.keys(CURSES) as CurseKind[];
    const at = twistSpot(w, 280);
    t.chest = { ...at, bornAt: w.now, expiresAt: w.now + 20000, insideMs: 0, curse: kinds[Math.floor(t.rng() * kinds.length)]! };
    pushAlert(w, `CURSED CHEST: ${CURSES[t.chest.curse].name.toUpperCase()}, ${CURSES[t.chest.curse].text.toUpperCase()}`);
  }
  if (t.chest) {
    if (w.now >= t.chest.expiresAt) t.chest = null;
    else if (dist2(t.chest.x, t.chest.y, w.player.x, w.player.y) < 56 * 56) {
      t.chest.insideMs += dt * 1000;
      if (t.chest.insideMs >= 1000) {
        t.curse = { kind: t.chest.curse, until: w.now + TWIST_CURSE_MS };
        w.pickups.push({ uid: uid(w), kind: 'loot-box', x: t.chest.x, y: t.chest.y, vx: 0, vy: 0, value: 1, bornAt: w.now });
        for (let i = 0; i < TWIST_CURSE_PRIZE_COINS; i += 1) pushBotCoin(w, t.chest.x, t.chest.y - 8, 'cred', 1, 320);
        spawnParticles(w, t.chest.x, t.chest.y, '#a855f7', 22, 200);
        pushAlert(w, `CURSED: ${CURSES[t.chest.curse].name.toUpperCase()}`);
        t.chest = null;
      }
    } else t.chest.insideMs = Math.max(0, t.chest.insideMs - dt * 500);
  }
  if (t.curse && w.now >= t.curse.until) t.curse = null;

  // Trade Wagon: a friendly merchant parks for a while; tap its buttons while you stand close.
  if (plan.wagonAtSec !== null && sec >= plan.wagonAtSec && !t.wagon) {
    plan.wagonAtSec = null;
    const at = twistSpot(w, 230);
    t.wagon = { ...at, bornAt: w.now, expiresAt: w.now + TWIST_WAGON_MS };
    pushAlert(w, 'TRADE WAGON: SPEND CRED ON A HEAL, A LEVEL OR GEMS');
  }
  if (t.wagon && w.now >= t.wagon.expiresAt) t.wagon = null;

  // Gravity Flip Pulse: enemies drift toward where you stood, so crowds clump.
  if (plan.gravityAtSec !== null && sec >= plan.gravityAtSec && !t.gravity) {
    plan.gravityAtSec = null;
    t.gravity = { until: w.now + TWIST_GRAVITY_MS, x: w.player.x, y: w.player.y };
    pushAlert(w, 'GRAVITY FLIP: THEY ARE BEING PULLED IN');
  }
  if (t.gravity) {
    if (w.now >= t.gravity.until) t.gravity = null;
    else {
      for (const e of w.enemies) {
        if (e.dying || e.def.family === 'Boss') continue;
        const dx = t.gravity.x - e.x; const dy = t.gravity.y - e.y;
        const len = Math.hypot(dx, dy) || 1;
        e.kx += (dx / len) * 260 * dt;
        e.ky += (dy / len) * 260 * dt;
      }
    }
  }

  // Echo Wave: its window opens, and queued hits come back.
  if (plan.echoAtSec !== null && sec >= plan.echoAtSec && w.now >= t.echoUntil) {
    plan.echoAtSec = null;
    t.echoUntil = w.now + TWIST_ECHO_MS;
    pushAlert(w, 'ECHO WAVE: YOUR HITS COME BACK');
  }
  for (let i = t.echoes.length - 1; i >= 0; i -= 1) {
    const ech = t.echoes[i]!;
    if (w.now < ech.at) continue;
    t.echoes.splice(i, 1);
    const enemy = w.enemiesByUid.get(ech.uid);
    if (enemy && !enemy.dying && enemy.hp > 0) damageEnemy(w, enemy, ech.amount, 0, ech.x, ech.y, undefined, 1);
  }
}

// ---- Lok Bots ----------------------------------------------------------------------------------------------------------
const LOK_BOT_HIT_RADIUS = 46;
const LOK_BOT_BUFF_MS = 8000;
const LOK_BOT_MAX_BUFFED = 40;

function pushBotCoin(w: World, x: number, y: number, kind: 'cred' | 'xp', value: number, power: number) {
  const angle = w.lokBotRng() * Math.PI * 2;
  const speed = power * (0.35 + w.lokBotRng() * 0.65);
  w.pickups.push({
    uid: uid(w), kind, x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * 0.7,
    value, bornAt: w.now, bounce: true, z: 10, vz: 160 + w.lokBotRng() * (kind === 'xp' ? 260 : 420),
  });
}

/** A tap at a world point. True when it landed on a Coin Pinata Bot (so the tap is used up and does not steer). */
export function tapLokBot(w: World, worldX: number, worldY: number): boolean {
  if (w.outcome !== 'running') return false;
  for (const bot of w.lokBots) {
    const def = LOK_BOTS_BY_ID[bot.defId];
    if (!def || (def.behavior !== 'pinata' && def.behavior !== 'thief') || bot.taps >= bot.need) continue;
    if (dist2(bot.x, bot.y - 10, worldX, worldY) > LOK_BOT_HIT_RADIUS * LOK_BOT_HIT_RADIUS) continue;
    bot.taps += 1;
    bot.tapPulseAt = w.now;
    w.lokBotTaps += 1;
    if (bot.taps < bot.need) {
      const coins = lokBotTapCoins(bot.taps - 1);
      for (let i = 0; i < coins; i += 1) pushBotCoin(w, bot.x, bot.y - 12, 'cred', 1, 150 + bot.taps * 8);
      spawnParticles(w, bot.x, bot.y - 12, '#fde047', 5 + Math.min(12, bot.taps), 110);
      w.popups.push({ x: bot.x, y: bot.y - 40, text: `${bot.taps}/${bot.need}`, color: '#fde047', bornAt: w.now, vy: 40 });
      pushSfx(w, 'pickupCred');
    } else {
      // The last tap: it bursts and it rains.
      for (let i = 0; i < (def.finalCoins ?? LOK_BOT_RAIN_COINS); i += 1) pushBotCoin(w, bot.x, bot.y - 12, 'cred', 1, 420);
      for (let i = 0; i < (def.finalGems ?? LOK_BOT_RAIN_GEMS); i += 1) pushBotCoin(w, bot.x, bot.y - 12, 'xp', 20, 260);
      spawnParticles(w, bot.x, bot.y - 12, '#fde047', 36, 260);
      w.popups.push({ x: bot.x, y: bot.y - 44, text: def.behavior === 'thief' ? 'BAG DROPPED!' : 'JACKPOT!', color: '#fde047', bornAt: w.now, vy: 50 });
      pushAlert(w, def.behavior === 'thief' ? 'HEIST FOILED!' : 'COIN PINATA BURST!');
      pushSfx(w, 'pickupCred');
      bot.leaveAt = w.now; // gone
    }
    return true;
  }
  return false;
}

function applyLokBuff(w: World, enemy: EnemyActor, kind: LokBotBuff) {
  const existing = w.lokBotBuffs.find((b) => b.uid === enemy.uid);
  if (existing) { existing.until = w.now + LOK_BOT_BUFF_MS; return; }
  if (w.lokBotBuffs.length >= LOK_BOT_MAX_BUFFED) return;
  if (kind === 'haste') enemy.speed *= 1.5;
  else if (kind === 'big') { enemy.radius *= 1.3; enemy.baseRadius = enemy.radius; }
  else if (kind === 'power') enemy.damage *= 1.5;
  else enemy.invisibleUntil = Math.max(enemy.invisibleUntil, w.now + LOK_BOT_BUFF_MS);
  w.lokBotBuffs.push({ uid: enemy.uid, kind, until: w.now + LOK_BOT_BUFF_MS });
  w.popups.push({ x: enemy.x, y: enemy.y - 22, text: kind.toUpperCase(), color: '#e879f9', bornAt: w.now, vy: 28 });
}

function expireLokBuffs(w: World) {
  for (let i = w.lokBotBuffs.length - 1; i >= 0; i -= 1) {
    const rec = w.lokBotBuffs[i]!;
    if (w.now < rec.until) continue;
    const enemy = w.enemies.find((e) => e.uid === rec.uid);
    if (enemy) {
      if (rec.kind === 'haste') enemy.speed /= 1.5;
      else if (rec.kind === 'big') { enemy.radius /= 1.3; enemy.baseRadius = enemy.radius; }
      else if (rec.kind === 'power') enemy.damage /= 1.5;
    }
    w.lokBotBuffs.splice(i, 1);
  }
}

function dropFromLokBot(w: World, bot: LokBotActor, def: LokBotDef) {
  if (def.behavior === 'bomb') {
    w.lokBotHazards.push({ x: bot.x, y: bot.y, kind: def.hazard ?? 'blast', bornAt: w.now, fuseAt: w.now + (def.fuseMs ?? 1200), radius: def.hazard === 'shock' ? 80 : 72 });
  } else if (def.behavior === 'poison-coin') {
    w.pickups.push({ uid: uid(w), kind: 'poison-coin', x: bot.x, y: bot.y, vx: 0, vy: 0, value: 12, bornAt: w.now });
  } else if (def.behavior === 'splash') {
    const buffs = def.buffs ?? ['haste'];
    const kind = buffs[Math.floor(w.lokBotRng() * buffs.length)]!;
    const live = w.enemies.filter((e) => e.hp > 0);
    if (live.length === 0) return;
    const target = live[Math.floor(w.lokBotRng() * live.length)]!;
    w.popups.push({ x: target.x, y: target.y - 30, text: 'SPLASH', color: '#e879f9', bornAt: w.now, vy: 26 });
    spawnParticles(w, target.x, target.y, '#e879f9', 10, 90);
    if (def.radiusForm) {
      for (const e of live) if (dist2(e.x, e.y, target.x, target.y) <= 130 * 130) applyLokBuff(w, e, kind);
    } else applyLokBuff(w, target, kind);
  }
}

function updateLokBots(w: World, dt: number) {
  if (w.outcome !== 'running') return;
  expireLokBuffs(w);

  // Spawn the planned bot once; one is on screen at a time.
  const plan = w.lokBotPlan;
  if (plan && w.now / 1000 >= plan.atSec && w.lokBots.length === 0) {
    w.lokBotPlan = null;
    const def = LOK_BOTS_BY_ID[plan.defId];
    if (def) {
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]] as const;
      const [dx, dy] = dirs[Math.floor(w.lokBotRng() * dirs.length)]!;
      const span = 1040;
      const sideJitter = (w.lokBotRng() - 0.5) * 300;
      const startX = w.player.x - dx * span / 2 - dy * sideJitter;
      const startY = w.player.y - dy * span / 2 + dx * sideJitter;
      const speed = span / def.crossSec;
      const [lo, hi] = def.tapsNeeded ?? [1, 1];
      const drops = def.drops ?? 0;
      w.lokBots.push({
        uid: uid(w), defId: def.id, x: startX, y: startY, vx: dx * speed, vy: dy * speed, facing: dx < 0 ? -1 : 1,
        bornAt: w.now, leaveAt: w.now + def.crossSec * 1000, taps: 0, need: lo + Math.floor(w.lokBotRng() * (hi - lo + 1)),
        tapPulseAt: -1e9, dropsLeft: drops, nextDropAt: w.now + (def.crossSec * 1000) / (drops + 1),
      });
      pushAlert(w, `${def.name.toUpperCase()} RUNNING THROUGH${def.behavior === 'pinata' || def.behavior === 'thief' ? ': TAP IT!' : ''}`);
    }
  }

  for (let i = w.lokBots.length - 1; i >= 0; i -= 1) {
    const bot = w.lokBots[i]!;
    const def = LOK_BOTS_BY_ID[bot.defId];
    if (!def || w.now >= bot.leaveAt) { w.lokBots.splice(i, 1); continue; }
    bot.x += bot.vx * dt;
    bot.y += bot.vy * dt;
    if (Math.abs(bot.vx) > 20) bot.facing = bot.vx < 0 ? -1 : 1;
    if (bot.dropsLeft > 0 && w.now >= bot.nextDropAt) {
      bot.dropsLeft -= 1;
      bot.nextDropAt = w.now + (def.crossSec * 1000) / ((def.drops ?? 1) + 1);
      dropFromLokBot(w, bot, def);
    }
  }

  // Timed drops: telegraphed by their ring, then they go off if the player is inside.
  for (let i = w.lokBotHazards.length - 1; i >= 0; i -= 1) {
    const h = w.lokBotHazards[i]!;
    if (w.now < h.fuseAt) continue;
    const p = w.player;
    spawnParticles(w, h.x, h.y, h.kind === 'shock' ? '#38bdf8' : '#f97316', 18, 200);
    if (dist2(h.x, h.y, p.x, p.y) <= (h.radius + p.radius) * (h.radius + p.radius)) {
      damagePlayer(w, h.kind === 'shock' ? 9 : 14, h.x, h.y, 'hazard');
      if (h.kind === 'shock') w.popups.push({ x: p.x, y: p.y - 24, text: 'ZAP', color: '#38bdf8', bornAt: w.now, vy: 30 });
    }
    w.lokBotHazards.splice(i, 1);
  }

  // Poison ticks until it wears off.
  if (w.now < w.lokPoison.until && w.now >= w.lokPoison.nextTickAt) {
    w.lokPoison.nextTickAt = w.now + 1000;
    damagePlayer(w, 3, w.player.x, w.player.y, 'hazard');
  }
}

/** An enemy that walks into a neutral hurts it. Neutrals are never targeted and never block. */
function hurtNeutral(w: World, actor: AmbientActor) {
  if (w.now < actor.hurtUntil) return;
  let touched = false;
  forEachNearby(w, actor.x, actor.y, 48, (enemy) => {
    // Units fighting for you never hurt anyone.
    if (!touched && !enemy.dying && !enemy.commanded && enemy.convertedUntil <= w.now && dist2(enemy.x, enemy.y, actor.x, actor.y) < (enemy.radius + 9) ** 2) touched = true;
  });
  if (!touched) return;
  actor.hp -= 1;
  actor.hurtUntil = w.now + NEUTRAL_HURT_COOLDOWN_MS;
  if (actor.hp > 0) {
    actor.anim = 'hurt';
    actor.animStartedAt = w.now;
    return;
  }
  actor.diedAt = w.now;
  actor.deathStyle = Math.floor(w.ambientRng() * 3);
  actor.anim = 'death';
  actor.animStartedAt = w.now;
  w.neutralsDied += 1;
  if (w.neutralsReplaced < NEUTRAL_REPLACE_CAP && w.ambientRng() < NEUTRAL_REPLACE_CHANCE) {
    w.neutralsReplaced += 1;
    w.neutralReplaceAt.push(w.now + NEUTRAL_REPLACE_DELAY_MS);
  }
}

/** The walk-along trails the player, cannot be hurt, and fires its own kind of help. */
function updateWalkAlong(w: World, dt: number) {
  const a = w.walkAlong;
  if (!a) return;
  const p = w.player;
  const tx = p.x - p.facing * 26;
  const ty = p.y - 4;
  const gap = Math.hypot(tx - a.x, ty - a.y);
  if (gap > 500) { a.x = tx; a.y = ty; }
  a.moving = gap > 4;
  if (a.moving) {
    const step = Math.min(1, dt * 5);
    if (Math.abs(tx - a.x) > 1) a.facing = tx > a.x ? 1 : -1;
    a.x += (tx - a.x) * step;
    a.y += (ty - a.y) * step;
  }
  const power = a.empowered ? EMPOWERED_MULT : 1;

  if (a.kindId === 'drifting-bubble') {
    const reach = 90 * power;
    forEachNearby(w, p.x, p.y, reach, (enemy) => {
      if (enemy.dying || dist2(enemy.x, enemy.y, p.x, p.y) > reach * reach) return;
      enemy.x -= enemy.vx * dt * 0.18 * power;
      enemy.y -= enemy.vy * dt * 0.18 * power;
    });
    return;
  }
  const def = walkAlongFor(a.kindId);
  if (!def || w.now < a.nextAt) return;
  if (a.kindId === 'bubble-duck') {
    if (a.shield) return;
    a.shield = true;
    spawnParticles(w, p.x, p.y, '#bae6fd', 10, 70);
    return;
  }
  a.nextAt = w.now + def.everyMs;
  if (a.kindId === 'frog') {
    const far = w.pickups
      .filter((item) => item.kind === 'xp' && dist2(item.x, item.y, p.x, p.y) > 120 * 120)
      .sort((m, n) => dist2(m.x, m.y, p.x, p.y) - dist2(n.x, n.y, p.x, p.y))
      .slice(0, Math.round(4 * power));
    for (const item of far) {
      spawnParticles(w, item.x, item.y, '#f9a8d4', 3, 40);
      item.x = p.x;
      item.y = p.y;
    }
  } else if (a.kindId === 'civilian') {
    if (p.hp >= p.maxHp) return;
    p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.08 * power);
    spawnParticles(w, p.x, p.y, '#86efac', 10, 60);
  } else if (a.kindId === 'cat') {
    const reach = 90 * power;
    forEachNearby(w, a.x, a.y, reach, (enemy) => {
      const dx = enemy.x - a.x;
      const dy = enemy.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      if (enemy.dying || len > reach) return;
      enemy.kx += (dx / len) * 240 * power;
      enemy.ky += (dy / len) * 240 * power;
    });
    spawnParticles(w, a.x, a.y, '#fde68a', 12, 110);
  }
}

function updateAmbient(w: World, dt: number) {
  if (ambientSuppressed(w)) return;

  // The opening crowd fills once; after a death only some are replaced, and they take a moment to run in.
  while (w.ambient.length + w.neutralsDied < AMBIENT_POPULATION) {
    w.ambient.push(spawnAmbientActor(w));
  }
  while (w.neutralReplaceAt.length && w.now >= w.neutralReplaceAt[0]!) {
    w.neutralReplaceAt.shift();
    w.ambient.push(spawnAmbientActor(w));
  }
  for (let i = w.ambient.length - 1; i >= 0; i -= 1) {
    const died = w.ambient[i]!.diedAt;
    if (died !== undefined && w.now - died > NEUTRAL_DEATH_MS) w.ambient.splice(i, 1);
  }

  const halfW = w.bounds.w / 2;
  const halfH = w.bounds.h / 2;

  for (const actor of w.ambient) {
    if (actor.diedAt !== undefined) continue;
    if (!w.safeHaven) hurtNeutral(w, actor);
    if (actor.diedAt !== undefined) continue;
    const kind = AMBIENT_KINDS.find((k) => k.id === actor.kindId) ?? AMBIENT_KINDS[0]!;
    const toPlayerX = actor.x - w.player.x;
    const toPlayerY = actor.y - w.player.y;
    const playerDistance = Math.hypot(toPlayerX, toPlayerY);

    // Endless streams outward forever, so anyone left far behind is reused.
    if (w.area.endless && playerDistance > AMBIENT_RECYCLE_DISTANCE) {
      Object.assign(actor, spawnAmbientActor(w), { uid: actor.uid });
      continue;
    }

    let dirX: number;
    let dirY: number;
    let speed: number;
    const fleeing = playerDistance < kind.fleeRadius;
    // They also scramble away from a close enemy, unless nothing can hurt them here.
    let threat: { x: number; y: number } | null = null;
    if (!w.safeHaven) {
      forEachNearby(w, actor.x, actor.y, 48, (enemy) => {
        if (!threat && !enemy.dying && !enemy.commanded && enemy.convertedUntil <= w.now && dist2(enemy.x, enemy.y, actor.x, actor.y) < 46 * 46) threat = { x: enemy.x, y: enemy.y };
      });
    }
    const from = threat as { x: number; y: number } | null;
    if (from) {
      const len = Math.hypot(actor.x - from.x, actor.y - from.y) || 1;
      dirX = (actor.x - from.x) / len;
      dirY = (actor.y - from.y) / len;
      speed = kind.speed * kind.fleeSpeedMult;
    } else if (fleeing) {
      const len = playerDistance || 1;
      dirX = toPlayerX / len;
      dirY = toPlayerY / len;
      speed = kind.speed * kind.fleeSpeedMult;
    } else {
      if (w.now >= actor.nextWanderAt) {
        const next = pickAmbientSpot(w);
        actor.targetX = next.x;
        actor.targetY = next.y;
        actor.nextWanderAt = w.now + ambientRange(w, 900, 4200);
      }
      const dx = actor.targetX - actor.x;
      const dy = actor.targetY - actor.y;
      const len = Math.hypot(dx, dy);
      if (len < 12) {
        actor.vx = 0;
        actor.vy = 0;
        if (actor.anim !== 'idle') {
          actor.anim = 'idle';
          actor.animStartedAt = w.now;
        }
        continue;
      }
      dirX = dx / len;
      dirY = dy / len;
      speed = kind.speed;
    }

    actor.vx = dirX * speed;
    actor.vy = dirY * speed;
    actor.x += actor.vx * dt;
    actor.y += actor.vy * dt;

    if (!w.area.endless) {
      actor.x = clamp(actor.x, -halfW + 10, halfW - 10);
      actor.y = clamp(actor.y, -halfH + 10, halfH - 10);
    }

    if (Math.abs(dirX) > 0.05) actor.facing = dirX > 0 ? 1 : -1;
    if (actor.anim !== 'walk') {
      actor.anim = 'walk';
      actor.animStartedAt = w.now;
    }
  }
}

function emitEnemyImpactBurst(
  w: World,
  source: EnemyActor,
  amount: number,
  color: string,
) {
  const radius = 58;
  const burstDamage = Math.max(1, Math.round(amount * 0.22));
  forEachNearby(w, source.x, source.y, radius + 30, (enemy) => {
    if (enemy === source || enemy.dying) return;
    const reach = radius + enemy.radius;
    if (dist2(enemy.x, enemy.y, source.x, source.y) > reach * reach) return;
    // Secondary hits deliberately use a shove, not the burst threshold, so
    // one impact cannot recursively duplicate its own reward chain.
    damageEnemy(w, enemy, burstDamage, 1, source.x, source.y, undefined, 1, undefined, source.lastDamageWeaponId);
  });
  w.effects.push({
    uid: uid(w),
    kind: 'nova',
    x: source.x,
    y: source.y,
    radius,
    angle: 0,
    spread: 0,
    bornAt: w.now,
    expiresAt: w.now + 240,
    color,
    damage: 0,
    impactIntensity: 0,
    hitUids: new Set(),
    followPlayer: false,
  });
  spawnParticles(w, source.x, source.y, color, 12, 150);
  w.popups.push({
    x: source.x,
    y: source.y + source.radius + 14,
    text: 'BURST',
    color: '#fff1a8',
    bornAt: w.now,
    vy: 30,
  });
  w.shake = Math.max(w.shake, 6);
}

export function damageEnemy(
  w: World,
  enemy: EnemyActor,
  amount: number,
  impactIntensity: ImpactIntensity,
  fromX: number,
  fromY: number,
  statusEffectId?: string,
  burstDepth = 0,
  /** LokSurvivorArena: which guest dealt this damage, if any -- see killEnemy. */
  killerId?: string,
  weaponId?: string,
) {
  if (enemy.dying) return;
  // Sector Command: this is the single choke point for player-caused damage,
  // so excluding captured units here is what makes them safe from *every*
  // weapon, splash and status path at once -- `nearestEnemy`'s filter only
  // stops them being aimed at. Their own mortality runs through
  // `advanceCommandedUnit`, which touches hp directly.
  if (enemy.commanded) return;
  // Wraiths can't be hurt while lurking invisible -- see oddity-arenas.md.
  if (w.now < enemy.invisibleUntil) return;
  // Commanders: a heavy shield while searching/re-locking -- still fully
  // visible and still able to contact-damage the player, just undamageable.
  if (w.now < enemy.shieldedUntil) return;
  // Zero Day: frozen "stone" enemies are untargetable by normal damage --
  // they're resolved directly via killEnemy() when thrown, not damageEnemy().
  if (w.now < enemy.frozenUntil) return;
  // Echo Wave: each hit comes back once, a second later, at half strength (never an echo of an echo).
  if (burstDepth === 0 && amount > 0 && w.now < w.twists.echoUntil && w.twists.echoes.length < TWIST_ECHO_MAX_PENDING) {
    w.twists.echoes.push({ uid: enemy.uid, at: w.now + TWIST_ECHO_DELAY_MS, amount: amount * 0.5, x: fromX, y: fromY });
  }
  const sourceWeaponId = weaponId ?? w.currentWeaponDamageId;
  if (statusEffectId) applyStatusEffect(w, enemy, statusEffectId, sourceWeaponId);

  let adjustedAmount = amount;
  if (enemy.def.behavior === 'phalanx') {
    const facingAngle = Math.atan2(w.player.y - enemy.y, w.player.x - enemy.x);
    const hitAngle = Math.atan2(fromY - enemy.y, fromX - enemy.x);
    let diff = Math.abs(hitAngle - facingAngle) % (Math.PI * 2);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff < Math.PI * 0.45) {
      adjustedAmount = Math.max(1, Math.round(amount * 0.3));
      spawnParticles(w, enemy.x, enemy.y, '#f59e0b', 3, 40);
    }
  }

  if (enemy.def.behavior === 'prism' && burstDepth === 0 && w.now >= enemy.chargeReadyAt) {
    enemy.chargeReadyAt = w.now + 900;
    const baseAngle = Math.atan2(enemy.y - fromY, enemy.x - fromX);
    for (let i = -1; i <= 1; i += 1) {
      const bAngle = baseAngle + i * 0.42;
      w.projectiles.push({
        uid: uid(w), x: enemy.x, y: enemy.y,
        vx: Math.cos(bAngle) * 160, vy: Math.sin(bAngle) * 160,
        radius: 6, damage: 4, impactIntensity: 0, fromPlayer: false, ownerDefId: enemy.defId,
        expiresAt: w.now + 2400, targetUid: null, turnRate: 0,
        color: '#06b6d4', trail: [], pierce: 0, hitUids: new Set(),
      });
    }
  }

  const isCrit = burstDepth === 0 && w.rng() < w.stats.crit;
  // Landing a hit on the beat is its own bonus, stacking with a rolled crit.
  const onBeat = burstDepth === 0 && isOnBeat(w);
  const beatBonus = onBeat ? ON_BEAT_CRIT_MULT : 1;
  const stealthBonus = w.now < w.stealthUntil ? 1 + (w.stealthConfig?.damageBonusPct ?? 0) : 1;
  const dealt = Math.max(1, Math.round((isCrit ? adjustedAmount * 2 : adjustedAmount) * beatBonus * stealthBonus));
  // Attribution follows the final damaging source. Clearing an absent source
  // prevents a later environmental hit from inheriting an older weapon's credit.
  enemy.lastDamageWeaponId = sourceWeaponId;
  if (sourceWeaponId && BEE_WEAPON_IDS.has(sourceWeaponId)) {
    enemy.beeHits = (enemy.beeHits ?? 0) + 1;
    enemy.lastBeeAt = w.now;
  }
  if (enemy.trainingDummyMode) {
    w.trainingDamage += dealt;
    w.trainingHits += 1;
    w.trainingLargestHit = Math.max(w.trainingLargestHit, dealt);
    if (isCrit) w.trainingCriticalHits += 1;
  }
  if (onBeat) w.onBeatHits += 1;
  pushSfx(w, isCrit ? 'critHit' : 'hit', onBeat);
  if (enemy.trainingDummyMode === 'infinite') {
    enemy.hp = enemy.maxHp;
  } else if (enemy.trainingDummyMode === 'nonlethal') {
    enemy.hp = Math.max(1, enemy.hp - dealt);
  } else {
    enemy.hp -= dealt;
  }
  // Sector Command: an enemy you have already worked into its capture window,
  // while standing next to it, must not evaporate to the next auto-fired shot.
  // Flooring it at 1 hp for the priming window is what turns "I killed it
  // before I could grab it" into a real choice. Missions only -- outside a
  // mission `sectorCommand` is null and this is dead code.
  if (w.sectorCommand && enemy.hp <= 0 && w.now < enemy.capturableUntil) {
    enemy.hp = 1;
  }
  enemy.hitFlashUntil = w.now + 90;

  if (w.stats.lifesteal > 0 && burstDepth === 0) {
    w.player.hp = clamp(w.player.hp + dealt * w.stats.lifesteal, 0, w.player.maxHp);
  }

  if (impactIntensity > 0) {
    const dx = enemy.x - fromX;
    const dy = enemy.y - fromY;
    const len = Math.hypot(dx, dy) || 1;
    const impulse = resolveImpactTravel(impactIntensity, enemy.mass, enemyImpactResistance(enemy));
    enemy.kx += (dx / len) * impulse;
    enemy.ky += (dy / len) * impulse;
  }

  const denseUnleashed = isDenseForQuality(w);
  if (w.damageNumberStyle === 'cascade') {
    pushCascadeNumber(w, enemy, dealt, isCrit, denseUnleashed);
  } else if (!denseUnleashed || isCrit || enemy.uid % 8 === 0) {
    w.popups.push({
      x: enemy.x + randRange(w.rng, -5, 5),
      y: enemy.y + enemy.radius + 10,
      text: isCrit ? `${dealt}!` : String(dealt),
      color: isCrit ? '#ff5c5c' : '#ffe8a3',
      bornAt: w.now,
      vy: isCrit ? 34 : 26,
    });
    const popupBudget = denseUnleashed ? 24 : 40;
    if (w.popups.length > popupBudget) w.popups.splice(0, w.popups.length - popupBudget);
  }

  if (impactIntensity >= 5 && burstDepth === 0) {
    emitEnemyImpactBurst(w, enemy, dealt, '#fff1a8');
  }

  if (enemy.hp <= 0 && !enemy.trainingDummyMode) {
    killEnemy(w, enemy, killerId);
  }
}

/**
 * Cascade damage numbers: a longer-lived number above the enemy that stacks
 * with that enemy's recent numbers and takes its color and size from the hit.
 * Decorative only. In a dense swarm only bigger hits, crits and a third of the
 * rest are shown so the screen still reads.
 */
function pushCascadeNumber(w: World, enemy: EnemyActor, dealt: number, isCrit: boolean, dense: boolean) {
  const tier = damageTier(dealt, isCrit);
  if (dense && !isCrit && tier < 3 && enemy.uid % 3 !== 0) return;
  let mine = 0;
  for (let i = w.popups.length - 1; i >= 0; i -= 1) {
    const older = w.popups[i]!;
    if (older.ownerUid !== enemy.uid) continue;
    mine += 1;
    if (mine >= CASCADE_STACK_PER_ENEMY) {
      w.popups.splice(i, 1);
    } else {
      older.y -= CASCADE_STACK_STEP;
    }
  }
  w.popups.push({
    x: enemy.x + randRange(w.rng, -6, 6),
    y: enemy.y - enemy.radius - 6,
    text: isCrit ? `${dealt}!` : String(dealt),
    color: DAMAGE_TIERS[tier]!.color,
    bornAt: w.now,
    vy: -30,
    tier,
    lifeMs: cascadeLifeMs(tier),
    ownerUid: enemy.uid,
  });
  const budget = dense ? 60 : 110;
  if (w.popups.length > budget) w.popups.splice(0, w.popups.length - budget);
}

/** Apply a metadata-defined effect, refreshing duration and stacking safely. */
function applyStatusEffect(w: World, enemy: EnemyActor, id: string, weaponId?: string) {
  const def = STATUS_EFFECTS_BY_ID[id];
  if (!def) return;
  const existing = enemy.activeEffects.find((effect) => effect.id === id);
  if (existing) {
    existing.expiresAt = Math.max(existing.expiresAt, w.now + def.durationMs);
    existing.stacks = Math.min(def.maxStacks, existing.stacks + 1);
    if (weaponId) existing.sourceWeaponId = weaponId;
    return;
  }
  enemy.activeEffects.push({ id, stacks: 1, appliedAt: w.now, expiresAt: w.now + def.durationMs, sourceWeaponId: weaponId });
}

function updateStatusEffects(w: World) {
  for (const enemy of w.enemies) {
    for (const effect of enemy.activeEffects) {
      if ((effect.id === 'burning' || effect.id === 'acid') && w.now >= (effect.nextTickAt ?? effect.appliedAt)) {
        const tick = effect.id === 'burning' ? 2 : 1;
        effect.nextTickAt = w.now + 520;
        damageEnemy(w, enemy, tick * effect.stacks, 0, enemy.x, enemy.y, undefined, 0, undefined, effect.sourceWeaponId);
      }
      if (effect.id === 'corrupted' && w.now >= (effect.nextTickAt ?? effect.appliedAt) && !enemy.dying && w.now >= enemy.frozenUntil) {
        effect.nextTickAt = w.now + 900;
        spawnParticles(w, enemy.x, enemy.y, '#ff2fd0', 6, 90);
        enemy.x += randRange(w.rng, -60, 60);
        enemy.y += randRange(w.rng, -60, 60);
        spawnParticles(w, enemy.x, enemy.y, '#ff2fd0', 6, 90);
      }
    }
    enemy.activeEffects = enemy.activeEffects.filter((effect) => effect.expiresAt > w.now);
  }
}

/** Ticks the player's active beacon/commander cone mark. Slow/chill are read
 *  directly off `playerConeMag` by updatePlayer's speed calc; burn/shock tick
 *  damage here on a 500ms cadence for as long as `playerConeUntil` holds,
 *  independent of whether the source cone is still touching the player. */
function updatePlayerConeEffects(w: World) {
  if (w.now >= w.playerConeUntil) {
    w.playerConeKind = null;
    return;
  }
  if ((w.playerConeKind === 'burn' || w.playerConeKind === 'shock') && w.now >= w.playerConeNextTickAt) {
    w.playerConeNextTickAt = w.now + 500;
    damagePlayer(w, w.playerConeMag, w.player.x, w.player.y);
    spawnParticles(w, w.player.x, w.player.y, coneEffectColor(w.playerConeKind), 3, 30);
  }
}

/** Free-roaming detector circles released by 'commander' enemies (see
 *  spawnEnemy). They wander toward a random point in the arena, forever
 *  re-targeting once close, and mark the player with their sticky cone
 *  effect on contact. Removed once their owning commander dies. */
function updateRoamingDetectors(w: World, dt: number) {
  if (w.roamingDetectors.length === 0) return;
  const ownerAlive = new Set(w.enemies.filter((e) => !e.dying).map((e) => e.uid));
  w.roamingDetectors = w.roamingDetectors.filter((d) => ownerAlive.has(d.ownerUid));
  const halfW = w.bounds.w / 2 - 40;
  const halfH = w.bounds.h / 2 - 40;
  for (const d of w.roamingDetectors) {
    const dx = d.targetX - d.x;
    const dy = d.targetY - d.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 24) {
      d.targetX = randRange(w.rng, -halfW, halfW);
      d.targetY = randRange(w.rng, -halfH, halfH);
    } else {
      d.x += (dx / dist) * d.speed * dt;
      d.y += (dy / dist) * d.speed * dt;
    }
    if (w.now < d.cooldownUntil) continue;
    const rdist = Math.hypot(w.player.x - d.x, w.player.y - d.y);
    if (rdist >= d.radius) continue;
    d.cooldownUntil = w.now + d.stickyMs + 800;
    if (d.effectKind === 'pull') {
      const pdx = w.player.x - d.x;
      const pdy = w.player.y - d.y;
      const plen = Math.hypot(pdx, pdy) || 1;
      // A single strong yank, not a continuous force -- the drone's contact is
      // one instant, unlike a beacon's cone which the player can stand inside.
      w.player.kx += (-pdx / plen) * 240;
      w.player.ky += (-pdy / plen) * 240;
      pushAlert(w, 'MARKED');
    } else {
      const mag = coneEffectMagnitude(d.effectKind, d.slowPct, d.tickDamagePerSec);
      applyConeMark(w, d.effectKind, mag, d.stickyMs);
    }
    if (w.now < w.stealthUntil) {
      w.stealthUntil = w.now;
      w.stealthReadyAt = Math.max(w.stealthReadyAt, w.now + 3000);
    }
  }
}

/** Shared by 'beacon' cones and commander drones so both read the same
 *  slow/chill/burn/shock magnitude out of a colorCone/commander trait. */
function coneEffectMagnitude(kind: 'slow' | 'chill' | 'burn' | 'shock', slowPct: number, tickDamagePerSec: number): number {
  if (kind === 'chill') return slowPct * 1.4;
  if (kind === 'slow') return slowPct;
  return tickDamagePerSec * 0.5;
}

/** Marks the player with a beacon/commander cone effect. Sticky effects hold
 *  for a flat duration regardless of range afterward; non-sticky ones just
 *  refresh a short rolling window while contact continues. */
function applyConeMark(w: World, kind: 'slow' | 'chill' | 'burn' | 'shock', mag: number, stickyMs: number | undefined) {
  w.playerConeUntil = w.now + (stickyMs ?? 260);
  if (w.playerConeKind !== kind) w.playerConeNextTickAt = w.now + 500;
  w.playerConeKind = kind;
  w.playerConeMag = mag;
  if (stickyMs) {
    pushAlert(w, 'MARKED');
    spawnParticles(w, w.player.x, w.player.y, coneEffectColor(kind), 14, 100);
  }
}

function coneEffectColor(kind: 'pull' | 'slow' | 'chill' | 'burn' | 'shock'): string {
  return kind === 'pull' ? '#f472b6'
    : kind === 'slow' ? '#38bdf8'
    : kind === 'chill' ? '#93c5fd'
    : kind === 'burn' ? '#fb923c'
    : '#a78bfa';
}

function statusSpeedMultiplier(enemy: EnemyActor): number {
  const effects = enemy.activeEffects;
  let multiplier = 1;
  for (let i = 0; i < effects.length; i += 1) {
    multiplier *= STATUS_EFFECTS_BY_ID[effects[i]!.id]?.speedMultiplier ?? 1;
  }
  return multiplier;
}

function quirkSurgeActive(w: World): boolean {
  if (!quirkSurgeScheduled(w.quirkSurgeMode, w.rngSeed)) return false;
  const start = quirkSurgeStart(w.rngSeed);
  return w.now >= start && w.now < start + QUIRK_SURGE_MS;
}

/** Quirk Surge: announces itself, lasts 20s, then pays out once if the player is still standing. */
function updateQuirkSurge(w: World) {
  if (w.outcome !== 'running' || !quirkSurgeScheduled(w.quirkSurgeMode, w.rngSeed)) return;
  const start = quirkSurgeStart(w.rngSeed);
  if (w.quirkSurgePhase === 0 && w.now >= start && w.now < start + QUIRK_SURGE_MS) {
    w.quirkSurgePhase = 1;
    pushAlert(w, `QUIRK SURGE! Every enemy is quirked for 20 seconds. ${QUIRK_SURGE_LORE.alertTail}`);
    pushSfx(w, 'ultimate');
    w.shake = Math.max(w.shake, 6);
  } else if (w.quirkSurgePhase === 1 && !w.quirkSurgeWarned && w.now >= start + QUIRK_SURGE_MS - 10_000 && w.now < start + QUIRK_SURGE_MS) {
    w.quirkSurgeWarned = true;
    pushAlert(w, 'SURGE ENDS IN 10');
  } else if (w.quirkSurgePhase === 1 && w.now >= start + QUIRK_SURGE_MS) {
    w.quirkSurgePhase = 2;
    pushAlert(w, 'SURGE SURVIVED! Bonus drop');
    const p = w.player;
    w.pickups.push({ uid: uid(w), kind: 'health', x: p.x + 30, y: p.y, vx: 0, vy: 0, value: 35, bornAt: w.now });
    w.pickups.push({ uid: uid(w), kind: 'cred', x: p.x - 30, y: p.y, vx: 0, vy: 0, value: 60, bornAt: w.now });
    w.pickups.push({ uid: uid(w), kind: 'prism-quartz', x: p.x, y: p.y + 30, vx: 0, vy: 0, value: 1, bornAt: w.now });
  }
}

/** Inside a live Relay storm's static the player moves slower; everywhere else this is 1. */
function relayStormSlow(w: World): number {
  const re = w.runEvents;
  if (re.phase !== 'active' || re.schedule[re.index]?.id !== 'relay-storm') return 1;
  return Math.hypot(w.player.x - re.x, w.player.y - re.y) <= RELAY_STORM_RADIUS ? RELAY_STORM_SLOW : 1;
}

/** Enemy defs a beat may use: this area's own non-boss wave enemies. */
function runEventEnemyPool(w: World): EnemyDef[] {
  const defs: EnemyDef[] = [];
  for (const wave of w.area.waves) {
    const def = getEnemy(wave.enemyId);
    if (def.family === 'Boss' || def.sizeClass === 'giant' || defs.includes(def)) continue;
    defs.push(def);
  }
  return defs;
}

/** Keeps a beat's world point inside a walled arena (endless streets have no walls). */
function runEventPoint(w: World, x: number, y: number): { x: number; y: number } {
  if (w.area.endless) return { x, y };
  const hw = w.bounds.w / 2 - 40;
  const hh = w.bounds.h / 2 - 40;
  return { x: clamp(x, -hw, hw), y: clamp(y, -hh, hh) };
}

/**
 * One shock of a Tremor: shoves enemies and movable props away from the epicenter and
 * staggers them (no contact damage for a moment). It deals no damage itself, so it can
 * never create a kill, XP or loot through a side door -- see impact-physics.md.
 */
function tremorPulse(w: World) {
  const re = w.runEvents;
  const radius = 420;
  for (const enemy of w.enemies) {
    if (enemy.dying || enemy.def.family === 'Boss') continue;
    const dx = enemy.x - re.x;
    const dy = enemy.y - re.y;
    const distance = Math.hypot(dx, dy);
    if (distance > radius) continue;
    const length = distance || 1;
    const force = 220 * Math.max(0.25, 1 - distance / radius) / Math.max(0.6, enemy.mass);
    enemy.kx += (dx / length) * force;
    enemy.ky += (dy / length) * force;
    enemy.contactReadyAt = Math.max(enemy.contactReadyAt, w.now + 650);
  }
  for (const b of w.breakables) {
    if (b.broken || !b.movable) continue;
    const dx = b.x - re.x;
    const dy = b.y - re.y;
    const distance = Math.hypot(dx, dy);
    if (distance > radius) continue;
    const length = distance || 1;
    b.vx += (dx / length) * 120 / Math.max(1, b.mass);
    b.vy += (dy / length) * 120 / Math.max(1, b.mass);
  }
  spawnParticles(w, re.x, re.y, '#a8a29e', 14, 130);
  w.shake = Math.max(w.shake, 7);
  pushSfx(w, 'ultimate');
}

/**
 * Director beats: warn, run, pay out once. Modelled on the Quirk Surge -- optional,
 * seeded, and if the run ends mid-beat nothing is paid. Never consumes `w.rng` for the
 * schedule; positions use it only once a beat is already live.
 */
function updateRunEvents(w: World) {
  const re = w.runEvents;
  if (w.outcome !== 'running') return;
  const next = re.schedule[re.index];
  if (!next) return;
  const def = RUN_EVENTS_BY_ID[next.id];
  const p = w.player;
  if (re.phase === 'wait') {
    if (w.now < next.startMs) return;
    re.phase = 'warn';
    re.phaseAt = w.now;
    const angle = w.rng() * Math.PI * 2;
    re.dirX = Math.cos(angle);
    re.dirY = Math.sin(angle);
    if (def.id === 'supply-drop') {
      const spot = runEventPoint(w, p.x + re.dirX * 240, p.y + re.dirY * 240);
      re.x = spot.x;
      re.y = spot.y;
    } else if (def.id === 'relay-storm') {
      const spot = runEventPoint(w, p.x + re.dirX * 340, p.y + re.dirY * 340);
      re.x = spot.x;
      re.y = spot.y;
      re.zoneMs = 0;
    } else if (def.id === 'block-party') {
      const spot = runEventPoint(w, p.x + re.dirX * 150, p.y + re.dirY * 150);
      re.x = spot.x;
      re.y = spot.y;
      re.zoneMs = 0;
    } else if (def.id === 'tremor') {
      const spot = runEventPoint(w, p.x + re.dirX * 160, p.y + re.dirY * 160);
      re.x = spot.x;
      re.y = spot.y;
      re.pulses = 0;
    } else {
      re.x = p.x;
      re.y = p.y;
    }
    pushAlert(w, def.warnText);
    pushSfx(w, 'ultimate');
    return;
  }
  if (re.phase === 'warn') {
    if (w.now < re.phaseAt + def.warnMs) return;
    re.phase = 'active';
    re.phaseAt = w.now;
    const pool = runEventEnemyPool(w);
    if (def.id === 'supply-drop') {
      w.pickups.push({ uid: uid(w), kind: 'health', x: re.x - 24, y: re.y, vx: 0, vy: 0, value: 40, bornAt: w.now });
      w.pickups.push({ uid: uid(w), kind: 'cred', x: re.x + 24, y: re.y, vx: 0, vy: 0, value: 80, bornAt: w.now });
      w.pickups.push({ uid: uid(w), kind: 'prism-quartz', x: re.x, y: re.y + 24, vx: 0, vy: 0, value: 1, bornAt: w.now });
      w.pickups.push({ uid: uid(w), kind: 'magnet-coil', x: re.x, y: re.y - 24, vx: 0, vy: 0, value: 1, bornAt: w.now });
      spawnParticles(w, re.x, re.y, '#fde047', 18, 140);
      w.shake = Math.max(w.shake, 4);
      // Greed has a price: a small guard ring spawns around the crate.
      for (let i = 0; i < 4 && pool.length > 0; i += 1) {
        const a = (Math.PI * 2 * i) / 4 + 0.4;
        const at = runEventPoint(w, re.x + Math.cos(a) * 70, re.y + Math.sin(a) * 70);
        spawnEnemy(w, pool[i % pool.length]!, 1, at);
      }
    } else if (def.id === 'blackout') {
      // Under the dark, a few extra stalkers creep in from the edge of what you can see.
      for (let i = 0; i < BLACKOUT_STALKERS && pool.length > 0; i += 1) {
        const a = re.dirX !== 0 || re.dirY !== 0 ? Math.atan2(re.dirY, re.dirX) + (Math.PI * 2 * i) / BLACKOUT_STALKERS : (Math.PI * 2 * i) / BLACKOUT_STALKERS;
        const at = runEventPoint(w, p.x + Math.cos(a) * 340, p.y + Math.sin(a) * 340);
        spawnEnemy(w, pool[i % pool.length]!, 1, at);
      }
      w.shake = Math.max(w.shake, 3);
    } else if (def.id === 'relay-storm') {
      re.lastAt = w.now;
      spawnParticles(w, re.x, re.y, '#a5b4fc', 16, 120);
    } else if (def.id === 'block-party') {
      re.lastAt = w.now;
      spawnParticles(w, re.x, re.y, '#f0abfc', 18, 120);
      const host = ALLIES_BY_ID[w.callIns.roster[0] ?? ''];
      if (host) pushAlert(w, `${host.name} brought the speakers`);
    } else if (def.id === 'tremor') {
      tremorPulse(w);
      re.pulses = 1;
    } else if (pool.length > 0) {
      // A wall of runners crosses the screen; a gap is left where the player stood at the warning.
      const perpX = -re.dirY;
      const perpY = re.dirX;
      const speed = 320;
      const gap = 56;
      let placed = 0;
      for (let i = -5; i <= 5 && placed < 10; i += 1) {
        const lateral = i * 34;
        if (Math.abs(lateral) < gap) continue;
        const startX = re.x + perpX * lateral - re.dirX * 480;
        const startY = re.y + perpY * lateral - re.dirY * 480;
        const at = runEventPoint(w, startX, startY);
        const before = w.enemies.length;
        spawnEnemy(w, pool[placed % pool.length]!, 1, at);
        const spawned = w.enemies[w.enemies.length - 1];
        if (spawned && w.enemies.length > before) {
          spawned.stampede = { until: w.now + def.activeMs, vx: re.dirX * speed, vy: re.dirY * speed };
        }
        placed += 1;
      }
      w.shake = Math.max(w.shake, 5);
    }
    return;
  }
  if (def.id === 'relay-storm') {
    const elapsed = w.now - re.lastAt;
    re.lastAt = w.now;
    // The field creeps toward you; spend too long inside and it keeps what it was hiding.
    const dx = p.x - re.x;
    const dy = p.y - re.y;
    const dist = Math.hypot(dx, dy) || 1;
    const step = (RELAY_STORM_DRIFT_PX_PER_SEC * elapsed) / 1000;
    re.x += (dx / dist) * Math.min(step, dist);
    re.y += (dy / dist) * Math.min(step, dist);
    if (Math.hypot(p.x - re.x, p.y - re.y) <= RELAY_STORM_RADIUS) re.zoneMs += elapsed;
  }
  if (def.id === 'block-party') {
    const elapsed = w.now - re.lastAt;
    re.lastAt = w.now;
    if (Math.hypot(p.x - re.x, p.y - re.y) <= BLOCK_PARTY_RADIUS) {
      re.zoneMs += elapsed;
      // The party buff: faster weapons while inside, and a slow trickle of health.
      w.rootglassUntil = Math.max(w.rootglassUntil, w.now + 500);
      p.hp = Math.min(p.maxHp, p.hp + (p.maxHp * 0.01 * elapsed) / 1000);
    }
  }
  if (def.id === 'tremor' && re.pulses < 4 && w.now >= re.phaseAt + re.pulses * 700) {
    tremorPulse(w);
    re.pulses += 1;
  }
  if (w.now >= re.phaseAt + def.activeMs) {
    if (def.id === 'blackout') {
      w.pickups.push({ uid: uid(w), kind: 'cred', x: p.x - 24, y: p.y, vx: 0, vy: 0, value: 100, bornAt: w.now });
      // Came through the dark without being touched: a rare crystal as well.
      if (p.lastDamageAt < re.phaseAt) w.pickups.push({ uid: uid(w), kind: 'prism-quartz', x: p.x + 24, y: p.y, vx: 0, vy: 0, value: 1, bornAt: w.now });
    }
    if (def.id === 'relay-storm' && re.zoneMs <= RELAY_STORM_MAX_INSIDE_MS) {
      // The crate the static was sitting on, left where it ended.
      w.pickups.push({ uid: uid(w), kind: 'health', x: p.x - 26, y: p.y, vx: 0, vy: 0, value: 40, bornAt: w.now });
      w.pickups.push({ uid: uid(w), kind: 'cred', x: p.x + 26, y: p.y, vx: 0, vy: 0, value: 150, bornAt: w.now });
      w.pickups.push({ uid: uid(w), kind: 'prism-quartz', x: p.x, y: p.y + 26, vx: 0, vy: 0, value: 1, bornAt: w.now });
    }
    if (def.id === 'block-party' && re.zoneMs >= BLOCK_PARTY_NEEDED_MS) {
      // Danced long enough: a thank-you from the neighbourhood.
      w.pickups.push({ uid: uid(w), kind: 'cred', x: re.x - 20, y: re.y, vx: 0, vy: 0, value: 120, bornAt: w.now });
      w.pickups.push({ uid: uid(w), kind: 'magnet-coil', x: re.x + 20, y: re.y, vx: 0, vy: 0, value: 1, bornAt: w.now });
    }
    if (def.id === 'tremor') {
      // A breather after the shaking: one heart where it centred.
      w.pickups.push({ uid: uid(w), kind: 'health', x: re.x, y: re.y, vx: 0, vy: 0, value: 30, bornAt: w.now });
    }
    re.survived.push(def.id);
    re.index += 1;
    re.phase = 'wait';
    pushAlert(w, def.doneText);
  }
}

/** Guards the taken Volatile quirk so its bursts cannot chain into each other. */
let quirkBurstActive = false;

function killEnemy(w: World, enemy: EnemyActor, killerId?: string) {
  if (enemy.dying) return;
  if (w.effectMotionEnabled && !enemy.falling && w.corpses.length < MAX_STYLED_DEATHS) {
    enemy.deathStyle = pickDeathStyle(enemy.lastDamageWeaponId, enemy.beeHits ?? 0, enemy.uid * 31 + w.rngSeed);
    w.corpses.push({
      uid: enemy.uid, style: enemy.deathStyle, at: w.now, def: enemy.def,
      x: enemy.x, y: enemy.y, facing: enemy.facing, sizeRatio: enemy.radius / enemy.baseRadius,
    });
  }
  enemy.dying = true;
  // Effects do not linger on a defeated actor or leak into later snapshots.
  enemy.activeEffects = [];
  enemy.deathAt = w.now;
  enemy.anim = 'death';
  enemy.animStartedAt = w.now;
  w.kills += 1;
  w.killsByEnemy[enemy.defId] = (w.killsByEnemy[enemy.defId] ?? 0) + 1;
  if (w.now < w.twists.gambleUntil && w.twists.gambleCoins < TWIST_GAMBLE_COIN_CAP) {
    // Double or nothing: tougher enemies, and what they drop is doubled (capped for the run).
    const extra = Math.max(1, Math.round(enemy.xp / 3));
    w.twists.gambleCoins += extra * 2;
    for (let i = 0; i < 2; i += 1) w.pickups.push({ uid: uid(w), kind: 'cred', x: enemy.x, y: enemy.y, vx: randRange(w.rng, -60, 60), vy: randRange(w.rng, -60, 60), value: extra, bornAt: w.now });
  }
  if (enemy.wanted) {
    for (let i = 0; i < 24; i += 1) pushBotCoin(w, enemy.x, enemy.y, 'cred', 2, 260);
    pushBotCoin(w, enemy.x, enemy.y, 'xp', 25, 200);
    w.popups.push({ x: enemy.x, y: enemy.y - 30, text: 'WANTED DOWN', color: '#f87171', bornAt: w.now, vy: 44 });
    pushAlert(w, 'WANTED TARGET DOWN');
    w.twists.wantedEnemy = null;
  }
  if (enemy.lastDamageWeaponId) w.weaponKills[enemy.lastDamageWeaponId] = (w.weaponKills[enemy.lastDamageWeaponId] ?? 0) + 1;
  if (enemy.quirk) w.killsByQuirk[enemy.quirk] = (w.killsByQuirk[enemy.quirk] ?? 0) + 1;
  if (w.millionHorde) w.millionHorde.defeatedPopulation += 1;
  // LokSurvivorArena: a guest kill also counts toward `kills`/`killsByEnemy`
  // above (so campaign-style read models keep working unmodified) *and*
  // toward its own attributed counter for the arena scoreboard.
  if (killerId) w.guestKills[killerId] = (w.guestKills[killerId] ?? 0) + 1;
  pushSfx(w, enemy.def.family === 'Boss' ? 'bossKill' : 'kill');
  spawnParticles(w, enemy.x, enemy.y + enemy.radius, enemy.def.palette.accent, 8, 110);

  if (w.director.phase === 'active' && enemy.uid === w.director.bossUid) {
    w.director.phase = 'resolved';
    w.director.victorious = true;
    const director = DIRECTORS.find((d) => d.id === w.director.activeDirectorId);
    if (director) {
      pushAlert(w, director.victoryText);
      w.shake = Math.max(w.shake, 14);
    }
  }

  // Digi-Wolf: "defeat-then-recruit" -- a real chance at the fixed Digi-Wolf
  // LokPet variant, not a guarantee. No live capture mechanic (see
  // .agents/memory/grpd-station.md).
  if (enemy.defId === 'digi-wolf' && w.rng() < 0.7) {
    const pet = rollLokPet(w.rng, { fixedVariantId: 'digi-wolf' });
    spawnLokPet(w, pet);
    pushAlert(w, `${pet.name} follows you home`);
  }

  // Data-Gobs are feeding, not hunting. Driving one off releases the loose
  // packets it swallowed and briefly patches nearby exposed world objects.
  if (enemy.def.faction === 'Data Goblins') {
    for (const prop of w.breakables) {
      if (prop.broken || dist2(prop.x, prop.y, enemy.x, enemy.y) > 180 * 180) continue;
      prop.rawDataBreakage = Math.max(0, prop.rawDataBreakage - 0.14);
    }
    w.popups.push({ x: enemy.x, y: enemy.y - 18, text: 'DATA PATCH', color: '#86efac', bornAt: w.now, vy: 26 });
  }

  // Loot. Coin Mayhem turns the experience gem into a shower of flying coins.
  if (w.area.coinMayhem) {
    const coins = 3 + Math.floor(w.rng() * 3);
    for (let i = 0; i < coins; i += 1) {
      const angle = w.rng() * Math.PI * 2;
      const speed = randRange(w.rng, 70, 190);
      w.pickups.push({ uid: uid(w), kind: 'cred', x: enemy.x, y: enemy.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, value: Math.max(1, Math.round(enemy.xp / 3)), bornAt: w.now });
    }
  } else
  w.pickups.push({
    uid: uid(w),
    kind: 'xp',
    x: enemy.x,
    y: enemy.y,
    vx: randRange(w.rng, -40, 40),
    vy: randRange(w.rng, -40, 40),
    value: enemy.xp,
    bornAt: w.now,
  });

  // Bionic Cluck Protocol: Digital Russel's mutiny transmutes fallen bots into restorative kinetic eggs
  if ((w.modifiers.bionicCluckProtocol || w.character.id === 'cluck-616') && w.rng() < 0.28) {
    w.pickups.push({
      uid: uid(w),
      kind: 'health',
      x: enemy.x + randRange(w.rng, -15, 15),
      y: enemy.y + randRange(w.rng, -15, 15),
      vx: randRange(w.rng, -25, 25),
      vy: randRange(w.rng, -25, 25),
      value: 28,
      bornAt: w.now,
    });
    spawnParticles(w, enemy.x, enemy.y, '#facc15', 6, 90);
    w.popups.push({ x: enemy.x, y: enemy.y - 14, text: 'CLUCK EGG', color: '#facc15', bornAt: w.now, vy: 28 });
  }

  const roll = w.rng();
  if (roll < 0.045) {
    w.pickups.push({
      uid: uid(w), kind: 'health', x: enemy.x, y: enemy.y,
      vx: randRange(w.rng, -30, 30), vy: randRange(w.rng, -30, 30),
      value: 22, bornAt: w.now,
    });
  } else if (roll < 0.11) {
    w.pickups.push({
      uid: uid(w), kind: 'cred', x: enemy.x, y: enemy.y,
      vx: randRange(w.rng, -30, 30), vy: randRange(w.rng, -30, 30),
      value: Math.max(1, Math.round(enemy.xp / 2)), bornAt: w.now,
    });
  } else if (roll < 0.125) {
    w.pickups.push({
      uid: uid(w), kind: 'sweep', x: enemy.x, y: enemy.y,
      vx: 0, vy: 0, value: 0, bornAt: w.now,
    });
  }

  if (w.enemyQuirks.taken.size > 0) {
    if (w.enemyQuirks.taken.has('gilded') && w.rng() < 0.12) {
      w.pickups.push({
        uid: uid(w), kind: 'cred', x: enemy.x, y: enemy.y,
        vx: randRange(w.rng, -30, 30), vy: randRange(w.rng, -30, 30),
        value: Math.max(2, Math.round(enemy.xp / 2)), bornAt: w.now,
      });
    }
    if (w.enemyQuirks.taken.has('volatile') && !quirkBurstActive) {
      quirkBurstActive = true;
      try {
        spawnParticles(w, enemy.x, enemy.y, '#f87171', 8, 90);
        for (const other of [...w.enemies]) {
          if (other === enemy || other.dying) continue;
          if (dist2(other.x, other.y, enemy.x, enemy.y) <= 90 * 90) damageEnemy(w, other, 14, 1, enemy.x, enemy.y, undefined, 1);
        }
      } finally {
        quirkBurstActive = false;
      }
    }
  }
  if (enemy.quirk === 'gilded') {
    for (let coin = 0; coin < 3; coin += 1) {
      w.pickups.push({
        uid: uid(w), kind: 'cred', x: enemy.x + randRange(w.rng, -18, 18), y: enemy.y + randRange(w.rng, -18, 18),
        vx: randRange(w.rng, -34, 34), vy: randRange(w.rng, -34, 34),
        value: Math.max(2, Math.round(enemy.xp / 2)), bornAt: w.now,
      });
    }
    w.popups.push({ x: enemy.x, y: enemy.y - 16, text: 'GILDED', color: '#facc15', bornAt: w.now, vy: 28 });
  }
  if (enemy.quirk === 'volatile' && canSpawnEnemyEffect(w)) {
    w.effects.push({
      uid: uid(w), kind: 'ring', x: enemy.x, y: enemy.y, radius: 84, angle: 0, spread: Math.PI * 2,
      bornAt: w.now + 450, expiresAt: w.now + 800, color: '#f87171', damage: 12, impactIntensity: 1,
      hitUids: new Set(), followPlayer: false,
    });
  }
  for (const drop of enemy.def.drops ?? []) {
    if (w.rng() >= drop.chance) continue;
    w.pickups.push({
      uid: uid(w), kind: drop.kind,
      x: enemy.x + randRange(w.rng, -16, 16), y: enemy.y + randRange(w.rng, -16, 16),
      vx: randRange(w.rng, -28, 28), vy: randRange(w.rng, -28, 28),
      value: drop.value ?? (drop.kind === 'cred' ? Math.max(1, Math.round(enemy.xp / 2)) : drop.kind === 'health' ? 22 : 1),
      bornAt: w.now,
    });
  }
  if (enemy.def.deathBurst && canSpawnEnemyEffect(w)) {
    w.effects.push({
      uid: uid(w), kind: 'ring', x: enemy.x, y: enemy.y, radius: enemy.def.deathBurst.radius, angle: 0, spread: Math.PI * 2,
      bornAt: w.now + 450, expiresAt: w.now + 800, color: enemy.def.palette.accent, damage: enemy.def.deathBurst.damage, impactIntensity: 1,
      hitUids: new Set(), followPlayer: false,
    });
    spawnParticles(w, enemy.x, enemy.y, enemy.def.palette.glow, 8, 70);
  }

  const collector = w.character.lokPetCollector;
  const packChance = 0.0015 + (collector?.floorPackChance ?? 0) + w.cardEffects.packDropBonus;
  if (enemy.def.family !== 'Boss' && w.rng() < packChance) {
    w.pickups.push({ uid: uid(w), kind: 'card-pack', x: enemy.x, y: enemy.y, vx: randRange(w.rng, -24, 24), vy: randRange(w.rng, -24, 24), value: 1, bornAt: w.now });
    pushAlert(w, collector ? `${collector.rank} found a floor Lock Pack` : 'Lock Pack dropped');
  }

  // Veteran enemy system drop rewards
  if (enemy.isVeteran) {
    const vMaterials: Array<'silicon-alloy' | 'phosphor-ore' | 'cyber-resin' | 'prism-quartz'> = [
      'silicon-alloy',
      'phosphor-ore',
      'cyber-resin',
      w.rng() < 0.25 ? 'prism-quartz' : 'silicon-alloy',
    ];
    const mat = vMaterials[Math.floor(w.rng() * vMaterials.length)]!;
    w.pickups.push({
      uid: uid(w),
      kind: mat,
      x: enemy.x + randRange(w.rng, -15, 15),
      y: enemy.y + randRange(w.rng, -15, 15),
      vx: randRange(w.rng, -20, 20),
      vy: randRange(w.rng, -20, 20),
      value: 1,
      bornAt: w.now,
    });
    w.popups.push({
      x: enemy.x,
      y: enemy.y - 25,
      text: `VETERAN SLAIN! +${enemy.veteranAffix?.toUpperCase() ?? 'ELITE'}`,
      color: '#fbbf24',
      bornAt: w.now,
      vy: 35,
    });
    // Chance for specialized chest
    if (w.rng() < 0.3) {
      const chestKinds: Array<'glitch-cache' | 'relic-vault-chest' | 'firefly-amber-chest'> = [
        'glitch-cache',
        'relic-vault-chest',
        'firefly-amber-chest',
      ];
      w.pickups.push({
        uid: uid(w),
        kind: chestKinds[Math.floor(w.rng() * chestKinds.length)]!,
        x: enemy.x,
        y: enemy.y,
        vx: 0,
        vy: 0,
        value: 1,
        bornAt: w.now,
      });
    }
  }

  // Firefly Wranglers and Firefly Miners drop Phosphor Ore
  if ((enemy.defId === 'firefly-miner' || enemy.def.faction === 'Firefly Wranglers') && w.rng() < 0.65) {
    w.pickups.push({
      uid: uid(w),
      kind: 'phosphor-ore',
      x: enemy.x,
      y: enemy.y,
      vx: randRange(w.rng, -25, 25),
      vy: randRange(w.rng, -25, 25),
      value: 1,
      bornAt: w.now,
    });
  }

  // Firefly Pyro Duelist drops rich rewards
  if (enemy.defId === 'firefly-pyro-duelist') {
    w.pickups.push({
      uid: uid(w),
      kind: 'firefly-amber-chest',
      x: enemy.x - 20,
      y: enemy.y,
      vx: 0,
      vy: 0,
      value: 1,
      bornAt: w.now,
    });
    w.pickups.push({
      uid: uid(w),
      kind: 'prism-quartz',
      x: enemy.x + 20,
      y: enemy.y,
      vx: 0,
      vy: 0,
      value: 1,
      bornAt: w.now,
    });
    w.pickups.push({
      uid: uid(w),
      kind: 'water-flask',
      x: enemy.x,
      y: enemy.y + 20,
      vx: 0,
      vy: 0,
      value: 1,
      bornAt: w.now,
    });
    pushAlert(w, 'PYRO-DUELIST DOWN — AMBER CHEST SECURED');
  }

  if (enemy.def.family === 'Boss') {
    if (w.endless?.inDungeon && w.endless.dungeonRoom === 3) {
      w.endless.dungeonBossDefeated = true;
      if (w.endless.dungeonChest) w.endless.dungeonChest.unlocked = true;
      pushAlert(w, 'BOSS DOWN — multi-reward chest unlocked');
    }
    pushAlert(w, `${enemy.def.name} is down`);
    w.shake = Math.max(w.shake, 20);
    for (let i = 0; i < 6; i += 1) {
      w.pickups.push({
        uid: uid(w), kind: 'cred', x: enemy.x + randRange(w.rng, -30, 30),
        y: enemy.y + randRange(w.rng, -30, 30), vx: 0, vy: 0, value: 20, bornAt: w.now,
      });
    }
    // Guaranteed loot box on boss kill.
    spawnLootBox(w, enemy.x, enemy.y);
    pushAlert(w, 'Blue box dropped');
    return;
  }

  // Milestone loot boxes at specific kill counts.
  for (const milestone of LOOT_BOX_MILESTONES) {
    if (w.kills === milestone && !w.lootBoxMilestonesHit.has(milestone)) {
      w.lootBoxMilestonesHit.add(milestone);
      spawnLootBox(w, enemy.x, enemy.y);
      pushAlert(w, `${milestone} down — blue box dropped`);
      break;
    }
  }
}

function triggerBellShock(w: World) {
  if (w.activeCrewRumor?.rumorId !== 'bell-shock' || w.rumorTriggered) return;
  w.rumorTriggered = true;
  w.rumorTriggeredAt = w.now;
  w.rumorOutcome = 'Bell Shock shoved nearby threats away on first contact.';
  const radius = 132;
  for (const enemy of w.enemies) {
    if (enemy.dying) continue;
    const dx = enemy.x - w.player.x;
    const dy = enemy.y - w.player.y;
    const distance = Math.hypot(dx, dy);
    if (distance > radius + enemy.radius) continue;
    const length = distance || 1;
    const force = 260 * Math.max(0.35, 1 - distance / (radius + enemy.radius));
    enemy.kx += (dx / length) * force;
    enemy.ky += (dy / length) * force;
  }
  w.effects.push({
    uid: uid(w),
    kind: 'nova',
    x: w.player.x,
    y: w.player.y,
    radius,
    angle: 0,
    spread: 0,
    bornAt: w.now,
    expiresAt: w.now + 260,
    color: '#fbbf24',
    damage: 0,
    impactIntensity: 0,
    hitUids: new Set(),
    followPlayer: false,
  });
  spawnParticles(w, w.player.x, w.player.y, '#fbbf24', 16, 150);
  w.shake = Math.max(w.shake, 9);
  pushAlert(w, 'RUMOR — BELL SHOCK');
}

function damagePlayer(
  w: World,
  amount: number,
  fromX: number,
  fromY: number,
  source: 'contact' | 'hazard' = 'hazard',
  byEnemyId?: string,
) {
  const p = w.player;
  if (p.falling || w.outcome !== 'running') return;
  if (w.now < p.invulnUntil) return;
  if (w.stealthConfig?.fullInvisible && w.now < w.stealthUntil) return;
  if (ultActive(w) && w.character.ultimate.effect.invulnerable) return;
  if (powerStateActive(w, 'gilded')) return;
  const taken = w.enemyQuirks.taken;
  if (taken.size > 0) {
    if (taken.has('flicker') && (w.now / 1000) % 4 < 0.5) return;
    if (taken.has('jitterbug') && quirkHash(w.rngSeed, Math.floor(w.now / 16), 9) < 0.08) {
      w.popups.push({ x: p.x, y: p.y - 18, text: 'MISS', color: '#fde047', bornAt: w.now, vy: 26 });
      return;
    }
    if (taken.has('spawn-shield') && w.now >= w.quirkShieldReadyAt) {
      w.quirkShieldReadyAt = w.now + 15000;
      p.invulnUntil = w.now + 400;
      w.popups.push({ x: p.x, y: p.y - 18, text: 'SHIELD', color: '#93c5fd', bornAt: w.now, vy: 26 });
      spawnParticles(w, p.x, p.y, '#93c5fd', 8, 80);
      return;
    }
  }

  if (w.walkAlong?.shield) {
    w.walkAlong.shield = false;
    // Empowered recharges 1.5x faster.
    w.walkAlong.nextAt = w.now + 25000 / (w.walkAlong.empowered ? EMPOWERED_MULT : 1);
    p.invulnUntil = w.now + 500;
    w.popups.push({ x: p.x, y: p.y - 18, text: 'BUBBLE', color: '#bae6fd', bornAt: w.now, vy: 26 });
    spawnParticles(w, p.x, p.y, '#bae6fd', 14, 110);
    return;
  }
  if (source === 'contact') triggerBellShock(w);
  let reduced = amount * (1 - clamp(w.stats.armor, 0, 0.6)) * (w.twists.curse?.kind === 'glass' && w.now < w.twists.curse.until ? 1.3 : 1);
  if (w.overshield && w.now < w.overshield.until) {
    const soaked = Math.min(w.overshield.hp, reduced);
    w.overshield.hp -= soaked;
    reduced -= soaked;
    spawnParticles(w, p.x, p.y, '#4d9bff', 4, 70);
    if (w.overshield.hp <= 0) w.overshield = null;
    if (reduced <= 0) return;
  }
  p.hp -= reduced;
  if (w.character.id === 'llama-mama' && p.hp > 0 && p.hp / p.maxHp <= 0.24 && !w.llamaMamaEnraged) {
    w.llamaMamaEnraged = true;
    w.llamaMamaRageUntil = w.now + 14000;
    pushAlert(w, "WE'RE OVER IT! PERIOD!");
    pushSfx(w, 'ultimate');
    w.shake = Math.max(w.shake, 14);
    spawnParticles(w, p.x, p.y, '#ff4500', 30, 220);
  }
  pushSfx(w, 'playerHurt');
  p.invulnUntil = w.now + 420;
  p.hitFlashUntil = w.now + 160;
  p.anim = 'hurt';
  p.animStartedAt = w.now;
  p.lastDamageAt = w.now;
  w.shake = Math.max(w.shake, 7);

  const dx = p.x - fromX;
  const dy = p.y - fromY;
  const len = Math.hypot(dx, dy) || 1;
  p.kx += (dx / len) * 140;
  p.ky += (dy / len) * 140;

  spawnParticles(w, p.x, p.y + 14, '#ff5f6d', 6, 80);

  if (p.hp <= 0) {
    if (w.extraLifeAvailable && !w.extraLifeUsed) {
      w.extraLifeUsed = true;
      p.hp = p.maxHp * 0.25;
      p.invulnUntil = w.now + 1200;
      spawnParticles(w, p.x, p.y, '#4ade80', 16, 140);
      pushAlert(w, 'FRAGMENTED BACKUP RESTORED');
      pushSfx(w, 'extraLifeSave');
      return;
    }
    p.hp = 0;
    w.outcome = 'dead';
    w.deathCause = 'ordinary-hazard';
    if (byEnemyId) w.killedByEnemyId = byEnemyId;
    p.anim = 'death';
    p.animStartedAt = w.now;
    pushSfx(w, 'playerDown');
  }
}

/** Damage every enemy inside a circle once. */
function novaDamage(w: World, x: number, y: number, radius: number, damage: number, impactIntensity: ImpactIntensity, statusEffectId?: string, weaponId?: string) {
  forEachNearby(w, x, y, radius + 40, (enemy) => {
    if (enemy.dying) return;
    const reach = radius + enemy.radius;
    if (dist2(enemy.x, enemy.y, x, y) <= reach * reach) {
      damageEnemy(w, enemy, damage, impactIntensity, x, y, statusEffectId, 0, undefined, weaponId);
    }
  });
}

/* ------------------------------------------------------------------ */
/* Weapons                                                             */
/* ------------------------------------------------------------------ */

function rebuildOrbiters(w: World, runWeapon = w.weapons.find((entry) => entry.def.kind === 'orbit')) {
  if (!runWeapon) return;
  const weapon = runWeapon.def;
  const count = Math.max(1, runWeapon.count);
  const existing = w.orbiters;
  w.orbiters = [];
  const baseAngle = existing[0]?.angle ?? 0;
  for (let i = 0; i < count; i += 1) {
    w.orbiters.push({
      weaponId: weapon.id,
      angle: baseAngle + (Math.PI * 2 * i) / count,
      radius: weapon.range,
      damage: 0,
      cooldowns: new Map(),
    });
  }
}

/**
 * Grid-bucketed instead of a full `w.enemies` scan -- this is called from
 * ~20 per-frame sites (once per weapon per frame, plus once per
 * commanded/converted unit per frame), so at hundreds-to-a-thousand enemies
 * a linear scan here was the dominant per-frame cost. Walks the same
 * fixed cell box `forEachNearby` does, just tracking the closest hit
 * instead of visiting every one.
 */
function nearestEnemy(
  w: World,
  x: number,
  y: number,
  maxRange: number,
  exclude?: Set<number>,
  excludeUid?: number,
) {
  let best: EnemyActor | null = null;
  let bestDist = maxRange * maxRange;
  const cells = Math.ceil(maxRange / CELL);
  const baseX = Math.floor(x / CELL);
  const baseY = Math.floor(y / CELL);
  for (let ix = -cells; ix <= cells; ix += 1) {
    for (let iy = -cells; iy <= cells; iy += 1) {
      const bucket = w.grid.get((baseX + ix + 512) * 4096 + (baseY + iy + 512));
      if (!bucket) continue;
      for (const enemy of bucket) {
        if (enemy.dying) continue;
        if (enemy.uid === excludeUid) continue;
        if (exclude?.has(enemy.uid)) continue;
        if (w.now < enemy.invisibleUntil) continue;
        // Sector Command: your own captured units are never a target -- not for
        // your weapons, and not for each other. (Legacy `convertedUntil` allies
        // from the allymaker weapon keep their original behavior.)
        if (enemy.commanded) continue;
        const d = dist2(enemy.x, enemy.y, x, y);
        if (d < bestDist) {
          bestDist = d;
          best = enemy;
        }
      }
    }
  }
  return best;
}

function triggerEvolutionHit(
  w: World,
  behavior: EvolutionBehavior | undefined,
  x: number,
  y: number,
  damage: number,
  color: string,
  impactIntensity: ImpactIntensity,
  statusEffectId?: string,
  excludeUid?: number,
) {
  if (!behavior) return;
  const radius = behavior.radius ?? 64;
  if (behavior.kind === 'chain') {
    const target = nearestEnemy(w, x, y, radius + 90, undefined, excludeUid);
    if (target) {
      damageEnemy(w, target, damage * 0.55, 0, x, y, statusEffectId);
      spawnParticles(w, target.x, target.y, color, 4, 55);
    }
  } else if (behavior.kind === 'status-spread') {
    novaDamage(w, x, y, radius, damage * 0.45, 0, behavior.statusEffectId ?? statusEffectId);
  } else if (behavior.kind === 'field') {
    w.effects.push({
      uid: uid(w),
      kind: 'hazard',
      x,
      y,
      radius,
      angle: 0,
      spread: Math.PI * 2,
      bornAt: w.now,
      expiresAt: w.now + 1250,
      color,
      damage: damage * 0.42,
      impactIntensity: Math.min(2, impactIntensity) as ImpactIntensity,
      hitUids: new Set(),
      followPlayer: false,
      nextTickAt: w.now,
      hurtsPlayer: false,
      statusEffectId: behavior.statusEffectId ?? statusEffectId,
    });
    spawnParticles(w, x, y, color, 8, 70);
  }
}

/**
 * Compact, opt-in mechanics for the locked legendary signatures. These reuse
 * the normal projectile/effect/damage paths so the roster stays playable
 * without creating a second combat engine.
 */
function fireLegendaryWeapon(w: World, runWeapon: RunWeapon, damage: number, reach: number): boolean {
  const weapon = runWeapon.def;
  const pattern = weapon.legendaryPattern;
  if (!pattern) return false;
  const p = w.player;
  const color = weapon.color ?? w.character.palette.accent;
  const target = nearestEnemy(w, p.x, p.y, reach + 140);
  const aim = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.facing > 0 ? 0 : Math.PI;

  if (pattern === 'resonance-return') {
    const shots = Math.max(1, runWeapon.count);
    for (let i = 0; i < shots; i += 1) {
      const angle = aim + (i - (shots - 1) / 2) * 0.24;
      const speed = weapon.speed ?? 280;
      w.projectiles.push({
        uid: uid(w), x: p.x, y: p.y + 8, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        radius: 8, damage, impactIntensity: weaponImpact(weapon), fromPlayer: true,
        expiresAt: w.now + (weapon.lifetimeMs ?? 1500), targetUid: null, turnRate: 0, color,
        trail: [], pierce: 2, hitUids: new Set(), obstacleUids: new Set(), obstacleInteraction: 'reflect',
        reverseAt: w.now + 620,
      });
    }
    pushAlert(w, 'RESONANCE RETURN');
  } else if (pattern === 'grind-charge') {
    const dx = Math.cos(aim);
    const dy = Math.sin(aim);
    p.dashDirectionX = dx; p.dashDirectionY = dy;
    p.dashStartedAt = w.now; p.dashUntil = w.now + 330; p.dashHitUids.clear();
    p.vx = dx * DASH_SPEED; p.vy = dy * DASH_SPEED;
    w.effects.push({
      uid: uid(w), kind: 'slash', x: p.x, y: p.y, radius: reach, angle: aim, spread: 0.58,
      bornAt: w.now, expiresAt: w.now + 360, color, damage, impactIntensity: weaponImpact(weapon),
      impactTrigger: 'ground-shock', hitUids: new Set(), followPlayer: true,
    });
    pushAlert(w, 'GRINDWHEEL — COMMITTED');
  } else if (pattern === 'ghostlight-network') {
    const linked: EnemyActor[] = [];
    const used = new Set<number>();
    for (let i = 0; i < Math.max(2, runWeapon.count); i += 1) {
      const enemy = nearestEnemy(w, p.x, p.y, reach, used);
      if (!enemy) break;
      used.add(enemy.uid); linked.push(enemy);
      damageEnemy(w, enemy, damage, 0, p.x, p.y, 'slow');
    }
    for (let i = 0; i + 1 < linked.length; i += 1) {
      const a = linked[i]!; const b = linked[i + 1]!;
      w.effects.push({
        uid: uid(w), kind: 'web', x: a.x, y: a.y, radius: Math.hypot(b.x - a.x, b.y - a.y),
        angle: Math.atan2(b.y - a.y, b.x - a.x), spread: 0, bornAt: w.now, expiresAt: w.now + 900,
        color, damage: 0, impactIntensity: 0, hitUids: new Set(), followPlayer: false,
      });
    }
    pushAlert(w, `GHOSTLIGHT LINK ×${linked.length}`);
  } else if (pattern === 'steam-harpoon') {
    if (target) {
      const dx = target.x - p.x; const dy = target.y - p.y; const length = Math.hypot(dx, dy) || 1;
      damageEnemy(w, target, damage, 2, target.x + dx, target.y + dy, 'slow');
      target.kx -= (dx / length) * 360;
      target.ky -= (dy / length) * 360;
      w.effects.push({
        uid: uid(w), kind: 'laser', x: p.x, y: p.y, radius: Math.min(reach, length), angle: aim, spread: 0.035,
        bornAt: w.now, expiresAt: w.now + 260, color, damage: 0, impactIntensity: 0,
        hitUids: new Set(), followPlayer: false,
      });
      novaDamage(w, p.x, p.y, 54 * areaMult(w), damage * 0.45, 2, 'slow');
    }
    pushAlert(w, 'STEAM HARPOON');
  } else if (pattern === 'origami-decoys') {
    if (weapon.follower) spawnFollowers(w, weapon);
    const shots = Math.max(3, runWeapon.count);
    for (let i = 0; i < shots; i += 1) {
      const angle = aim + (i - (shots - 1) / 2) * 0.34;
      const speed = weapon.speed ?? 360;
      w.projectiles.push({
        uid: uid(w), x: p.x, y: p.y + 10, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        radius: 10, damage, impactIntensity: weaponImpact(weapon), fromPlayer: true,
        expiresAt: w.now + (weapon.lifetimeMs ?? 1300), targetUid: null, turnRate: 0, color,
        trail: [], pierce: weapon.pierce ?? 2, hitUids: new Set(), obstacleUids: new Set(), obstacleInteraction: 'reflect',
      });
    }
    pushAlert(w, 'FALSE FOLDS DEPLOYED');
  } else if (pattern === 'event-horizon') {
    const x = target?.x ?? p.x + Math.cos(aim) * reach * 0.55;
    const y = target?.y ?? p.y + Math.sin(aim) * reach * 0.55;
    w.effects.push({
      uid: uid(w), kind: 'hazard', x, y, radius: reach * 0.52, angle: 0, spread: Math.PI * 2,
      bornAt: w.now, expiresAt: w.now + (weapon.durationMs ?? 4200), color, damage,
      impactIntensity: 0, hitUids: new Set(), followPlayer: false, nextTickAt: w.now,
      hurtsPlayer: false, statusEffectId: 'slow', pullStrength: 46,
    });
    pushAlert(w, 'EVENT HORIZON');
  } else if (pattern === 'root-network') {
    const count = Math.max(4, runWeapon.count);
    const positions: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count;
      const x = p.x + Math.cos(angle) * reach;
      const y = p.y + Math.sin(angle) * reach;
      positions.push({ x, y });
      w.effects.push({
        uid: uid(w), kind: 'hazard', x, y, radius: reach * 0.34, angle: 0, spread: Math.PI * 2,
        bornAt: w.now, expiresAt: w.now + (weapon.durationMs ?? 3300), color, damage,
        impactIntensity: 0, hitUids: new Set(), followPlayer: false, nextTickAt: w.now,
        hurtsPlayer: false, statusEffectId: 'slow',
        evolutionBehavior: { kind: 'delayed-burst', radius: 1, statusEffectId: 'slow' },
      });
    }
    for (let i = 0; i < count; i += 1) {
      const a = positions[i]!; const b = positions[(i + 1) % count]!;
      w.effects.push({ uid: uid(w), kind: 'web', x: a.x, y: a.y, radius: Math.hypot(b.x - a.x, b.y - a.y),
        angle: Math.atan2(b.y - a.y, b.x - a.x), spread: 0, bornAt: w.now, expiresAt: w.now + (weapon.durationMs ?? 3300),
        color, damage: 0, impactIntensity: 0, hitUids: new Set(), followPlayer: false });
    }
    p.hp = Math.min(p.maxHp, p.hp + 3);
    pushAlert(w, 'ROOT NETWORK PLANTED');
  } else if (pattern === 'royal-command') {
    const used = new Set<number>();
    let converted = 0;
    for (let i = 0; i < Math.max(2, runWeapon.count); i += 1) {
      const enemy = nearestEnemy(w, p.x, p.y, reach, used);
      if (!enemy) break;
      used.add(enemy.uid); converted += 1;
      enemy.convertedUntil = w.now + (weapon.durationMs ?? 4300);
      enemy.convertedAttackReadyAt = w.now;
      applyStatusEffect(w, enemy, 'slow');
      damageEnemy(w, enemy, damage * 0.35, 0, p.x, p.y);
    }
    pushAlert(w, `ROYAL COMMAND ×${converted}`);
  } else if (pattern === 'zero-split') {
    for (const offset of [-0.48, 0.48]) {
      w.effects.push({
        uid: uid(w), kind: 'laser', x: p.x, y: p.y, radius: reach, angle: aim + offset, spread: 0.045,
        bornAt: w.now, expiresAt: w.now + 360, color, damage, impactIntensity: weaponImpact(weapon),
        hitUids: new Set(), followPlayer: false, statusEffectId: 'freeze',
      });
    }
    pushAlert(w, 'ZERO SPLIT');
  } else if (pattern === 'tidal-memory') {
    const path = w.playerTrail.filter((_, index) => index % 4 === 0).slice(-8).reverse();
    for (let i = 0; i < path.length; i += 1) {
      const point = path[i]!;
      novaDamage(w, point.x, point.y, 46 * areaMult(w), damage * 0.72, 2, 'slow');
      w.effects.push({
        uid: uid(w), kind: 'ring', x: point.x, y: point.y, radius: 46, angle: 0, spread: 0,
        bornAt: w.now + i * 45, expiresAt: w.now + 420 + i * 45, color,
        damage: 0, impactIntensity: 0, hitUids: new Set(), followPlayer: false,
      });
    }
    pushAlert(w, 'TIDAL MEMORY — ROUTE RETRACED');
  }

  p.anim = 'attack';
  p.animStartedAt = w.now;
  return true;
}

function fireArchiveWeapon(w: World, runWeapon: RunWeapon, damage: number, reach: number): boolean {
  const weapon = runWeapon.def;
  const evolved = ['tongue-tether-typhoon', 'firewall-last-bar', 'rewind-encore', 'eclipse-closed-circuit', 'cipher-sanctuary', 'bassline-overdrive', 'crown-of-replies', 'requiem-return', 'chorus-cache', 'breakpoint-finale'].includes(weapon.id);
  const frog = weapon.id === 'digifrog-lance' || weapon.id === 'tongue-tether-typhoon';
  const firewall = weapon.id === 'firewall-verse' || weapon.id === 'firewall-last-bar';
  const rewind = weapon.id === 'rewind-mercy' || weapon.id === 'rewind-encore';
  const eclipse = weapon.id === 'eclipse-severance' || weapon.id === 'eclipse-closed-circuit';
  const cipher = weapon.id === 'cipher-cathedral' || weapon.id === 'cipher-sanctuary';
  const railstaff = weapon.id === 'subwoofer-railstaff' || weapon.id === 'bassline-overdrive';
  const crown = weapon.id === 'commentstorm-crown' || weapon.id === 'crown-of-replies';
  const pitch = weapon.id === 'pitch-reaper' || weapon.id === 'requiem-return';
  const cache = weapon.id === 'cache-of-lost-hooks' || weapon.id === 'chorus-cache';
  const breakpoint = weapon.id === 'breakpoint-hands' || weapon.id === 'breakpoint-finale';
  if (!frog && !firewall && !rewind && !eclipse && !cipher && !railstaff && !crown && !pitch && !cache && !breakpoint) return false;
  if (crown) return true; // Orbiters handle every contact continuously.
  const p = w.player;
  const target = nearestEnemy(w, p.x, p.y, reach + 25);
  const angle = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.facing > 0 ? 0 : Math.PI;
  p.facing = Math.cos(angle) >= 0 ? 1 : -1;
  p.anim = 'attack';
  p.animStartedAt = w.now;
  const color = weapon.color ?? '#ffffff';

  if (frog) {
    if (target && !w.frogSwing && !target.commanded) {
      const level = Math.max(1, runWeapon.level);
      const sweepMs = Math.max(340, (evolved ? 650 : 520) - (level - 1) * 20);
      w.frogSwing = { targetUid: target.uid, startedAt: w.now, releaseAt: w.now + sweepMs, angle, reach, damage, level, evolved };
      target.frogHeldUntil = w.frogSwing.releaseAt;
      spawnParticles(w, target.x, target.y, color, 9, 85);
      pushAlert(w, evolved ? 'DIGIFROG · TYPHOON CATCH' : 'DIGIFROG · TONGUE CATCH');
    }
    return true;
  }

  if (cipher) {
    const cx = target?.x ?? p.x + Math.cos(angle) * reach * 0.65;
    const cy = target?.y ?? p.y + Math.sin(angle) * reach * 0.65;
    const glyphRadius = reach * (evolved ? 0.65 : 0.55);
    const nodeCount = evolved ? 6 : 3;
    const points = Array.from({ length: nodeCount }, (_, index) => {
      const glyphAngle = -Math.PI / 2 + (index % 3) * Math.PI * 2 / 3;
      const layerRadius = glyphRadius * (index < 3 ? 1 : 0.62);
      return { x: cx + Math.cos(glyphAngle) * layerRadius, y: cy + Math.sin(glyphAngle) * layerRadius };
    });
    for (let i = 0; i < points.length; i += 1) {
      const point = points[i]!;
      const next = points[Math.floor(i / 3) * 3 + (i + 1) % 3]!;
      const edgeAngle = Math.atan2(next.y - point.y, next.x - point.x);
      w.effects.push({ uid: uid(w), kind: 'laser', weaponId: weapon.id, x: point.x, y: point.y,
        radius: Math.hypot(next.x - point.x, next.y - point.y), angle: edgeAngle, spread: 0.09,
        bornAt: w.now + i * 60, expiresAt: w.now + 480 + i * 60, color,
        damage: damage * 0.55, impactIntensity: 2, hitUids: new Set(), followPlayer: false, statusEffectId: 'slow' });
      w.effects.push({ uid: uid(w), kind: 'hazard', weaponId: weapon.id, x: point.x, y: point.y,
        radius: 28, angle: 0, spread: 0, bornAt: w.now, expiresAt: w.now + (evolved ? 2600 : 1800),
        color, damage: damage * 0.13, impactIntensity: 1, hitUids: new Set(), followPlayer: false,
        nextTickAt: w.now, hurtsPlayer: false, statusEffectId: 'slow' });
    }
    pushAlert(w, evolved ? 'CIPHER SANCTUARY' : 'CIPHER CATHEDRAL');
  } else if (railstaff) {
    const railCount = evolved ? 5 : 3;
    const normalX = -Math.sin(angle);
    const normalY = Math.cos(angle);
    for (let i = 0; i < railCount; i += 1) {
      const offset = (i - (railCount - 1) / 2) * 26;
      w.effects.push({ uid: uid(w), kind: 'laser', weaponId: weapon.id,
        x: p.x + normalX * offset, y: p.y + normalY * offset, radius: reach, angle, spread: 0.07,
        bornAt: w.now + i * 85, expiresAt: w.now + i * 85 + 480, color,
        damage: damage * 0.72, impactIntensity: 3, hitUids: new Set(), followPlayer: false, statusEffectId: 'slow' });
    }
    spawnParticles(w, p.x, p.y, color, 14, 110);
  } else if (pitch) {
    const returnX = p.x + Math.cos(angle) * reach * 0.82;
    const returnY = p.y + Math.sin(angle) * reach * 0.82;
    w.effects.push({ uid: uid(w), kind: 'wave', weaponId: weapon.id, x: p.x, y: p.y,
      radius: reach, angle, spread: 0.52, bornAt: w.now, expiresAt: w.now + 440,
      color, damage, impactIntensity: 3, hitUids: new Set(), followPlayer: false });
    w.effects.push({ uid: uid(w), kind: 'wave', weaponId: weapon.id, x: returnX, y: returnY,
      radius: reach * (evolved ? 0.95 : 0.75), angle: angle + Math.PI, spread: evolved ? 0.7 : 0.52,
      bornAt: w.now + 380, expiresAt: w.now + 820, color,
      damage: damage * (evolved ? 0.95 : 0.65), impactIntensity: 3, hitUids: new Set(), followPlayer: false });
    spawnParticles(w, returnX, returnY, color, 9, 100);
  } else if (cache) {
    const cx = target?.x ?? p.x + Math.cos(angle) * reach * 0.65;
    const cy = target?.y ?? p.y + Math.sin(angle) * reach * 0.65;
    const count = evolved ? 4 : 3;
    for (let i = 0; i < count; i += 1) {
      const beat = w.now + i * 320;
      const drift = i === 0 ? 0 : (i % 2 === 0 ? 1 : -1) * reach * 0.35;
      w.effects.push({ uid: uid(w), kind: 'hazard', weaponId: weapon.id,
        x: cx + Math.cos(angle + Math.PI / 2) * drift, y: cy + Math.sin(angle + Math.PI / 2) * drift,
        radius: reach * 0.43, angle: 0, spread: 0, bornAt: beat, expiresAt: beat + 1450,
        color, damage: damage * 0.3, impactIntensity: 2, hitUids: new Set(), followPlayer: false,
        nextTickAt: beat, hurtsPlayer: false, statusEffectId: 'slow' });
    }
    pushAlert(w, evolved ? 'CHORUS CACHE · FOURTH HOOK' : 'CACHE OF LOST HOOKS');
  } else if (breakpoint) {
    const blows = evolved ? 3 : 2;
    for (let i = 0; i < blows; i += 1) {
      w.effects.push({ uid: uid(w), kind: 'slash', weaponId: weapon.id, x: p.x, y: p.y,
        radius: reach * (0.75 + i * 0.1), angle: angle + (i % 2 === 0 ? -0.18 : 0.18), spread: 0.43,
        bornAt: w.now + i * 125, expiresAt: w.now + i * 125 + 260, color,
        damage: damage * (i === blows - 1 ? 1 : 0.65), impactIntensity: 4,
        hitUids: new Set(), followPlayer: true, statusEffectId: 'freeze' });
    }
    if (target) {
      applyStatusEffect(w, target, 'freeze');
      spawnParticles(w, target.x, target.y, color, 12, 95);
    }
  }

  if (cipher || railstaff || pitch || cache || breakpoint) {
    w.shake = Math.max(w.shake, evolved ? 5 : 3);
    return true;
  }

  const slash = (arcAngle: number, offset: number, spread: number, slashDamage: number) => {
    w.effects.push({
      uid: uid(w), kind: 'slash', weaponId: weapon.id, x: p.x, y: p.y, radius: reach,
      angle: arcAngle, spread, bornAt: w.now + offset, expiresAt: w.now + offset + 260,
      color, damage: slashDamage, impactIntensity: weaponImpact(weapon),
      hitUids: new Set(), followPlayer: true, statusEffectId: weapon.statusEffectId,
    });
  };
  if (firewall) {
    slash(angle, 0, 0.85, damage);
    if (evolved) slash(angle + 0.4, 160, 0.85, damage * 0.7);
    w.effects.push({
      uid: uid(w), kind: 'hazard', weaponId: weapon.id,
      x: p.x + Math.cos(angle) * reach * 0.68, y: p.y + Math.sin(angle) * reach * 0.68,
      radius: reach * 0.52, angle, spread: 0, bornAt: w.now, expiresAt: w.now + (evolved ? 1800 : 1150),
      color, damage: damage * 0.22, impactIntensity: 1, hitUids: new Set(), followPlayer: false, statusEffectId: 'burning',
    });
  } else if (rewind) {
    slash(angle, 0, 0.68, damage);
    if (target) {
      w.rewindMarks.push({ targetUid: target.uid, x: target.x, y: target.y, readyAt: w.now + (evolved ? 620 : 420), damage: damage * (evolved ? 0.85 : 0.55), evolved });
      spawnParticles(w, target.x, target.y, color, 7, 65);
    }
  } else {
    slash(angle, 0, 0.48, damage);
    const seamCount = evolved ? 2 : 1;
    for (let i = 0; i < seamCount; i += 1) {
      const seamAngle = angle + (i === 0 ? -0.22 : 0.22);
      w.effects.push({
        uid: uid(w), kind: 'laser', weaponId: weapon.id, x: p.x, y: p.y,
        radius: reach, angle: seamAngle, spread: 0.16, bornAt: w.now + i * 130,
        expiresAt: w.now + i * 130 + 420, color, damage: damage * 0.65,
        impactIntensity: weaponImpact(weapon), hitUids: new Set(), followPlayer: false, statusEffectId: 'slow',
      });
    }
  }
  w.shake = Math.max(w.shake, evolved ? 4 : 2);
  return true;
}

function applyFrogStatus(w: World, enemy: EnemyActor, id: 'sticky' | 'grossed-out', level: number) {
  applyStatusEffect(w, enemy, id);
  const effect = enemy.activeEffects.find((entry) => entry.id === id);
  if (effect) effect.expiresAt = Math.max(effect.expiresAt, w.now + (id === 'sticky' ? 2400 + (level - 1) * 160 : 650 + (level - 1) * 60));
}

function updateArchiveCombat(w: World) {
  const swing = w.frogSwing;
  if (swing) {
    const caught = w.enemies.find((enemy) => enemy.uid === swing.targetUid && !enemy.dying);
    if (!caught) w.frogSwing = null;
    else if (w.now < swing.releaseAt) {
      const progress = clamp((w.now - swing.startedAt) / (swing.releaseAt - swing.startedAt), 0, 1);
      const angle = swing.angle - 1.15 + progress * 2.3;
      caught.x = w.player.x + Math.cos(angle) * swing.reach * 0.7;
      caught.y = w.player.y + Math.sin(angle) * swing.reach * 0.7;
      caught.kx = 0;
      caught.ky = 0;
      applyFrogStatus(w, caught, 'sticky', swing.level);
    } else {
      caught.frogHeldUntil = 0;
      const throwAngle = swing.angle + 1.05;
      const force = (swing.evolved ? 780 : 570) + (swing.level - 1) * 26;
      caught.kx = Math.cos(throwAngle) * force;
      caught.ky = Math.sin(throwAngle) * force;
      damageEnemy(w, caught, swing.damage, 3, w.player.x, w.player.y, 'sticky');
      applyFrogStatus(w, caught, 'sticky', swing.level);
      if (!caught.dying) w.frogThrows.push({ targetUid: caught.uid, expiresAt: w.now + 1050 + (swing.level - 1) * 80, damage: swing.damage * (swing.evolved ? 0.9 : 0.55), level: swing.level, hitUids: new Set([caught.uid]) });
      w.frogSwing = null;
      w.shake = Math.max(w.shake, swing.evolved ? 6 : 4);
    }
  }
  for (let i = w.frogThrows.length - 1; i >= 0; i -= 1) {
    const thrown = w.frogThrows[i]!;
    const source = w.enemies.find((enemy) => enemy.uid === thrown.targetUid && !enemy.dying);
    if (!source || w.now >= thrown.expiresAt) { w.frogThrows.splice(i, 1); continue; }
    forEachNearby(w, source.x, source.y, source.radius + 34, (enemy) => {
      if (enemy.dying || enemy.uid === source.uid || thrown.hitUids.has(enemy.uid)) return;
      if (dist2(source.x, source.y, enemy.x, enemy.y) > (source.radius + enemy.radius + 16) ** 2) return;
      thrown.hitUids.add(enemy.uid);
      damageEnemy(w, enemy, thrown.damage, 4, source.x, source.y, 'sticky');
      applyFrogStatus(w, enemy, 'sticky', thrown.level);
      source.kx *= -(0.66 + (thrown.level - 1) * 0.025);
      source.ky *= -(0.66 + (thrown.level - 1) * 0.025);
      forEachNearby(w, enemy.x, enemy.y, 92, (witness) => {
        if (!witness.dying && witness.uid !== source.uid) applyFrogStatus(w, witness, 'grossed-out', thrown.level);
      });
      spawnParticles(w, enemy.x, enemy.y, '#9afa99', 11, 100);
    });
  }
  for (let i = w.rewindMarks.length - 1; i >= 0; i -= 1) {
    const mark = w.rewindMarks[i]!;
    if (w.now < mark.readyAt) continue;
    const enemy = w.enemies.find((entry) => entry.uid === mark.targetUid && !entry.dying);
    if (enemy && !enemy.commanded) {
      spawnParticles(w, enemy.x, enemy.y, '#c8e8ef', 9, 95);
      enemy.x = mark.x;
      enemy.y = mark.y;
      enemy.kx = 0;
      enemy.ky = 0;
      damageEnemy(w, enemy, mark.damage, 2, w.player.x, w.player.y, 'slow');
      if (mark.evolved) novaDamage(w, mark.x, mark.y, 62, mark.damage * 0.45, 1, 'slow');
      spawnParticles(w, mark.x, mark.y, '#e0f7ff', 13, 100);
    }
    w.rewindMarks.splice(i, 1);
  }
}

export function arcTetherTargets(enemies: readonly EnemyActor[], origin: { x: number; y: number }, firstRange: number): Array<{ target: EnemyActor; fromX: number; fromY: number }> {
  const hits: Array<{ target: EnemyActor; fromX: number; fromY: number }> = [];
  const struck = new Set<number>();
  let fromX = origin.x;
  let fromY = origin.y;
  for (let link = 0; link < 3; link += 1) {
    const maxDistance = link === 0 ? firstRange : 180;
    const target = enemies
      .filter((enemy) => !enemy.dying && !struck.has(enemy.uid) && dist2(enemy.x, enemy.y, fromX, fromY) <= maxDistance * maxDistance)
      .sort((a, b) => dist2(a.x, a.y, fromX, fromY) - dist2(b.x, b.y, fromX, fromY))[0];
    if (!target) break;
    hits.push({ target, fromX, fromY });
    struck.add(target.uid);
    fromX = target.x;
    fromY = target.y;
  }
  return hits;
}

function fireWeapon(w: World, runWeapon: RunWeapon) {
  const weapon = runWeapon.def;
  w.currentWeaponDamageId = weapon.id;
  const firstProjectile = w.projectiles.length;
  const firstEffect = w.effects.length;
  const firstFollower = w.followers.length;
  const stampWeaponArtifacts = () => {
    for (let i = firstProjectile; i < w.projectiles.length; i++) {
      const projectile = w.projectiles[i]!;
      if (projectile.fromPlayer && !projectile.weaponId) projectile.weaponId = weapon.id;
    }
    for (let i = firstEffect; i < w.effects.length; i++) {
      const effect = w.effects[i]!;
      if (!effect.weaponId) effect.weaponId = weapon.id;
    }
    for (let i = firstFollower; i < w.followers.length; i++) w.followers[i]!.weaponId = weapon.id;
  };
  const p = w.player;
  const damage = runWeaponDamage(w, runWeapon);
  const reach = weapon.range * areaMult(w);
  const palette = w.character.palette;
  const behavior = weaponEvolutionBehavior(w, weapon);

  if (fireLegendaryWeapon(w, runWeapon, damage, reach)) { stampWeaponArtifacts(); w.currentWeaponDamageId = undefined; return; }
  if (fireArchiveWeapon(w, runWeapon, damage, reach)) { stampWeaponArtifacts(); w.currentWeaponDamageId = undefined; return; }

  switch (weapon.kind) {
    case 'arc-tether': {
      for (const [link, hit] of arcTetherTargets(w.enemies, { x: p.x, y: p.y }, reach).entries()) {
        const { target, fromX: originX, fromY: originY } = hit;
        w.electricChains ??= [];
        w.electricChains.push({ x1: originX, y1: originY, x2: target.x, y2: target.y, bornAt: w.now, expiresAt: w.now + 320, style: 'catenary' });
        damageEnemy(w, target, damage * (link === 0 ? 1 : 0.64), weaponImpact(weapon), originX, originY, weapon.statusEffectId);
        spawnParticles(w, target.x, target.y, '#fbbf24', 7, 90);
      }
      p.anim = 'attack'; p.animStartedAt = w.now;
      break;
    }
    case 'follower': {
      spawnFollowers(w, weapon);
      p.anim = 'attack';
      p.animStartedAt = w.now;
      break;
    }
    case 'melee': {
      const target = nearestEnemy(w, p.x, p.y, reach + 120);
      const angle = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.facing > 0 ? 0 : Math.PI;
      p.facing = Math.cos(angle) >= 0 ? 1 : -1;
      w.effects.push({
        uid: uid(w),
        kind: 'slash',
        x: p.x,
        y: p.y,
        radius: reach,
        angle,
        spread: 1.25,
        bornAt: w.now,
        expiresAt: w.now + 170,
        color: palette.accent,
        damage,
        impactIntensity: weaponImpact(weapon),
        impactTrigger: weapon.impactTrigger,
        hitUids: new Set(),
        followPlayer: true,
        evolutionBehavior: behavior,
      });
      p.anim = 'attack';
      p.animStartedAt = w.now;
      break;
    }

    case 'nova': {
      w.effects.push({
        uid: uid(w),
        kind: 'nova',
        x: p.x,
        y: p.y,
        radius: reach,
        angle: 0,
        spread: 0,
        bornAt: w.now,
        expiresAt: w.now + 280,
        color: palette.accent,
        damage,
        impactIntensity: weaponImpact(weapon),
        impactTrigger: weapon.impactTrigger,
        hitUids: new Set(),
        followPlayer: false,
        evolutionBehavior: behavior,
        weaponId: weapon.id,
      });
  novaDamage(w, p.x, p.y, reach, damage, weaponImpact(weapon), weapon.statusEffectId, weapon.id);
      if (weapon.id === 'graviton-repulsor') {
        forEachNearby(w, p.x, p.y, reach + 30, (enemy) => {
          if (enemy.dying) return;
          const dx = enemy.x - p.x;
          const dy = enemy.y - p.y;
          const d = Math.hypot(dx, dy) || 1;
          enemy.kx += (dx / d) * 440;
          enemy.ky += (dy / d) * 440;
        });
        w.shake = Math.max(w.shake, 6);
      }
      if (behavior?.kind === 'field') {
        triggerEvolutionHit(w, behavior, p.x, p.y, damage, weapon.color ?? palette.accent, weaponImpact(weapon), weapon.statusEffectId);
      }
      damageBreakable(w, p.x, p.y, reach, damage, weaponImpact(weapon), p.x, p.y, weapon.impactTrigger);
      p.anim = 'attack';
      p.animStartedAt = w.now;
      w.shake = Math.max(w.shake, 3);
      break;
    }

    case 'aura': {
      // The aura is permanent; each activation is a damage tick.
      if (weapon.id === w.character.weapon.id) cuePrimaryAttackAnimation(p, w.now);
      novaDamage(w, p.x, p.y, reach, damage, weaponImpact(weapon), weapon.statusEffectId, weapon.id);
      damageBreakable(w, p.x, p.y, reach, damage, weaponImpact(weapon), p.x, p.y, weapon.impactTrigger);
      w.effects.push({
        uid: uid(w),
        kind: 'ring',
        x: p.x,
        y: p.y,
        radius: reach,
        angle: 0,
        spread: 0,
        bornAt: w.now,
        expiresAt: w.now + 220,
        color: weapon.color ?? palette.accent,
        damage: 0,
        impactIntensity: 0,
        hitUids: new Set(),
        followPlayer: true,
        weaponId: weapon.id,
      });
      break;
    }

    case 'wave': {
      const count = Math.max(1, runWeapon.count);
      const target = nearestEnemy(w, p.x, p.y, reach + 100);
      const angle = target ? Math.atan2(target.y - p.y, target.x - p.x) : (p.facing > 0 ? 0 : Math.PI);
      const isWaveform = weapon.id.includes('oscilloscope');
      const isDialup = weapon.id === 'dialup-handshake';
      for (let i = 0; i < count; i += 1) {
        w.effects.push({
          uid: uid(w), kind: isDialup ? 'dialup-carrier' : isWaveform ? 'waveform' : 'wave', weaponId: weapon.id, x: p.x, y: p.y, radius: reach * (0.55 + i * 0.22),
          angle, spread: isDialup ? 0.58 : isWaveform ? 0.48 : 0.38, bornAt: w.now + i * 120, expiresAt: w.now + (isDialup ? 440 : 330) + i * 120,
          color: weapon.color ?? palette.accent, damage, impactIntensity: weaponImpact(weapon), impactTrigger: weapon.impactTrigger, hitUids: new Set(), followPlayer: false,
          evolutionBehavior: behavior,
          statusEffectId: weapon.statusEffectId,
        });
      }
      const path = milestoneEffects(weapon, runWeapon.level);
      if (path.echo) {
        for (let i = 0; i < count; i += 1) {
          const delay = path.echo.delayMs + i * 120;
          w.effects.push({
            uid: uid(w), kind: 'wave', weaponId: weapon.id, x: p.x, y: p.y, radius: reach * (0.55 + i * 0.22) * path.echo.radiusMult,
            angle, spread: 0.46, bornAt: w.now + delay, expiresAt: w.now + 330 + delay, color: weapon.color ?? palette.accent,
            damage: damage * path.echo.damageMult, impactIntensity: weaponImpact(weapon), impactTrigger: weapon.impactTrigger, hitUids: new Set(), followPlayer: false,
            statusEffectId: weapon.statusEffectId,
          });
        }
      }
      runWeapon.casts = (runWeapon.casts ?? 0) + 1;
      if (path.every && everyNth(path.every, runWeapon.casts)) {
        const { slam, potholes } = path.every;
        if (slam) {
          const slamRadius = slam.radius * areaMult(w);
          novaDamage(w, p.x, p.y, slamRadius, damage * slam.damageMult, 4, slam.statusEffectId, weapon.id);
          damageBreakable(w, p.x, p.y, slamRadius, damage * slam.damageMult, 4, p.x, p.y, 'ground-shock');
          w.effects.push({ uid: uid(w), kind: 'ring', weaponId: weapon.id, x: p.x, y: p.y, radius: slamRadius, angle: 0, spread: 0,
            bornAt: w.now, expiresAt: w.now + 320, color: weapon.color ?? palette.accent, damage: 0, impactIntensity: 0, hitUids: new Set(), followPlayer: false });
          w.shake = Math.max(w.shake, 6);
        }
        if (potholes) {
          const hx = target ? target.x : p.x + Math.cos(angle) * reach * 0.6;
          const hy = target ? target.y : p.y + Math.sin(angle) * reach * 0.6;
          activatePotholes(w, hx, hy, potholes.radius * areaMult(w), 'ground-shock');
          activatePotholes(w, p.x, p.y, potholes.radius * areaMult(w) * 0.8, 'ground-shock');
        }
      }
      p.anim = 'attack'; p.animStartedAt = w.now;
      break;
    }

    case 'laser': {
      const target = nearestEnemy(w, p.x, p.y, reach);
      const angle = target ? Math.atan2(target.y - p.y, target.x - p.x) : (p.facing > 0 ? 0 : Math.PI);
      const isInspect = weapon.id === 'inspect-element';
      w.effects.push({
        uid: uid(w), kind: 'laser', x: p.x, y: p.y, radius: reach, angle, spread: isInspect ? 0.08 : 0.055,
        bornAt: w.now, expiresAt: w.now + (isInspect ? 340 : 260), color: weapon.color ?? palette.accent,
        damage, impactIntensity: weaponImpact(weapon), impactTrigger: weapon.impactTrigger, hitUids: new Set(), followPlayer: false,
        evolutionBehavior: behavior,
        bonusVsStatusId: weapon.bonusVsStatusId,
        bonusVsStatusMult: weapon.bonusVsStatusMult,
        weaponId: weapon.id,
      });
      if (isInspect && target) {
        w.popups.push({
          x: target.x,
          y: target.y - 32,
          text: 'display: none !important;',
          color: '#38bdf8',
          bornAt: w.now,
          vy: 30,
        });
      }
      p.anim = 'attack'; p.animStartedAt = w.now;
      break;
    }

    case 'hazard': {
      // count === 1 (the default): a single field at the player's feet, same
      // as always. count > 1: spread that many fields into a ring around the
      // player instead of stacking them on top of each other, connected by
      // ambient 'web' strand effects. See run-presentation.md.
      const isRickroll = weapon.id === 'rickroll-resonance';
      const isMatrix = weapon.id === 'matrix-digital-rain';
      const nodeCount = Math.max(1, runWeapon.count);
      const ringRadius = nodeCount > 1 ? reach : 0;
      const nodeRadius = nodeCount > 1 ? reach * 0.4 : reach;
      const nodePositions: Array<{ x: number; y: number }> = [];
      for (let i = 0; i < nodeCount; i += 1) {
        const nodeAngle = (Math.PI * 2 * i) / nodeCount;
        const nx = p.x + Math.cos(nodeAngle) * ringRadius;
        const ny = p.y + Math.sin(nodeAngle) * ringRadius;
        nodePositions.push({ x: nx, y: ny });
        w.effects.push({
          uid: uid(w), kind: isMatrix ? 'matrix-rain' : isRickroll ? 'rickroll-disco' : 'hazard', x: nx, y: ny, radius: nodeRadius, angle: 0, spread: Math.PI * 2,
          bornAt: w.now, expiresAt: w.now + (weapon.durationMs ?? 5000), color: weapon.color ?? palette.accent,
          damage, impactIntensity: weaponImpact(weapon), hitUids: new Set(), followPlayer: false, nextTickAt: w.now,
          hurtsPlayer: !(w.hazardImmune || weapon.nativeCharacterId === w.character.id),
          statusEffectId: weapon.statusEffectId,
          pullStrength: weapon.id.includes('singularity') ? 160 : undefined,
          evolutionBehavior: behavior,
          weaponId: weapon.id,
        });
      }
      if (nodeCount > 1) {
        for (let i = 0; i < nodeCount; i += 1) {
          const a = nodePositions[i]!;
          const b = nodePositions[(i + 1) % nodeCount]!;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          w.effects.push({
            uid: uid(w), kind: 'web', x: a.x, y: a.y, radius: Math.hypot(dx, dy), angle: Math.atan2(dy, dx), spread: 0,
            bornAt: w.now, expiresAt: w.now + (weapon.durationMs ?? 5000), color: weapon.color ?? palette.accent,
            damage: 0, impactIntensity: 0, hitUids: new Set(), followPlayer: false,
          });
        }
        pushAlert(w, 'WEB ANCHORS SET');
      } else {
        pushAlert(w, isMatrix ? 'MATRIX RAIN' : isRickroll ? 'RICKROLL' : weapon.id === 'acid-garden' ? 'ACID GARDEN' : 'FIRE HAZARD');
      }
      break;
    }

    case 'teleport': {
      const target = nearestEnemy(w, p.x, p.y, reach);
      if (target) {
        const dx = target.x - p.x; const dy = target.y - p.y; const len = Math.hypot(dx, dy) || 1;
        p.x = target.x - (dx / len) * (p.radius + target.radius + 8);
        p.y = target.y - (dy / len) * (p.radius + target.radius + 8);
        novaDamage(w, p.x, p.y, 42, damage, weaponImpact(weapon), weapon.statusEffectId, weapon.id);
        damageBreakable(w, p.x, p.y, 42, damage, weaponImpact(weapon), p.x, p.y, weapon.impactTrigger);
        w.effects.push({ uid: uid(w), kind: 'teleport', x: p.x, y: p.y, radius: 42, angle: 0, spread: 0,
          bornAt: w.now, expiresAt: w.now + 420, color: weapon.color ?? palette.accent, damage: 0, impactIntensity: 0,
          hitUids: new Set(), followPlayer: false });
      }
      p.anim = 'attack'; p.animStartedAt = w.now;
      break;
    }

    case 'convert': {
      if (weapon.follower) spawnFollowers(w, weapon);
      const target = nearestEnemy(w, p.x, p.y, reach);
      if (target) {
        // Conversion is represented by a brief ally flash and a harmless stun;
        // enemy AI remains data-driven while the crowd-control feedback is visible.
        applyStatusEffect(w, target, 'slow');
        target.convertedUntil = w.now + (weapon.durationMs ?? 5000);
        target.convertedAttackReadyAt = w.now;
        target.activeEffects.push({ id: 'freeze', stacks: 1, appliedAt: w.now, expiresAt: target.convertedUntil });
        damageEnemy(w, target, damage, 0, p.x, p.y, weapon.statusEffectId);
        pushAlert(w, 'TEMPORARY ALLY');
      }
      break;
    }

    case 'punch': {
      const target = nearestEnemy(w, p.x, p.y, reach);
      const angle = target ? Math.atan2(target.y - p.y, target.x - p.x) : (p.facing > 0 ? 0 : Math.PI);
      const ix = target ? target.x : p.x + Math.cos(angle) * reach * 0.6;
      const iy = target ? target.y : p.y + Math.sin(angle) * reach * 0.6;
      w.effects.push({ uid: uid(w), kind: 'impact', x: ix, y: iy, radius: reach, angle, spread: Math.PI,
        bornAt: w.now, expiresAt: w.now + (weapon.durationMs ?? 420), color: weapon.color ?? palette.accent,
        damage, impactIntensity: weaponImpact(weapon), impactTrigger: weapon.impactTrigger, hitUids: new Set(), followPlayer: false });
      spawnParticles(w, ix, iy, weapon.color ?? palette.accent, 14, 130);
      p.anim = 'attack'; p.animStartedAt = w.now; w.shake = Math.max(w.shake, 12);
      pushAlert(w, 'POW!');
      break;
    }

    case 'homing':
    case 'projectile': {
      if (weapon.groundSlam) {
        // Needle Drop & Scratch: the stylus stabs the ground before ejecting its disc,
        // snapping a ring of light outward that stuns and shoves anything caught in it.
        w.effects.push({
          uid: uid(w), kind: 'nova', x: p.x, y: p.y, radius: weapon.range, angle: 0, spread: 0,
          bornAt: w.now, expiresAt: w.now + 260, color: weapon.color ?? palette.accent,
          damage, impactIntensity: weaponImpact(weapon), impactTrigger: weapon.impactTrigger,
          hitUids: new Set(), followPlayer: false,
        });
        novaDamage(w, p.x, p.y, weapon.range, damage, weaponImpact(weapon), 'freeze', weapon.id);
        damageBreakable(w, p.x, p.y, weapon.range, damage, weaponImpact(weapon), p.x, p.y, weapon.impactTrigger);
        w.shake = Math.max(w.shake, 4);
      }
      const used = new Set<number>();
      const isLlama = weapon.id === 'baby-llama-stampede';
      const isElementalLlama = weapon.id === 'elemental-llama-stampede';
      const isLlamaFamily = isLlama || isElementalLlama;
      const shots = isLlamaFamily
        ? Math.max(3, runWeapon.count + Math.floor(runWeapon.level * 1.5))
        : Math.max(1, runWeapon.count);
      const isMoving = Math.hypot(p.vx, p.vy) > 8;
      const baseDirection = isMoving
        ? Math.atan2(p.vy, p.vx)
        : (w.rng() * Math.PI * 2);

      for (let i = 0; i < shots; i += 1) {
        let angle: number;
        let target: EnemyActor | null = null;
        if (isLlamaFamily) {
          const spread = (i - (shots - 1) / 2) * 0.22;
          angle = baseDirection + spread;
        } else {
          target = nearestEnemy(w, p.x, p.y, weapon.range, used);
          if (target) used.add(target.uid);
          angle = target
            ? Math.atan2(target.y - p.y, target.x - p.x)
            : (p.facing > 0 ? 0 : Math.PI) + randRange(w.rng, -0.4, 0.4);
        }
        const speed = weapon.speed ?? 200;
        const isSolitaire = weapon.id === 'solitaire-cascade' || weapon.id === 'infinite-solitaire';
        const isBranch = weapon.id === 'binary-branch' || weapon.id === 'yggdrasil-null';
        const isNyan = weapon.id === 'nyan-stream';
        const isPopup = weapon.id === 'popup-ad-storm';
        const isDom = weapon.id === 'dom-tree-slicer';
        const isCookie = weapon.id === 'cookie-clicker';
        const projRadius = isLlamaFamily ? 14 : isSolitaire ? 14 : isNyan ? 16 : isPopup ? 20 : isDom ? 13 : isCookie ? 16 : isBranch ? 10 : weapon.id === 'magma-coil' || weapon.id === 'solar-supernova' ? 12 : 6;

        let popupData: { title: string; text: string; kind: 'warn' | 'ipod' | 'million' | 'hot' | 'error' } | undefined;
        if (isPopup) {
          const popupPool = [
            { title: 'WinPopup.exe', text: 'YOU WON A FREE IPOD NANO!', kind: 'ipod' as const },
            { title: 'CRITICAL ALERT', text: '1,492 THREATS DETECTED!', kind: 'warn' as const },
            { title: 'CONGRATULATIONS!', text: '1,000,000th VISITOR CLICK!', kind: 'million' as const },
            { title: '404 NOT FOUND', text: 'STREET NOT FOUND: ABORT', kind: 'error' as const },
            { title: 'SYSTEM OPTIMIZER', text: 'DOWNLOAD MORE RAM NOW!', kind: 'hot' as const },
          ];
          popupData = popupPool[Math.floor(w.rng() * popupPool.length)];
        }

        let domTagText: string | undefined;
        if (isDom) {
          const domTags = [
            '<canvas width="616">', '</canvas>',
            '<div id="obliterate">', '</div>',
            '<script src="chaos.js">', '</script>',
            '<section role="hazard">', '</section>',
            '<!-- TODO: SURVIVE -->', '<!DOCTYPE carnage>',
          ];
          domTagText = domTags[Math.floor(w.rng() * domTags.length)];
        }

        w.projectiles.push({
          uid: uid(w),
          x: p.x,
          y: p.y + 10,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius: projRadius,
          damage,
          impactIntensity: weaponImpact(weapon),
          fromPlayer: true,
          expiresAt: w.now + (isLlamaFamily ? Math.round(((weapon.range ?? 560) / (weapon.speed ?? 300)) * 1000) : (weapon.lifetimeMs ?? 2000)),
          targetUid: weapon.kind === 'homing' ? (target?.uid ?? null) : null,
          turnRate: weapon.kind === 'homing' ? 5.2 : 0,
          color: weapon.color ?? palette.accent,
          trail: [],
          pierce: isLlamaFamily ? 99 : (weapon.pierce ?? 0),
          hitUids: new Set(),
          obstacleUids: new Set(),
          obstacleInteraction: weapon.obstacleInteraction ?? 'block',
          statusEffectId: weapon.statusEffectId,
          impactTrigger: weapon.impactTrigger,
          evolutionBehavior: behavior,
          weaponId: weapon.id,
          customKind: isElementalLlama ? 'elemental-llama' : isLlama ? 'baby-llama' : isSolitaire ? 'solitaire' : isNyan ? 'nyan-cat' : isPopup ? 'popup-window' : isDom ? 'dom-tag' : isCookie ? 'golden-cookie' : undefined,
          isElementalLlama: isElementalLlama,
          popupTitle: popupData?.title,
          popupText: popupData?.text,
          popupKind: popupData?.kind,
          tagText: domTagText,
          sinePhase: isNyan ? (i * Math.PI + w.rng() * 1.5) : undefined,
          sineBaseX: isNyan ? p.x : undefined,
          sineBaseY: isNyan ? p.y + 10 : undefined,
        });
      }
      p.anim = 'attack';
      p.animStartedAt = w.now;
      break;
    }

    case 'orbit':
      // Handled continuously in updateOrbiters.
      break;
    case 'sweep': {
      const fromLeft = w.rng() > 0.5;
      const x = w.player.x + (fromLeft ? -620 : 620);
      const y = w.player.y + randRange(w.rng, -reach * 0.55, reach * 0.55);
      const vx = fromLeft ? (weapon.speed ?? 480) : -(weapon.speed ?? 480);
      w.projectiles.push({
        uid: uid(w), x, y, vx, vy: 0, radius: 24, damage, impactIntensity: weaponImpact(weapon),
        fromPlayer: true, expiresAt: w.now + (weapon.lifetimeMs ?? 1200), targetUid: null,
        turnRate: 0, color: weapon.color ?? palette.accent, trail: [], pierce: 999,
        hitUids: new Set(),
        obstacleUids: new Set(),
        impactTrigger: weapon.impactTrigger,
      });
      pushAlert(w, 'The Bus');
      w.shake = Math.max(w.shake, 5);
      break;
    }

    case 'meteor': {
      // Telegraph a ground reticle on a nearby enemy (or a point near the
      // player if the block is empty, so the weapon is never a no-op), then
      // queue the actual strike to resolve later in updateMeteors. The
      // falling-comet visual is derived entirely from this queued data --
      // see drawPendingMeteors. See run-presentation.md.
      const strikeCount = Math.max(1, runWeapon.count);
      const candidates = w.enemies.filter((e) => !e.dying && dist2(e.x, e.y, p.x, p.y) <= reach * reach);
      for (let i = 0; i < strikeCount; i += 1) {
        let tx: number;
        let ty: number;
        if (candidates.length > 0) {
          const target = candidates[Math.floor(w.rng() * candidates.length)]!;
          tx = target.x;
          ty = target.y;
        } else {
          const strikeAngle = w.rng() * Math.PI * 2;
          tx = p.x + Math.cos(strikeAngle) * reach * 0.6;
          ty = p.y + Math.sin(strikeAngle) * reach * 0.6;
        }
        w.pendingMeteors.push({
          uid: uid(w), x: tx, y: ty,
          telegraphAt: w.now, impactAt: w.now + (weapon.durationMs ?? 650) + i * 180,
          radius: weapon.range * 0.42 * areaMult(w),
          damage, impactIntensity: weaponImpact(weapon),
          statusEffectId: weapon.statusEffectId,
          color: weapon.color ?? palette.accent,
        });
      }
      p.anim = 'attack'; p.animStartedAt = w.now;
      break;
    }

    case 'glitch': {
      if (weapon.id === 'bsod-annihilator') {
        w.effects.push({
          uid: uid(w),
          kind: 'bsod-crash',
          weaponId: weapon.id,
          x: p.x,
          y: p.y,
          radius: reach * 1.3,
          angle: 0,
          spread: 0,
          bornAt: w.now,
          expiresAt: w.now + 650,
          color: '#1e40af',
          damage,
          impactIntensity: 5,
          impactTrigger: 'stomp',
          hitUids: new Set(),
          followPlayer: true,
          statusEffectId: 'freeze',
          bsodErrorText: '*** STOP: 0x0000007B (0xF78D2524, 0xC0000034) INACCESSIBLE_BOOT_DEVICE',
        });
        novaDamage(w, p.x, p.y, reach * 1.3, damage, 5, 'freeze');
        damageBreakable(w, p.x, p.y, reach * 1.3, damage, 5, p.x, p.y, 'stomp');

        // Spawn falling byte blocks from above
        for (let b = 0; b < 5; b += 1) {
          const bx = p.x + randRange(w.rng, -reach * 0.75, reach * 0.75);
          const by = p.y + randRange(w.rng, -reach * 0.75, reach * 0.75);
          const bytePool = ['0xDEAD', '0xBEEF', '0xCAFE', '0x0000', '0xFFFF', '0xNULL', '0xBAAD'];
          w.projectiles.push({
            uid: uid(w),
            weaponId: weapon.id,
            customKind: 'byte-block',
            tagText: bytePool[Math.floor(w.rng() * bytePool.length)],
            x: bx,
            y: by - 220,
            vx: 0,
            vy: 420,
            radius: 18,
            damage: damage * 0.8,
            impactIntensity: 4,
            fromPlayer: true,
            expiresAt: w.now + 850,
            targetUid: null,
            turnRate: 0,
            color: '#38bdf8',
            trail: [],
            pierce: 3,
            hitUids: new Set(),
            sineBaseY: by,
          });
        }
        w.shake = Math.max(w.shake, 14);
        pushAlert(w, 'KERNEL PANIC: BSOD');
        pushSfx(w, 'bossWarning');
        p.anim = 'attack';
        p.animStartedAt = w.now;
        break;
      }

      const target = nearestEnemy(w, p.x, p.y, reach + 120);
      const cx = target ? target.x : p.x + (p.facing > 0 ? reach * 0.6 : -reach * 0.6);
      const cy = target ? target.y : p.y;
      w.effects.push({
        uid: uid(w),
        kind: 'glitch',
        weaponId: weapon.id,
        x: cx,
        y: cy,
        radius: reach * 0.75 * areaMult(w),
        angle: 0,
        spread: 0,
        bornAt: w.now,
        expiresAt: w.now + 480,
        color: weapon.color ?? palette.accent,
        damage,
        impactIntensity: weaponImpact(weapon),
        impactTrigger: weapon.impactTrigger,
        hitUids: new Set(),
        followPlayer: false,
        statusEffectId: weapon.statusEffectId,
        evolutionBehavior: behavior,
      });
      w.popups.push({
        x: cx,
        y: cy - 28,
        text: weapon.id === 'dev-cursor' ? 'DEL [X]' : (weapon.id === 'kernel-panic' ? '0xBSOD' : 'GLITCH'),
        color: weapon.color ?? '#38bdf8',
        bornAt: w.now,
        vy: 38,
      });
      p.anim = 'attack';
      p.animStartedAt = w.now;
      w.shake = Math.max(w.shake, 6);
      break;
    }

    case 'dvd-bounce': {
      const activeDvds = w.projectiles.filter((pr) => pr.customKind === 'dvd-logo');
      const maxCount = Math.max(1, runWeapon.count);
      if (activeDvds.length < maxCount) {
        // Spawn persistent bouncing DVD screensaver icon
        const angle = (w.rng() * Math.PI * 0.4) + (Math.PI * 0.1) + (Math.floor(w.rng() * 4) * (Math.PI / 2));
        const speed = (weapon.speed ?? 290) * (1 + (runWeapon.level - 1) * 0.08);
        const dvdColors = ['#38bdf8', '#f43f5e', '#a855f7', '#22c55e', '#eab308', '#ec4899', '#06b6d4'];
        const startColor = dvdColors[Math.floor(w.rng() * dvdColors.length)] ?? '#38bdf8';
        w.projectiles.push({
          uid: uid(w),
          weaponId: weapon.id,
          customKind: 'dvd-logo',
          x: p.x,
          y: p.y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius: 22,
          damage,
          impactIntensity: weaponImpact(weapon),
          fromPlayer: true,
          expiresAt: w.now + 999999999,
          targetUid: null,
          turnRate: 0,
          color: startColor,
          trail: [],
          pierce: 9999,
          hitUids: new Set(),
          evolutionBehavior: behavior,
        });
        pushAlert(w, weapon.id === 'dvd-screensaver' ? 'DVD SCREENSAVER OVERDRIVE ACTIVE' : 'DVD BOUNCING LOGO DEPLOYED');
      } else {
        // Update stats on active DVD projectiles
        for (const proj of activeDvds) {
          proj.damage = damage;
          const curSpeed = Math.hypot(proj.vx, proj.vy) || 290;
          const targetSpeed = (weapon.speed ?? 290) * (1 + (runWeapon.level - 1) * 0.08);
          const ratio = targetSpeed / curSpeed;
          proj.vx *= ratio;
          proj.vy *= ratio;
          proj.evolutionBehavior = behavior;
        }
      }
      p.anim = 'attack';
      p.animStartedAt = w.now;
      break;
    }
  }
  stampWeaponArtifacts();
  w.currentWeaponDamageId = undefined;
}

/** Grants any growth-path milestone a weapon has just reached: extra pieces, plus a short announcement. */
function syncWeaponMilestones(w: World) {
  for (const weapon of w.weapons) {
    if (!weapon.def.milestones) continue;
    const fresh = claimMilestones(weapon);
    if (fresh.length === 0) continue;
    if (weapon.def.kind === 'orbit') rebuildOrbiters(w, weapon);
    for (const milestone of fresh) {
      pushAlert(w, `${weapon.def.name} · ${milestone.name}`);
      w.popups.push({ x: w.player.x, y: w.player.y + 30, text: `${milestone.name}`, color: weapon.def.color ?? w.character.palette.accent, bornAt: w.now, vy: 32 });
    }
    w.shake = Math.max(w.shake, 3);
  }
}

function updateOrbiters(w: World, dt: number) {
  const p = w.player;
  const orbitWeapons = w.weapons.filter((entry) => entry.def.kind === 'orbit');
  for (const runWeapon of orbitWeapons) {
    const weapon = runWeapon.def;
    const path = milestoneEffects(weapon, runWeapon.level);
    const flaring = surgeActive(path.surge, w.now);
    const damage = runWeaponDamage(w, runWeapon) * (flaring ? path.surge!.damageMult : 1);
    const radius = weapon.range * areaMult(w) * (flaring ? path.surge!.radiusMult : 1);
    const spin = ((weapon.speed ?? 2.5) / cooldownMult(w)) * (flaring ? path.surge!.spinMult : 1);
    const orbs = w.orbiters.filter((orb) => orb.weaponId === weapon.id);
    for (const orb of orbs) {
    orb.angle += spin * dt;
    orb.radius = radius;
    const ox = p.x + Math.cos(orb.angle) * radius;
    const oy = p.y + Math.sin(orb.angle) * radius;
    forEachNearby(w, ox, oy, 22, (enemy) => {
      if (enemy.dying) return;
      const ready = orb.cooldowns.get(enemy.uid) ?? 0;
      if (w.now < ready) return;
      const reach = 11 + enemy.radius;
      if (dist2(enemy.x, enemy.y, ox, oy) <= reach * reach) {
        orb.cooldowns.set(enemy.uid, w.now + 420);
        if (weapon.id === w.character.weapon.id) cuePrimaryAttackAnimation(p, w.now);
        damageEnemy(w, enemy, damage, weaponImpact(weapon), ox, oy, undefined, 0, undefined, weapon.id);
        if (path.hitBurst) {
          novaDamage(w, ox, oy, path.hitBurst.radius, damage * path.hitBurst.damageMult, 1, path.hitBurst.statusEffectId, weapon.id);
          w.effects.push({ uid: uid(w), kind: 'ring', weaponId: weapon.id, x: ox, y: oy, radius: path.hitBurst.radius, angle: 0, spread: 0,
            bornAt: w.now, expiresAt: w.now + 210, color: weapon.color ?? '#a3e635', damage: 0, impactIntensity: 0, hitUids: new Set(), followPlayer: false });
        }
        if (weapon.id === 'commentstorm-crown' || weapon.id === 'crown-of-replies') {
          const burstRadius = weapon.id === 'crown-of-replies' ? 62 : 38;
          novaDamage(w, ox, oy, burstRadius, damage * 0.32, 1, 'slow', weapon.id);
          w.effects.push({ uid: uid(w), kind: 'ring', weaponId: weapon.id,
            x: ox, y: oy, radius: burstRadius, angle: 0, spread: 0,
            bornAt: w.now, expiresAt: w.now + 230, color: weapon.color ?? '#ffe38d',
            damage: 0, impactIntensity: 0, hitUids: new Set(), followPlayer: false });
          w.popups.push({ x: ox, y: oy - 20, text: weapon.id === 'crown-of-replies' ? '!!' : '?!',
            color: weapon.color ?? '#ffe38d', bornAt: w.now, vy: 28 });
        }
        const behavior = weaponEvolutionBehavior(w, weapon);
        if (behavior?.kind === 'orbit-burst') {
          const burstRadius = behavior.radius ?? 56;
          novaDamage(w, ox, oy, burstRadius, damage * 0.35, 0, behavior.statusEffectId, weapon.id);
          w.effects.push({
            uid: uid(w),
            kind: 'ring',
            x: ox,
            y: oy,
            radius: burstRadius,
            angle: 0,
            spread: 0,
            bornAt: w.now,
            expiresAt: w.now + 220,
            color: weapon.color ?? w.character.palette.accent,
            damage: 0,
            impactIntensity: 0,
            hitUids: new Set(),
            followPlayer: false,
          });
        }
      }
    });
    }
  }
}

export function activateUltimate(w: World): boolean {
  if (w.now < w.ultReadyAt || w.outcome !== 'running') return false;
  const ult = w.character.ultimate;
  w.ultActiveUntil = w.now + ult.durationMs;
  w.ultReadyAt = w.now + ult.cooldownMs * w.ultCooldownMult;
  if (w.character.ultimatePowerState) grantPowerState(w, w.character.ultimatePowerState, ult.durationMs);

  if (ult.effect.novaDamage && ult.effect.novaRadius) {
    const radius = ult.effect.novaRadius * areaMult(w);
    novaDamage(w, w.player.x, w.player.y, radius, ult.effect.novaDamage * w.stats.power, 4);
    damageBreakable(w, w.player.x, w.player.y, radius, ult.effect.novaDamage * w.stats.power, 4, w.player.x, w.player.y);
    w.effects.push({
      uid: uid(w),
      kind: 'ring',
      x: w.player.x,
      y: w.player.y,
      radius,
      angle: 0,
      spread: 0,
      bornAt: w.now,
      expiresAt: w.now + 520,
      color: w.character.palette.glow,
      damage: 0,
      impactIntensity: 0,
      hitUids: new Set(),
      followPlayer: false,
    });
  }
  if (ult.id === 'llamaste-overload') {
    const burstCount = 24;
    const speed = 320;
    for (let i = 0; i < burstCount; i += 1) {
      const angle = (i / burstCount) * Math.PI * 2;
      w.projectiles.push({
        uid: uid(w),
        x: w.player.x,
        y: w.player.y + 10,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 15,
        damage: 52 * damageMult(w),
        impactIntensity: 3,
        fromPlayer: true,
        expiresAt: w.now + 3200,
        targetUid: null,
        turnRate: 0,
        color: '#fb7185',
        trail: [],
        pierce: 99,
        hitUids: new Set(),
        obstacleUids: new Set(),
        weaponId: 'baby-llama-stampede',
        customKind: 'baby-llama',
        isElementalLlama: true,
      });
    }
    spawnParticles(w, w.player.x, w.player.y, '#fb7185', 25, 200);
    spawnParticles(w, w.player.x, w.player.y, '#38bdf8', 16, 180);
    spawnParticles(w, w.player.x, w.player.y, '#a855f7', 16, 180);
  }
  if (ult.id === 'apex-llamageddon') {
    const burstCount = 28;
    const speed = 360;
    for (let i = 0; i < burstCount; i += 1) {
      const angle = (i / burstCount) * Math.PI * 2;
      w.projectiles.push({
        uid: uid(w),
        x: w.player.x,
        y: w.player.y + 10,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 17,
        damage: 64 * damageMult(w),
        impactIntensity: 4,
        fromPlayer: true,
        expiresAt: w.now + 3500,
        targetUid: null,
        turnRate: 0,
        color: '#c084fc',
        trail: [],
        pierce: 99,
        hitUids: new Set(),
        obstacleUids: new Set(),
        weaponId: 'elemental-llama-stampede',
        customKind: 'elemental-llama',
        isElementalLlama: true,
      });
    }
    spawnParticles(w, w.player.x, w.player.y, '#c084fc', 35, 240);
    spawnParticles(w, w.player.x, w.player.y, '#f59e0b', 20, 200);
    spawnParticles(w, w.player.x, w.player.y, '#38bdf8', 20, 200);
  }
  w.shake = Math.max(w.shake, 12);
  pushAlert(w, ult.name);
  pushSfx(w, 'ultimate');
  return true;
}

/* ------------------------------------------------------------------ */
/* Upgrades                                                            */
/* ------------------------------------------------------------------ */

export function relicRecipeEligibility(
  w: Pick<World, 'knownRelicIds' | 'appliedRelicRecipeIds' | 'weapons' | 'activeEvolution'>,
  recipe: RelicRecipeDef,
): { eligible: boolean; reason: string } {
  if (!w.knownRelicIds.includes(recipe.relicId)) {
    return { eligible: false, reason: 'Find its city relic knowledge first.' };
  }
  if (w.appliedRelicRecipeIds.has(recipe.id)) {
    return { eligible: false, reason: 'Already applied during this run.' };
  }
  const weapon = w.weapons.find((entry) => entry.def.id === recipe.baseWeaponId);
  if (!weapon) {
    if (w.activeEvolution?.baseWeaponId === recipe.baseWeaponId) {
      return { eligible: false, reason: 'The signature evolution is active; this relic recipe stays separate.' };
    }
    return { eligible: false, reason: `Bring ${recipe.baseWeaponId} into the run first.` };
  }
  if (weapon.def.id === recipe.result.id) {
    return { eligible: false, reason: 'This weapon already carries the relic treatment.' };
  }
  if (weapon.level < recipe.minWeaponLevel) {
    return { eligible: false, reason: `Level the base weapon to Lv ${recipe.minWeaponLevel}.` };
  }
  return { eligible: true, reason: recipe.triggerLabel };
}

/** Level-up rerolls granted per run (flat cap, no meta-progression scaling yet). */
const LEVEL_UP_REROLLS_PER_RUN = 3;

export function rollUpgradeChoices(w: World, count = 3, rng: () => number = w.rng): UpgradeDef[] {
  const pool: UpgradeDef[] = UPGRADES.filter((u) => {
    if (u.weaponKinds && !w.weapons.some((weapon) => u.weaponKinds!.includes(weapon.def.kind))) return false;
    return (w.upgradeStacks[u.id] ?? 0) < u.maxStacks;
  }).map((u) => ({ ...u, cardKind: 'upgrade' as const }));
  for (const weapon of w.weapons) {
    if (weapon.level < 8) {
      pool.push({
        id: `level-${weapon.def.id}`, name: `${weapon.def.name} +`, description: `Level up ${weapon.def.name}. More damage per hit.`,
        weight: 11, maxStacks: 7, effects: [], cardKind: 'weapon', weaponId: weapon.def.id,
      });
    }
  }
  if (w.weapons.length < 6) {
    for (const weapon of Object.values(WEAPONS_BY_ID)) {
      if (!grpdWeaponEligible(w, weapon.id)) continue;
      if (w.disabledWeaponIds && w.disabledWeaponIds.includes(weapon.id)) continue;
      if (!isWeaponUnlockedForLoot(weapon, w.unlockedCharacterIds, [...w.unlockedMapFindIds, ...w.mapFindIds])) continue;
      if (!w.weapons.some((entry) => entry.def.id === weapon.id)) {
        pool.push({ id: `weapon-${weapon.id}`, name: weapon.name, description: weapon.description, weight: grpdWeaponOfferWeight(w, weapon.id, weaponLootWeight(weapon)), maxStacks: 1, effects: [], cardKind: 'weapon', weaponId: weapon.id });
      }
    }
  }
  for (const passive of PASSIVES) {
    if (w.disabledPassiveIds && w.disabledPassiveIds.includes(passive.id)) continue;
    const owned = w.passives.find((entry) => entry.def.id === passive.id);
    if ((!owned && w.passives.length < 6) || (owned && owned.stacks < passive.maxStacks)) {
      pool.push({ id: `passive-${passive.id}`, name: passive.name, description: passive.description, weight: passive.weight, maxStacks: passive.maxStacks, effects: passive.effects, cardKind: 'passive', passiveId: passive.id });
    }
  }
  for (const evolution of EVOLUTIONS) {
    if (evolution.endgameOnly && !w.endgameEvolutionsEnabled) continue;
    if (w.disabledWeaponIds && w.disabledWeaponIds.includes(evolution.id)) continue;
    const weapon = w.weapons.find((entry) => entry.def.id === evolution.baseWeaponId);
    if (!weapon || weapon.def.id === evolution.id) continue;

    // Check base weapon level (if requiredBaseLevel specified, or if requiredWeaponId is set default to 8 maxed)
    const reqBase = evolution.requiredBaseLevel ?? (evolution.requiredWeaponId ? 8 : 1);
    if (weapon.level < reqBase) continue;

    // Check partner weapon if specified (e.g. requires another weapon maxed)
    if (evolution.requiredWeaponId) {
      const partner = w.weapons.find((entry) => entry.def.id === evolution.requiredWeaponId);
      const reqPartner = evolution.requiredWeaponLevel ?? 8;
      if (!partner || partner.level < reqPartner) continue;
    }

    // Check passive if specified
    if (evolution.requiredPassiveId) {
      const passive = w.passives.find((entry) => entry.def.id === evolution.requiredPassiveId);
      if (!passive) continue;
    }

    pool.push({ id: `evolution-${evolution.id}`, name: evolution.name, description: evolution.description, weight: 16, maxStacks: 1, effects: [], cardKind: 'evolution', evolutionId: evolution.id });
  }
  for (const recipe of RELIC_RECIPES) {
    const eligibility = relicRecipeEligibility(w, recipe);
    if (eligibility.eligible) {
      pool.push({
        id: `relic-${recipe.id}`,
        name: recipe.name,
        description: recipe.description,
        weight: 12,
        maxStacks: 1,
        effects: [],
        cardKind: 'relic-evolution',
        relicRecipeId: recipe.id,
      });
    }
  }

  const picks: UpgradeDef[] = [];
  const available = [...pool];
  while (picks.length < count && available.length > 0) {
    const totalWeight = available.reduce((sum, u) => sum + u.weight, 0);
    let roll = rng() * totalWeight;
    let index = 0;
    for (let i = 0; i < available.length; i += 1) {
      roll -= available[i]!.weight;
      if (roll <= 0) {
        index = i;
        break;
      }
    }
    picks.push(available[index]!);
    available.splice(index, 1);
  }
  return picks;
}

/**
 * A number that stays the same until the player's build changes: how many level-ups are behind them,
 * plus what they hold and how far each piece has grown. Level-up choices are drawn from it, so the
 * options the Live Game Bar shows ahead of time are exactly the ones offered when the level arrives.
 */
export function levelUpPreviewSeed(w: World): number {
  // `level - pendingLevelUps` is the same just before and just after the level lands.
  let seed = (w.level - w.pendingLevelUps) * 7919;
  for (const [id, stacks] of Object.entries(w.upgradeStacks)) {
    for (let i = 0; i < id.length; i += 1) seed = Math.imul(seed ^ id.charCodeAt(i), 16777619);
    seed = Math.imul(seed ^ stacks, 2246822519);
  }
  for (const weapon of w.weapons) {
    for (let i = 0; i < weapon.def.id.length; i += 1) seed = Math.imul(seed ^ weapon.def.id.charCodeAt(i), 16777619);
    seed = Math.imul(seed ^ weapon.level, 3266489917);
  }
  for (const passive of w.passives) {
    for (let i = 0; i < passive.def.id.length; i += 1) seed = Math.imul(seed ^ passive.def.id.charCodeAt(i), 16777619);
    seed = Math.imul(seed ^ passive.stacks, 668265263);
  }
  return seed >>> 0;
}

/** The next level-up's options, without spending the run's random stream. Same build, same options. */
export function previewUpgradeChoices(w: World, count = 3): UpgradeDef[] {
  return rollUpgradeChoices(w, count, createRng(levelUpPreviewSeed(w)));
}

export function isWeaponUnlockedForLoot(weapon: WeaponDef, unlockedCharacterIds: readonly string[], findIds: readonly string[] = []): boolean {
  return (!weapon.lootUnlockCharacterId || unlockedCharacterIds.includes(weapon.lootUnlockCharacterId))
    && (!weapon.lootUnlockDiscoveryId || findIds.includes(weapon.lootUnlockDiscoveryId));
}

export function weaponLootWeight(weapon: WeaponDef): number {
  return weapon.kind === 'hazard' ? 2 : 5;
}

function grpdWeaponEligible(w: World, weaponId: string): boolean {
  return !isGrpdPlayableWeapon(weaponId) || w.grpdActiveWeaponIds.includes(weaponId);
}

function grpdWeaponOfferWeight(w: World, weaponId: string, baseWeight: number): number {
  return isGrpdPlayableWeapon(weaponId)
    ? grpdOfferWeight(baseWeight, w.grpdCareerKills, w.grpdSpawnTierByWeaponId[weaponId] ?? 1, w.grpdAutoIncreaseEnabled)
    : baseWeight;
}

export function applyUpgrade(w: World, upgrade: UpgradeDef) {
  if (upgrade.cardKind === 'relic-evolution' && upgrade.relicRecipeId) {
    const recipe = RELIC_RECIPES_BY_ID[upgrade.relicRecipeId];
    if (!recipe || !relicRecipeEligibility(w, recipe).eligible) return;
  }
  w.upgradeStacks[upgrade.id] = (w.upgradeStacks[upgrade.id] ?? 0) + 1;

  if (upgrade.cardKind === 'weapon' && upgrade.weaponId) {
    const existing = w.weapons.find((weapon) => weapon.def.id === upgrade.weaponId);
    if (existing) {
      existing.level = Math.min(8, existing.level + 1);
      if (existing.def.kind === 'orbit') rebuildOrbiters(w);
    } else {
      const def = WEAPONS_BY_ID[upgrade.weaponId];
      if (def && w.weapons.length < 6) {
        const runWeapon = { def, level: 1, count: def.count ?? 1, readyAt: w.now + 500 };
        w.weapons.push(runWeapon);
        if (def.kind === 'orbit') rebuildOrbiters(w, runWeapon);
        pushAlert(w, `${def.name} equipped`);
      }
    }
  }
  if (upgrade.cardKind === 'passive' && upgrade.passiveId) {
    const def = PASSIVES_BY_ID[upgrade.passiveId];
    if (def) {
      const existing = w.passives.find((passive) => passive.def.id === def.id);
      if (existing) existing.stacks += 1;
      else if (w.passives.length < 6) w.passives.push({ def, stacks: 1 });
      for (const effect of def.effects) applyEffect(w, effect);
      pushAlert(w, `${def.name} picked up`);
    }
  }
  if (upgrade.cardKind === 'evolution' && upgrade.evolutionId) {
    const evolution = EVOLUTIONS_BY_ID[upgrade.evolutionId];
    const weapon = evolution && w.weapons.find((entry) => entry.def.id === evolution.baseWeaponId);
    if (evolution && weapon) {
      weapon.def = evolution.result;
      weapon.level = Math.min(8, weapon.level + 1);
      if (weapon.def.kind === 'orbit') rebuildOrbiters(w, weapon);
      pushAlert(w, `${evolution.name} evolved`);
      if (evolution.requiredWeaponId) {
        w.popups.push({
          x: w.player.x,
          y: w.player.y + 32,
          text: `FUSION · ${evolution.name}`,
          color: evolution.color,
          bornAt: w.now,
          vy: 35,
        });
        w.shake = Math.max(w.shake, 4);
      }
    }
  }
  if (upgrade.cardKind === 'relic-evolution' && upgrade.relicRecipeId) {
    const recipe = RELIC_RECIPES_BY_ID[upgrade.relicRecipeId];
    const eligibility = recipe ? relicRecipeEligibility(w, recipe) : undefined;
    const weapon = recipe && w.weapons.find((entry) => entry.def.id === recipe.baseWeaponId);
    if (recipe && eligibility?.eligible && weapon) {
      weapon.def = recipe.result;
      weapon.level = Math.min(8, weapon.level + 1);
      w.activeRelicRecipe = recipe;
      w.appliedRelicRecipeIds.add(recipe.id);
      if (weapon.def.kind === 'orbit') rebuildOrbiters(w, weapon);
      pushAlert(w, `${recipe.name} evolved · relic recipe`);
      w.popups.push({
        x: w.player.x,
        y: w.player.y + 30,
        text: `RELIC · ${recipe.name}`,
        color: recipe.color,
        bornAt: w.now,
        vy: 30,
      });
    }
  }

  for (const effect of upgrade.effects) {
    applyEffect(w, effect);
  }
  w.pendingLevelUps = Math.max(0, w.pendingLevelUps - 1);
}

/** Decline every offered upgrade for the current level-up without applying any effect. */
export function skipLevelUp(w: World) {
  w.pendingLevelUps = Math.max(0, w.pendingLevelUps - 1);
}

/** Consume one of the run's limited level-up rerolls. Returns false if none remain. */
export function consumeReroll(w: World): boolean {
  if (w.rerollsRemaining <= 0) return false;
  w.rerollsRemaining -= 1;
  return true;
}

/** Apply a revealed chest prize exactly when its reel lands (or is skipped). */
export function claimLootPrize(w: World, prize: LootPrizeDef) {
  if (w.claimedLootPrizes.has(prize)) return;
  w.claimedLootPrizes.add(prize);
  w.openedPrizes.push(prize.label);
  switch (prize.kind) {
    case 'cred':
      w.cred += prize.amount ?? 0;
      w.popups.push({
        x: w.player.x, y: w.player.y + 30, text: prize.label,
        color: '#ffd166', bornAt: w.now, vy: 28,
      });
      break;
    case 'token':
      w.lootTokensGained += prize.amount ?? 1;
      w.popups.push({
        x: w.player.x, y: w.player.y + 30, text: prize.label,
        color: '#f59e0b', bornAt: w.now, vy: 28,
      });
      break;
    case 'heal':
      w.player.hp = clamp(w.player.hp + (prize.amount ?? 0), 0, w.player.maxHp);
      w.popups.push({
        x: w.player.x, y: w.player.y + 30, text: prize.label,
        color: '#7dffb2', bornAt: w.now, vy: 28,
      });
      break;
    case 'stat': {
      if (prize.stat && prize.add !== undefined) {
        const current = w.stats[prize.stat];
        w.stats[prize.stat] = current + prize.add;
        if (prize.stat === 'maxHp') {
          w.player.maxHp = w.stats.maxHp;
          w.player.hp = clamp(w.player.hp, 1, w.player.maxHp);
        }
      }
      w.popups.push({
        x: w.player.x, y: w.player.y + 30, text: prize.label,
        color: '#6ee7ff', bornAt: w.now, vy: 28,
      });
      break;
    }
    case 'weapon': {
      // Pick a weapon the player doesn't own yet and add it.
      const unowned = Object.values(WEAPONS_BY_ID).filter(
        (wep) => grpdWeaponEligible(w, wep.id)
          && !(w.disabledWeaponIds ?? []).includes(wep.id)
          && isWeaponUnlockedForLoot(wep, w.unlockedCharacterIds)
          && !w.weapons.some((entry) => entry.def.id === wep.id),
      );
      if (unowned.length > 0 && w.weapons.length < 6) {
        const totalWeight = unowned.reduce((sum, weapon) => sum + grpdWeaponOfferWeight(w, weapon.id, weaponLootWeight(weapon)), 0);
        let roll = w.rng() * totalWeight;
        const def = unowned.find((weapon) => (roll -= grpdWeaponOfferWeight(w, weapon.id, weaponLootWeight(weapon))) <= 0) ?? unowned[unowned.length - 1]!;
        const runWeapon = { def, level: 1, count: def.count ?? 1, readyAt: w.now + 500 };
        w.weapons.push(runWeapon);
        if (def.kind === 'orbit') rebuildOrbiters(w, runWeapon);
        pushAlert(w, `${def.name} unlocked`);
        w.popups.push({
          x: w.player.x, y: w.player.y + 30, text: `+ ${def.name}`,
          color: '#a78bfa', bornAt: w.now, vy: 28,
        });
      } else {
        // Arsenal is full — give cred instead.
        w.cred += 80;
        w.popups.push({
          x: w.player.x, y: w.player.y + 30, text: '+80 Cred',
          color: '#ffd166', bornAt: w.now, vy: 28,
        });
      }
      break;
    }
    case 'lokpet': {
      const pet = prize.lokPet ?? rollLokPet(w.rng);
      spawnLokPet(w, pet);
      w.popups.push({
        x: w.player.x,
        y: w.player.y + 30,
        text: `+ ${pet.name}`,
        color: LOKPET_ELEMENT_COLORS[pet.element],
        bornAt: w.now,
        vy: 28,
      });
      break;
    }
    case 'card-pack':
      if (prize.cardPackId) w.cardPacksFound.push(prize.cardPackId);
      w.popups.push({ x: w.player.x, y: w.player.y + 30, text: prize.label, color: '#f0abfc', bornAt: w.now, vy: 28 });
      break;
  }
}

function spawnLootBox(w: World, x: number, y: number) {
  w.pickups.push({
    uid: uid(w), kind: 'loot-box', x, y,
    vx: randRange(w.rng, -20, 20), vy: randRange(w.rng, -20, 20),
    value: 0, bornAt: w.now,
  });
}

function applyEffect(w: World, effect: UpgradeDef['effects'][number]) {
  switch (effect.kind) {
      case 'stat': {
        const current = w.stats[effect.stat];
        let next = current;
        if (effect.add !== undefined) next += effect.add;
        if (effect.mult !== undefined) next *= effect.mult;
        w.stats[effect.stat] = next;
        if (effect.stat === 'maxHp') {
          w.player.maxHp = w.stats.maxHp;
          w.player.hp = clamp(w.player.hp, 1, w.player.maxHp);
        }
        if (effect.stat === 'armor') {
          w.stats.armor = clamp(w.stats.armor, 0, 0.6);
        }
        break;
      }
      case 'weaponLevel':
        for (const weapon of w.weapons) weapon.level = Math.min(8, weapon.level + effect.amount);
        w.weaponLevel = w.weapons[0]?.level ?? w.weaponLevel;
        break;
      case 'weaponCount':
        for (const weapon of w.weapons) {
          if (weapon.def.kind === 'orbit' || weapon.def.kind === 'projectile' || weapon.def.kind === 'homing') weapon.count += effect.amount;
        }
        w.weaponCount += effect.amount;
        rebuildOrbiters(w);
        break;
      case 'heal':
        w.player.hp = clamp(w.player.hp + effect.amount, 0, w.player.maxHp);
        w.popups.push({
          x: w.player.x, y: w.player.y + 26, text: `+${effect.amount}`,
          color: '#7dffb2', bornAt: w.now, vy: 30,
        });
        break;
      case 'ultimateCooldown':
        w.ultCooldownMult *= effect.mult;
        break;
  }
}

function gainXp(w: World, amount: number) {
  w.xp += amount * w.xpMult * streetMod(w, 'xpMult') * (w.twists.curse?.kind === 'thin' && w.now < w.twists.curse.until ? 0.5 : 1);
  while (w.xp >= w.xpToNext) {
    w.xp -= w.xpToNext;
    w.level += 1;
    w.xpToNext = xpForLevel(w.level);
    w.pendingLevelUps += 1;
    pushSfx(w, 'levelUp');
  }
}

/* ------------------------------------------------------------------ */
/* Movement                                                            */
/* ------------------------------------------------------------------ */

function clampToArena(w: World, actor: Actor) {
  if (w.area.endless) {
    if (w.endless?.inDungeon || w.endless?.inBuilding) {
      const e = w.endless;
      const hw = e.dungeonBounds.w / 2;
      const hh = e.dungeonBounds.h / 2;
      actor.x = clamp(actor.x, e.dungeonCenterX - hw + actor.radius, e.dungeonCenterX + hw - actor.radius);
      actor.y = clamp(actor.y, e.dungeonCenterY - hh + actor.radius, e.dungeonCenterY + hh - actor.radius);
    }
    // On the open streets: no walls at all.
    return;
  }
  const halfW = w.bounds.w / 2;
  const halfH = w.bounds.h / 2;
  actor.x = clamp(actor.x, -halfW + actor.radius, halfW - actor.radius);
  actor.y = clamp(actor.y, -halfH + actor.radius, halfH - actor.radius);
}

function collideObstacles(w: World, actor: Actor) {
  if (w.obstacleGrid.size === 0) return;
  // Only the cells within reach of the actor's radius can hold a box it
  // might overlap -- was a scan of every obstacle for every actor, which
  // dominated frame time once enemy counts climbed into the hundreds
  // (profiled at ~40% of a step at 850 enemies on endless-streets).
  const reach = Math.ceil((actor.radius + 4) / CELL);
  const baseX = Math.floor(actor.x / CELL);
  const baseY = Math.floor(actor.y / CELL);
  // Soft boxes (page overlay text) stop the player but not enemies, and not the player mid-dash.
  const ignoresSoft = 'def' in actor || (actor === w.player && w.player.dashUntil > w.now);
  for (let ix = -reach; ix <= reach; ix += 1) {
    for (let iy = -reach; iy <= reach; iy += 1) {
      const bucket = w.obstacleGrid.get((baseX + ix + 512) * 4096 + (baseY + iy + 512));
      if (!bucket) continue;
      for (const box of bucket) {
        if (box.soft && ignoresSoft) continue;
        // Cheap reject before the precise test.
        if (Math.abs(actor.x - box.x) > box.w / 2 + actor.radius + 4) continue;
        if (Math.abs(actor.y - box.y) > box.h / 2 + actor.radius + 4) continue;
        resolveCircleBox(actor, actor.radius, box);
      }
    }
  }
}

function activatePotholes(w: World, x: number, y: number, radius: number, trigger?: PotholeTrigger) {
  if (!trigger) return;
  for (const pothole of w.potholes) {
    if (pothole.state !== 'dormant' || pothole.trigger !== trigger) continue;
    if (Math.abs(x - pothole.x) > pothole.w / 2 + radius || Math.abs(y - pothole.y) > pothole.h / 2 + radius) continue;
    pothole.state = 'opening';
    pothole.openingStartedAt = w.now;
    spawnParticles(w, pothole.x, pothole.y, '#f97316', 12, 100);
    w.shake = Math.max(w.shake, 5);
    pushAlert(w, 'GROUND BREAK — POTHOLE OPENING');
    w.popups.push({ x: pothole.x, y: pothole.y - pothole.h / 2 - 12, text: 'MOVE', color: '#ffb347', bornAt: w.now, vy: 26 });
  }
}

/** Prime the nearest movable prop for a single, boosted reverse launch. */
export function primePhysicsObject(w: World, x: number, y: number): BreakableObstacle | null {
  if (!w.physicsObjectClicksEnabled) return null;
  const reach = 12 + w.physicsObjectClickRadiusBonus;
  const target = w.breakables
    .filter((b) => !b.broken && b.movable)
    .filter((b) => Math.abs(x - b.x) <= b.w / 2 + reach && Math.abs(y - b.y) <= b.h / 2 + reach)
    .sort((a, b) => (a.x - x) ** 2 + (a.y - y) ** 2 - ((b.x - x) ** 2 + (b.y - y) ** 2))[0];
  if (!target) return null;
  target.clickPrimed = true;
  target.clickPrimedAt = w.now;
  w.popups.push({ x: target.x, y: target.y - target.h / 2 - 14, text: 'NEXT HIT: REVERSE LAUNCH', color: '#7dd3fc', bornAt: w.now, vy: 20 });
  return target;
}

function resetPropChain(prop: BreakableObstacle, active = false) {
  prop.chainActive = active;
  prop.chainCycles = 0;
  prop.chainVelocityBudget = active ? PROP_CHAIN_MAX_SPEED : 0;
  prop.chainBoostPending = false;
  prop.chainContactUids.clear();
  prop.chainHitUids.clear();
  prop.landedHeatActive = false;
  prop.heatNextTickAt = 0;
}

function startEnemyPropChain(w: World, prop: BreakableObstacle, enemy: EnemyActor) {
  if (prop.landedHeatActive) resetPropChain(prop);
  if (prop.chainActive && prop.chainContactUids.has(enemy.uid)) return;
  if (!prop.chainActive) {
    resetPropChain(prop, true);
    w.popups.push({
      x: prop.x,
      y: prop.y - prop.h / 2 - 12,
      text: 'IMPACT CHAIN',
      color: '#ffb347',
      bornAt: w.now,
      vy: 24,
    });
  }
  prop.chainContactUids.add(enemy.uid);

  let dx = prop.x - enemy.x;
  let dy = prop.y - enemy.y;
  const length = Math.hypot(dx, dy) || 1;
  dx /= length;
  dy /= length;
  const isHeavy = prop.propVariant === 'heavy-metal';
  const intensity = isHeavy ? 4 : prop.propVariant === 'light-breakable' ? 2 : 3;
  const launchSpeed = resolveImpactTravel(
    intensity,
    prop.mass,
    isHeavy ? 0.15 : 0,
  );
  const enemyMomentum = Math.max(80, enemy.speed * 0.7) / Math.max(1, prop.mass);
  // Heavy props need a slow, deliberate shove that still reaches the moving
  // damage threshold; the other profiles keep their quick arcade response.
  const launchScale = isHeavy ? 1.8 : 0.78;
  prop.vx += dx * (launchSpeed * launchScale + enemyMomentum);
  prop.vy += dy * (launchSpeed * launchScale + enemyMomentum);
  prop.impactIntensity = Math.max(prop.impactIntensity, intensity) as ImpactIntensity;
  prop.nextEnemyImpactAt = w.now + (prop.chainCycles === 0 ? PROP_CHAIN_FIRST_HIT_DELAY_MS : PROP_CHAIN_CONTACT_COOLDOWN_MS);
  spawnParticles(w, prop.x, prop.y, '#ffb347', 5, 80);
  w.shake = Math.max(w.shake, 3);
}

function activateLandedHeat(w: World, prop: BreakableObstacle) {
  if (prop.landedHeatActive) return;
  prop.vx = 0;
  prop.vy = 0;
  prop.landedHeatActive = true;
  prop.heatNextTickAt = w.now;
  w.popups.push({
    x: prop.x,
    y: prop.y - prop.h / 2 - 12,
    text: 'SUPERHEATED',
    color: '#ff4d5e',
    bornAt: w.now,
    vy: 22,
  });
  spawnParticles(w, prop.x, prop.y, '#ff4d5e', 12, 120);
  w.shake = Math.max(w.shake, 4);
}

function updateLandedHeat(w: World, prop: BreakableObstacle) {
  if (!prop.landedHeatActive || w.now < prop.heatNextTickAt) return;
  prop.heatNextTickAt = w.now + PROP_HEAT_TICK_MS;
  if (dist2(w.player.x, w.player.y, prop.x, prop.y) <= (LANDED_HEAT_RADIUS + w.player.radius) ** 2) {
    damagePlayer(w, PROP_HEAT_DAMAGE, prop.x, prop.y);
  }
  for (const enemy of w.enemies) {
    if (enemy.dying || dist2(enemy.x, enemy.y, prop.x, prop.y) > (LANDED_HEAT_RADIUS + enemy.radius) ** 2) continue;
    damageEnemy(w, enemy, PROP_HEAT_DAMAGE * w.stats.power, 0, prop.x, prop.y, 'burning');
  }
  spawnParticles(w, prop.x, prop.y, '#ff4d5e', 3, 55);
}

function applyPropImpact(
  w: World,
  x: number,
  y: number,
  radius: number,
  intensity: ImpactIntensity,
  fromX = x,
  fromY = y,
  impactTrigger?: PotholeTrigger,
  fromPlayer = true,
) {
  if (intensity <= 0) return;
  activatePotholes(w, x, y, radius, impactTrigger);
  for (const b of w.breakables) {
    if (b.broken || !b.movable || Math.abs(x - b.x) > b.w / 2 + radius || Math.abs(y - b.y) > b.h / 2 + radius) continue;
    const requiredIntensity = b.propVariant === 'heavy-metal' ? 4 : b.propVariant === 'medium-movable' ? 2 : 1;
    let dx = b.x - fromX;
    let dy = b.y - fromY;
    let length = Math.hypot(dx, dy);
    if (length < 0.01) {
      dx = b.x - w.player.x;
      dy = b.y - w.player.y;
      length = Math.hypot(dx, dy);
    }
    if (length < 0.01) {
      dx = 1;
      dy = 0;
      length = 1;
    }
    dx /= length;
    dy /= length;
    if (fromPlayer) {
      b.lastPlayerImpactX = dx;
      b.lastPlayerImpactY = dy;
    }
    if (intensity < requiredIntensity) continue;
    if (b.landedHeatActive) resetPropChain(b);
    const reverseLaunch = fromPlayer && b.clickPrimed;
    const launchDirectionX = reverseLaunch ? -b.lastPlayerImpactX : dx;
    const launchDirectionY = reverseLaunch ? -b.lastPlayerImpactY : dy;
    const velocityMultiplier = reverseLaunch ? 4 : 1;
    if (reverseLaunch) b.clickPrimed = false;
    b.impactVelocityMultiplier = velocityMultiplier;
    const launchSpeed = resolveImpactTravel(intensity, b.mass, b.propVariant === 'heavy-metal' ? 0.15 : 0) * velocityMultiplier * w.cardEffects.propBounceMult;
    const pushScale = b.propVariant === 'heavy-metal' ? 0.62 : 0.78;
    b.vx += launchDirectionX * launchSpeed * pushScale;
    b.vy += launchDirectionY * launchSpeed * pushScale;
    b.impactIntensity = intensity > b.impactIntensity ? intensity : b.impactIntensity;
    if (intensity >= 3) {
      spawnParticles(w, b.x, b.y, b.propVariant === 'heavy-metal' ? '#cbd5e1' : '#ffd166', 4, 65);
      w.shake = Math.max(w.shake, intensity >= 4 ? 4 : 2);
    }
  }
}

function syncObstacleAabbs(w: World) {
  w.obstacles = w.breakables
    .filter((b) => !b.broken)
    .map(({ x, y, w: bw, h: bh, soft }) => (soft ? { x, y, w: bw, h: bh, soft } : { x, y, w: bw, h: bh }));
  w.obstacleGridDirty = true;
}

/**
 * Add obstacles to a running world (the page overlay streams DOM elements in
 * as the player scrolls). One sync for the whole batch -- syncObstacleAabbs is
 * O(n), so adding blocks one at a time would be quadratic.
 */
export function addBreakables(w: World, defs: ObstacleDef[]): BreakableObstacle[] {
  const added = defs.filter((d) => d.kind !== 'pothole').map((d) => createBreakable(w, d));
  if (added.length === 0) return added;
  w.breakables.push(...added);
  syncObstacleAabbs(w);
  return added;
}

/** Drop obstacles by uid (streamed out of range, or already handled by the host after breaking). */
export function removeBreakables(w: World, uids: ReadonlySet<number>): void {
  if (uids.size === 0) return;
  const kept = w.breakables.filter((b) => !uids.has(b.uid));
  if (kept.length === w.breakables.length) return;
  w.breakables = kept;
  syncObstacleAabbs(w);
}

/**
 * Page overlay: contact damage from the player's own body (shoulder-barging a block, bulldozing through one on a
 * dash). Same path as every other hit, so flash, cracks, drops, sound and the hit log all react; it never raises
 * a crater because its radius stays under `IMPACT_MIN_RADIUS`.
 */
export function damageBlocksNear(w: World, x: number, y: number, radius: number, amount: number, impactIntensity: ImpactIntensity = 0): void {
  damageBreakable(w, x, y, Math.min(radius, IMPACT_MIN_RADIUS - 1), amount, impactIntensity);
}

function damageBreakable(
  w: World,
  x: number,
  y: number,
  radius: number,
  amount: number,
  impactIntensity: ImpactIntensity = 0,
  fromX = x,
  fromY = y,
  impactTrigger?: PotholeTrigger,
  fromPlayer = true,
) {
  applyPropImpact(w, x, y, radius, impactIntensity, fromX, fromY, impactTrigger, fromPlayer);
  if (w.cardEffects.unbreakableProps) return;
  if (radius >= IMPACT_MIN_RADIUS) {
    if (w.impacts.length >= IMPACT_CAP) w.impacts.shift();
    w.impacts.push({ x, y, radius, amount, intensity: impactIntensity, at: w.now });
  }
  for (const b of w.breakables) {
    if (b.broken || Math.abs(x - b.x) > b.w / 2 + radius || Math.abs(y - b.y) > b.h / 2 + radius) continue;
    if (!b.breakable) continue;
    const breakageMult = 1 + b.rawDataBreakage * (w.area.rawDataBreakage?.damageVulnerability ?? 0);
    const dealt = Math.max(1, amount * breakageMult);
    b.hp -= dealt;
    b.lastHitAt = w.now;
    b.lastHitX = x;
    b.lastHitY = y;
    b.lastDamage = dealt;
    if (b.kind === 'boulder-crumbler') shrinkCrumbler(w, b);
    if (b.kind === 'glass-block' || b.kind === 'ice-block') {
      // Cracks grow from where the block was really hit.
      const marks = b.hitMarks ?? (b.hitMarks = []);
      marks.push(x, y);
      if (marks.length > 12) marks.splice(0, marks.length - 12);
      pushSfx(w, 'blockCrack');
    }
    if (w.propHits.length >= PROP_HIT_CAP) w.propHits.shift();
    w.propHits.push({ uid: b.uid, x, y, radius, amount: dealt, intensity: impactIntensity, kill: b.hp <= 0, at: w.now });
    if (b.hp > 0) {
      if (b.hp <= b.maxHp * 0.5) spawnParticles(w, b.x, b.y, b.kind === 'barrel' ? '#ff9f43' : '#ffe08a', 2, 35);
      continue;
    }
    b.broken = true;
    b.brokenAt = w.now;
    pushSfx(w, b.kind === 'glass-block' ? 'glassShatter' : b.kind === 'ice-block' ? 'iceShatter' : 'obstacleBreak');
    const count = b.kind === 'barrel' ? 16 : b.kind === 'neon-sign' ? 6 : 10;
    if (b.kind === 'glass-block') {
      spawnParticles(w, b.x, b.y, '#bff6ff', 16, 170);
      spawnParticles(w, b.x, b.y, '#ffffff', 8, 120);
    } else if (b.kind === 'ice-block') {
      spawnParticles(w, b.x, b.y, '#d8f3ff', 14, 150);
      spawnParticles(w, b.x, b.y, '#7dd3fc', 8, 100);
    } else {
      spawnParticles(w, b.x, b.y, b.kind === 'neon-sign' ? '#4de1ff' : b.kind === 'barrel' ? '#f0760a' : '#c99055', count, 130);
    }
    if (b.kind === 'barrel') {
      forEachNearby(w, b.x, b.y, 100, (enemy) => {
        if (dist2(enemy.x, enemy.y, b.x, b.y) <= (80 + enemy.radius) ** 2) {
          damageEnemy(w, enemy, 18 * w.stats.power, 3, b.x, b.y);
        }
      });
    }
    if (b.kind === 'glass-block') {
      // Flying shards cut anything standing right at the pane.
      forEachNearby(w, b.x, b.y, 80, (enemy) => {
        if (dist2(enemy.x, enemy.y, b.x, b.y) <= (62 + enemy.radius) ** 2) damageEnemy(w, enemy, 8 * w.stats.power, 2, b.x, b.y);
      });
    }
    if (b.kind === 'boulder-crumbler') {
      crumblerReward(w, b);
      pushSfx(w, 'obstacleBreak');
    }
    if (b.kind === 'ice-block') {
      // The block bursts into a slick puddle of ice shards.
      spawnIceTrail(w, b.x, b.y, 0.9);
      forEachNearby(w, b.x, b.y, 70, (enemy) => {
        if (dist2(enemy.x, enemy.y, b.x, b.y) <= (54 + enemy.radius) ** 2) damageEnemy(w, enemy, 6 * w.stats.power, 2, b.x, b.y);
      });
    }
    if (b.kind === 'server-rack') {
      forEachNearby(w, b.x, b.y, 90, (enemy) => {
        if (dist2(enemy.x, enemy.y, b.x, b.y) <= (72 + enemy.radius) ** 2) {
          damageEnemy(w, enemy, 14 * w.stats.power, 2, b.x, b.y);
        }
      });
      pushAlert(w, 'RACK OVERLOAD');
    }
    if (b.kind === 'crate' || b.kind === 'crate-breakable' || b.kind === 'barrel') {
      w.pickups.push({ uid: uid(w), kind: 'xp', x: b.x, y: b.y, vx: 0, vy: 0, value: b.kind === 'barrel' ? 12 : 6, bornAt: w.now });
      if (b.kind === 'crate-breakable' && w.rng() > 0.45) {
        w.pickups.push({
          uid: uid(w),
          kind: w.rng() > 0.5 ? 'cred' : 'health',
          x: b.x + randRange(w.rng, -10, 10),
          y: b.y + randRange(w.rng, -10, 10),
          vx: 0,
          vy: 0,
          value: w.rng() > 0.5 ? 8 : 10,
          bornAt: w.now,
        });
      }
    }
    if (b.kind === 'page-block') {
      // Demolition is the whole loop on a page, so every block pays a little XP -- that's what drives level-ups there.
      w.pickups.push({ uid: uid(w), kind: 'xp', x: b.x, y: b.y, vx: 0, vy: 0, value: clamp(Math.round(b.maxHp / 40), 2, 10), bornAt: w.now });
    }
    if (b.kind === 'street-lamp') {
      b.hazardUntil = w.now + 5200;
      b.hazardNextTickAt = w.now;
      b.fallAngle = (w.rng() > 0.5 ? 1 : -1) * (Math.PI / 2);
      pushAlert(w, 'LIVE WIRE — KEEP CLEAR');
    }
    if (NEW_STREET_PROP_KINDS.has(b.kind)) {
      w.pickups.push({ uid: uid(w), kind: 'xp', x: b.x, y: b.y, vx: 0, vy: 0, value: 5, bornAt: w.now });
      const bonusChance = NEW_PROP_BONUS_DROP_CHANCE * (w.area.endless ? NEW_PROP_BONUS_DROP_ENDLESS_MULT : 1);
      if (w.rng() < bonusChance) {
        w.pickups.push({
          uid: uid(w),
          kind: w.rng() > 0.5 ? 'cred' : 'health',
          x: b.x + randRange(w.rng, -10, 10),
          y: b.y + randRange(w.rng, -10, 10),
          vx: 0,
          vy: 0,
          value: w.rng() > 0.5 ? 8 : 10,
          bornAt: w.now,
        });
      }
      const coinChance = RARE_CURRENCY_BASE_CHANCE * (w.area.endless ? RARE_CURRENCY_ENDLESS_MULT : 1);
      if (w.rng() < coinChance) {
        w.pickups.push({ uid: uid(w), kind: 'coin', x: b.x, y: b.y, vx: 0, vy: 0, value: 1, bornAt: w.now });
      }
    }
    if (b.kind === 'fire-hydrant') {
      spawnFluidTile(w, b.x, b.y, 'water', b.uid);
      pushAlert(w, 'HYDRANT BLOWN — WATER MAIN OPEN');
    }
    if (b.kind === 'car-wreck') {
      spawnFluidTile(w, b.x, b.y, 'oil', b.uid);
    }
    if (b.kind === 'ac-unit') {
      spawnFluidTile(w, b.x, b.y, 'coolant', b.uid);
    }
    if (b.kind === 'dumpster') {
      spawnFluidTile(w, b.x, b.y, 'runoff', b.uid);
    }
  }
  syncObstacleAabbs(w);
}

function spawnFluidTile(w: World, x: number, y: number, kind: FluidKind, sourceUid?: number) {
  const maxRadius = FLUID_MAX_RADIUS[kind];
  w.fluids.push({
    uid: uid(w),
    kind,
    x,
    y,
    radius: maxRadius * 0.3,
    maxRadius,
    spawnedAt: w.now,
    expiresAt: w.now + FLUID_LIFETIMES[kind],
    nextTickAt: w.now,
    sourceUid,
  });
}

/** The most icy patches alive at once; the oldest is refreshed rather than adding more. */
const ICE_TILE_CAP = 36;

/** Lays (or refreshes) a patch of icy ground. `scale` 1 is a full trail patch. */
function spawnIceTrail(w: World, x: number, y: number, scale = 0.7) {
  let count = 0;
  for (const tile of w.fluids) {
    if (tile.kind !== 'ice') continue;
    count += 1;
    if (dist2(x, y, tile.x, tile.y) < 15 * 15) {
      tile.expiresAt = Math.max(tile.expiresAt, w.now + FLUID_LIFETIMES.ice);
      tile.maxRadius = Math.max(tile.maxRadius, FLUID_MAX_RADIUS.ice * scale);
      return;
    }
  }
  if (count >= ICE_TILE_CAP) {
    const oldest = w.fluids.find((tile) => tile.kind === 'ice');
    if (oldest) oldest.expiresAt = w.now;
  }
  spawnFluidTile(w, x, y, 'ice');
  const tile = w.fluids[w.fluids.length - 1]!;
  tile.maxRadius = FLUID_MAX_RADIUS.ice * scale;
  tile.radius = tile.maxRadius * 0.3;
}

/** Whether a point is on icy ground. Cheap when there is no ice (the common case). */
function onIceAt(w: World, x: number, y: number): boolean {
  for (const tile of w.fluids) {
    if (tile.kind === 'ice' && dist2(x, y, tile.x, tile.y) <= tile.radius * tile.radius) return true;
  }
  return false;
}

function igniteFluidTile(w: World, tile: FluidTile) {
  if (tile.kind !== 'oil') return;
  tile.kind = 'burning-oil';
  tile.expiresAt = w.now + FLUID_LIFETIMES['burning-oil'];
  tile.nextTickAt = w.now;
  pushAlert(w, 'OIL SLICK IGNITED');
  spawnParticles(w, tile.x, tile.y, '#ff6b35', 10, 90);
}

/**
 * The player has no persisted status-effect system (only EnemyActor carries
 * activeEffects), so fluid-driven speed change for the player is a pure
 * per-frame position read covering every fluid kind. Standing in water takes
 * priority over any overlapping fluid, matching water "washing away" other
 * ground effects.
 */
function fluidSpeedMultiplierAt(w: World, x: number, y: number): number {
  let waterMultiplier: number | null = null;
  let otherMultiplier = 1;
  for (const tile of w.fluids) {
    if (dist2(x, y, tile.x, tile.y) > tile.radius ** 2) continue;
    if (tile.kind === 'water') {
      waterMultiplier = FLUID_SPEED_MULTIPLIERS.water!;
      continue;
    }
    const multiplier = FLUID_SPEED_MULTIPLIERS[tile.kind];
    if (multiplier !== undefined) otherMultiplier *= multiplier;
  }
  return waterMultiplier ?? otherMultiplier;
}

/**
 * Enemies get lingering water/coolant/runoff speed change via the
 * wet/chilled/irradiated status effects applied in updateFluids(). Oil has no
 * lingering status (it's not meant to persist after stepping out), so its
 * speed boost is this separate immediate check, reused for both actors.
 */
function fluidOilBoostAt(w: World, x: number, y: number): number {
  if (w.fluids.length === 0) return 1;
  for (const tile of w.fluids) {
    if (tile.kind !== 'oil' && tile.kind !== 'burning-oil') continue;
    if (dist2(x, y, tile.x, tile.y) <= tile.radius ** 2) return FLUID_SPEED_MULTIPLIERS.oil!;
  }
  return 1;
}

function statusDamageMultiplier(enemy: EnemyActor): number {
  const effects = enemy.activeEffects;
  let multiplier = 1;
  for (let i = 0; i < effects.length; i += 1) {
    multiplier *= STATUS_EFFECTS_BY_ID[effects[i]!.id]?.damageMultiplier ?? 1;
  }
  return multiplier;
}

function updateFluids(w: World) {
  for (let i = w.fluids.length - 1; i >= 0; i -= 1) {
    const tile = w.fluids[i]!;
    if (w.now >= tile.expiresAt) {
      w.fluids.splice(i, 1);
      continue;
    }
    const growth = clamp((w.now - tile.spawnedAt) / FLUID_SPAWN_GROW_MS, 0, 1);
    tile.radius = tile.maxRadius * (0.3 + growth * 0.7);
    if (w.now < tile.nextTickAt) continue;
    tile.nextTickAt = w.now + FLUID_TICK_MS;

    const p = w.player;
    const dashing = p.dashUntil > w.now;
    const playerInside = dist2(p.x, p.y, tile.x, tile.y) <= (tile.radius + p.radius) ** 2;
    if (playerInside && !dashing) {
      if (tile.kind === 'runoff') damagePlayer(w, 5, tile.x, tile.y);
      else if (tile.kind === 'burning-oil') {
        const hasWaterBag = w.ownedKeyItemIds?.includes('bag-of-water');
        if (hasWaterBag) {
          spawnFluidTile(w, p.x, p.y, 'water');
          w.popups.push({ x: p.x, y: p.y - 18, text: "BAG O' WATER DOUSE", color: '#38bdf8', bornAt: w.now, vy: 25 });
          spawnParticles(w, p.x, p.y, '#38bdf8', 8, 80);
          tile.expiresAt = w.now; // Extinguished immediately
        } else {
          damagePlayer(w, 6, tile.x, tile.y);
        }
      }
      else if (tile.kind === 'fire-storm') damagePlayer(w, 6, tile.x, tile.y);
      else if (tile.kind === 'acid-storm') damagePlayer(w, 4, tile.x, tile.y);
    }

    if (tile.kind === 'oil') {
      // An enemy already on fire that wanders in ignites the slick.
      for (const enemy of w.enemies) {
        if (enemy.dying) continue;
        if (dist2(enemy.x, enemy.y, tile.x, tile.y) > (tile.radius + enemy.radius) ** 2) continue;
        if (enemy.activeEffects.some((effect) => effect.id === 'burning')) {
          igniteFluidTile(w, tile);
          break;
        }
      }
      continue;
    }

    for (const enemy of w.enemies) {
      if (enemy.dying) continue;
      if (dist2(enemy.x, enemy.y, tile.x, tile.y) > (tile.radius + enemy.radius) ** 2) continue;
      if (tile.kind === 'water') {
        applyStatusEffect(w, enemy, 'wet');
        // Water washes away every weather-cloud stain, not just its own oil/coolant/runoff neighbors.
        enemy.activeEffects = enemy.activeEffects.filter(
          (effect) =>
            effect.id !== 'chilled' && effect.id !== 'irradiated' && effect.id !== 'burning' &&
            effect.id !== 'acid' && effect.id !== 'freeze',
        );
      } else if (tile.kind === 'coolant') {
        applyStatusEffect(w, enemy, 'chilled');
      } else if (tile.kind === 'runoff') {
        applyStatusEffect(w, enemy, 'irradiated');
      } else if (tile.kind === 'burning-oil' || tile.kind === 'fire-storm') {
        applyStatusEffect(w, enemy, 'burning');
      } else if (tile.kind === 'acid-storm') {
        applyStatusEffect(w, enemy, 'acid');
      } else if (tile.kind === 'frost') {
        applyStatusEffect(w, enemy, 'freeze');
      }
    }
  }

  // A second pass: any water tile erases weather-cloud stains it overlaps,
  // so painting "rain" over a fire/acid/frost patch clears it from the
  // ground itself, not just the status it was applying. Kept separate from
  // the tick loop above so it isn't gated behind FLUID_TICK_MS or a live
  // enemy standing in the stain -- washing the ground works even if nothing
  // is there to notice.
  const waterTiles = w.fluids.filter((tile) => tile.kind === 'water');
  if (waterTiles.length > 0) {
    w.fluids = w.fluids.filter((tile) => {
      if (tile.kind !== 'fire-storm' && tile.kind !== 'acid-storm' && tile.kind !== 'frost') return true;
      return !waterTiles.some((water) => dist2(water.x, water.y, tile.x, tile.y) <= (water.radius + tile.radius) ** 2);
    });
  }
}

function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const l2 = (x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1);
  if (l2 === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * (x2 - x1)), py - (y1 + t * (y2 - y1)));
}

function updateDustMites(w: World, dt: number) {
  if (w.electricChains) {
    w.electricChains = w.electricChains.filter((c) => w.now < c.expiresAt);
  } else {
    w.electricChains = [];
  }

  const mites = w.enemies.filter((e) => (e.def.id === 'dust-mite' || e.def.id === 'dust-roller') && !e.dying);
  if (mites.length < 2) return;

  for (let i = 0; i < mites.length; i += 1) {
    const a = mites[i]!;
    for (let j = i + 1; j < mites.length; j += 1) {
      const b = mites[j]!;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      if (dx * dx + dy * dy <= 78 * 78) {
        const existing = w.electricChains.find(
          (c) => (dist2(c.x1, c.y1, a.x, a.y) < 256 && dist2(c.x2, c.y2, b.x, b.y) < 256) ||
                 (dist2(c.x1, c.y1, b.x, b.y) < 256 && dist2(c.x2, c.y2, a.x, a.y) < 256)
        );
        if (!existing) {
          w.electricChains.push({
            x1: a.x,
            y1: a.y,
            x2: b.x,
            y2: b.y,
            bornAt: w.now,
            expiresAt: w.now + 400,
          });
          spawnParticles(w, (a.x + b.x) / 2, (a.y + b.y) / 2, '#38bdf8', 4, 60);

          const p = w.player;
          const distToLine = distToSegment(p.x, p.y, a.x, a.y, b.x, b.y);
          if (distToLine <= p.radius + 8) {
            if (w.threatUpgrades?.['static-inverter']) {
              if (w.now > p.invulnUntil) {
                p.hp = Math.min(p.maxHp, p.hp + 2);
                p.invulnUntil = w.now + 350;
                w.popups.push({
                  x: p.x,
                  y: p.y - 20,
                  text: '+STATIC CHARGE',
                  color: '#38bdf8',
                  bornAt: w.now,
                  vy: 30,
                });
                spawnParticles(w, p.x, p.y, '#38bdf8', 6, 80);
              }
            } else {
              if (w.now > p.invulnUntil) {
                p.hp -= 6;
                p.hitFlashUntil = w.now + 120;
                p.invulnUntil = w.now + 400;
                w.shake = Math.max(w.shake, 3.5);
                w.popups.push({
                  x: p.x,
                  y: p.y - 20,
                  text: 'ZAP! -6',
                  color: '#38bdf8',
                  bornAt: w.now,
                  vy: 35,
                });
              }
            }
          }

          for (const other of w.enemies) {
            if (other.uid === a.uid || other.uid === b.uid || other.dying) continue;
            if (distToSegment(other.x, other.y, a.x, a.y, b.x, b.y) <= other.radius + 6) {
              damageEnemy(w, other, 16, 2, other.x, other.y, 'shock');
            }
          }
        }
      }
    }
  }
}

function updateBubbleWash(w: World, dt: number) {
  if (!w.bubbleWash) return;
  const bw = w.bubbleWash;
  const p = w.player;

  for (let i = bw.foamParticles.length - 1; i >= 0; i -= 1) {
    const fp = bw.foamParticles[i]!;
    fp.x += fp.vx * dt;
    fp.y += fp.vy * dt;
    if (w.now - fp.bornAt > 3500) {
      bw.foamParticles.splice(i, 1);
    }
  }

  if (bw.state === 'idle') {
    if (w.now >= bw.nextSurgeAt - 4000) {
      bw.state = 'warning';
      bw.warningStartedAt = w.now;
      bw.direction = w.rng() > 0.5 ? 1 : -1;
      const dirText = bw.direction > 0 ? 'EAST' : 'WEST';
      pushAlert(w, `WARNING: TORRENTIAL BUBBLE WASH IMMINENT! HEADING ${dirText}`);
      w.shake = Math.max(w.shake, 3);
    }
  } else if (bw.state === 'warning') {
    w.shake = Math.max(w.shake, 2);
    if (w.rng() < 0.35 && bw.foamParticles.length < 120) {
      const halfW = w.bounds.w / 2;
      const halfH = w.bounds.h / 2;
      const startX = bw.direction > 0 ? -halfW - 50 : halfW + 50;
      bw.foamParticles.push({
        x: startX,
        y: (w.rng() * 2 - 1) * halfH,
        vx: bw.direction * (320 + w.rng() * 180),
        vy: (w.rng() - 0.5) * 80,
        r: 8 + w.rng() * 16,
        color: w.rng() > 0.5 ? '#f472b6' : '#38bdf8',
        bornAt: w.now,
      });
    }

    if (w.now >= bw.nextSurgeAt) {
      bw.state = 'surging';
      bw.surgeActiveUntil = w.now + 5000;
      pushAlert(w, 'SUDS SURGE ACTIVE! WASHOUT IN PROGRESS!');
      w.shake = Math.max(w.shake, 7);
    }
  } else if (bw.state === 'surging') {
    w.shake = Math.max(w.shake, 4);
    const halfW = w.bounds.w / 2;
    const halfH = w.bounds.h / 2;
    for (let c = 0; c < 4; c += 1) {
      if (bw.foamParticles.length < 180) {
        const startX = bw.direction > 0 ? -halfW - 30 : halfW + 30;
        bw.foamParticles.push({
          x: startX,
          y: (w.rng() * 2 - 1) * halfH,
          vx: bw.direction * (620 + w.rng() * 280),
          vy: (w.rng() - 0.5) * 120,
          r: 12 + w.rng() * 26,
          color: w.rng() > 0.5 ? '#f472b6' : '#38bdf8',
          bornAt: w.now,
        });
      }
    }

    const anchorReduction = w.threatUpgrades?.['tidal-anchor'] ? 0.25 : 1;
    const pushP = bw.direction * 520 * anchorReduction * dt;
    p.x += pushP;
    p.x = clamp(p.x, -halfW + p.radius, halfW - p.radius);

    for (const e of w.enemies) {
      if (e.dying) continue;
      e.x += bw.direction * 420 * dt;
      e.x = clamp(e.x, -halfW + e.radius, halfW - e.radius);
    }

    if (w.now >= bw.surgeActiveUntil) {
      bw.state = 'idle';
      bw.nextSurgeAt = w.now + 18000;
      pushAlert(w, 'Suds surge subsided.');
    }
  }

  // Pink and Blue bubbles infighting
  const PINK_BUBBLES = new Set(['bubble-scout', 'bubble-splitter', 'bubble-matriarch']);
  const BLUE_BUBBLES = new Set(['bubble-grunt', 'bubble-drifter', 'bubble-colossus']);

  const pinks = w.enemies.filter((e) => PINK_BUBBLES.has(e.def.id) && !e.dying);
  const blues = w.enemies.filter((e) => BLUE_BUBBLES.has(e.def.id) && !e.dying);

  if (pinks.length > 0 && blues.length > 0) {
    for (const pink of pinks) {
      let nearestB: EnemyActor | null = null;
      let minDist2 = 150 * 150;
      for (const blue of blues) {
        const d2 = dist2(pink.x, pink.y, blue.x, blue.y);
        if (d2 < minDist2) {
          minDist2 = d2;
          nearestB = blue;
        }
      }
      if (nearestB) {
        const reach = pink.radius + nearestB.radius + 8;
        if (minDist2 <= reach * reach) {
          pink.hp -= 24 * dt;
          nearestB.hp -= 24 * dt;
          if (w.rng() < 0.2) {
            spawnParticles(w, (pink.x + nearestB.x) / 2, (pink.y + nearestB.y) / 2, '#ec4899', 3, 50);
            spawnParticles(w, (pink.x + nearestB.x) / 2, (pink.y + nearestB.y) / 2, '#38bdf8', 3, 50);
          }
          if (pink.hp <= 0) {
            killEnemy(w, pink);
          }
          if (nearestB.hp <= 0) {
            killEnemy(w, nearestB);
          }
        }
      }
    }
  }
}

function potholeContains(pothole: PotholeObstacle, actor: Actor): boolean {
  const dx = Math.max(Math.abs(actor.x - pothole.x) - pothole.w / 2, 0);
  const dy = Math.max(Math.abs(actor.y - pothole.y) - pothole.h / 2, 0);
  return dx * dx + dy * dy <= actor.radius * actor.radius + pothole.lethalRadius * pothole.lethalRadius * 0.35;
}

function startPotholeFall(w: World, actor: Actor, pothole: PotholeObstacle) {
  if (actor.falling) return;
  actor.falling = true;
  actor.fallStartedAt = w.now;
  actor.kx = 0;
  actor.ky = 0;
  actor.vx = 0;
  actor.vy = 0;
  actor.anim = 'death';
  actor.animStartedAt = w.now;
  spawnParticles(w, actor.x, actor.y + actor.radius, '#2a1720', 8, 70);
  w.shake = Math.max(w.shake, actor === w.player ? 12 : 4);
  if (actor === w.player) {
    w.player.hp = 0;
    w.player.invulnUntil = Number.POSITIVE_INFINITY;
    w.player.lastDamageAt = w.now;
    w.deathCause = 'lethal-pothole';
    w.outcome = 'dead';
    pushAlert(w, 'LETHAL POTHOLE — OPERATIVE LOST');
    w.popups.push({ x: actor.x, y: actor.y - actor.radius - 16, text: 'FELL THROUGH', color: '#ff6b6b', bornAt: w.now, vy: 24 });
  } else {
    killEnemy(w, actor as EnemyActor);
  }
  pothole.resolvedAt = w.now;
}

function updatePotholes(w: World) {
  for (const pothole of w.potholes) {
    if (pothole.state === 'opening' && w.now - pothole.openingStartedAt >= pothole.openingMs) {
      pothole.state = 'open';
      pothole.openedAt = w.now;
      spawnParticles(w, pothole.x, pothole.y, '#ef4444', 16, 120);
      w.shake = Math.max(w.shake, 7);
      pushAlert(w, 'POTHOLE OPEN — KEEP CLEAR');
    }
    if (pothole.state !== 'open') continue;

    if (!w.player.falling && potholeContains(pothole, w.player)) {
      startPotholeFall(w, w.player, pothole);
    }
    for (const enemy of w.enemies) {
      if (!enemy.dying && !enemy.falling && potholeContains(pothole, enemy)) {
        startPotholeFall(w, enemy, pothole);
      }
    }
  }
}

function resolvePotholes(w: World) {
  for (const pothole of w.potholes) {
    pothole.state = 'resolved';
    pothole.resolvedAt = w.now;
  }
}

/** Resolve a projectile against the two combat-specific obstacle types. */
function collideProjectileObstacle(w: World, proj: Projectile): boolean {
  for (const b of w.breakables) {
    if (b.broken || !PROJECTILE_BLOCKING_KINDS.has(b.kind)) continue;
    if (proj.obstacleUids?.has(b.uid)) continue;
    if (Math.abs(proj.x - b.x) > b.w / 2 + proj.radius || Math.abs(proj.y - b.y) > b.h / 2 + proj.radius) continue;

    const dx = proj.x - b.x;
    const dy = proj.y - b.y;
    const horizontal = Math.abs(dx) / (b.w / 2 + proj.radius);
    const vertical = Math.abs(dy) / (b.h / 2 + proj.radius);
    const hitX = horizontal > vertical;
    const nx = hitX ? (dx < 0 ? -1 : 1) : 0;
    const ny = hitX ? 0 : (dy < 0 ? -1 : 1);
    if (proj.fromPlayer && proj.obstacleInteraction === 'reflect') {
      (proj.obstacleUids ??= new Set()).add(b.uid);
      if (hitX) proj.vx *= -1;
      else proj.vy *= -1;
      // Move clear of the face so a reflected shot cannot immediately collide again.
      proj.x = b.x + nx * (b.w / 2 + proj.radius + 2);
      proj.y = b.y + ny * (b.h / 2 + proj.radius + 2);
      proj.bounceCount = (proj.bounceCount ?? 0) + 1;
      damageBreakable(w, proj.x, proj.y, proj.radius, proj.damage * 0.35, proj.impactIntensity, proj.x - proj.vx * 0.02, proj.y - proj.vy * 0.02, proj.impactTrigger, proj.fromPlayer);
      spawnParticles(w, proj.x, proj.y, proj.color ?? '#d8b4fe', 5, 70);
      pushAlert(w, 'Ricochet');
      continue;
    }
    if (b.kind === 'reflective-surface') {
      spawnParticles(w, proj.x, proj.y, '#d8b4fe', 3, 45);
      return true;
    }
    damageBreakable(w, proj.x, proj.y, proj.radius, proj.damage * 0.35, proj.impactIntensity, proj.x - proj.vx * 0.02, proj.y - proj.vy * 0.02, proj.impactTrigger, proj.fromPlayer);
    spawnParticles(w, proj.x, proj.y, b.kind === 'barrel' ? '#f0760a' : '#fbbf24', 4, 55);
    return true;
  }
  return false;
}

function resolveMovingPropCollisions(w: World, prop: BreakableObstacle) {
  for (const other of w.breakables) {
    if (other === prop || other.broken) continue;
    const overlapX = prop.w / 2 + other.w / 2 - Math.abs(prop.x - other.x);
    const overlapY = prop.h / 2 + other.h / 2 - Math.abs(prop.y - other.y);
    if (overlapX <= 0 || overlapY <= 0) continue;
    if (overlapX < overlapY) {
      prop.x += (prop.x >= other.x ? overlapX : -overlapX);
      prop.vx *= -0.28;
    } else {
      prop.y += (prop.y >= other.y ? overlapY : -overlapY);
      prop.vy *= -0.28;
    }
  }
}

/**
 * Same bounded-space test clampToArena uses for the player/enemies -- a
 * walled story arena, or a dungeon/building room while in endless mode.
 * Open endless streets have no walls at all.
 */
function arenaWallBounds(w: World): { halfW: number; halfH: number; centerX: number; centerY: number } | null {
  if (w.area.endless) {
    if (w.endless?.inDungeon || w.endless?.inBuilding) {
      const e = w.endless;
      return { halfW: e.dungeonBounds.w / 2, halfH: e.dungeonBounds.h / 2, centerX: e.dungeonCenterX, centerY: e.dungeonCenterY };
    }
    return null;
  }
  return { halfW: w.bounds.w / 2, halfH: w.bounds.h / 2, centerX: 0, centerY: 0 };
}

/** Launched props bounce off the arena walls instead of flying through them. */
function resolvePropArenaWalls(w: World, prop: BreakableObstacle) {
  const bounds = arenaWallBounds(w);
  if (!bounds) return;
  const minX = bounds.centerX - bounds.halfW + prop.w / 2;
  const maxX = bounds.centerX + bounds.halfW - prop.w / 2;
  const minY = bounds.centerY - bounds.halfH + prop.h / 2;
  const maxY = bounds.centerY + bounds.halfH - prop.h / 2;
  if (prop.x < minX) {
    prop.x = minX;
    prop.vx *= -0.28;
  } else if (prop.x > maxX) {
    prop.x = maxX;
    prop.vx *= -0.28;
  }
  if (prop.y < minY) {
    prop.y = minY;
    prop.vy *= -0.28;
  } else if (prop.y > maxY) {
    prop.y = maxY;
    prop.vy *= -0.28;
  }
}

function pointToSegmentDistanceSq(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSq = dx * dx + dy * dy;
  if (lengthSq < 0.0001) return (px - ax) ** 2 + (py - ay) ** 2;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / lengthSq, 0, 1);
  const closestX = ax + dx * t;
  const closestY = ay + dy * t;
  return (px - closestX) ** 2 + (py - closestY) ** 2;
}

function damageEnemiesFromMovingProp(w: World, prop: BreakableObstacle, previousX: number, previousY: number) {
  const speed = Math.hypot(prop.vx, prop.vy);
  if (speed < 52 || prop.impactIntensity < 2 || w.now < prop.nextImpactDamageAt) return;
  prop.nextImpactDamageAt = w.now + (prop.chainActive ? PROP_CHAIN_HIT_COOLDOWN_MS : 260);
  forEachNearby(w, prop.x, prop.y, Math.max(prop.w, prop.h) + 40, (enemy) => {
    if (enemy.dying || (prop.chainActive && prop.chainHitUids.has(enemy.uid))) return;
    const hitRadius = Math.max(prop.w, prop.h) / 2 + enemy.radius;
    if (pointToSegmentDistanceSq(enemy.x, enemy.y, previousX, previousY, prop.x, prop.y) > hitRadius * hitRadius) return;
    const clickBoosted = prop.impactVelocityMultiplier > 1;
    const chainBoosted = prop.chainBoostPending;
    if (prop.chainActive) prop.chainHitUids.add(enemy.uid);
    const trajectoryScale = clamp(speed / 180, 0.65, 3);
    const impactIntensity = Math.min(
      4,
      Math.max(2, Math.round(trajectoryScale)) + (clickBoosted || chainBoosted ? 1 : 0),
    ) as ImpactIntensity;
    const damageScale = clickBoosted ? 0.2 : chainBoosted ? 0.14 : prop.chainActive ? 0.1 : 0.08;
    const rawDamage = speed * prop.impactIntensity * damageScale;
    const eliteDamageCap = enemy.def.family === 'Boss'
      ? enemy.maxHp * 0.22
      : enemy.def.family === 'Elite'
        ? enemy.maxHp * 0.35
        : Number.POSITIVE_INFINITY;
    const wasDying = enemy.dying;
    damageEnemy(
      w,
      enemy,
      Math.max(1, Math.round(Math.min(rawDamage, eliteDamageCap))),
      impactIntensity,
      prop.x,
      prop.y,
    );
    if (prop.chainActive) {
      prop.chainCycles = Math.min(999, prop.chainCycles + 1);
      prop.chainBoostPending = false;
      if (!wasDying && enemy.dying) {
        const speedBeforeBoost = Math.hypot(prop.vx, prop.vy);
        const directionLength = speedBeforeBoost || 1;
        prop.chainVelocityBudget = Math.max(0, prop.chainVelocityBudget * 0.9);
        const nextSpeed = Math.min(
          PROP_CHAIN_MAX_SPEED,
          speedBeforeBoost * 2,
          prop.chainVelocityBudget,
        );
        if (nextSpeed >= PROP_CHAIN_STOP_SPEED) {
          prop.vx = (prop.vx / directionLength) * nextSpeed;
          prop.vy = (prop.vy / directionLength) * nextSpeed;
          prop.chainBoostPending = true;
        } else {
          prop.vx = 0;
          prop.vy = 0;
        }
        w.popups.push({
          x: enemy.x,
          y: enemy.y - enemy.radius - 10,
          text: 'CHAIN x2',
          color: '#ff4d5e',
          bornAt: w.now,
          vy: 28,
        });
        spawnParticles(w, enemy.x, enemy.y, '#ff4d5e', 10, 150);
        w.shake = Math.max(w.shake, 7);
      }
    }
    spawnParticles(w, enemy.x, enemy.y, '#ffd166', 3, 55);
  });
}

function updateBreakables(w: World, dt: number) {
  for (const b of w.breakables) {
    if (b.broken) {
      if (b.kind === 'street-lamp' && b.hazardUntil && w.now < b.hazardUntil && w.now >= (b.hazardNextTickAt ?? 0)) {
        b.hazardNextTickAt = w.now + 260;
        const radius = 92;
        if (dist2(w.player.x, w.player.y, b.x, b.y) <= (radius + w.player.radius) ** 2) {
          damagePlayer(w, 9, b.x, b.y);
        }
        for (const enemy of w.enemies) {
          if (!enemy.dying && dist2(enemy.x, enemy.y, b.x, b.y) <= (radius + enemy.radius) ** 2) {
            damageEnemy(w, enemy, 14 * w.stats.power, 1, b.x, b.y);
          }
        }
        // Water conducts the lamp's charge through the whole connected puddle,
        // not just its own raw radius.
        for (const tile of w.fluids) {
          if (tile.kind !== 'water' || dist2(tile.x, tile.y, b.x, b.y) > (radius + tile.radius) ** 2) continue;
          if (dist2(w.player.x, w.player.y, tile.x, tile.y) <= (tile.radius + w.player.radius) ** 2) {
            damagePlayer(w, 9, tile.x, tile.y);
          }
          for (const enemy of w.enemies) {
            if (!enemy.dying && dist2(enemy.x, enemy.y, tile.x, tile.y) <= (tile.radius + enemy.radius) ** 2) {
              damageEnemy(w, enemy, 14 * w.stats.power, 1, tile.x, tile.y);
            }
          }
        }
      }
      continue;
    }
    // Attack blocks zap the player from range on a cadence while intact --
    // shove them, break them, or eat the bolt. See oddity-arenas.md.
    if (b.kind === 'attack-block' && w.now >= (b.hazardNextTickAt ?? 0)) {
      b.hazardNextTickAt = w.now + 1400;
      const range = 260;
      if (dist2(w.player.x, w.player.y, b.x, b.y) <= range * range) {
        const dx = w.player.x - b.x;
        const dy = w.player.y - b.y;
        const len = Math.hypot(dx, dy) || 1;
        w.projectiles.push({
          uid: uid(w), x: b.x, y: b.y - 6,
          vx: (dx / len) * 240, vy: (dy / len) * 240,
          radius: 8, damage: 10, impactIntensity: 1, fromPlayer: false,
          expiresAt: w.now + 2600, targetUid: null, turnRate: 0,
          color: '#ff5c5c', trail: [], pierce: 0, hitUids: new Set(),
        });
        spawnParticles(w, b.x, b.y, '#ff5c5c', 6, 90);
      }
    }
    if (b.landedHeatActive) {
      updateLandedHeat(w, b);
      continue;
    }
    if (b.vx || b.vy) {
      const previousX = b.x;
      const previousY = b.y;
      const speedBeforeMove = Math.hypot(b.vx, b.vy);
      b.x += b.vx * dt; b.y += b.vy * dt;
      resolveMovingPropCollisions(w, b);
      resolvePropArenaWalls(w, b);
      damageEnemiesFromMovingProp(w, b, previousX, previousY);
      let friction = b.chainActive ? Math.max(b.friction, PROP_CHAIN_FRICTION) : b.friction;
      if (w.fluids.length > 0 && friction < ICE_PROP_FRICTION && onIceAt(w, b.x, b.y)) friction = ICE_PROP_FRICTION;
      if (b.kind === 'boulder' || b.kind === 'boulder-crumbler') {
        const speedNow = Math.hypot(b.vx, b.vy);
        if (speedNow >= BOULDER_DUST_MIN_SPEED && w.now >= (b.nextTrailAt ?? 0)) {
          b.nextTrailAt = w.now + 60;
          spawnParticles(w, b.x, b.y + b.h * 0.3, '#b9a58a', 2, 45);
          if (speedNow > 220) spawnParticles(w, b.x, b.y, '#ffe9bd', 1, 70);
        }
      }
      if (b.kind === 'ice-block') {
        const speedNow = Math.hypot(b.vx, b.vy);
        if (speedNow >= ICE_TRAIL_MIN_SPEED && w.now >= (b.nextTrailAt ?? 0)) {
          b.nextTrailAt = w.now + 70;
          spawnIceTrail(w, b.x, b.y, 0.75);
          if (w.rng() < 0.5) spawnParticles(w, b.x, b.y, '#d8f3ff', 1, 40);
        }
      }
      b.vx *= Math.pow(friction, dt * 60);
      b.vy *= Math.pow(friction, dt * 60);
      if (Math.hypot(b.vx, b.vy) < PROP_CHAIN_STOP_SPEED) {
        b.vx = 0;
        b.vy = 0;
        if (b.chainActive && b.chainCycles >= PROP_CHAIN_MIN_CYCLES) {
          activateLandedHeat(w, b);
        } else if (b.chainActive) {
          resetPropChain(b);
        }
      } else if (speedBeforeMove > PROP_CHAIN_STOP_SPEED && b.chainActive && b.chainVelocityBudget <= 0) {
        b.vx = 0;
        b.vy = 0;
      }
    } else if (b.chainActive) {
      if (b.chainCycles >= PROP_CHAIN_MIN_CYCLES) activateLandedHeat(w, b);
      else resetPropChain(b);
    }
  }
  // Project live positions to the collision list, preserving all props.
  syncObstacleAabbs(w);
}

function updateRawDataBreakage(w: World, dt: number) {
  const config = w.area.rawDataBreakage;
  if (!config) return;
  for (const prop of w.breakables) {
    if (prop.broken) continue;
    const susceptibility = prop.breakable ? 1 : 0.28;
    prop.rawDataBreakage = clamp(prop.rawDataBreakage + config.ambientPerSec * susceptibility * dt, 0, 1);
  }
}

function nearestDataChewTarget(w: World, x: number, y: number, range: number): BreakableObstacle | undefined {
  let closest: BreakableObstacle | undefined;
  let closestD2 = range * range;
  for (const prop of w.breakables) {
    if (prop.broken || !prop.breakable) continue;
    const d2 = dist2(x, y, prop.x, prop.y);
    if (d2 >= closestD2) continue;
    closestD2 = d2;
    closest = prop;
  }
  return closest;
}

let knockbackDecayDt = -1;
let knockbackDecay = 1;

function applyKnockback(actor: Actor, dt: number) {
  actor.x += actor.kx * dt;
  actor.y += actor.ky * dt;
  // One pow per step, not one per actor: every actor shares the step's dt.
  if (dt !== knockbackDecayDt) {
    knockbackDecayDt = dt;
    knockbackDecay = Math.pow(0.0009, dt);
  }
  const decay = knockbackDecay;
  actor.kx *= decay;
  actor.ky *= decay;
  if (Math.abs(actor.kx) < 1) actor.kx = 0;
  if (Math.abs(actor.ky) < 1) actor.ky = 0;
}

function knockEnemiesAlongDash(w: World, previousX: number, previousY: number) {
  const p = w.player;
  for (const enemy of w.enemies) {
    if (enemy.dying || p.dashHitUids.has(enemy.uid)) continue;
    const hitRadius = p.radius + enemy.radius + 8;
    if (pointToSegmentDistanceSq(enemy.x, enemy.y, previousX, previousY, p.x, p.y) > hitRadius * hitRadius) continue;
    p.dashHitUids.add(enemy.uid);
    const resistance = enemyImpactResistance(enemy);
    const impulse = resolveImpactTravel(5, enemy.mass, resistance) * DASH_KNOCKBACK_MULTIPLIER;
    enemy.kx += p.dashDirectionX * impulse;
    enemy.ky += p.dashDirectionY * impulse;
    enemy.hitFlashUntil = Math.max(enemy.hitFlashUntil, w.now + 140);
    if (enemy.anim !== 'death') {
      enemy.anim = 'hurt';
      enemy.animStartedAt = w.now;
    }
    spawnParticles(w, enemy.x, enemy.y, '#fef08a', 5, 80);

    const dashSkill = w.dashSkill;
    if (dashSkill?.def.kind === 'directional-wall') {
      const def = dashSkill.def;
      const pushDamage = def.wallDamage * def.dashPushMult * damageMult(w);
      damageEnemy(w, enemy, pushDamage, 0, p.x, p.y);
      dashSkill.pendingLandings.push({
        uid: enemy.uid,
        x: enemy.x,
        y: enemy.y,
        readyAt: w.now + def.landExplodeDelayMs,
        damage: def.landExplodeDamage * damageMult(w),
        radius: def.landExplodeRadius * areaMult(w),
      });
    }
  }
}

function updatePlayer(w: World, dt: number, moveX: number, moveY: number) {
  const p = w.player;
  const rumorSpeed = w.now < w.rumorSpeedUntil ? 44 : 0;
  const coneSlow = w.now < w.playerConeUntil ? 1 - w.playerConeMag : 1;
  const pollenSpeed = (p.pollenSpeedUntil ?? 0) > w.now ? 1.18 : 1;
  let quirkSpeed = 1;
  if (w.enemyQuirks.taken.size > 0) {
    if (w.enemyQuirks.taken.has('shrunken')) quirkSpeed *= 1.15;
    if (w.enemyQuirks.taken.has('adrenaline') && (w.now / 1000) % 5 < 1) quirkSpeed *= 2.4;
    if (w.enemyQuirks.taken.has('regenerating') && p.hp > 0 && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.015 * dt);
  }
  const speed = (w.stats.speed + rumorSpeed) * speedMult(w) * fluidSpeedMultiplierAt(w, p.x, p.y) * coneSlow * pollenSpeed * quirkSpeed * relayStormSlow(w) * (w.twists.curse?.kind === 'slow' && w.now < w.twists.curse.until ? 0.85 : 1);
  const len = Math.hypot(moveX, moveY);
  const nx = len > 1 ? moveX / len : moveX;
  const ny = len > 1 ? moveY / len : moveY;

  const dashing = p.dashUntil > w.now;
  if (dashing) {
    p.vx = p.dashDirectionX * DASH_SPEED;
    p.vy = p.dashDirectionY * DASH_SPEED;
  } else {
    // On ice the player keeps their momentum and only slowly turns toward where they steer.
    const slip = slipVelocity(p, nx * speed, ny * speed, dt, w.fluids.length > 0 && onIceAt(w, p.x, p.y));
    p.vx = slip.x;
    p.vy = slip.y;
  }
  if (dashing) { p.slipVx = undefined; p.slipVy = undefined; }
  const previousX = p.x;
  const previousY = p.y;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  if (!dashing) applyKnockback(p, dt);
  if (w.enemyQuirks.taken.has('frame-skip') && len > 0.1 && w.now >= w.quirkSkipReadyAt) {
    w.quirkSkipReadyAt = w.now + 4000;
    spawnParticles(w, p.x, p.y, '#38bdf8', 6, 70);
    p.x += nx * 70;
    p.y += ny * 70;
    spawnParticles(w, p.x, p.y, '#38bdf8', 6, 70);
  }

  if (dashing) {
    p.facing = p.dashDirectionX < -0.05 ? -1 : p.dashDirectionX > 0.05 ? 1 : p.facing;
  } else if (Math.abs(nx) > 0.05) {
    p.facing = nx > 0 ? 1 : -1;
  }

  collideObstacles(w, p);
  clampToArena(w, p);
  if (dashing) knockEnemiesAlongDash(w, previousX, previousY);
  for (const b of w.breakables) {
    if (b.broken || !b.movable) continue;
    if (Math.abs(p.x - b.x) < b.w / 2 + p.radius && Math.abs(p.y - b.y) < b.h / 2 + p.radius) {
      b.contacts += 1;
      if (b.kind === 'car-wreck' && b.contacts < 3) continue;
      const dx = b.x - p.x; const dy = b.y - p.y; const len = Math.hypot(dx, dy) || 1;
      const force = b.propVariant === 'heavy-metal' ? 8 : b.propVariant === 'medium-movable' ? 24 : 42;
      b.vx += (dx / len) * force / Math.max(1, b.mass);
      b.vy += (dy / len) * force / Math.max(1, b.mass);
    }
  }

  // Animation state resolution: attack and hurt clips play out first.
  const elapsed = w.now - p.animStartedAt;
  if (p.anim === 'death') return;
  if (p.anim === 'attack' && elapsed < 280) return;
  if (p.anim === 'hurt' && elapsed < 160) return;
  const moving = len > 0.08;
  const nextAnim: AnimState = moving ? 'walk' : 'idle';
  if (p.anim !== nextAnim) {
    p.anim = nextAnim;
    p.animStartedAt = w.now;
  }
}

const GUEST_ATTACK_RANGE = 60;
const GUEST_ATTACK_INTERVAL_MS = 420;
const GUEST_ATTACK_DAMAGE = 6;

/**
 * LokSurvivorArena: moves one guest and lets them fight back with a simple
 * fixed melee pulse -- guests don't run the full `CharacterDef` weapon/
 * leveling system (see `.agents/memory/loksurvivor-arena.md`), just the
 * shared movement/collision physics `updatePlayer` already uses, plus a
 * kill-attributed damage tick so the arena scoreboard has something real to
 * count.
 */
function updateGuest(w: World, dt: number, moveX: number, moveY: number, guest: GuestPlayerActor) {
  const speed = w.stats.speed * speedMult(w) * fluidSpeedMultiplierAt(w, guest.x, guest.y);
  const len = Math.hypot(moveX, moveY);
  const nx = len > 1 ? moveX / len : moveX;
  const ny = len > 1 ? moveY / len : moveY;
  guest.vx = nx * speed;
  guest.vy = ny * speed;
  guest.x += guest.vx * dt;
  guest.y += guest.vy * dt;
  applyKnockback(guest, dt);
  if (Math.abs(nx) > 0.05) guest.facing = nx > 0 ? 1 : -1;
  collideObstacles(w, guest);
  clampToArena(w, guest);

  const moving = len > 0.08;
  const nextAnim: AnimState = moving ? 'walk' : 'idle';
  const elapsed = w.now - guest.animStartedAt;
  const holding = guest.anim === 'death' || (guest.anim === 'attack' && elapsed < 280) || (guest.anim === 'hurt' && elapsed < 160);
  if (!holding && guest.anim !== nextAnim) {
    guest.anim = nextAnim;
    guest.animStartedAt = w.now;
  }

  if (w.now >= guest.attackReadyAt) {
    const target = nearestEnemy(w, guest.x, guest.y, GUEST_ATTACK_RANGE);
    if (target) {
      guest.attackReadyAt = w.now + GUEST_ATTACK_INTERVAL_MS;
      cuePrimaryAttackAnimation(guest, w.now);
      damageEnemy(w, target, GUEST_ATTACK_DAMAGE * w.stats.power, 1, guest.x, guest.y, undefined, 0, guest.id);
    }
  }
}

const DASH_SPEED = 760;
const DASH_DURATION_MS = 180;
const DASH_COOLDOWN_MS = 820;
const DASH_KNOCKBACK_MULTIPLIER = 1.8;

/**
 * Calls the next rescued ally in line. Returns false when nothing happens (no crew with a
 * call-in, still cooling down, or the run is not live). Pays through existing paths only:
 * damage goes through `damageEnemy`, so a call-in kill still counts exactly once.
 */
export function callInCrew(w: World): boolean {
  const c = w.callIns;
  if (w.outcome !== 'running' || w.player.falling || c.roster.length === 0 || w.now < c.readyAt) return false;
  const allyId = c.roster[c.index % c.roster.length]!;
  const def = CALL_INS[allyId];
  if (!def) return false;
  const p = w.player;
  const e = def.effect;
  switch (e.kind) {
    case 'heal':
      p.hp = Math.min(p.maxHp, p.hp + p.maxHp * e.pct);
      break;
    case 'shield':
      p.invulnUntil = Math.max(p.invulnUntil, w.now + e.ms);
      break;
    case 'magnet':
      w.magnetUntil = Math.max(w.magnetUntil, w.now) + e.ms;
      break;
    case 'haste':
      w.rootglassUntil = Math.max(w.rootglassUntil, w.now) + e.ms;
      break;
    case 'nova': {
      const amount = Math.round(e.damage * (1 + w.level * 0.1));
      for (const enemy of [...w.enemies]) {
        if (enemy.dying || w.now < enemy.frozenUntil) continue;
        if (Math.hypot(enemy.x - p.x, enemy.y - p.y) <= e.radius) damageEnemy(w, enemy, amount, 2, p.x, p.y);
      }
      break;
    }
    case 'stun':
      for (const enemy of w.enemies) {
        if (enemy.dying || enemy.def.family === 'Boss') continue;
        if (Math.hypot(enemy.x - p.x, enemy.y - p.y) <= e.radius) enemy.frozenUntil = Math.max(enemy.frozenUntil, w.now + e.ms);
      }
      break;
  }
  const ally = ALLIES_BY_ID[allyId];
  const color = ally?.palette.accent ?? '#fde047';
  spawnParticles(w, p.x, p.y, color, 16, 130);
  w.popups.push({ x: p.x, y: p.y - 30, text: `${ally?.name ?? 'Crew'}: ${def.label.toUpperCase()}`, color, bornAt: w.now, vy: 30 });
  pushAlert(w, `${ally?.name ?? 'Crew'}: "${def.line}"`);
  pushSfx(w, 'ultimate');
  c.readyAt = w.now + CALL_IN_COOLDOWN_MS;
  c.index = (c.index + 1) % c.roster.length;
  c.used += 1;
  return true;
}

export function dashPlayer(w: World, directionX: number, directionY: number): boolean {
  if (
    w.outcome !== 'running' ||
    w.player.falling ||
    w.endless?.pendingTransition ||
    w.now < w.player.dashReadyAt ||
    w.player.dashUntil > w.now
  ) {
    return false;
  }
  const length = Math.hypot(directionX, directionY);
  if (length < 0.15) return false;

  w.player.dashDirectionX = directionX / length;
  w.player.dashDirectionY = directionY / length;
  w.player.dashUntil = w.now + DASH_DURATION_MS;
  w.player.dashReadyAt = w.now + DASH_COOLDOWN_MS;
  w.player.dashStartedAt = w.now;
  w.player.dashHitUids.clear();
  w.player.vx = w.player.dashDirectionX * DASH_SPEED;
  w.player.vy = w.player.dashDirectionY * DASH_SPEED;
  w.shake = Math.max(w.shake, 9);
  spawnParticles(w, w.player.x, w.player.y, w.character.palette.accentBright, 12, 150);
  pushSfx(w, 'dash');
  w.popups.push({
    x: w.player.x,
    y: w.player.y - 28,
    text: 'DASH!',
    color: w.character.palette.accentBright,
    bornAt: w.now,
    vy: 34,
  });

  if (w.dashSkill?.def.kind === 'pulse-shield') triggerPulseShieldDashBurst(w, w.dashSkill, w.dashSkill.def);
  if (w.dashSkill?.def.kind === 'directional-wall') triggerDirectionalWallDashPush(w, w.dashSkill.def);

  return true;
}

/** Fires a short-lived damaging wedge in front of the player -- the shared primitive both dash skills pulse. */
function spawnDashSkillArc(
  w: World,
  angle: number,
  halfSpread: number,
  radius: number,
  damage: number,
  impactIntensity: ImpactIntensity,
  lifeMs: number,
  color = w.character.palette.accent,
) {
  const p = w.player;
  w.effects.push({
    uid: uid(w),
    kind: 'wave',
    x: p.x,
    y: p.y,
    radius,
    angle,
    spread: halfSpread,
    bornAt: w.now,
    expiresAt: w.now + lifeMs,
    color,
    damage,
    impactIntensity,
    hitUids: new Set(),
    followPlayer: true,
  });
}

/** Music-derived cadence for a pulse-shield direction; falls back to a fixed tempo when nothing is playing. */
const DASH_SKILL_FALLBACK_BPM = 118;
function dashSkillBeatPeriodMs(w: World, beatsPerPulse: number): number {
  const bpm = w.audio.bpm > 0 ? w.audio.bpm : DASH_SKILL_FALLBACK_BPM;
  return (60000 / bpm) * beatsPerPulse;
}

/** How many simultaneous pulse directions the signature weapon's current level has unlocked. */
function pulseDirectionCount(w: World, def: Extract<DashSkillDef, { kind: 'pulse-shield' }>): number {
  const level = w.weapons[0]?.level ?? 1;
  const unlocked = 1 + Math.floor((level - 1) / def.levelsPerDirection);
  return clamp(unlocked, 1, def.maxDirections);
}

function triggerPulseShieldDashBurst(
  w: World,
  runtime: DashSkillRuntime,
  def: Extract<DashSkillDef, { kind: 'pulse-shield' }>,
) {
  const p = w.player;
  const radius = def.pulseRadius * areaMult(w) * 1.35;
  const damage = def.pulseDamage * def.dashBurstMult * damageMult(w);
  novaDamage(w, p.x, p.y, radius, damage, 3);
  damageBreakable(w, p.x, p.y, radius, damage, 3, p.x, p.y);
  w.effects.push({
    uid: uid(w),
    kind: 'nova',
    x: p.x,
    y: p.y,
    radius,
    angle: 0,
    spread: 0,
    bornAt: w.now,
    expiresAt: w.now + 320,
    color: w.character.palette.accentBright,
    damage: 0,
    impactIntensity: 0,
    hitUids: new Set(),
    followPlayer: false,
  });
  w.shake = Math.max(w.shake, 6);
  // Re-sync every slot off the burst so they don't immediately re-fire on top of it.
  const period = dashSkillBeatPeriodMs(w, def.beatsPerPulse);
  for (let i = 0; i < runtime.slotReadyAt.length; i += 1) {
    runtime.slotReadyAt[i] = w.now + period * (0.85 + i * 0.15);
  }
}

function triggerDirectionalWallDashPush(w: World, def: Extract<DashSkillDef, { kind: 'directional-wall' }>) {
  const p = w.player;
  const angle = Math.atan2(p.dashDirectionY, p.dashDirectionX);
  // Purely the "the wall pushed outward" flash -- the actual bonus damage and
  // landing-explosion bookkeeping happen per-enemy in knockEnemiesAlongDash.
  spawnDashSkillArc(w, angle, def.wallArc / 2, def.wallRange * areaMult(w) * 1.6, 0, 0, 220, w.character.palette.accentBright);
}

/** Advances a character's dash skill: pulse-shield's beat-synced wedges, or the directional wall's tick and delayed landing explosions. */
function updateDashSkill(w: World) {
  const dashSkill = w.dashSkill;
  if (!dashSkill) return;
  const p = w.player;
  const def = dashSkill.def;

  if (def.kind === 'pulse-shield') {
    const count = pulseDirectionCount(w, def);
    const period = dashSkillBeatPeriodMs(w, def.beatsPerPulse);
    while (dashSkill.slotReadyAt.length < count) {
      dashSkill.slotReadyAt.push(w.now + period * (dashSkill.slotReadyAt.length * 0.5));
    }
    for (let i = 0; i < count; i += 1) {
      if (w.now < dashSkill.slotReadyAt[i]!) continue;
      const angle = (Math.PI * 2 * i) / count;
      spawnDashSkillArc(w, angle, def.pulseArc / 2, def.pulseRadius * areaMult(w), def.pulseDamage * damageMult(w), 1, 260);
      // Each slot runs at a slightly different pace once more than one is
      // active, so they read as independently-timed pulses, not one ring.
      dashSkill.slotReadyAt[i] = w.now + period * (0.85 + i * 0.15);
    }
  } else if (def.kind === 'directional-wall') {
    if (w.now >= dashSkill.wallReadyAt) {
      const angle = p.facing > 0 ? 0 : Math.PI;
      spawnDashSkillArc(w, angle, def.wallArc / 2, def.wallRange * areaMult(w), def.wallDamage * damageMult(w), 1, 220);
      dashSkill.wallReadyAt = w.now + def.wallTickMs;
    }

    for (let i = dashSkill.pendingLandings.length - 1; i >= 0; i -= 1) {
      const landing = dashSkill.pendingLandings[i]!;
      if (w.now < landing.readyAt) continue;
      const uidMatch = w.enemiesByUid.get(landing.uid);
      const stillAlive = uidMatch && !uidMatch.dying ? uidMatch : undefined;
      const x = stillAlive?.x ?? landing.x;
      const y = stillAlive?.y ?? landing.y;
      novaDamage(w, x, y, landing.radius, landing.damage, 3);
      damageBreakable(w, x, y, landing.radius, landing.damage, 3, x, y);
      w.effects.push({
        uid: uid(w),
        kind: 'ring',
        x,
        y,
        radius: landing.radius,
        angle: 0,
        spread: 0,
        bornAt: w.now,
        expiresAt: w.now + 260,
        color: w.character.palette.accent,
        damage: 0,
        impactIntensity: 0,
        hitUids: new Set(),
        followPlayer: false,
      });
      spawnParticles(w, x, y, w.character.palette.accent, 8, 90);
      dashSkill.pendingLandings.splice(i, 1);
    }
  }
}

/** Ghost Cloak's automatic timer. When active, enemy AI tracks a frozen anchor instead of the live player. */
function updateStealth(w: World) {
  const cfg = w.stealthConfig;
  if (!cfg) return;
  if (w.now < w.stealthUntil) return;
  if (w.now < w.stealthReadyAt) return;
  w.stealthUntil = w.now + cfg.durationMs;
  w.stealthReadyAt = w.now + cfg.durationMs + cfg.cooldownMs;
  w.stealthAnchorX = w.player.x;
  w.stealthAnchorY = w.player.y;
}

/**
 * Enemies up to this radius are "small": two of them can only overlap within
 * one grid cell's reach, so small/small pairs are resolved by sweeping each
 * occupied cell against itself and four forward neighbours (each pair visited
 * once, five map lookups per cell instead of nine per enemy). Larger actors
 * (bosses, giants) take the wider per-actor scan below.
 */
const SEPARATION_SMALL_RADIUS = CELL / 2 - 2;
const separationBigScratch: EnemyActor[] = [];

function pushApart(a: EnemyActor, b: EnemyActor) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const minDist = a.radius + b.radius;
  const d2 = dx * dx + dy * dy;
  if (d2 >= minDist * minDist || d2 < 1e-4) return;
  const d = Math.sqrt(d2);
  const overlap = (minDist - d) * 0.5;
  const ox = (dx / d) * overlap;
  const oy = (dy / d) * overlap;
  const total = a.mass + b.mass;
  a.x -= ox * (b.mass / total) * 2;
  a.y -= oy * (b.mass / total) * 2;
  b.x += ox * (a.mass / total) * 2;
  b.y += oy * (a.mass / total) * 2;
}

function separateEnemies(w: World) {
  const bigs = separationBigScratch;
  bigs.length = 0;
  const grid = w.grid;
  const cellCount = grid.size;
  for (let c = 0; c < cellCount; c += 1) {
    const key = grid.cellKeyAt(c);
    const bucket = grid.cellBucketAt(c);
    const n = bucket.length;
    for (let i = 0; i < n; i += 1) {
      const a = bucket[i]!;
      if (a.radius > SEPARATION_SMALL_RADIUS) {
        bigs.push(a);
        continue;
      }
      for (let j = i + 1; j < n; j += 1) {
        const b = bucket[j]!;
        if (b.radius <= SEPARATION_SMALL_RADIUS) pushApart(a, b);
      }
    }
    // Forward neighbours: E, NE-in-key-order, SE and S. Together with the
    // in-cell pass every adjacent pair is visited exactly once.
    for (let k = 0; k < 4; k += 1) {
      const neighbour = grid.get(key + (k === 0 ? 4096 - 1 : k === 1 ? 4096 : k === 2 ? 4096 + 1 : 1));
      if (!neighbour) continue;
      const m = neighbour.length;
      for (let i = 0; i < n; i += 1) {
        const a = bucket[i]!;
        if (a.radius > SEPARATION_SMALL_RADIUS) continue;
        for (let j = 0; j < m; j += 1) {
          const b = neighbour[j]!;
          if (b.radius <= SEPARATION_SMALL_RADIUS) pushApart(a, b);
        }
      }
    }
  }
  for (let i = 0; i < bigs.length; i += 1) {
    const big = bigs[i]!;
    const cells = Math.ceil((big.radius + SEPARATION_SMALL_RADIUS) / CELL);
    const baseX = Math.floor(big.x / CELL);
    const baseY = Math.floor(big.y / CELL);
    for (let ix = -cells; ix <= cells; ix += 1) {
      for (let iy = -cells; iy <= cells; iy += 1) {
        const bucket = grid.get((baseX + ix + 512) * 4096 + (baseY + iy + 512));
        if (!bucket) continue;
        for (let j = 0; j < bucket.length; j += 1) {
          const other = bucket[j]!;
          if (other === big) continue;
          // Big/big pairs are visited from both sides; keep one.
          if (other.radius > SEPARATION_SMALL_RADIUS && other.uid < big.uid) continue;
          pushApart(big, other);
        }
      }
    }
  }
  bigs.length = 0;
}

function updateEnemies(w: World, dt: number) {
  const p = w.player;
  const stealthed = w.now < w.stealthUntil;
  const trackX = stealthed ? w.stealthAnchorX : p.x;
  const trackY = stealthed ? w.stealthAnchorY : p.y;

  // Grid-backed lookups (nearestEnemy, enemiesByUid) run throughout this
  // function -- including the converted-ally/commanded-unit targeting below,
  // well before the separation pass's own rebuild -- so it has to be current
  // before any of that runs, not just before separation. The later call is
  // still worth keeping: it re-syncs against this frame's movement before
  // the separation pass, exactly as before this function grew a top-of-frame
  // rebuild too.
  rebuildGrid(w);

  const enemyMoveBreakables = w.breakables.filter((b) => !b.broken && b.movable);
  for (const enemy of w.enemies) {
    if (enemy.dying) continue;
    if (enemy.frogHeldUntil && w.now < enemy.frogHeldUntil) {
      enemy.vx = 0;
      enemy.vy = 0;
      continue;
    }
    // Zero Day: frozen "stone" enemies are fully inert -- no AI, no attacks,
    // no contact damage (the contact check further down never runs since we
    // skip the rest of the loop body for them entirely).
    if (w.now < enemy.frozenUntil) {
      enemy.vx = 0;
      enemy.vy = 0;
      continue;
    }

    // Rush-hour stampede: a straight run that ignores the normal AI, but still hurts on contact.
    if (enemy.stampede && w.now < enemy.stampede.until) {
      enemy.x += enemy.stampede.vx * dt;
      enemy.y += enemy.stampede.vy * dt;
      enemy.facing = enemy.stampede.vx >= 0 ? 1 : -1;
      collideObstacles(w, enemy);
      clampToArena(w, enemy);
      const reach = enemy.radius + p.radius;
      if (w.now >= enemy.contactReadyAt && Math.hypot(p.x - enemy.x, p.y - enemy.y) <= reach) {
        enemy.contactReadyAt = w.now + 520;
        damagePlayer(w, enemy.damage * statusDamageMultiplier(enemy), enemy.x, enemy.y, 'contact', enemy.defId);
      }
      continue;
    }

    if (enemy.convertedUntil > w.now) {
      const allyTarget = nearestEnemy(w, enemy.x, enemy.y, 180, undefined, enemy.uid);
      if (allyTarget && w.now >= enemy.convertedAttackReadyAt) {
        enemy.convertedAttackReadyAt = w.now + 650;
        damageEnemy(w, allyTarget, Math.max(1, Math.round(enemy.damage * 0.8 * statusDamageMultiplier(enemy))), 2, enemy.x, enemy.y);
        const attackAngle = Math.atan2(allyTarget.y - enemy.y, allyTarget.x - enemy.x);
        const attackDistance = Math.hypot(allyTarget.x - enemy.x, allyTarget.y - enemy.y);
        if (canSpawnEnemyEffect(w)) w.effects.push({
          uid: uid(w), kind: 'laser', x: enemy.x, y: enemy.y, radius: attackDistance, angle: attackAngle, spread: 0,
          bornAt: w.now, expiresAt: w.now + 180, color: '#65f6d1', damage: 0, impactIntensity: 0,
          hitUids: new Set(), followPlayer: false,
        });
      }
      // Sector Command: a captured unit walks to its standing order and is
      // mortal. Legacy allymaker allies have `commanded === false` and keep
      // their original stationary-turret behavior untouched.
      if (enemy.commanded) {
        advanceCommandedUnit(w, enemy, dt);
      }
      continue;
    }

    const traits = enemy.def.traits;
    if (traits?.teleportMs && w.now >= enemy.specialReadyAt) {
      const side = w.rng() > 0.5 ? 1 : -1;
      enemy.x = p.x - (p.x - enemy.x) * 0.35 + side * 180;
      enemy.y = p.y - (p.y - enemy.y) * 0.35 - side * 120;
      enemy.specialReadyAt = w.now + traits.teleportMs;
      spawnParticles(w, enemy.x, enemy.y, enemy.def.palette.accent, 8, 80);
    }
    if (traits?.ghostMs && w.now >= enemy.specialReadyAt) {
      enemy.ghostUntil = w.now + traits.ghostMs;
      enemy.specialReadyAt = w.now + traits.ghostMs + 1800;
      spawnParticles(w, enemy.x, enemy.y, enemy.def.palette.glow, 5, 45);
    }
    if (traits?.shiftMs && w.now >= enemy.fireReadyAt) {
      enemy.fireReadyAt = w.now + traits.shiftMs;
      enemy.radius = enemy.radius === enemy.baseRadius
        ? enemy.baseRadius * (traits.shiftScale ?? 1.45)
        : enemy.baseRadius;
      spawnParticles(w, enemy.x, enemy.y, enemy.def.palette.accent, 4, 35);
    }
    if (traits?.wobbleMs) {
      // A dance-step sine offset layered on top of whatever behavior this
      // enemy has. Applied as the *change* in a sine curve since last frame
      // (rather than an absolute offset) so it settles into a net-zero-drift
      // wiggle instead of accumulating a runaway displacement.
      const amp = traits.wobbleAmp ?? 6;
      const twoPi = Math.PI * 2;
      const angleNow = ((w.now + enemy.wobblePhase) / traits.wobbleMs) * twoPi;
      const anglePrev = ((w.now - dt * 1000 + enemy.wobblePhase) / traits.wobbleMs) * twoPi;
      enemy.x += (Math.sin(angleNow) - Math.sin(anglePrev)) * amp;
      enemy.y += (Math.cos(angleNow) - Math.cos(anglePrev)) * amp;
    }

    const dataGobFleeing = w.area.id === 'rapid-pressure-rooms'
      && enemy.def.faction === 'Data Goblins'
      && w.rescue.status === 'freed'
      && enemy.def.id !== 'data-gob-archgnawer';
    const chewTarget = traits?.dataChew && !dataGobFleeing
      ? nearestDataChewTarget(w, enemy.x, enemy.y, traits.dataChew.targetRange)
      : undefined;
    const targetX = dataGobFleeing ? enemy.x + (enemy.x - trackX) * 2 : chewTarget?.x ?? trackX;
    const targetY = dataGobFleeing ? enemy.y + (enemy.y - trackY) * 2 : chewTarget?.y ?? trackY;
    const dx = targetX - enemy.x;
    const dy = targetY - enemy.y;
    const distance = Math.sqrt(dx * dx + dy * dy) || 1;
    const pdx = trackX - enemy.x;
    const pdy = trackY - enemy.y;
    const playerDistance = dataGobFleeing || chewTarget ? Math.sqrt(pdx * pdx + pdy * pdy) || 1 : distance;
    const dirX = dx / distance;
    const dirY = dy / distance;
    enemy.facing = dirX >= 0 ? 1 : -1;

    let speed = enemy.speed * statusSpeedMultiplier(enemy) * fluidOilBoostAt(w, enemy.x, enemy.y);
    speed *= musicMultiplier(w, enemy.def.react, 'speed');
    if (dataGobFleeing) speed *= 1.55;
    const enrageTrait = traits?.enrage;
    if (enrageTrait && !enemy.enraged && enemy.hp <= enemy.maxHp * enrageTrait.belowHpPct) {
      enemy.enraged = true;
      spawnParticles(w, enemy.x, enemy.y, enemy.def.palette.glow, 14, 120);
      pushAlert(w, `${enemy.def.name.toUpperCase()} ENRAGED`);
    }
    if (enemy.enraged && enrageTrait) speed *= enrageTrait.speedMult;
    const styleCd = (ms: number) => w.now + ms * (enemy.enraged && enrageTrait ? enrageTrait.cooldownMult : 1);
    if (enemy.quirk) {
      const phase = (w.now + enemy.uid * 977) / 1000;
      if (enemy.quirk === 'adrenaline' && phase % 5 < 1) speed *= 2.4;
      else if (enemy.quirk === 'regenerating' && enemy.hp < enemy.maxHp) {
        enemy.hp = Math.min(enemy.maxHp, enemy.hp + enemy.maxHp * 0.03 * dt);
      } else if (enemy.quirk === 'flicker' && phase % 4 < 0.5) {
        enemy.shieldedUntil = Math.max(enemy.shieldedUntil, w.now + 80);
      } else if (enemy.quirk === 'frame-skip' && w.now >= enemy.specialReadyAt) {
        enemy.specialReadyAt = w.now + 3600;
        spawnParticles(w, enemy.x, enemy.y, '#38bdf8', 5, 60);
        enemy.x += dirX * 70;
        enemy.y += dirY * 70;
        spawnParticles(w, enemy.x, enemy.y, '#38bdf8', 5, 60);
      } else if (enemy.quirk === 'jitterbug') {
        const jolt = Math.sin(phase * 9) * Math.sin(phase * 3.7);
        enemy.x += -dirY * jolt * enemy.speed * 1.4 * dt;
        enemy.y += dirX * jolt * enemy.speed * 1.4 * dt;
      }
    }
    if (w.now < enemy.burstUntil) speed *= traits?.burstSpeed ?? 1;
    if (traits?.burstSpeed && w.now >= enemy.burstUntil && w.now >= enemy.chargeReadyAt) {
      enemy.burstUntil = w.now + 360;
      enemy.chargeReadyAt = w.now + 2200;
    }

    if (chewTarget && traits?.dataChew && distance <= enemy.radius + Math.max(chewTarget.w, chewTarget.h) * 0.52) {
      speed = 0;
      if (w.now >= enemy.fireReadyAt) {
        enemy.fireReadyAt = w.now + traits.dataChew.biteMs;
        enemy.anim = 'attack';
        enemy.animStartedAt = w.now;
        chewTarget.rawDataBreakage = clamp(chewTarget.rawDataBreakage + 0.12, 0, 1);
        damageBreakable(w, chewTarget.x, chewTarget.y, 2, traits.dataChew.chewDamage, 0, enemy.x, enemy.y, undefined, false);
        spawnParticles(w, chewTarget.x, chewTarget.y, '#86efac', 4, 42);
      }
    }

    switch (enemy.def.behavior) {
      case 'charger': {
        if (w.now < enemy.chargeUntil) {
          speed = enemy.speed * 2.6;
        } else if (w.now >= enemy.chargeReadyAt && distance < 260) {
          enemy.chargeUntil = w.now + 520;
          enemy.chargeReadyAt = w.now + randRange(w.rng, 2200, 3800);
          enemy.anim = 'attack';
          enemy.animStartedAt = w.now;
        }
        break;
      }
      case 'grappler': {
        const grabRange = enemy.def.sizeClass === 'giant' ? 205 : 155;
        const slamRange = enemy.def.sizeClass === 'giant' ? 92 : 68;
        if (distance < grabRange) speed *= 0.45;
        if (w.now >= enemy.fireReadyAt && distance < grabRange) {
          enemy.fireReadyAt = w.now + (enemy.def.sizeClass === 'giant' ? 2200 : 2850);
          enemy.anim = 'attack';
          enemy.animStartedAt = w.now;
          const pull = enemy.def.sizeClass === 'giant' ? 330 : 235;
          p.kx -= dirX * pull;
          p.ky -= dirY * pull;
          if (distance <= slamRange) damagePlayer(w, enemy.damage * statusDamageMultiplier(enemy), enemy.x, enemy.y, 'hazard', enemy.defId);
          if (canSpawnEnemyEffect(w)) w.effects.push({
            uid: uid(w), kind: 'laser', x: enemy.x, y: enemy.y, radius: distance,
            angle: Math.atan2(p.y - enemy.y, p.x - enemy.x), spread: 0.1,
            bornAt: w.now, expiresAt: w.now + 260, color: enemy.def.palette.accent,
            damage: 0, impactIntensity: 0, hitUids: new Set(), followPlayer: false,
          });
          pushAlert(w, enemy.def.sizeClass === 'giant' ? 'MAIN EVENT GRAB' : 'GRAPPLE');
        }
        break;
      }
      case 'spitter': {
        // Hold at range and lob projectiles.
        if (distance < 190) speed = -enemy.speed * 0.55;
        else if (distance < 260) speed = 0;
        if (w.now >= enemy.fireReadyAt && distance < 420) {
          const ranged = enemy.def.ranged;
          if (ranged && canSpawnEnemyProjectile(w)) {
            enemy.fireReadyAt = w.now + ranged.cooldownMs * randRange(w.rng, 0.85, 1.2);
            w.projectiles.push({
              uid: uid(w),
              x: enemy.x,
              y: enemy.y + 8,
              vx: dirX * ranged.projectileSpeed,
              vy: dirY * ranged.projectileSpeed,
              radius: 7,
              damage: ranged.damage,
          impactIntensity: 0,
              fromPlayer: false, ownerDefId: enemy.defId,
              expiresAt: w.now + 3200,
              targetUid: null,
              turnRate: 0,
              color: enemy.def.palette.accent,
              trail: [],
              pierce: 0,
              hitUids: new Set(),
            });
            enemy.anim = 'attack';
            enemy.animStartedAt = w.now;
          }
        }
        break;
      }
      case 'drifter': {
        enemy.weave += dt * 3.4;
        break;
      }
      case 'flanker': {
        enemy.weave += dt * 2.8;
        break;
      }
      case 'prowler': {
        enemy.weave += dt * 4.6;
        // The prowler briefly cuts across the player's path instead of
        // taking the shortest route every time.
        if (w.now >= enemy.fireReadyAt) {
          enemy.fireReadyAt = w.now + randRange(w.rng, 1700, 2800);
          enemy.kx += -dirY * 75;
          enemy.ky += dirX * 75;
        }
        break;
      }
      case 'lookout': {
        enemy.weave += dt * 1.8;
        if (w.now >= enemy.fireReadyAt && distance < 480) {
          const ranged = enemy.def.ranged;
          if (ranged && canSpawnEnemyProjectile(w)) {
            enemy.fireReadyAt = w.now + ranged.cooldownMs * randRange(w.rng, 0.85, 1.15);
            w.projectiles.push({
              uid: uid(w), x: enemy.x, y: enemy.y + 8,
              vx: dirX * ranged.projectileSpeed, vy: dirY * ranged.projectileSpeed,
              radius: 7, damage: ranged.damage, impactIntensity: 0, fromPlayer: false, ownerDefId: enemy.defId,
              expiresAt: w.now + 3200, targetUid: null, turnRate: 0,
              color: enemy.def.palette.accent, trail: [], pierce: 0, hitUids: new Set(),
            });
            enemy.anim = 'attack';
            enemy.animStartedAt = w.now;
            enemy.kx -= dirX * 42;
            enemy.ky -= dirY * 42;
          }
        }
        break;
      }
      case 'shockwave':
      case 'current': {
        const radius = enemy.def.behavior === 'current' ? 142 : 118;
        enemy.specialRadius = radius;
        if (enemy.telegraphUntil === 0 && w.now >= enemy.specialReadyAt && distance < radius + 100) {
          enemy.telegraphUntil = w.now + 680;
          enemy.specialKind = enemy.def.behavior === 'current' ? 'current' : 'shockwave';
          enemy.anim = 'attack';
          enemy.animStartedAt = w.now;
          pushAlert(w, enemy.def.behavior === 'current' ? 'RIVER CURRENT' : 'BASS DROP');
        }
        if (enemy.telegraphUntil > 0 && w.now >= enemy.telegraphUntil) {
          enemy.telegraphUntil = 0;
          enemy.specialUntil = w.now + 360;
          enemy.specialReadyAt = w.now + randRange(w.rng, 2800, 4200);
          if (distance <= radius) {
            damagePlayer(w, enemy.damage * statusDamageMultiplier(enemy), enemy.x, enemy.y, 'hazard', enemy.defId);
            if (enemy.def.behavior === 'current') {
              const push = (190 * Math.max(0, 1 - distance / radius));
              p.kx += dirX * push;
              p.ky += dirY * push;
            }
          }
          if (canSpawnEnemyEffect(w)) w.effects.push({
            uid: uid(w), kind: 'ring', x: enemy.x, y: enemy.y, radius,
            angle: 0, spread: Math.PI * 2, bornAt: w.now, expiresAt: w.now + 360,
            color: enemy.def.palette.accent, damage: 0, impactIntensity: 0,
            hitUids: new Set(), followPlayer: false,
          });
        }
        break;
      }
      case 'ringer': {
        // Continuously circles the player instead of closing distance --
        // masses of these read as a spinning ring around the arena. See oddity-arenas.md.
        const radius = traits?.swayRadius ?? 150;
        const angularSpeed = (enemy.speed / radius) * (enemy.uid % 2 === 0 ? 1 : -1);
        enemy.weave += dt * angularSpeed;
        const ringTargetX = trackX + Math.cos(enemy.weave) * radius;
        const ringTargetY = trackY + Math.sin(enemy.weave) * radius;
        enemy.x += (ringTargetX - enemy.x) * Math.min(1, dt * 4);
        enemy.y += (ringTargetY - enemy.y) * Math.min(1, dt * 4);
        speed = 0;
        break;
      }
      case 'wraith': {
        // Invisible + unhurtable until invisibleUntil (set at spawn from
        // traits.revealMs), then circles the player firing shots and
        // periodically teleports to a new angle. See oddity-arenas.md.
        const radius = traits?.swayRadius ?? 190;
        const phaseMs = traits?.swayMs ?? 6000;
        const revealed = w.now >= enemy.invisibleUntil;
        if (enemy.phaseUntil === 0) enemy.phaseUntil = w.now + phaseMs;
        if (revealed && w.now >= enemy.phaseUntil) {
          enemy.weave = w.rng() * Math.PI * 2;
          enemy.phaseUntil = w.now + phaseMs;
          enemy.x = trackX + Math.cos(enemy.weave) * radius;
          enemy.y = trackY + Math.sin(enemy.weave) * radius;
          spawnParticles(w, enemy.x, enemy.y, enemy.def.palette.glow, 12, 110);
        }
        enemy.weave += dt * 0.5;
        const wobble = Math.sin(w.now * 0.0018 + enemy.uid) * 24;
        const wraithTargetX = trackX + Math.cos(enemy.weave) * (radius + wobble);
        const wraithTargetY = trackY + Math.sin(enemy.weave) * (radius + wobble);
        enemy.x += (wraithTargetX - enemy.x) * Math.min(1, dt * 2.4);
        enemy.y += (wraithTargetY - enemy.y) * Math.min(1, dt * 2.4);
        speed = 0;
        // Faint static while lurking -- a fair, subtle warning before the reveal.
        if (!revealed && w.now >= enemy.fireReadyAt) {
          enemy.fireReadyAt = w.now + 700;
          spawnParticles(w, enemy.x, enemy.y, enemy.def.palette.glow, 1, 20);
        }
        if (revealed && w.now >= enemy.fireReadyAt) {
          const ranged = enemy.def.ranged;
          if (ranged && canSpawnEnemyProjectile(w)) {
            enemy.fireReadyAt = w.now + ranged.cooldownMs * randRange(w.rng, 0.85, 1.2);
            const fdx = trackX - enemy.x;
            const fdy = trackY - enemy.y;
            const flen = Math.hypot(fdx, fdy) || 1;
            w.projectiles.push({
              uid: uid(w), x: enemy.x, y: enemy.y + 8,
              vx: (fdx / flen) * ranged.projectileSpeed, vy: (fdy / flen) * ranged.projectileSpeed,
              radius: 7, damage: ranged.damage, impactIntensity: 0, fromPlayer: false, ownerDefId: enemy.defId,
              expiresAt: w.now + 3200, targetUid: null, turnRate: 0,
              color: enemy.def.palette.accent, trail: [], pierce: 0, hitUids: new Set(),
            });
            enemy.anim = 'attack';
            enemy.animStartedAt = w.now;
          }
        }
        break;
      }
      case 'sentry': {
        // Sweeps a facing cone at half its normal approach speed; the cone
        // checks the player's *real* position (p.x/p.y), not the stealth
        // anchor, so it's the one thing that can catch a cloaked player.
        speed *= 0.45;
        const detect = traits?.coneDetect;
        if (detect) {
          enemy.weave += dt * (detect.sweepSpeed ?? 0.6);
          const faceAngle = enemy.weave;
          const rdx = p.x - enemy.x;
          const rdy = p.y - enemy.y;
          const rdist = Math.hypot(rdx, rdy);
          if (rdist < detect.range) {
            const toPlayer = Math.atan2(rdy, rdx);
            let diff = Math.abs(toPlayer - faceAngle) % (Math.PI * 2);
            if (diff > Math.PI) diff = Math.PI * 2 - diff;
            const halfAngle = (detect.halfAngleDeg * Math.PI) / 180;
            if (diff < halfAngle && w.now >= enemy.fireReadyAt) {
              enemy.fireReadyAt = w.now + 900;
              if (canSpawnEnemyEffect(w)) w.effects.push({
                uid: uid(w), kind: 'laser', x: enemy.x, y: enemy.y, radius: rdist, angle: toPlayer, spread: halfAngle * 2,
                bornAt: w.now, expiresAt: w.now + 220, color: '#f59e0b', damage: 0, impactIntensity: 0,
                hitUids: new Set(), followPlayer: false,
              });
              if (w.now < w.stealthUntil) {
                w.stealthUntil = w.now;
                // A short penalty on top of the ability's own cooldown -- being
                // caught should sting more than just losing the current cloak.
                w.stealthReadyAt = Math.max(w.stealthReadyAt, w.now + 3000);
                pushAlert(w, 'SPOTTED');
                spawnParticles(w, p.x, p.y, '#ff5f6d', 10, 90);
              }
            }
          }
        }
        break;
      }
      case 'tracker': {
        // Cone always faces the player's real position and narrows the whole
        // time it's locked (in range, past the detonation cooldown); leaving
        // range lets it reopen instead of resetting instantly, so backing
        // off is a real counterplay. See traits.lockCone.
        const lock = traits?.lockCone;
        if (lock) {
          const startHalf = (lock.startHalfAngleDeg * Math.PI) / 180;
          const minHalf = (lock.minHalfAngleDeg * Math.PI) / 180;
          // enemy.weave spawns at a random angle (staggers sweep-cone enemies);
          // reclaim it as "current half-angle" via phaseUntil as a one-time init flag.
          if (enemy.phaseUntil === 0) {
            enemy.weave = startHalf;
            enemy.phaseUntil = 1;
          }
          const rdx = p.x - enemy.x;
          const rdy = p.y - enemy.y;
          const rdist = Math.hypot(rdx, rdy);
          const shrinkPerSec = (startHalf - minHalf) / (lock.closeMs / 1000);
          if (rdist < lock.range && w.now >= enemy.fireReadyAt) {
            enemy.weave = Math.max(minHalf, enemy.weave - shrinkPerSec * dt);
            if (enemy.weave <= minHalf + 0.001) {
              damagePlayer(w, p.maxHp * lock.explodeDamagePct, enemy.x, enemy.y, 'hazard', enemy.defId);
              pushAlert(w, 'LOCK DETONATION');
              spawnParticles(w, p.x, p.y, '#ff2d55', 20, 160);
              w.shake = Math.max(w.shake, 12);
              enemy.weave = startHalf;
              enemy.fireReadyAt = w.now + (lock.resetMs ?? 1800);
            }
            if (w.now < w.stealthUntil) {
              w.stealthUntil = w.now;
              w.stealthReadyAt = Math.max(w.stealthReadyAt, w.now + 3000);
            }
          } else if (w.now >= enemy.fireReadyAt) {
            enemy.weave = Math.min(startHalf, enemy.weave + shrinkPerSec * dt);
          }
        }
        break;
      }
      case 'beacon': {
        // Sweeps a cone like 'sentry', but standing inside it applies
        // whichever effect the active color carries instead of breaking
        // stealth. `kinds.length > 1` flickers the active color/effect on
        // `flickerMs` -- the "prism" and boss tiers cycle every version.
        speed *= 0.4;
        const cone = traits?.colorCone;
        if (cone) {
          enemy.weave += dt * (cone.sweepSpeed ?? 0.5);
          const faceAngle = enemy.weave;
          const rdx = p.x - enemy.x;
          const rdy = p.y - enemy.y;
          const rdist = Math.hypot(rdx, rdy) || 1;
          const activeKind = cone.kinds[Math.floor(w.now / (cone.flickerMs ?? 1400)) % cone.kinds.length] ?? cone.kinds[0];
          if (rdist < cone.range && activeKind) {
            const toPlayer = Math.atan2(rdy, rdx);
            let diff = Math.abs(toPlayer - faceAngle) % (Math.PI * 2);
            if (diff > Math.PI) diff = Math.PI * 2 - diff;
            const halfAngle = (cone.halfAngleDeg * Math.PI) / 180;
            if (diff < halfAngle) {
              if (activeKind === 'pull') {
                const pull = cone.pullForce ?? 55;
                p.kx += (-rdx / rdist) * pull * dt;
                p.ky += (-rdy / rdist) * pull * dt;
              } else {
                const mag = coneEffectMagnitude(activeKind, cone.slowPct ?? 0.35, cone.tickDamagePerSec ?? 6);
                if (cone.stickyMs) {
                  if (w.now >= enemy.fireReadyAt) {
                    enemy.fireReadyAt = w.now + cone.stickyMs + 500;
                    applyConeMark(w, activeKind, mag, cone.stickyMs);
                  }
                } else {
                  applyConeMark(w, activeKind, mag, undefined);
                }
              }
            }
          }
        }
        break;
      }
      case 'commander': {
        // Doesn't hunt directly -- releases its roaming detector circles once
        // (see spawnEnemy/updateRoamingDetectors) and just ambles toward the
        // player at a fraction of its stated speed while they do the work.
        // Separately, it cycles its own shield/lock state: shielded and
        // searching for the player's *true* position, then locked-on and
        // buffing nearby allies, then back to searching. See traits.commander.
        speed *= 0.5;
        const cmd = traits?.commander;
        if (cmd) {
          const shieldMs = cmd.shieldMs ?? 30000;
          const lockMs = cmd.lockDurationMs ?? 14000;
          const relockRange = cmd.relockRange ?? 260;
          if (enemy.phaseUntil === 0) {
            enemy.shieldedUntil = w.now + shieldMs;
            enemy.phaseUntil = w.now + shieldMs;
          }
          if (!enemy.commanderLocked) {
            const realDist = Math.hypot(p.x - enemy.x, p.y - enemy.y);
            if (realDist < relockRange) {
              enemy.commanderLocked = true;
              enemy.shieldedUntil = w.now;
              enemy.phaseUntil = w.now + lockMs;
              pushAlert(w, 'COMMANDER LOCKED ON');
              spawnParticles(w, enemy.x, enemy.y, enemy.def.palette.accent, 16, 120);
              w.shake = Math.max(w.shake, 6);
              if (w.now < w.stealthUntil) {
                w.stealthUntil = w.now;
                w.stealthReadyAt = Math.max(w.stealthReadyAt, w.now + 3000);
              }
            } else if (w.now >= enemy.phaseUntil) {
              // Shield window ran out before it could relock -- re-arm and keep searching.
              enemy.shieldedUntil = w.now + shieldMs;
              enemy.phaseUntil = w.now + shieldMs;
            }
          } else if (w.now >= enemy.phaseUntil) {
            // Deliberately loses the thread after its locked window, and re-shields.
            enemy.commanderLocked = false;
            enemy.shieldedUntil = w.now + shieldMs;
            enemy.phaseUntil = w.now + shieldMs;
          }
          if (enemy.commanderLocked) {
            forEachNearby(w, enemy.x, enemy.y, cmd.allyBuffRadius ?? 220, (ally) => {
              if (ally.uid !== enemy.uid && !ally.dying) applyStatusEffect(w, ally, 'irradiated');
            });
          }
        }
        break;
      }
      case 'pincer': {
        enemy.weave += dt * 2.5;
        if (w.now < enemy.chargeUntil) {
          speed = enemy.speed * 2.8;
        } else if (w.now >= enemy.chargeReadyAt && distance < 280) {
          enemy.chargeUntil = w.now + 480;
          enemy.chargeReadyAt = w.now + randRange(w.rng, 2000, 3400);
          enemy.anim = 'attack';
          enemy.animStartedAt = w.now;
        }
        break;
      }
      case 'singularity': {
        speed *= 0.4;
        const pullRadius = 240;
        if (distance < pullRadius && distance > 10) {
          const pullForce = (1 - distance / pullRadius) * 60;
          p.x += -dirX * pullForce * dt;
          p.y += -dirY * pullForce * dt;
        }
        if (w.now >= enemy.fireReadyAt) {
          enemy.fireReadyAt = w.now + 1200;
          spawnParticles(w, enemy.x, enemy.y, '#9333ea', 6, 40);
        }
        break;
      }
      case 'phalanx': {
        speed *= 0.72;
        break;
      }
      case 'prism': {
        speed *= 0.65;
        if (w.now >= enemy.fireReadyAt && distance < 380) {
          enemy.fireReadyAt = w.now + 2800;
          const laserAngle = Math.atan2(dirY, dirX);
          if (canSpawnEnemyEffect(w)) {
            w.effects.push({
              uid: uid(w), kind: 'laser', x: enemy.x, y: enemy.y, radius: 220, angle: laserAngle, spread: 0.15,
              bornAt: w.now, expiresAt: w.now + 320, color: '#06b6d4', damage: 8, impactIntensity: 0,
              hitUids: new Set(), followPlayer: false,
            });
          }
        }
        break;
      }
      case 'weaver': {
        speed *= 0.85;
        if (w.now >= enemy.fireReadyAt) {
          enemy.fireReadyAt = w.now + 350;
          for (let oi = 0; oi < w.enemies.length; oi += 1) {
            const other = w.enemies[oi]!;
            if (other === enemy || other.dying || other.def.behavior !== 'weaver') continue;
            const odx = other.x - enemy.x;
            const ody = other.y - enemy.y;
            const odist = Math.hypot(odx, ody);
            if (odist < 220 && odist > 20) {
              if (canSpawnEnemyEffect(w)) {
                w.effects.push({
                  uid: uid(w), kind: 'laser', x: enemy.x, y: enemy.y, radius: odist,
                  angle: Math.atan2(ody, odx), spread: 0.08,
                  bornAt: w.now, expiresAt: w.now + 180, color: '#a855f7', damage: 3, impactIntensity: 0,
                  hitUids: new Set(), followPlayer: false,
                });
              }
              break;
            }
          }
        }
        break;
      }
      case 'root-trapper': {
        // Roots down when within 340px, channels a pulsing digital root circle,
        // then erupts a branching laser root spike towards the player.
        if (distance < 340) {
          if (w.now < enemy.chargeUntil) {
            // Actively channeling roots: immobilized and resistant
            speed = 0;
            if (w.now >= enemy.fireReadyAt) {
              enemy.fireReadyAt = w.now + 250;
              spawnParticles(w, enemy.x, enemy.y, '#10b981', 4, 30);
            }
          } else if (w.now >= enemy.chargeReadyAt) {
            enemy.chargeUntil = w.now + 1100;
            enemy.chargeReadyAt = w.now + 3800;
            enemy.fireReadyAt = w.now + 100;
            const rootAngle = Math.atan2(dirY, dirX);
            if (canSpawnEnemyEffect(w)) {
              w.effects.push({
                uid: uid(w), kind: 'laser', x: enemy.x, y: enemy.y, radius: 260, angle: rootAngle, spread: 0.22,
                bornAt: w.now + 600, expiresAt: w.now + 1100, color: '#10b981', damage: 12, impactIntensity: 1,
                hitUids: new Set(), followPlayer: false,
              });
              w.effects.push({
                uid: uid(w), kind: 'ring', x: p.x, y: p.y, radius: 45, angle: 0, spread: Math.PI * 2,
                bornAt: w.now, expiresAt: w.now + 600, color: '#059669', damage: 0, impactIntensity: 0,
                hitUids: new Set(), followPlayer: false,
              });
            }
          } else {
            speed *= 0.55;
          }
        }
        break;
      }
      case 'mimic-tree': {
        // Dormant until approached or damaged; explodes into a high-speed sprint & spin slash
        if (enemy.hp === enemy.maxHp && distance > 140 && !enemy.chargeUntil) {
          speed = 0; // Perfectly still, masquerading as a tree
        } else {
          if (!enemy.chargeUntil) {
            enemy.chargeUntil = w.now + 6000;
            pushAlert(w, 'MIMIC AMBUSH!');
            spawnParticles(w, enemy.x, enemy.y, '#06b6d4', 12, 110);
            w.shake = Math.max(w.shake, 2.5);
          }
          speed = enemy.speed * 1.85;
          enemy.weave += dt * 5;
        }
        break;
      }
      case 'spore-mortar': {
        // Floats at medium-long range (280-420px), lobbing lingering hazard clouds
        if (distance < 260) {
          speed = -enemy.speed * 0.7; // Back up if player gets too close
        } else if (distance > 380) {
          speed = enemy.speed * 1.2;
        } else {
          speed *= 0.35;
        }
        if (w.now >= enemy.fireReadyAt) {
          enemy.fireReadyAt = w.now + 3200;
          if (canSpawnEnemyEffect(w)) {
            w.effects.push({
              uid: uid(w), kind: 'hazard', x: p.x + randRange(w.rng, -30, 30), y: p.y + randRange(w.rng, -30, 30),
              radius: 54, angle: 0, spread: Math.PI * 2, bornAt: w.now, expiresAt: w.now + 2600, color: '#34d399', damage: 5, impactIntensity: 0,
              hitUids: new Set(), followPlayer: false,
            });
            spawnParticles(w, enemy.x, enemy.y, '#34d399', 6, 60);
          }
        }
        break;
      }
      case 'vortex-crusher': {
        // Heavy anchor that pulls survivors with gravitational singularity pulses, then detonates
        if (distance > 180) {
          speed = enemy.speed * 1.1;
        } else {
          speed = enemy.speed * 0.45;
        }
        // Singularity vacuum pull when in proximity
        if (distance < 280) {
          const pullStrength = (1 - distance / 280) * 12;
          p.x -= dirX * pullStrength * dt;
          p.y -= dirY * pullStrength * dt;
          if (w.rng() < 0.25) {
            spawnParticles(w, enemy.x + randRange(w.rng, -35, 35), enemy.y + randRange(w.rng, -35, 35), '#38bdf8', 2, 25);
          }
        }
        // Explosive radial kinetic pulse discharge
        if (w.now >= enemy.fireReadyAt) {
          enemy.fireReadyAt = w.now + 3600;
          w.shake = Math.max(w.shake, 4);
          spawnParticles(w, enemy.x, enemy.y, '#0284c7', 18, 140);
          if (canSpawnEnemyEffect(w)) {
            w.effects.push({
              uid: uid(w), kind: 'ring', x: enemy.x, y: enemy.y, radius: 130, angle: 0, spread: Math.PI * 2,
              bornAt: w.now, expiresAt: w.now + 700, color: '#38bdf8', damage: 16, impactIntensity: 2,
              hitUids: new Set(), followPlayer: false,
            });
          }
        }
        break;
      }
      case 'nanite-swarm': {
        // Agile flanker that dissolves into magnetic nanites and phases behind survivor
        enemy.weave += dt * 5;
        speed = enemy.speed;

        // Phase shift blink when close or timed
        if (w.now >= enemy.chargeReadyAt && distance < 180) {
          enemy.chargeReadyAt = w.now + 3200;
          spawnParticles(w, enemy.x, enemy.y, '#c084fc', 14, 100);
          // Teleport to flanking offset
          const blinkAngle = Math.atan2(dirY, dirX) + (w.rng() > 0.5 ? 1.8 : -1.8);
          enemy.x = p.x + Math.cos(blinkAngle) * 95;
          enemy.y = p.y + Math.sin(blinkAngle) * 95;
          spawnParticles(w, enemy.x, enemy.y, '#7c3aed', 10, 80);
          speed = enemy.speed * 1.6;
        }
        break;
      }
      case 'arc-conductor': {
        // High-voltage mobile station that bridges lethal electric arcs
        if (distance < 160) {
          speed = -enemy.speed * 0.6;
        } else if (distance > 260) {
          speed = enemy.speed;
        } else {
          speed = enemy.speed * 0.3;
        }
        if (w.now >= enemy.fireReadyAt) {
          enemy.fireReadyAt = w.now + 2600;
          const arcAngle = Math.atan2(dirY, dirX);
          spawnParticles(w, enemy.x, enemy.y, '#fbbf24', 8, 70);
          if (canSpawnEnemyEffect(w)) {
            w.effects.push({
              uid: uid(w), kind: 'laser', x: enemy.x, y: enemy.y, radius: 240, angle: arcAngle, spread: 0.15,
              bornAt: w.now + 300, expiresAt: w.now + 750, color: '#f59e0b', damage: 14, impactIntensity: 1,
              hitUids: new Set(), followPlayer: false,
            });
            w.effects.push({
              uid: uid(w), kind: 'ring', x: enemy.x, y: enemy.y, radius: 30, angle: 0, spread: Math.PI * 2,
              bornAt: w.now, expiresAt: w.now + 300, color: '#fef08a', damage: 0, impactIntensity: 0,
              hitUids: new Set(), followPlayer: false,
            });
          }
        }
        break;
      }
      case 'firefly-spiker': {
        // Subterranean spiker: halts and launches sequential underground pulses towards the player.
        // User spec: 9 sequential ground pulses (higher reach for veteran), popping up one after another.
        if (distance < 380) {
          speed *= 0.35;
          if (w.now >= enemy.fireReadyAt) {
            const maxPulses = enemy.isVeteran ? 13 : 9;
            enemy.fireReadyAt = w.now + (enemy.isVeteran ? 2600 : 3400);
            enemy.anim = 'attack';
            enemy.animStartedAt = w.now;
            spawnParticles(w, enemy.x, enemy.y, '#ea580c', 10, 80);
            pushAlert(w, 'GROUND SPIKE WAVE!');
            pushSfx(w, 'stomp');
            const pulseAngle = Math.atan2(dirY, dirX);
            const stepDist = 34;
            for (let step = 1; step <= maxPulses; step += 1) {
              const px = enemy.x + Math.cos(pulseAngle) * (step * stepDist);
              const py = enemy.y + Math.sin(pulseAngle) * (step * stepDist);
              const delay = step * 115;
              if (canSpawnEnemyEffect(w)) {
                w.effects.push({
                  uid: uid(w),
                  kind: 'ring',
                  x: px,
                  y: py,
                  radius: 26,
                  angle: 0,
                  spread: Math.PI * 2,
                  bornAt: w.now + delay,
                  expiresAt: w.now + delay + 280,
                  color: step % 2 === 0 ? '#f59e0b' : '#ea580c',
                  damage: 14 * statusDamageMultiplier(enemy),
                  impactIntensity: 2,
                  hitUids: new Set(),
                  followPlayer: false,
                });
              }
            }
          }
        }
        break;
      }
      case 'firefly-cannon': {
        // Heavy siege mortar: charges a glowing firefly sphere, then fires an explosive mortar ball
        // that detonates in a blinding screen flash and scatters fireflies everywhere.
        speed = 0;
        if (enemy.telegraphUntil === 0 && w.now >= enemy.fireReadyAt && distance < 650) {
          enemy.telegraphUntil = w.now + 1200;
          enemy.anim = 'attack';
          enemy.animStartedAt = w.now;
          spawnParticles(w, enemy.x, enemy.y, '#fbbf24', 8, 50);
          if (canSpawnEnemyEffect(w)) {
            w.effects.push({
              uid: uid(w), kind: 'ring', x: enemy.x, y: enemy.y, radius: 46, angle: 0, spread: Math.PI * 2,
              bornAt: w.now, expiresAt: w.now + 1200, color: '#fbbf24', damage: 0, impactIntensity: 0,
              hitUids: new Set(), followPlayer: false,
            });
          }
        }
        if (enemy.telegraphUntil > 0 && w.now >= enemy.telegraphUntil) {
          enemy.telegraphUntil = 0;
          enemy.fireReadyAt = w.now + randRange(w.rng, 4200, 5800);
          const cannonAngle = Math.atan2(dirY, dirX);
          spawnParticles(w, enemy.x, enemy.y, '#fbbf24', 16, 120);
          pushAlert(w, 'FIREFLY CANNON INCOMING!');
          if (canSpawnEnemyProjectile(w)) {
            w.projectiles.push({
              uid: uid(w),
              customKind: 'firefly-cannon-ball',
              x: enemy.x,
              y: enemy.y,
              vx: Math.cos(cannonAngle) * 310,
              vy: Math.sin(cannonAngle) * 310,
              radius: 16,
              damage: 30,
              impactIntensity: 5,
              fromPlayer: false, ownerDefId: enemy.defId,
              expiresAt: w.now + 2400,
              targetUid: null,
              turnRate: 0,
              color: '#fbbf24',
              trail: [],
              pierce: 0,
              hitUids: new Set(),
            });
          }
        }
        break;
      }
      case 'firefly-pyro-duelist': {
        // High-tier boss wielding red fireflies, dual cannons firing simultaneously and laying molten trails.
        if (distance > 240) {
          speed = enemy.speed * 1.1;
        } else if (distance < 140) {
          speed = -enemy.speed * 0.7;
        } else {
          speed = enemy.speed * 0.4;
        }
        if (w.now >= enemy.fireReadyAt) {
          enemy.fireReadyAt = w.now + (enemy.isVeteran ? 1900 : 2500);
          enemy.anim = 'attack';
          enemy.animStartedAt = w.now;
          const baseAngle = Math.atan2(dirY, dirX);
          const angles = [baseAngle - 0.22, baseAngle + 0.22];
          pushAlert(w, 'DUAL FIREFLY FLAME STREAM!');
          for (const a of angles) {
            if (canSpawnEnemyProjectile(w)) {
              w.projectiles.push({
                uid: uid(w),
                customKind: 'pyro-firefly-shot',
                x: enemy.x + Math.cos(a + Math.PI / 2) * 12,
                y: enemy.y + Math.sin(a + Math.PI / 2) * 12,
                vx: Math.cos(a) * 380,
                vy: Math.sin(a) * 380,
                radius: 10,
                damage: 18,
                impactIntensity: 2,
                fromPlayer: false, ownerDefId: enemy.defId,
                expiresAt: w.now + 1800,
                targetUid: null,
                turnRate: 0,
                color: '#ef4444',
                trail: [],
                pierce: 1,
                hitUids: new Set(),
              });
            }
            // Leaves molten hot floor tiles along the firing path
            spawnFluidTile(w, enemy.x + Math.cos(a) * 45, enemy.y + Math.sin(a) * 45, 'burning-oil');
          }
        }
        break;
      }
      case 'mimic-chest': {
        if (enemy.hp === enemy.maxHp && distance > 90 && !enemy.chargeUntil) {
          speed = 0; // Masquerading as chest
        } else {
          if (!enemy.chargeUntil) {
            enemy.chargeUntil = w.now + 8000;
            pushAlert(w, 'MIMIC CHEST AWAKENED!');
            w.shake = Math.max(w.shake, 6);
            spawnParticles(w, enemy.x, enemy.y, '#dc2626', 14, 110);
          }
          speed = enemy.speed * 1.5;
        }
        break;
      }
      case 'strafe-duelist': {
        // Circle-strafes at mid range, then telegraphs and lunges through the player.
        const side = enemy.uid % 2 === 0 ? 1 : -1;
        if (w.now < enemy.chargeUntil) {
          enemy.x += (enemy.fightX ?? dirX) * enemy.speed * 3.4 * dt;
          enemy.y += (enemy.fightY ?? dirY) * enemy.speed * 3.4 * dt;
          speed = 0;
        } else if (enemy.telegraphUntil > 0) {
          speed = 0;
          if (w.now >= enemy.telegraphUntil) {
            enemy.telegraphUntil = 0;
            enemy.chargeUntil = w.now + 420;
            enemy.chargeReadyAt = styleCd(randRange(w.rng, 2600, 3600));
            enemy.fightX = dirX;
            enemy.fightY = dirY;
            enemy.anim = 'attack';
            enemy.animStartedAt = w.now;
            if (canSpawnEnemyEffect(w)) {
              w.effects.push({
                uid: uid(w), kind: 'laser', x: enemy.x, y: enemy.y, radius: 150, angle: Math.atan2(dirY, dirX), spread: 0.35,
                bornAt: w.now, expiresAt: w.now + 260, color: enemy.def.palette.accent, damage: 11, impactIntensity: 1,
                hitUids: new Set(), followPlayer: false,
              });
            }
          }
        } else {
          const ring = 175;
          const pull = (distance - ring) / ring;
          enemy.x += (-dirY * side + dirX * pull * 0.9) * enemy.speed * dt;
          enemy.y += (dirX * side + dirY * pull * 0.9) * enemy.speed * dt;
          speed = 0;
          if (w.now >= enemy.chargeReadyAt && distance < 260) {
            enemy.telegraphUntil = w.now + 520;
            spawnParticles(w, enemy.x, enemy.y, enemy.def.palette.glow, 6, 60);
          }
        }
        break;
      }
      case 'pouncer': {
        // Marks where the player stands, crouches, then leaps there and lands in a ring.
        speed *= 0.8;
        if (enemy.telegraphUntil > 0) {
          speed = 0;
          if (w.now >= enemy.telegraphUntil) {
            enemy.telegraphUntil = 0;
            enemy.fightPhase = 0;
            const lx = enemy.fightX ?? enemy.x;
            const ly = enemy.fightY ?? enemy.y;
            spawnParticles(w, enemy.x, enemy.y, enemy.def.palette.glow, 8, 70);
            enemy.x = lx;
            enemy.y = ly;
            enemy.anim = 'attack';
            enemy.animStartedAt = w.now;
            w.shake = Math.max(w.shake, 2.5);
            spawnParticles(w, lx, ly, enemy.def.palette.accent, 12, 110);
            if (canSpawnEnemyEffect(w)) {
              w.effects.push({
                uid: uid(w), kind: 'ring', x: lx, y: ly, radius: enemy.enraged ? 104 : 78, angle: 0, spread: Math.PI * 2,
                bornAt: w.now, expiresAt: w.now + 380, color: enemy.def.palette.accent, damage: 15, impactIntensity: 2,
                hitUids: new Set(), followPlayer: false,
              });
            }
          }
        } else if (w.now >= enemy.chargeReadyAt && distance < 440 && distance > 120) {
          enemy.chargeReadyAt = styleCd(randRange(w.rng, 3200, 4400));
          enemy.telegraphUntil = w.now + 650;
          enemy.fightX = p.x;
          enemy.fightY = p.y;
          if (canSpawnEnemyEffect(w)) {
            w.effects.push({
              uid: uid(w), kind: 'ring', x: p.x, y: p.y, radius: 78, angle: 0, spread: Math.PI * 2,
              bornAt: w.now, expiresAt: w.now + 650, color: enemy.def.palette.glow, damage: 0, impactIntensity: 0,
              hitUids: new Set(), followPlayer: false,
            });
          }
        }
        break;
      }
      case 'beam-wheel': {
        // Walks into range, plants, then sweeps a rotating wheel of short beams.
        if (w.now < enemy.chargeUntil) {
          speed = 0;
          enemy.fightPhase = (enemy.fightPhase ?? 0) + dt * 1.7;
          if (w.now >= enemy.fireReadyAt) {
            enemy.fireReadyAt = w.now + 170;
            if (canSpawnEnemyEffect(w)) {
              const spokes = enemy.enraged ? 4 : 3;
              for (let spoke = 0; spoke < spokes; spoke += 1) {
                w.effects.push({
                  uid: uid(w), kind: 'laser', x: enemy.x, y: enemy.y, radius: 210,
                  angle: (enemy.fightPhase ?? 0) + (spoke * Math.PI * 2) / spokes, spread: 0.07,
                  bornAt: w.now, expiresAt: w.now + 190, color: enemy.def.palette.accent, damage: 7, impactIntensity: 1,
                  hitUids: new Set(), followPlayer: false,
                });
              }
            }
          }
        } else if (distance < 330 && w.now >= enemy.chargeReadyAt) {
          enemy.chargeUntil = w.now + 2600;
          enemy.chargeReadyAt = styleCd(6200);
          enemy.fightPhase = w.rng() * Math.PI * 2;
          pushAlert(w, 'COLOR WHEEL!');
          spawnParticles(w, enemy.x, enemy.y, enemy.def.palette.glow, 10, 80);
        } else {
          speed *= distance > 260 ? 1 : 0.4;
        }
        break;
      }
      case 'mine-stitcher': {
        // Zigzags toward the player, dropping lingering mines along the stitch line.
        enemy.weave += dt * 4.2;
        const zig = Math.sign(Math.sin(enemy.weave)) * 0.9;
        enemy.x += (-dirY * zig) * enemy.speed * dt;
        enemy.y += (dirX * zig) * enemy.speed * dt;
        if (distance < 120) speed *= 0.4;
        if (w.now >= enemy.fireReadyAt) {
          enemy.fireReadyAt = styleCd(1500);
          if (canSpawnEnemyEffect(w)) {
            w.effects.push({
              uid: uid(w), kind: 'hazard', x: enemy.x, y: enemy.y, radius: enemy.enraged ? 42 : 32, angle: 0, spread: Math.PI * 2,
              bornAt: w.now + 500, expiresAt: w.now + 5200, color: enemy.def.palette.accent, damage: 7, impactIntensity: 1,
              hitUids: new Set(), followPlayer: false,
            });
          }
        }
        break;
      }
      case 'fan-sampler': {
        // Kites at range and fires a five-way fan; backs off as the player closes.
        if (distance < 230) speed = -enemy.speed * 0.9;
        else if (distance > 340) speed = enemy.speed;
        else speed = 0;
        if (w.now >= enemy.fireReadyAt && distance < 520) {
          enemy.fireReadyAt = styleCd(3000);
          enemy.anim = 'attack';
          enemy.animStartedAt = w.now;
          const base = Math.atan2(dirY, dirX);
          const half = enemy.enraged ? 3 : 2;
          for (let shot = -half; shot <= half; shot += 1) {
            if (!canSpawnEnemyProjectile(w)) break;
            const a = base + shot * 0.28;
            w.projectiles.push({
              uid: uid(w), x: enemy.x, y: enemy.y,
              vx: Math.cos(a) * 230, vy: Math.sin(a) * 230,
              radius: 6, damage: 7, impactIntensity: 0, fromPlayer: false, ownerDefId: enemy.defId,
              expiresAt: w.now + 2400, targetUid: null, turnRate: 0,
              color: enemy.def.palette.accent, trail: [], pierce: 0, hitUids: new Set(),
            });
          }
        }
        break;
      }
      case 'rewinder': {
        // Saves a point, wanders on, then snaps back to it with a burst at each end.
        if (enemy.fightX === undefined || enemy.fightY === undefined) {
          enemy.fightX = enemy.x;
          enemy.fightY = enemy.y;
          enemy.chargeReadyAt = w.now + 1700;
          enemy.fireReadyAt = w.now + 3600;
        }
        if (w.now >= enemy.fireReadyAt) {
          const burst = (bx: number, by: number) => {
            spawnParticles(w, bx, by, enemy.def.palette.glow, 10, 90);
            if (canSpawnEnemyEffect(w)) {
              w.effects.push({
                uid: uid(w), kind: 'ring', x: bx, y: by, radius: 58, angle: 0, spread: Math.PI * 2,
                bornAt: w.now, expiresAt: w.now + 320, color: enemy.def.palette.accent, damage: 9, impactIntensity: 1,
                hitUids: new Set(), followPlayer: false,
              });
            }
          };
          burst(enemy.x, enemy.y);
          enemy.x = enemy.fightX;
          enemy.y = enemy.fightY;
          burst(enemy.x, enemy.y);
          enemy.fireReadyAt = styleCd(3600);
          enemy.fightX = undefined;
        } else if (w.now >= enemy.chargeReadyAt && w.now < enemy.fireReadyAt - 400) {
          // Re-save only early in each cycle so the rewind always reaches back.
          enemy.fightX = enemy.x;
          enemy.fightY = enemy.y;
          enemy.chargeReadyAt = enemy.fireReadyAt + 1700;
        }
        break;
      }
      case 'chase':
      default:
        break;
    }

    let moveX = dirX;
    let moveY = dirY;
    if (enemy.cutifiedUntil && w.now < enemy.cutifiedUntil) {
      speed *= 0.42;
      const babyLlama = w.projectiles.find((pr) => pr.customKind === 'baby-llama' && pr.uid === enemy.cutifiedTargetUid)
        ?? w.projectiles.find((pr) => pr.customKind === 'baby-llama');
      if (babyLlama) {
        const ldx = babyLlama.x - enemy.x;
        const ldy = babyLlama.y - enemy.y;
        const llen = Math.hypot(ldx, ldy) || 1;
        moveX = ldx / llen;
        moveY = ldy / llen;
      } else {
        moveX = -dirX * 0.75 + Math.sin(w.now / 240 + enemy.uid) * 0.6;
        moveY = -dirY * 0.75 + Math.cos(w.now / 240 + enemy.uid) * 0.6;
      }
    } else if (enemy.def.behavior === 'pincer' && w.now >= enemy.chargeUntil) {
      const pincerSide = (enemy.uid % 2 === 0 ? 1 : -1);
      const wobble = pincerSide * 0.95;
      moveX = dirX * 0.3 + -dirY * wobble;
      moveY = dirY * 0.3 + dirX * wobble;
      const l = Math.hypot(moveX, moveY) || 1;
      moveX /= l;
      moveY /= l;
    }
    if (enemy.def.behavior === 'drifter') {
      // Weave perpendicular to the approach for a swarming feel.
      const wobble = Math.sin(enemy.weave) * 0.65;
      moveX = dirX + -dirY * wobble;
      moveY = dirY + dirX * wobble;
      const l = Math.hypot(moveX, moveY) || 1;
      moveX /= l;
      moveY /= l;
    }
    if (enemy.def.behavior === 'flanker' || enemy.def.behavior === 'prowler' || enemy.def.behavior === 'lookout' || enemy.def.behavior === 'nanite-swarm') {
      const wobble = Math.sin(enemy.weave) * (enemy.def.behavior === 'lookout' ? 0.85 : 1.15);
      moveX = dirX + -dirY * wobble;
      moveY = dirY + dirX * wobble;
      if (enemy.def.behavior === 'lookout' && distance < 270) {
        moveX = -dirX + -dirY * 0.35;
        moveY = -dirY + dirX * 0.35;
      }
      const l = Math.hypot(moveX, moveY) || 1;
      moveX /= l;
      moveY /= l;
    }

    if (w.fluids.length > 0 || enemy.slipVx !== undefined) {
      const slip = slipVelocity(enemy, moveX * speed, moveY * speed, dt, onIceAt(w, enemy.x, enemy.y));
      enemy.x += slip.x * dt;
      enemy.y += slip.y * dt;
    } else {
      enemy.x += moveX * speed * dt;
      enemy.y += moveY * speed * dt;
    }
    applyKnockback(enemy, dt);
    for (const b of enemyMoveBreakables) {
      if (b.broken || w.now < b.nextEnemyImpactAt) continue;
      if (Math.abs(enemy.x - b.x) < b.w / 2 + enemy.radius && Math.abs(enemy.y - b.y) < b.h / 2 + enemy.radius) {
        b.contacts += 1;
        if (b.kind === 'car-wreck' && b.contacts < 3) continue;
        startEnemyPropChain(w, b, enemy);
      }
    }
    collideObstacles(w, enemy);
    clampToArena(w, enemy);

    // Contact damage.
    const contact = enemy.radius + p.radius;
    const isCutified = enemy.cutifiedUntil && w.now < enemy.cutifiedUntil;
    if (!isCutified && enemy.ghostUntil <= w.now && enemy.invisibleUntil <= w.now && playerDistance <= contact && w.now >= enemy.contactReadyAt) {
      enemy.contactReadyAt = w.now + 520;
      const contactDamage = traits?.dataChew?.playerDamage ?? enemy.damage;
      damagePlayer(w, contactDamage * statusDamageMultiplier(enemy), enemy.x, enemy.y, 'contact', enemy.defId);
    }
    const elapsed = w.now - enemy.animStartedAt;
    if (enemy.anim === 'attack' && elapsed < 260) continue;
    if (enemy.anim !== 'walk') {
      enemy.anim = 'walk';
      enemy.animStartedAt = w.now;
    }
  }

  // Separation so enemies form a crowd instead of a single stacked sprite.
  rebuildGrid(w);
  separateEnemies(w);

  if (w.corpses.length) w.corpses = w.corpses.filter((c) => w.now - c.at < DEATH_STYLES[c.style]);

  // Retire finished death animations.
  for (let i = w.enemies.length - 1; i >= 0; i -= 1) {
    const enemy = w.enemies[i]!;
    if (enemy.dying && w.now - enemy.deathAt > 560) {
      w.enemies.splice(i, 1);
      w.enemiesByUid.delete(enemy.uid);
    }
  }

  if (w.character.id === 'llama-mama') {
    w.llamaEgoScore = w.enemies.filter((e) => !e.dying && (e.cutifiedUntil ?? 0) > w.now).length;
  }
}

/* ------------------------------------------------------------------ */
/* Projectiles, effects, pickups                                       */
/* ------------------------------------------------------------------ */

function triggerDvdCornerStrike(w: World, proj: Projectile) {
  const isEvolved = proj.weaponId === 'dvd-screensaver';
  pushAlert(w, isEvolved ? 'HYPER-EVOLVED DVD CORNER CRITICAL! SCREEN CLEARED!' : 'PERFECT DVD CORNER HIT! 100% KINETIC DETONATION!');
  w.shake = 18;
  const radius = isEvolved ? 1200 : 450;
  const blastDmg = proj.damage * (isEvolved ? 6 : 4);
  w.effects.push({
    uid: uid(w),
    kind: 'nova',
    x: proj.x,
    y: proj.y,
    radius: 180,
    angle: 0,
    spread: Math.PI * 2,
    bornAt: w.now,
    expiresAt: w.now + 650,
    color: '#facc15',
    damage: 0,
    impactIntensity: 5,
    hitUids: new Set(),
    followPlayer: false,
  });
  w.effects.push({
    uid: uid(w),
    kind: 'wave',
    x: proj.x,
    y: proj.y,
    radius: 340,
    angle: 0,
    spread: Math.PI * 2,
    bornAt: w.now,
    expiresAt: w.now + 750,
    color: '#ec4899',
    damage: 0,
    impactIntensity: 5,
    hitUids: new Set(),
    followPlayer: false,
  });
  novaDamage(w, proj.x, proj.y, radius, blastDmg, 5, 'burn');
  damageBreakable(w, proj.x, proj.y, radius, blastDmg, 5, proj.x, proj.y, 'ground-shock');
  spawnParticles(w, proj.x, proj.y, '#facc15', 30, 200);
  spawnParticles(w, proj.x, proj.y, '#38bdf8', 30, 200);
  spawnParticles(w, proj.x, proj.y, '#ec4899', 30, 200);
  w.popups.push({
    x: proj.x,
    y: proj.y - 40,
    text: 'CORNER HIT!!',
    color: '#facc15',
    bornAt: w.now,
    vy: 55,
  });
}

function updateProjectiles(w: World, dt: number) {
  const p = w.player;

  for (let i = w.projectiles.length - 1; i >= 0; i -= 1) {
    const proj = w.projectiles[i]!;

    if (w.now < (proj.pausedUntil ?? 0)) continue;
    if (proj.reverseAt && !proj.reversed && w.now >= proj.reverseAt) {
      proj.vx *= -1;
      proj.vy *= -1;
      proj.reversed = true;
      proj.hitUids.clear();
      spawnParticles(w, proj.x, proj.y, proj.color, 5, 65);
    }

    if (proj.targetUid !== null) {
      const uidMatch = w.enemiesByUid.get(proj.targetUid);
      const target = uidMatch && !uidMatch.dying ? uidMatch : undefined;
      if (target) {
        const desired = Math.atan2(target.y - proj.y, target.x - proj.x);
        const current = Math.atan2(proj.vy, proj.vx);
        let diff = desired - current;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const turn = clamp(diff, -proj.turnRate * dt, proj.turnRate * dt);
        const speed = Math.hypot(proj.vx, proj.vy);
        const angle = current + turn;
        proj.vx = Math.cos(angle) * speed;
        proj.vy = Math.sin(angle) * speed;
      } else {
        const next = nearestEnemy(w, proj.x, proj.y, 260, proj.hitUids);
        proj.targetUid = next?.uid ?? null;
      }
    }

    proj.trail.push({ x: proj.x, y: proj.y });
    if (proj.trail.length > 6) proj.trail.shift();

    proj.x += proj.vx * dt;
    proj.y += proj.vy * dt;

    let remove = w.now > proj.expiresAt;

    // Cover absorbs shots; reflective surfaces redirect player projectiles.
    // This runs before actor hits so a wall cannot be shot through.
    if (!remove && collideProjectileObstacle(w, proj)) remove = true;

    if (proj.customKind === 'dvd-logo') {
      remove = false; // Never cull DVD bouncing logo
      const halfW = (w.area.endless ? 480 : w.bounds.w / 2) - 30;
      const halfH = (w.area.endless ? 360 : w.bounds.h / 2) - 24;
      const originX = w.area.endless ? p.x : 0;
      const originY = w.area.endless ? p.y : 0;
      const minX = originX - halfW;
      const maxX = originX + halfW;
      const minY = originY - halfH;
      const maxY = originY + halfH;

      let bouncedX = false;
      let bouncedY = false;

      // Corner Magnet upgrade: gently steer toward closest corner
      if (w.threatUpgrades?.['corner-magnet']) {
        const targetCornerX = proj.vx > 0 ? maxX : minX;
        const targetCornerY = proj.vy > 0 ? maxY : minY;
        const dx = targetCornerX - proj.x;
        const dy = targetCornerY - proj.y;
        const distToCorner = Math.hypot(dx, dy);
        if (distToCorner < 220 && distToCorner > 10) {
          const speed = Math.hypot(proj.vx, proj.vy);
          const cornerAngle = Math.atan2(dy, dx);
          const currentAngle = Math.atan2(proj.vy, proj.vx);
          let angleDiff = cornerAngle - currentAngle;
          while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
          while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
          const steer = clamp(angleDiff, -2.5 * dt, 2.5 * dt);
          const newAngle = currentAngle + steer;
          proj.vx = Math.cos(newAngle) * speed;
          proj.vy = Math.sin(newAngle) * speed;
        }
      }

      if (proj.x <= minX && proj.vx < 0) {
        proj.x = minX;
        proj.vx = Math.abs(proj.vx);
        bouncedX = true;
      } else if (proj.x >= maxX && proj.vx > 0) {
        proj.x = maxX;
        proj.vx = -Math.abs(proj.vx);
        bouncedX = true;
      }

      if (proj.y <= minY && proj.vy < 0) {
        proj.y = minY;
        proj.vy = Math.abs(proj.vy);
        bouncedY = true;
      } else if (proj.y >= maxY && proj.vy > 0) {
        proj.y = maxY;
        proj.vy = -Math.abs(proj.vy);
        bouncedY = true;
      }

      if (bouncedX || bouncedY) {
        proj.bounceCount = (proj.bounceCount ?? 0) + 1;
        proj.hitUids.clear(); // Clear hit records on bounce so it can slice through enemies again
        const DVD_COLORS = ['#38bdf8', '#f43f5e', '#a855f7', '#22c55e', '#eab308', '#ec4899', '#06b6d4', '#f97316'];
        const nextColor = DVD_COLORS[Math.floor(w.rng() * DVD_COLORS.length)] ?? '#38bdf8';
        proj.color = nextColor;
        spawnParticles(w, proj.x, proj.y, proj.color, 10, 80);
        w.shake = Math.max(w.shake, 2.5);

        // Corner hit detection: both edges hit or close to corner
        const distCornerX = Math.min(Math.abs(proj.x - minX), Math.abs(proj.x - maxX));
        const distCornerY = Math.min(Math.abs(proj.y - minY), Math.abs(proj.y - maxY));
        const isCornerHit = (bouncedX && bouncedY) || (distCornerX < 34 && distCornerY < 34);

        if (isCornerHit) {
          triggerDvdCornerStrike(w, proj);
        }
      }
    } else if (proj.customKind === 'solitaire' || proj.weaponId === 'solitaire-cascade' || proj.weaponId === 'infinite-solitaire') {
      const halfW = (w.area.endless ? 520 : w.bounds.w / 2) - 18;
      const halfH = (w.area.endless ? 400 : w.bounds.h / 2) - 18;
      const originX = w.area.endless ? p.x : 0;
      const originY = w.area.endless ? p.y : 0;
      const minX = originX - halfW;
      const maxX = originX + halfW;
      const minY = originY - halfH;
      const maxY = originY + halfH;

      let bounced = false;
      if (proj.x <= minX && proj.vx < 0) {
        proj.x = minX;
        proj.vx = Math.abs(proj.vx);
        bounced = true;
      } else if (proj.x >= maxX && proj.vx > 0) {
        proj.x = maxX;
        proj.vx = -Math.abs(proj.vx);
        bounced = true;
      }

      if (proj.y <= minY && proj.vy < 0) {
        proj.y = minY;
        proj.vy = Math.abs(proj.vy);
        bounced = true;
      } else if (proj.y >= maxY && proj.vy > 0) {
        proj.y = maxY;
        proj.vy = -Math.abs(proj.vy);
        bounced = true;
      }

      if (bounced) {
        proj.bounceCount = (proj.bounceCount ?? 0) + 1;
        proj.hitUids.clear(); // Re-arm collision after bounce
        spawnParticles(w, proj.x, proj.y, proj.color ?? '#c084fc', 6, 75);
        pushAlert(w, 'Cascade Bounce');
      }
      remove = false;
    } else if (!remove) {
      if (w.area.endless) {
        // In endless mode, cull by distance from player rather than fixed arena walls.
        if (dist2(proj.x, proj.y, w.player.x, w.player.y) > 900 * 900) remove = true;
      } else {
        const halfW = w.bounds.w / 2;
        const halfH = w.bounds.h / 2;
        if (proj.x < -halfW || proj.x > halfW || proj.y < -halfH || proj.y > halfH) remove = true;
      }
    }

    // Zero Day: a thrown frozen enemy is its own self-contained hit-test,
    // separate from the generic pierce/split/evolution machinery below
    // (none of which applies to a carried enemy).
    if (proj.carriedEnemyUid !== undefined) {
      let hit = false;
      if (!remove) {
        forEachNearby(w, proj.x, proj.y, 40, (enemy) => {
          if (remove || hit || enemy.dying || enemy.uid === proj.carriedEnemyUid) return;
          const reach = proj.radius + enemy.radius;
          if (dist2(enemy.x, enemy.y, proj.x, proj.y) <= reach * reach) {
            hit = true;
            damageEnemy(w, enemy, proj.damage, proj.impactIntensity, proj.x, proj.y, proj.statusEffectId, 0, undefined, proj.weaponId);
            spawnParticles(w, proj.x, proj.y, proj.color, 10, 120);
          }
        });
      }
      if (hit) remove = true;
      if (remove) {
        resolveThrownEnemyImpact(w, proj.carriedEnemyUid, hit, proj.x, proj.y);
        w.projectiles.splice(i, 1);
      }
      continue;
    }

    if (proj.customKind === 'nyan-cat') {
      proj.sinePhase = (proj.sinePhase ?? 0) + dt * 14;
      const fwdAngle = Math.atan2(proj.vy, proj.vx);
      const perpX = -Math.sin(fwdAngle);
      const perpY = Math.cos(fwdAngle);
      const wobble = Math.sin(proj.sinePhase) * 110 * dt;
      proj.x += perpX * wobble;
      proj.y += perpY * wobble;
      if (w.rng() < 0.35) {
        const rainbowColors = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#3b82f6', '#a855f7'];
        spawnParticles(w, proj.x - Math.cos(fwdAngle) * 16, proj.y - Math.sin(fwdAngle) * 16, rainbowColors[Math.floor(w.rng() * rainbowColors.length)]!, 2, 50);
      }
    }

    if (proj.customKind === 'popup-window') {
      const halfW = (w.area.endless ? 480 : w.bounds.w / 2) - 30;
      const halfH = (w.area.endless ? 360 : w.bounds.h / 2) - 24;
      const originX = w.area.endless ? p.x : 0;
      const originY = w.area.endless ? p.y : 0;
      let bounced = false;
      if (proj.x <= originX - halfW && proj.vx < 0) { proj.x = originX - halfW; proj.vx = Math.abs(proj.vx); bounced = true; }
      else if (proj.x >= originX + halfW && proj.vx > 0) { proj.x = originX + halfW; proj.vx = -Math.abs(proj.vx); bounced = true; }
      if (proj.y <= originY - halfH && proj.vy < 0) { proj.y = originY - halfH; proj.vy = Math.abs(proj.vy); bounced = true; }
      else if (proj.y >= originY + halfH && proj.vy > 0) { proj.y = originY + halfH; proj.vy = -Math.abs(proj.vy); bounced = true; }
      if (bounced) {
        proj.bounceCount = (proj.bounceCount ?? 0) + 1;
        proj.hitUids.clear();
        spawnParticles(w, proj.x, proj.y, '#0284c7', 6, 80);
      }
    }

    if (proj.customKind === 'byte-block' && proj.sineBaseY !== undefined) {
      if (proj.y >= proj.sineBaseY) {
        proj.y = proj.sineBaseY;
        novaDamage(w, proj.x, proj.y, 65, proj.damage * 1.5, 4, 'freeze');
        damageBreakable(w, proj.x, proj.y, 65, proj.damage * 1.5, 4, proj.x, proj.y, 'stomp');
        spawnParticles(w, proj.x, proj.y, '#1e40af', 14, 140);
        spawnParticles(w, proj.x, proj.y, '#38bdf8', 8, 90);
        w.shake = Math.max(w.shake, 7);
        remove = true;
      }
    }

    if (proj.customKind === 'baby-llama' || proj.customKind === 'elemental-llama') {
      if (!proj.trampleNextAt || w.now >= proj.trampleNextAt) {
        proj.hitUids.clear();
        proj.trampleNextAt = w.now + 380;
      }
    }

    if (!remove && proj.fromPlayer) {
      forEachNearby(w, proj.x, proj.y, Math.max(36, proj.radius + 18), (enemy) => {
        if (remove || enemy.dying || proj.hitUids.has(enemy.uid)) return;
        const reach = proj.radius + enemy.radius;
        if (dist2(enemy.x, enemy.y, proj.x, proj.y) <= reach * reach) {
          proj.hitUids.add(enemy.uid);
          if (proj.explosionRadius) {
            showLokPetBurst(
              w,
              proj.x,
              proj.y,
              proj.explosionRadius,
              proj.explosionDamage ?? proj.damage,
              proj.color,
              proj.statusEffectId,
              true,
            );
          } else {
        damageEnemy(w, enemy, proj.damage, proj.impactIntensity, proj.x, proj.y, proj.statusEffectId, 0, undefined, proj.weaponId);
          }
          if (proj.customKind === 'baby-llama' || proj.customKind === 'elemental-llama') {
            const pSpeed = Math.hypot(proj.vx, proj.vy) || 1;
            const pushDirX = proj.vx / pSpeed;
            const pushDirY = proj.vy / pSpeed;
            enemy.kx += pushDirX * 380;
            enemy.ky += pushDirY * 380;
            enemy.cutifiedUntil = w.now + 5500;
            enemy.cutifiedTargetUid = proj.uid;

            // Maternal Ego & Sovereign Supremacy score boost
            w.llamaEgoScore = (w.llamaEgoScore ?? 0) + 1;

            if (proj.isElementalLlama || proj.customKind === 'elemental-llama') {
              // Elemental benefits applied during Llamasté Overload or by Llamá Overlòrd
              const statusPool = ['slow', 'burning', 'freeze', 'acid', 'chilled', 'corrupted'];
              if (w.rng() < 0.75) {
                const chosen = statusPool[Math.floor(w.rng() * statusPool.length)]!;
                applyStatusEffect(w, enemy, chosen);
              }
              if (w.rng() < 0.45) applyStatusEffect(w, enemy, 'slow');
              if (w.rng() < 0.35) applyStatusEffect(w, enemy, 'burning');
              if (w.rng() < 0.28) applyStatusEffect(w, enemy, 'freeze');
              if (w.rng() < 0.28) applyStatusEffect(w, enemy, 'acid');
              if (w.rng() < 0.22) applyStatusEffect(w, enemy, 'chilled');

              spawnParticles(w, enemy.x, enemy.y, '#c084fc', 8, 90);
              spawnParticles(w, enemy.x, enemy.y, '#38bdf8', 6, 70);
            } else {
              // Base baby llama: heavy knockback, adoring cutify heart-eyes, and Ego boost!
              spawnParticles(w, enemy.x, enemy.y, '#f43f5e', 8, 80);
              spawnParticles(w, enemy.x, enemy.y, '#fb7185', 5, 60);
            }
          }
          if (proj.weaponId === 'holofoil-cutter' && !proj.hasRefracted) {
            proj.hasRefracted = true;
            const baseAngle = Math.atan2(proj.vy, proj.vx);
            for (const offset of [-0.48, 0.48]) {
              const refAngle = baseAngle + offset;
              w.effects.push({
                uid: uid(w),
                kind: 'laser',
                x: proj.x,
                y: proj.y,
                radius: 130,
                angle: refAngle,
                spread: 0.045,
                bornAt: w.now,
                expiresAt: w.now + 190,
                color: '#e879f9',
                damage: proj.damage * 0.65,
                impactIntensity: 2,
                hitUids: new Set([enemy.uid]),
                followPlayer: false,
              });
            }
            spawnParticles(w, proj.x, proj.y, '#e879f9', 8, 90);
          }
          triggerEvolutionHit(
            w,
            proj.evolutionBehavior,
            proj.x,
            proj.y,
            proj.damage,
            proj.color,
            proj.impactIntensity,
            proj.statusEffectId,
            enemy.uid,
          );
          if (proj.evolutionBehavior?.kind === 'split') {
            const baseAngle = Math.atan2(proj.vy, proj.vx);
            const splitCount = Math.max(2, proj.evolutionBehavior.count ?? 2);
            for (let splitIndex = 0; splitIndex < splitCount; splitIndex += 1) {
              const offset = (splitIndex - (splitCount - 1) / 2) * 0.34;
              const splitAngle = baseAngle + offset;
              w.projectiles.push({
                uid: uid(w),
                x: proj.x,
                y: proj.y,
                vx: Math.cos(splitAngle) * Math.max(150, Math.hypot(proj.vx, proj.vy) * 0.82),
                vy: Math.sin(splitAngle) * Math.max(150, Math.hypot(proj.vx, proj.vy) * 0.82),
                radius: 4,
                damage: proj.damage * 0.42,
                impactIntensity: Math.min(2, proj.impactIntensity) as ImpactIntensity,
                fromPlayer: true,
                expiresAt: w.now + 560,
                targetUid: null,
                turnRate: 0,
                color: proj.color,
                trail: [],
                pierce: 0,
                hitUids: new Set([enemy.uid]),
                obstacleUids: new Set(),
                obstacleInteraction: proj.obstacleInteraction,
                statusEffectId: proj.statusEffectId,
              });
            }
            proj.evolutionBehavior = undefined;
            pushAlert(w, 'SIGNATURE SPLIT');
          }
          damageBreakable(w, proj.x, proj.y, proj.radius, proj.damage, proj.impactIntensity, proj.x - proj.vx * 0.02, proj.y - proj.vy * 0.02, proj.impactTrigger, proj.fromPlayer);
          spawnParticles(w, proj.x, proj.y, proj.color, 3, 60);
          if (proj.customKind === 'baby-llama' || proj.customKind === 'elemental-llama') {
            // Baby & elemental llamas keep stampeding without losing pierce per hit
          } else if (proj.pierce > 0) {
            proj.pierce -= 1;
          } else {
            remove = true;
          }
        }
      });
    } else if (!remove) {
      const reach = proj.radius + p.radius;
      if (dist2(p.x, p.y, proj.x, proj.y) <= reach * reach) {
        damagePlayer(w, proj.damage, proj.x, proj.y, 'hazard', proj.ownerDefId);
        remove = true;
      }
    }

    if (remove) {
      if (proj.customKind === 'firefly-cannon-ball') {
        w.screenFlash = { color: '#fbbf24', maxAlpha: 0.8, startedAt: w.now, until: w.now + 480, durationMs: 480 };
        w.shake = Math.max(w.shake, 14);
        novaDamage(w, proj.x, proj.y, 110, 24, 4);
        pushAlert(w, 'CANNON DETONATION!');
        pushSfx(w, 'stomp');
        for (let fi = 0; fi < 20; fi += 1) {
          const fa = (fi * Math.PI * 2) / 20 + randRange(w.rng, -0.2, 0.2);
          const fspeed = randRange(w.rng, 180, 360);
          w.projectiles.push({
            uid: uid(w),
            customKind: 'firefly',
            x: proj.x,
            y: proj.y,
            vx: Math.cos(fa) * fspeed,
            vy: Math.sin(fa) * fspeed,
            radius: 4,
            damage: 6,
            impactIntensity: 1,
            fromPlayer: false,
            expiresAt: w.now + 1600,
            targetUid: null,
            turnRate: 0,
            color: '#fbbf24',
            trail: [],
            pierce: 1,
            hitUids: new Set(),
          });
        }
      }
      if (proj.customKind === 'pyro-firefly-shot') {
        spawnFluidTile(w, proj.x, proj.y, 'burning-oil');
      }
      if (proj.customKind === 'popup-window') {
        novaDamage(w, proj.x, proj.y, 90, proj.damage * 1.4, 3);
        damageBreakable(w, proj.x, proj.y, 90, proj.damage * 1.4, 3, proj.x, proj.y);
        const confetti = ['#ff0055', '#ffcc00', '#00ffcc', '#3b82f6', '#ec4899', '#ffffff'];
        for (let c = 0; c < 14; c += 1) {
          spawnParticles(w, proj.x, proj.y, confetti[c % confetti.length]!, 1, 130);
        }
        pushAlert(w, '[X] POPUP CLOSED');
      }
      w.projectiles.splice(i, 1);
    }
  }
}

/* ------------------------------------------------------------------ */
/* Zero Day: freeze -> select -> throw                                 */
/* ------------------------------------------------------------------ */

/**
 * A carried enemy's fate once its throw resolves. `granted` means it hit
 * something (a clean "combo kill", full XP/loot via the normal killEnemy
 * path); otherwise it flew off into the arena bounds or expired without
 * hitting anything, and is removed silently with no kill credit so flinging
 * enemies into empty space can't be farmed for free kills.
 */
function resolveThrownEnemyImpact(w: World, carriedUid: number, granted: boolean, atX: number, atY: number) {
  const carried = w.enemiesByUid.get(carriedUid);
  if (!carried) return;
  if (granted) {
    // Move it to the impact point first so the death animation, particles,
    // and loot drop land where it actually hit, not back at the freeze spot.
    carried.x = atX;
    carried.y = atY;
    killEnemy(w, carried);
  } else {
    const index = w.enemies.indexOf(carried);
    if (index !== -1) w.enemies.splice(index, 1);
    w.enemiesByUid.delete(carriedUid);
  }
}

/**
 * Casts Zero Day's freeze cone: petrifies up to `maxFreezeTargets` enemies
 * in a cone in front of the player (facing-based, like the directional-wall
 * dash skill's `p.facing > 0 ? 0 : Math.PI`), nearest first. Bosses are
 * exempt. A no-op for every character without `freezeThrow` configured, or
 * while its cooldown hasn't elapsed. Returns the number of enemies frozen.
 */
export function castFreezeCone(w: World): number {
  const config = w.character.freezeThrow;
  const state = w.freezeThrow;
  if (!config || !state) return 0;
  if (w.now - state.lastCastAt < config.castCooldownMs) return 0;

  const p = w.player;
  const angle = p.facing > 0 ? 0 : Math.PI;
  const halfSpread = (config.coneAngleDeg * Math.PI) / 360;

  const candidates = w.enemies
    .filter((enemy) => {
      if (enemy.dying || enemy.def.family === 'Boss' || w.now < enemy.frozenUntil) return false;
      const dx = enemy.x - p.x;
      const dy = enemy.y - p.y;
      if (dx * dx + dy * dy > config.coneRangeUnits * config.coneRangeUnits) return false;
      const angleTo = Math.atan2(dy, dx);
      let diff = Math.abs(angleTo - angle);
      while (diff > Math.PI) diff = Math.abs(diff - Math.PI * 2);
      return diff <= halfSpread;
    })
    .sort((a, b) => dist2(a.x, a.y, p.x, p.y) - dist2(b.x, b.y, p.x, p.y))
    .slice(0, config.maxFreezeTargets);

  for (const enemy of candidates) {
    enemy.frozenUntil = w.now + config.freezeDurationMs;
    enemy.vx = 0;
    enemy.vy = 0;
    enemy.kx = 0;
    enemy.ky = 0;
    spawnParticles(w, enemy.x, enemy.y, '#7ef9a0', 10, 90);
  }
  state.lastCastAt = w.now;
  if (candidates.length > 0) pushAlert(w, `${candidates.length} FROZEN`);
  return candidates.length;
}

/**
 * Called every frame while the player drags a selection box (world-space
 * coordinates -- RunScreen converts screen/touch coordinates the same way
 * it already does for every other pointer mode). Recomputes which frozen
 * enemies fall inside the box and marks them `selectedForThrow` for
 * rendering. A no-op for every character without `freezeThrow`.
 */
export function updateFreezeSelection(w: World, startX: number, startY: number, endX: number, endY: number) {
  const state = w.freezeThrow;
  if (!state) return;
  state.selecting = true;
  state.selectionStart = { x: startX, y: startY };
  state.selectionEnd = { x: endX, y: endY };

  const minX = Math.min(startX, endX);
  const maxX = Math.max(startX, endX);
  const minY = Math.min(startY, endY);
  const maxY = Math.max(startY, endY);

  const selected: number[] = [];
  for (const enemy of w.enemies) {
    const inBox = w.now < enemy.frozenUntil && !enemy.dying &&
      enemy.x >= minX && enemy.x <= maxX && enemy.y >= minY && enemy.y <= maxY;
    enemy.selectedForThrow = inBox;
    if (inBox) selected.push(enemy.uid);
  }
  state.selectedUids = selected;
}

/** Ends the drag without clearing the current selection -- the player can still throw it. */
export function endFreezeSelectionDrag(w: World) {
  if (w.freezeThrow) w.freezeThrow.selecting = false;
}

/**
 * Throws every currently-selected frozen enemy at `targetX`/`targetY` as a
 * projectile carrying that enemy's own uid (`Projectile.carriedEnemyUid`),
 * resolved by the carriedEnemyUid branch in `updateProjectiles`. Clears the
 * selection either way. Returns the number thrown.
 */
export function throwSelectedFrozenEnemies(w: World, targetX: number, targetY: number): number {
  const config = w.character.freezeThrow;
  const state = w.freezeThrow;
  if (!config || !state || state.selectedUids.length === 0) return 0;

  let thrown = 0;
  for (const uidToThrow of state.selectedUids) {
    const enemy = w.enemies.find((e) => e.uid === uidToThrow && w.now < e.frozenUntil && !e.dying);
    if (!enemy) continue;
    const dx = targetX - enemy.x;
    const dy = targetY - enemy.y;
    const len = Math.hypot(dx, dy) || 1;
    // Frozen enemies are exempted from normal AI/render as a live enemy
    // (see the frozenUntil guards in updateEnemies/damageEnemy) but stay in
    // w.enemies until resolveThrownEnemyImpact removes them, the same way
    // an invisibleUntil enemy stays present without acting.
    // Stays inert and (via invisibleUntil, reusing the existing wraith-hidden
    // render/damage path) unrendered at its old position for the flight --
    // the projectile is what's actually visible now. resolveThrownEnemyImpact
    // removes it from w.enemies on impact/expiry regardless of this timer.
    enemy.frozenUntil = w.now + 60000;
    enemy.invisibleUntil = w.now + 60000;
    enemy.selectedForThrow = false;
    w.projectiles.push({
      uid: uid(w),
      x: enemy.x,
      y: enemy.y,
      vx: (dx / len) * config.throwSpeed,
      vy: (dy / len) * config.throwSpeed,
      radius: enemy.radius,
      damage: config.throwDamage,
      impactIntensity: 3,
      fromPlayer: true,
      expiresAt: w.now + 2200,
      targetUid: null,
      turnRate: 0,
      color: enemy.def.palette.accent,
      trail: [],
      pierce: 0,
      hitUids: new Set(),
      carriedEnemyUid: enemy.uid,
    });
    thrown += 1;
  }
  state.selectedUids = [];
  return thrown;
}

/* ------------------------------------------------------------------ */
/* Artiste: freeform draw -> dodge                                    */
/* ------------------------------------------------------------------ */

/** Arms Artiste's next pointer drag. Returns false while unavailable. */
export function armArtisteDraw(w: World): boolean {
  const state = w.artisteDraw;
  if (!w.character.artisteDraw || !state || w.outcome !== 'running' || state.drawing || w.now < state.nextReadyAt) return false;
  state.armed = true;
  state.points = [];
  state.pathLength = 0;
  state.visibleUntil = 0;
  return true;
}

/** Cancels an armed/in-progress mark without consuming its cooldown. */
export function cancelArtisteDraw(w: World) {
  const state = w.artisteDraw;
  if (!state) return;
  state.armed = false;
  state.drawing = false;
  state.points = [];
  state.pathLength = 0;
  state.visibleUntil = 0;
}

/** Starts a freeform route at the player and samples the pointer-down point. */
export function beginArtisteDraw(w: World, x: number, y: number): boolean {
  const state = w.artisteDraw;
  if (!w.character.artisteDraw || !state?.armed || state.drawing) return false;
  state.drawing = true;
  state.points = [{ x: w.player.x, y: w.player.y }];
  state.pathLength = 0;
  updateArtisteDraw(w, x, y);
  return true;
}

/** Adds one bounded point to Artiste's current world-space polyline. */
export function updateArtisteDraw(w: World, x: number, y: number): boolean {
  const config = w.character.artisteDraw;
  const state = w.artisteDraw;
  if (!config || !state?.drawing || state.points.length >= config.maxPoints) return false;
  const last = state.points.at(-1);
  if (!last) return false;
  const dx = x - last.x;
  const dy = y - last.y;
  const distance = Math.hypot(dx, dy);
  if (distance < config.minPointDistance) return false;
  const remaining = config.maxPathLength - state.pathLength;
  if (remaining <= 0) return false;
  const accepted = Math.min(distance, remaining);
  state.points.push({ x: last.x + (dx / distance) * accepted, y: last.y + (dy / distance) * accepted });
  state.pathLength += accepted;
  return true;
}

/**
 * Resolves the route in one crisp dodge: Artiste lands at the final point,
 * gains a brief safety window and damages every enemy intersecting any
 * segment exactly once. Too-short routes cancel for free.
 */
export function commitArtisteDraw(w: World): boolean {
  const config = w.character.artisteDraw;
  const state = w.artisteDraw;
  if (!config || !state?.drawing) return false;
  state.drawing = false;
  state.armed = false;
  if (state.points.length < 2 || state.pathLength < config.minPointDistance) {
    state.points = [];
    state.pathLength = 0;
    state.visibleUntil = 0;
    return false;
  }

  const hitUids = new Set<number>();
  for (const enemy of w.enemies) {
    if (enemy.dying || enemy.commanded) continue;
    for (let index = 1; index < state.points.length; index += 1) {
      const from = state.points[index - 1]!;
      const to = state.points[index]!;
      if (distToSegment(enemy.x, enemy.y, from.x, from.y, to.x, to.y) > config.trailRadius + enemy.radius) continue;
      hitUids.add(enemy.uid);
      damageEnemy(w, enemy, config.damage * damageMult(w), 2, from.x, from.y);
      break;
    }
  }

  const destination = state.points.at(-1)!;
  w.player.x = destination.x;
  w.player.y = destination.y;
  w.player.vx = 0;
  w.player.vy = 0;
  w.player.kx = 0;
  w.player.ky = 0;
  collideObstacles(w, w.player);
  clampToArena(w, w.player);
  w.player.invulnUntil = Math.max(w.player.invulnUntil, w.now + config.invulnerabilityMs);
  w.player.anim = 'attack';
  w.player.animStartedAt = w.now;
  state.nextReadyAt = w.now + config.cooldownMs;
  state.visibleUntil = w.now + 520;
  w.shake = Math.max(w.shake, 5);
  for (let index = 0; index < state.points.length; index += Math.max(1, Math.ceil(state.points.length / 10))) {
    const point = state.points[index]!;
    spawnParticles(w, point.x, point.y, index % 2 ? w.character.palette.glow : w.character.palette.accent, 3, 80);
  }
  w.popups.push({
    x: w.player.x,
    y: w.player.y - 30,
    text: hitUids.size > 0 ? `FREEHAND ×${hitUids.size}` : 'FREEHAND',
    color: w.character.palette.accentBright,
    bornAt: w.now,
    vy: 32,
  });
  pushSfx(w, 'dash');
  return true;
}

/* ------------------------------------------------------------------ */
/* Sector Command: mission objectives and scripted beats               */
/* ------------------------------------------------------------------ */

const MARKER_HOLD_RADIUS = 90;

/**
 * Advances mission objectives and fires scripted beats. Objective progress is
 * derived from live world state each frame (the `episodeSnapshot` approach)
 * rather than being incremented from scattered call sites, so there is one
 * place to read and no double-counting.
 */
function updateMission(w: World, dt: number) {
  const mission = w.mission;
  if (!mission || w.outcome !== 'running') return;
  const p = w.player;

  for (const objective of mission.objectives) {
    if (objective.done) continue;
    const def = objective.def;
    switch (def.kind) {
      case 'kill-any':
        objective.progress = w.kills;
        break;
      case 'kill-enemy':
        objective.progress = def.enemyId ? (w.killsByEnemy[def.enemyId] ?? 0) : 0;
        break;
      case 'survive-sec':
        objective.progress = Math.floor(w.time);
        break;
      case 'capture-units':
        objective.progress = w.sectorCommand?.captures ?? 0;
        break;
      case 'hold-marker': {
        // Progress in seconds held: the player (or any commanded unit)
        // standing inside any matching marker counts.
        const held = mission.markers.some((marker) => {
          if (marker.assetId !== def.markerAssetId) return false;
          if (dist2(p.x, p.y, marker.x, marker.y) <= MARKER_HOLD_RADIUS * MARKER_HOLD_RADIUS) return true;
          return w.enemies.some((enemy) =>
            enemy.commanded && !enemy.dying &&
            dist2(enemy.x, enemy.y, marker.x, marker.y) <= MARKER_HOLD_RADIUS * MARKER_HOLD_RADIUS);
        });
        if (held) objective.accumulator += dt;
        objective.progress = Math.floor(objective.accumulator);
        break;
      }
      case 'reach-marker': {
        const reached = mission.markers.some((marker) =>
          marker.assetId === def.markerAssetId &&
          dist2(p.x, p.y, marker.x, marker.y) <= MARKER_HOLD_RADIUS * MARKER_HOLD_RADIUS);
        if (reached) objective.progress = Math.max(objective.progress, 1);
        break;
      }
      case 'destroy-marker': {
        // A demolition marker is cleared when no unbroken breakable remains
        // near it -- reusing the existing obstacle destruction, not a new
        // entity type.
        let cleared = 0;
        for (const marker of mission.markers) {
          if (marker.assetId !== def.markerAssetId) continue;
          const standing = w.breakables.some((breakable) =>
            !breakable.broken &&
            dist2(breakable.x, breakable.y, marker.x, marker.y) <= MARKER_HOLD_RADIUS * MARKER_HOLD_RADIUS);
          if (!standing) cleared += 1;
        }
        objective.progress = cleared;
        break;
      }
    }
    if (objective.progress >= def.targetCount) {
      objective.done = true;
      objective.doneAt = w.now;
      pushAlert(w, `OBJECTIVE: ${def.label.toUpperCase()}`);
    }
  }

  // Scripted beats.
  const squadWiped = mission.everHadUnits && commandedUnits(w).length === 0;
  for (const beat of mission.beats) {
    if (beat.fired) continue;
    const trigger = beat.def.trigger;
    const shouldFire =
      trigger.kind === 'at-sec' ? w.time >= trigger.sec
        : trigger.kind === 'objective-complete'
          ? mission.objectives.some((objective) => objective.def.id === trigger.objectiveId && objective.done)
          : squadWiped;
    if (!shouldFire) continue;
    beat.fired = true;
    beat.firedAt = w.now;
    mission.lastBeatLine = beat.def.line;
    mission.lastBeatAt = w.now;
    pushAlert(w, beat.def.line);
    if (beat.def.spawnWave) w.area.waves.push(beat.def.spawnWave);
  }
  if (commandedUnits(w).length > 0) mission.everHadUnits = true;

  // The mission is cleared once every required objective is done.
  const required = mission.objectives.filter((objective) => !objective.def.optional);
  if (required.length > 0 && required.every((objective) => objective.done)) {
    mission.complete = true;
    w.outcome = 'cleared';
  } else if (!w.area.endless && w.time >= w.area.durationSec) {
    // Out of time with work outstanding. The generic timed-clear below still
    // ends the run; what it must not do is bank the mission.
    mission.failed = true;
  }
}

/** Live mission readout for the HUD. */
export function missionSnapshot(w: World) {
  const mission = w.mission;
  if (!mission) return null;
  return {
    id: mission.def.id,
    name: mission.def.name,
    complete: mission.complete,
    failed: mission.failed,
    lastBeatLine: mission.lastBeatLine,
    lastBeatAt: mission.lastBeatAt,
    captureCandidates: captureCandidateCount(w),
    orderMode: w.sectorCommand?.orderMode ?? 'move',
    groupSizes: (w.sectorCommand?.groups ?? []).map((group) => group.length),
    roster: commandedUnits(w).map((unit) => ({
      uid: unit.uid,
      name: SECTOR_UNITS_BY_ENEMY_ID[unit.defId]?.name ?? unit.def.name,
      hpPct: Math.max(0, Math.round((unit.hp / unit.maxHp) * 100)),
      selected: unit.selectedForCommand,
    })),
    beaconsStanding: w.beacons.filter((beacon) => !beacon.broken).length,
    beaconsTotal: w.beacons.length,
    squadCost: squadCostUsed(w),
    squadCap: w.sectorCommand?.squadCap ?? 0,
    units: commandedUnits(w).length,
    losses: w.sectorCommand?.losses ?? 0,
    objectives: mission.objectives.map((objective) => ({
      id: objective.def.id,
      label: objective.def.label,
      optional: Boolean(objective.def.optional),
      done: objective.done,
      progress: Math.min(objective.progress, objective.def.targetCount),
      target: objective.def.targetCount,
    })),
  };
}

/* ------------------------------------------------------------------ */
/* Sector Command: capture -> select -> order                          */
/* ------------------------------------------------------------------ */

/** How close the player must be for capture, and for priming a target. */
export const CAPTURE_REACH = 170;
/** How long a primed enemy stays un-killable and grabbable. */
const CAPTURE_GRACE_MS = 3500;
/** Extra slack on the marquee, in world units, on top of a unit's radius. */
const SELECTION_TOUCH_PAD = 14;
/** How far a tap may miss a unit and still select it. */
const TAP_SELECT_RADIUS = 46;

/** True when this enemy can be captured right now. */
export function isCaptureReady(w: World, enemy: EnemyActor): boolean {
  if (enemy.dying || enemy.commanded || enemy.def.family === 'Boss') return false;
  const unit = SECTOR_UNITS_BY_ENEMY_ID[enemy.defId];
  if (!unit) return false;
  return enemy.hp <= enemy.maxHp * unit.captureHpFraction;
}

/**
 * Marks nearby weakened enemies as primed for capture.
 *
 * Runs every frame during a mission. Priming is what `damageEnemy` reads to
 * stop the player's own auto-fire from finishing a target they are clearly
 * trying to take, and what the renderer reads to draw a reticle -- so the
 * player can see the opportunity instead of guessing at it.
 */
function updateCapturePriming(w: World) {
  if (!w.sectorCommand) return;
  const p = w.player;
  for (const enemy of w.enemies) {
    if (!isCaptureReady(w, enemy)) continue;
    if (dist2(enemy.x, enemy.y, p.x, p.y) > CAPTURE_REACH * CAPTURE_REACH) continue;
    enemy.capturableUntil = w.now + CAPTURE_GRACE_MS;
  }
}

/** How many enemies are primed and grabbable right now -- drives the HUD button. */
export function captureCandidateCount(w: World): number {
  if (!w.sectorCommand) return 0;
  let count = 0;
  for (const enemy of w.enemies) {
    if (w.now < enemy.capturableUntil && !enemy.commanded && !enemy.dying) count += 1;
  }
  return count;
}

/** Fog cell size, matched to the ground tile so the mask lines up with the art. */
const FOG_CELL = 64;
/** How far the player sees through fog. */
const FOG_PLAYER_SIGHT = 300;
/** How far a commanded unit sees -- less than you, so scouting costs something. */
const FOG_UNIT_SIGHT = 190;
/** Fog is restamped on a throttle; it does not need to be per-frame. */
const FOG_UPDATE_MS = 120;

/**
 * Restamps the visibility grid from the player and every commanded unit.
 *
 * Presentation only. Nothing here touches enemy state, AI, or targeting -- a
 * fog that changed what the simulation knew would be a different (and much
 * larger) feature, and one that lied about the game underneath it.
 */
function updateFog(w: World) {
  const fog = w.fog;
  if (!fog) return;
  if (w.now < fog.nextUpdateAt) return;
  fog.nextUpdateAt = w.now + FOG_UPDATE_MS;

  // Anything currently visible drops back to merely explored; sight sources
  // then re-light what they can still see.
  for (let i = 0; i < fog.cells.length; i += 1) {
    if (fog.cells[i] === 2) fog.cells[i] = 1;
  }

  const stamp = (cx: number, cy: number, sight: number) => {
    const halfW = w.bounds.w / 2;
    const halfH = w.bounds.h / 2;
    const minCol = Math.max(0, Math.floor((cx - sight + halfW) / fog.cell));
    const maxCol = Math.min(fog.cols - 1, Math.ceil((cx + sight + halfW) / fog.cell));
    const minRow = Math.max(0, Math.floor((cy - sight + halfH) / fog.cell));
    const maxRow = Math.min(fog.rows - 1, Math.ceil((cy + sight + halfH) / fog.cell));
    const sightSq = sight * sight;
    for (let row = minRow; row <= maxRow; row += 1) {
      for (let col = minCol; col <= maxCol; col += 1) {
        const wx = col * fog.cell - halfW + fog.cell / 2;
        const wy = row * fog.cell - halfH + fog.cell / 2;
        if (dist2(wx, wy, cx, cy) > sightSq) continue;
        fog.cells[row * fog.cols + col] = 2;
      }
    }
  };

  stamp(w.player.x, w.player.y, FOG_PLAYER_SIGHT);
  for (const enemy of w.enemies) {
    if (enemy.commanded && !enemy.dying) stamp(enemy.x, enemy.y, FOG_UNIT_SIGHT);
  }
}

/** Visibility of a world point: 0 unseen, 1 explored, 2 visible. */
export function fogAt(w: World, x: number, y: number): number {
  const fog = w.fog;
  if (!fog) return 2;
  const col = Math.floor((x + w.bounds.w / 2) / fog.cell);
  const row = Math.floor((y + w.bounds.h / 2) / fog.cell);
  if (col < 0 || row < 0 || col >= fog.cols || row >= fog.rows) return 0;
  return fog.cells[row * fog.cols + col] ?? 0;
}

/** How far a commanded unit reaches to trade blows. */
const UNIT_REACH = 18;
/** Cooldown on a unit's melee exchange. */
const UNIT_ATTACK_MS = 620;
/** How far a unit on attack-move will break off to engage. */
const UNIT_AGGRO_RANGE = 190;

/** How close a hostile must be to start breaking a beacon. */
const BEACON_CONTACT_RADIUS = 46;

/**
 * Tier 2 economy: beacons trickle reinforcements and can be broken.
 *
 * Two invariants, both deliberate (see `data/sectorStructures.ts`):
 *  - A beacon never pushes the squad past `squadCap`. When the squad is full
 *    the tick is *skipped*, not queued, so the mobile unit ceiling stays
 *    absolute and a beacon can never quietly inflate a squad.
 *  - A beacon is mortal, so holding the ground around it is the point.
 */
function updateBeacons(w: World, dt: number) {
  const state = w.sectorCommand;
  if (!state || w.beacons.length === 0) return;

  for (const beacon of w.beacons) {
    if (beacon.broken) continue;

    // Hostiles standing on a beacon chew through it. Commanded units are
    // yours, so they never damage it.
    for (const enemy of w.enemies) {
      if (enemy.commanded || enemy.dying) continue;
      if (dist2(enemy.x, enemy.y, beacon.x, beacon.y) > BEACON_CONTACT_RADIUS * BEACON_CONTACT_RADIUS) continue;
      beacon.hp -= Math.max(1, enemy.damage) * dt;
      beacon.hitFlashUntil = w.now + 90;
    }
    if (beacon.hp <= 0) {
      beacon.broken = true;
      spawnParticles(w, beacon.x, beacon.y, '#facc15', 18, 150);
      pushAlert(w, `${beacon.def.name.toUpperCase()} DOWN`);
      continue;
    }

    if (w.now < beacon.nextSpawnAt) continue;
    beacon.nextSpawnAt = w.now + beacon.def.spawnIntervalSec * 1000;

    const unit = SECTOR_UNITS_BY_ENEMY_ID[beacon.def.unitEnemyId];
    const def = getEnemy(beacon.def.unitEnemyId);
    if (!unit || !def) continue;
    // Skip, never queue: a full squad means the beacon simply idles.
    if (squadCostUsed(w) + unit.squadCost > state.squadCap) continue;

    const before = w.enemies.length;
    spawnEnemy(w, def, 1, { x: beacon.x, y: beacon.y + 34 });
    const spawned = w.enemies[w.enemies.length - 1];
    // `spawnEnemy` is a no-op at MAX_ENEMIES; only capture something it made.
    if (w.enemies.length === before || !spawned) continue;
    spawned.hp = spawned.maxHp * unit.captureHpFraction * 0.5;
    captureEnemy(w, spawned);
  }
}

/** How much of the squad cap the current commanded units use up. */
export function squadCostUsed(w: World): number {
  let total = 0;
  for (const enemy of w.enemies) {
    if (!enemy.commanded || enemy.dying) continue;
    total += SECTOR_UNITS_BY_ENEMY_ID[enemy.defId]?.squadCost ?? 1;
  }
  return total;
}

/** Every commanded unit still standing. */
export function commandedUnits(w: World): EnemyActor[] {
  return w.enemies.filter((enemy) => enemy.commanded && !enemy.dying);
}

/**
 * Tier-1 economy verb: take an enemy instead of killing it. Refuses bosses,
 * enemies with no capture profile, healthy enemies (you have to soften them
 * first), and anything that would exceed the mission's squad cap.
 *
 * Capturing deliberately forfeits the kill -- no XP, no drops -- so "army now
 * vs. progression now" is a real decision every time.
 */
export function captureEnemy(w: World, enemy: EnemyActor): boolean {
  const state = w.sectorCommand;
  if (!state || enemy.dying || enemy.commanded) return false;
  if (enemy.def.family === 'Boss') return false;
  const unit = SECTOR_UNITS_BY_ENEMY_ID[enemy.defId];
  if (!unit) return false;
  if (enemy.hp > enemy.maxHp * unit.captureHpFraction) return false;
  if (squadCostUsed(w) + unit.squadCost > state.squadCap) return false;

  enemy.commanded = true;
  enemy.convertedUntil = Number.POSITIVE_INFINITY;
  enemy.activeEffects = [];
  enemy.frozenUntil = 0;
  enemy.selectedForThrow = false;
  enemy.maxHp = Math.max(1, Math.round(enemy.def.hp * unit.hpMult));
  enemy.hp = enemy.maxHp;
  enemy.damage = enemy.damage * unit.damageMult;
  enemy.speed = enemy.def.speed * unit.speedMult;
  enemy.orderKind = 'hold';
  enemy.orderX = enemy.x;
  enemy.orderY = enemy.y;
  state.captures += 1;
  spawnParticles(w, enemy.x, enemy.y, '#65f6d1', 12, 110);
  pushAlert(w, `${unit.name.toUpperCase()} TURNED`);
  return true;
}

/** The player-facing capture button: takes the best eligible enemy in reach. */
export function captureNearestEnemy(w: World, reach = CAPTURE_REACH): boolean {
  const state = w.sectorCommand;
  if (!state) return false;
  const p = w.player;
  const eligible = w.enemies
    .filter((enemy) => {
      // A primed enemy still counts even if something nudged it back over the
      // threshold -- the window the player was shown is the window they get.
      if (enemy.dying || enemy.commanded) return false;
      if (!(w.now < enemy.capturableUntil) && !isCaptureReady(w, enemy)) return false;
      return dist2(enemy.x, enemy.y, p.x, p.y) <= reach * reach;
    })
    .sort((a, b) => dist2(a.x, a.y, p.x, p.y) - dist2(b.x, b.y, p.x, p.y));
  const target = eligible[0];
  if (!target) return false;
  return captureEnemy(w, target);
}

/** A lost unit is not a kill: no XP, no loot, just gone. */
function destroyCommandedUnit(w: World, enemy: EnemyActor) {
  if (enemy.dying) return;
  enemy.dying = true;
  enemy.deathAt = w.now;
  enemy.anim = 'death';
  enemy.animStartedAt = w.now;
  enemy.commanded = false;
  enemy.selectedForCommand = false;
  spawnParticles(w, enemy.x, enemy.y, '#94a3b8', 8, 90);
  if (w.sectorCommand) w.sectorCommand.losses += 1;
}

/**
 * Per-frame update for one captured unit: take contact damage from hostiles
 * standing on it, then walk toward its standing order.
 *
 * Movement is the storm cloud's steer-toward-a-point primitive with a sticky
 * target, plus the same `collideObstacles`/`clampToArena` the player and
 * enemies use -- so units slide along walls exactly like everything else in
 * the game. There is no pathfinding anywhere in this engine, so a unit
 * ordered around a concave obstacle cluster will press against it; keeping
 * orders short and near the player is the design mitigation.
 */
function advanceCommandedUnit(w: World, enemy: EnemyActor, dt: number) {
  // The melee exchange. One cooldown covers both halves: a unit in contact
  // trades blows rather than only absorbing them. Until this existed a
  // captured unit could be ordered around and killed but contributed nothing
  // to a fight, which made the whole economy decorative.
  if (w.now >= enemy.contactReadyAt) {
    const foe = nearestEnemy(w, enemy.x, enemy.y, enemy.radius + UNIT_REACH, undefined, enemy.uid);
    if (foe) {
      enemy.contactReadyAt = w.now + UNIT_ATTACK_MS;
      // Routed through `damageEnemy` on purpose: it is the single choke point,
      // so a unit's kill counts toward `w.kills`, drops loot and XP, and feeds
      // kill objectives exactly like the player's own. The deliberate
      // consequence is that crit and lifesteal apply to a unit's hits too --
      // your squad feeds you.
      damageEnemy(w, foe, Math.max(1, enemy.damage), 2, enemy.x, enemy.y);
      enemy.anim = 'attack';
      enemy.animStartedAt = w.now;

      // ...and it takes the return hit in the same exchange.
      enemy.hp -= Math.max(1, foe.damage);
      enemy.hitFlashUntil = w.now + 90;
      if (enemy.hp <= 0) {
        destroyCommandedUnit(w, enemy);
        return;
      }
    }
  }

  // Attack-move: walk the order line, but break off for anything hostile that
  // comes within aggro range, then resume once it is gone. This is the order
  // you want for taking ground; plain 'move' is the one you want for
  // disengaging, so both exist.
  if (enemy.orderKind === 'attack-move') {
    const target = nearestEnemy(w, enemy.x, enemy.y, UNIT_AGGRO_RANGE, undefined, enemy.uid);
    if (target) {
      const tdx = target.x - enemy.x;
      const tdy = target.y - enemy.y;
      const tdist = Math.hypot(tdx, tdy) || 1;
      if (tdist > enemy.radius + UNIT_REACH * 0.8) {
        const step = enemy.speed * statusSpeedMultiplier(enemy) * dt;
        enemy.x += (tdx / tdist) * step;
        enemy.y += (tdy / tdist) * step;
        enemy.facing = tdx >= 0 ? 1 : -1;
        enemy.anim = 'walk';
        collideObstacles(w, enemy);
        clampToArena(w, enemy);
      }
      return;
    }
  }

  if (enemy.orderKind !== 'move' && enemy.orderKind !== 'attack-move') return;
  const dx = enemy.orderX - enemy.x;
  const dy = enemy.orderY - enemy.y;
  const distance = Math.hypot(dx, dy);
  if (distance <= 20) {
    enemy.orderKind = 'hold';
    enemy.orderX = enemy.x;
    enemy.orderY = enemy.y;
    return;
  }
  const step = enemy.speed * statusSpeedMultiplier(enemy) * dt;
  enemy.x += (dx / distance) * step;
  enemy.y += (dy / distance) * step;
  enemy.facing = dx >= 0 ? 1 : -1;
  enemy.anim = 'walk';
  collideObstacles(w, enemy);
  clampToArena(w, enemy);
}

/** Command mode swaps the pointer grammar: drag selects units, tap orders them. */
export function setCommandMode(w: World, on: boolean) {
  const state = w.sectorCommand;
  if (!state) return;
  state.commandMode = on;
  if (!on) {
    state.selecting = false;
    state.selectionStart = null;
    state.selectionEnd = null;
  }
}

/** Recomputes which commanded units fall inside the drag box (world coords). */
export function updateCommandSelection(w: World, startX: number, startY: number, endX: number, endY: number) {
  const state = w.sectorCommand;
  if (!state) return;
  state.selecting = true;
  state.selectionStart = { x: startX, y: startY };
  state.selectionEnd = { x: endX, y: endY };

  const minX = Math.min(startX, endX);
  const maxX = Math.max(startX, endX);
  const minY = Math.min(startY, endY);
  const maxY = Math.max(startY, endY);
  const selected: number[] = [];
  for (const enemy of w.enemies) {
    // Overlap, not containment: units render ~10px wide, so requiring the box
    // to contain a unit's exact centre makes a quick thumb-drag across a squad
    // select nothing. Inflating by the unit's radius (plus a touch margin) is
    // what makes the marquee feel like it caught what it visibly crossed.
    const pad = enemy.radius + SELECTION_TOUCH_PAD;
    const inBox = enemy.commanded && !enemy.dying &&
      enemy.x >= minX - pad && enemy.x <= maxX + pad &&
      enemy.y >= minY - pad && enemy.y <= maxY + pad;
    enemy.selectedForCommand = inBox;
    if (inBox) selected.push(enemy.uid);
  }
  state.selectedUids = selected;
}

/**
 * Tap-to-select: the nearest commanded unit within `radius` of a point.
 *
 * Without this, a tap in command mode can only ever *order*, so tapping
 * directly on one of your own units does nothing -- which reads as the mode
 * being broken. Returns the number of units selected (0 or 1).
 */
export function selectCommandedUnitAt(w: World, x: number, y: number, radius = TAP_SELECT_RADIUS): number {
  const state = w.sectorCommand;
  if (!state) return 0;
  let best: EnemyActor | null = null;
  let bestDist = radius * radius;
  for (const enemy of w.enemies) {
    if (!enemy.commanded || enemy.dying) continue;
    const d = dist2(enemy.x, enemy.y, x, y);
    if (d <= bestDist) {
      bestDist = d;
      best = enemy;
    }
  }
  if (!best) return 0;
  for (const enemy of w.enemies) enemy.selectedForCommand = enemy.uid === best.uid;
  state.selectedUids = [best.uid];
  return 1;
}

/** Stores the current selection as control group `index`. */
export function assignControlGroup(w: World, index: number): number {
  const state = w.sectorCommand;
  if (!state || index < 0 || index >= state.groups.length) return 0;
  state.groups[index] = [...state.selectedUids];
  return state.groups[index]!.length;
}

/** Selects control group `index`, dropping any member that has since died. */
export function selectControlGroup(w: World, index: number): number {
  const state = w.sectorCommand;
  if (!state || index < 0 || index >= state.groups.length) return 0;
  const alive = state.groups[index]!.filter((uid) =>
    w.enemies.some((enemy) => enemy.uid === uid && enemy.commanded && !enemy.dying));
  state.groups[index] = alive;
  for (const enemy of w.enemies) enemy.selectedForCommand = alive.includes(enemy.uid);
  state.selectedUids = [...alive];
  return alive.length;
}

/** Selects exactly one unit by uid -- the roster strip's tap target. */
export function selectCommandedUnitByUid(w: World, uid: number): boolean {
  const state = w.sectorCommand;
  if (!state) return false;
  const target = w.enemies.find((enemy) => enemy.uid === uid && enemy.commanded && !enemy.dying);
  if (!target) return false;
  for (const enemy of w.enemies) enemy.selectedForCommand = enemy.uid === uid;
  state.selectedUids = [uid];
  return true;
}

/** Ends the drag but keeps the selection -- the next tap is the order. */
export function endCommandSelectionDrag(w: World) {
  if (w.sectorCommand) w.sectorCommand.selecting = false;
}

/** Selects every commanded unit at once -- the touch-friendly "select all". */
export function selectAllCommandedUnits(w: World): number {
  const state = w.sectorCommand;
  if (!state) return 0;
  const selected: number[] = [];
  for (const enemy of w.enemies) {
    const eligible = enemy.commanded && !enemy.dying;
    enemy.selectedForCommand = eligible;
    if (eligible) selected.push(enemy.uid);
  }
  state.selectedUids = selected;
  return selected.length;
}

/**
 * Issues a move order to the current selection. Units spread around the
 * target using the existing `formationPositions` geometry so a squad does not
 * pile onto one pixel.
 */
export function orderSelectedUnits(
  w: World,
  targetX: number,
  targetY: number,
  kind: 'move' | 'attack-move' = 'move',
): number {
  const state = w.sectorCommand;
  if (!state || state.selectedUids.length === 0) return 0;
  const units = state.selectedUids
    .map((selectedUid) => w.enemies.find((enemy) => enemy.uid === selectedUid && enemy.commanded && !enemy.dying))
    .filter((enemy): enemy is EnemyActor => Boolean(enemy));
  if (units.length === 0) return 0;

  const spread = 34;
  units.forEach((unit, index) => {
    // Ring the destination so a multi-unit order reads as a formation.
    const angle = (Math.PI * 2 * index) / units.length;
    const radius = units.length === 1 ? 0 : spread * Math.ceil(units.length / 6);
    unit.orderKind = kind;
    unit.orderX = targetX + Math.cos(angle) * radius;
    unit.orderY = targetY + Math.sin(angle) * radius;
  });
  w.effects.push({
    uid: uid(w), kind: 'ring', x: targetX, y: targetY, radius: 26,
    angle: 0, spread: 0, bornAt: w.now, expiresAt: w.now + 340,
    color: '#65f6d1', damage: 0, impactIntensity: 0, hitUids: new Set(), followPlayer: false,
  });
  return units.length;
}

const STORM_CLOUD_MODE_ORDER: StormCloudMode[] = ['rain', 'fire-rain', 'acid-rain', 'frost-rain'];
const STORM_CLOUD_STATUS_BY_MODE: Record<StormCloudMode, string> = {
  rain: 'slow',
  'fire-rain': 'burning',
  'acid-rain': 'acid',
  'frost-rain': 'freeze',
};
/** The ground stain each mode paints wherever the cloud lingers. `rain` paints water, which washes the other three away. */
const STORM_CLOUD_PAINT_KIND: Record<StormCloudMode, FluidKind> = {
  rain: 'water',
  'fire-rain': 'fire-storm',
  'acid-rain': 'acid-storm',
  'frost-rain': 'frost',
};

/**
 * Hands the cloud's mode over to the player, permanently disabling
 * auto-cycling for the rest of the run -- manual choice always wins. A
 * no-op for every character without a cloud (everyone but Storm Chaser).
 */
export function setStormCloudMode(w: World, mode: StormCloudMode) {
  if (!w.stormCloud) return;
  w.stormCloud.mode = mode;
  w.stormCloud.modeStartedAt = w.now;
  w.stormCloud.autoCycle = false;
}

/**
 * Storm Chaser's cloud: drifts near the player by default, or tracks
 * wherever the player last dragged it (see RunScreen's pointer handling).
 * Cycles rain -> fire-rain -> acid-rain -> frost-rain automatically on
 * `cycleMs` until the player picks a mode directly via `setStormCloudMode`,
 * ticking the matching status/damage into anything underneath on `tickMs`.
 * Auto-cycling works identically whether the player ever touches the drag
 * gesture or not -- dragging is precision, not a requirement.
 *
 * Each tick also paints (or refreshes) a matching ground `FluidTile` at the
 * cloud's position -- `updateFluids` carries the stain after the cloud
 * moves on, and its own water-washes-stains pass handles `rain` clearing
 * fire/acid/frost off the ground and off enemies. See run-presentation.md.
 */
function updateStormCloud(w: World, dt: number) {
  const cloud = w.stormCloud;
  const config = w.character.stormCloud;
  if (!cloud || !config) return;
  const p = w.player;

  if (!cloud.dragging) {
    cloud.targetX = p.x + Math.sin(w.now / 900) * 34;
    cloud.targetY = p.y - 58 + Math.cos(w.now / 700) * 12;
  }
  cloud.x += (cloud.targetX - cloud.x) * Math.min(1, dt * 4);
  cloud.y += (cloud.targetY - cloud.y) * Math.min(1, dt * 4);

  if (cloud.modeStartedAt === 0) cloud.modeStartedAt = w.now;
  if (cloud.autoCycle && w.now - cloud.modeStartedAt >= config.cycleMs) {
    const nextIndex = (STORM_CLOUD_MODE_ORDER.indexOf(cloud.mode) + 1) % STORM_CLOUD_MODE_ORDER.length;
    cloud.mode = STORM_CLOUD_MODE_ORDER[nextIndex]!;
    cloud.modeStartedAt = w.now;
  }

  if (w.now >= cloud.nextTickAt) {
    cloud.nextTickAt = w.now + config.tickMs;
    const statusEffectId = STORM_CLOUD_STATUS_BY_MODE[cloud.mode];
    const dmg = cloud.mode === 'rain' ? config.rainDamage
      : cloud.mode === 'fire-rain' ? config.fireRainDamage
      : cloud.mode === 'acid-rain' ? config.acidRainDamage
      : config.frostRainDamage;
    forEachNearby(w, cloud.x, cloud.y, config.effectRadius + 30, (enemy) => {
      if (enemy.dying) return;
      const reach = config.effectRadius + enemy.radius;
      if (dist2(enemy.x, enemy.y, cloud.x, cloud.y) > reach * reach) return;
      damageEnemy(w, enemy, dmg * w.stats.power, 0, cloud.x, cloud.y, statusEffectId);
    });

    // Paint the ground: refresh a patch already under the cloud (so holding
    // it in place is how the player controls how long a stain lasts),
    // otherwise lay a fresh one where the cloud has drifted to.
    const paintKind = STORM_CLOUD_PAINT_KIND[cloud.mode];
    const painted = w.fluids.find(
      (tile) => tile.kind === paintKind && dist2(tile.x, tile.y, cloud.x, cloud.y) <= (tile.radius * 0.5) ** 2,
    );
    if (painted) painted.expiresAt = w.now + FLUID_LIFETIMES[paintKind];
    else spawnFluidTile(w, cloud.x, cloud.y, paintKind);
  }
}

/* ------------------------------------------------------------------ */
/* HordeSpin                                                           */
/* ------------------------------------------------------------------ */

const HORDE_SPIN_FORMATIONS: Array<'ring' | 'wedge' | 'wall' | 'escort' | 'pincer' | 'file'> = [
  'ring', 'wedge', 'wall', 'file', 'escort', 'pincer',
];

/** Whichever area wave is active right now, falling back to the first wave (or a safe default). */
function hordeSpinEnemyPool(w: World): string[] {
  const waves = w.area.waves;
  const activeWave = waves.find((wave) => w.time >= wave.fromSec && w.time <= wave.toSec) ?? waves[0];
  if (!activeWave) return ['nightcrawler'];
  return [activeWave.enemyId, ...(activeWave.group ?? [])];
}

/**
 * 1x-4x spawn one scaled cluster; 5x5 and 666 spawn `spawnMultiplier`
 * separate clusters (5 enemies each) in different formations, reading as
 * distinct groups arriving in different shapes rather than one bigger blob.
 */
function spawnHordeSpinBurst(w: World, tier: ReturnType<typeof getHordeSpinTier>) {
  const pool = hordeSpinEnemyPool(w);
  // modifierHpMult is applied inside spawnEnemy itself now, so it isn't
  // repeated here -- doing so would double-apply doubleMode/scalerMode.
  const hpMult = tier.hpMult;
  const useClusters = tier.id === '5x5' || tier.id === '666';
  const clusterCount = useClusters ? tier.spawnMultiplier : 1;
  const perCluster = useClusters ? HORDE_SPIN_BASE_CLUSTER : HORDE_SPIN_BASE_CLUSTER * tier.spawnMultiplier;
  for (let c = 0; c < clusterCount; c += 1) {
    const formation = HORDE_SPIN_FORMATIONS[c % HORDE_SPIN_FORMATIONS.length]!;
    const positions = formationPositions(w, formation, perCluster);
    for (let i = 0; i < perCluster; i += 1) {
      const enemyId = pool[Math.floor(w.rng() * pool.length)]!;
      spawnEnemy(w, getEnemy(enemyId), hpMult, positions[i]);
    }
  }
}

/**
 * State machine for the periodic HordeSpin wheel: idle -> spinning -> result
 * -> active (horde spawned, counting down) -> back to idle with a reward
 * paid out. Follows the same `w.now`-driven timer shape as `updateStormCloud`
 * above. Only runs when `modifiers.hordeSpinEnabled` gave the run a
 * `w.wheelSpin` state to begin with.
 */
function updateWheelSpin(w: World) {
  const state = w.wheelSpin;
  if (!state) return;
  const now = w.now;

  if (state.phase === 'idle' && now >= state.nextSpinAt) {
    state.phase = 'spinning';
    state.spinStartedAt = now;
    state.resultTierId = undefined;
    pushAlert(w, 'HordeSpin — spinning...');
  } else if (state.phase === 'spinning' && now - state.spinStartedAt >= HORDE_SPIN_SPIN_MS) {
    const tier = pickHordeSpinTier(w.rng);
    state.phase = 'result';
    state.resultAt = now;
    state.resultTierId = tier.id;
    pushAlert(w, `HordeSpin landed on ${tier.label}!`);
  } else if (state.phase === 'result' && state.resultTierId && now - state.resultAt >= HORDE_SPIN_RESULT_MS) {
    const tier = getHordeSpinTier(state.resultTierId);
    state.phase = 'active';
    state.colorFluctuation = Boolean(tier.colorFluctuation);
    state.rewardGranted = false;
    state.activeEndsAt = now + HORDE_SPIN_ACTIVE_MS_PER_STEP * tier.spawnMultiplier;
    spawnHordeSpinBurst(w, tier);
    pushAlert(w, tier.rare ? `HORDE INCOMING — ${tier.label}` : 'Horde incoming');
    w.shake = Math.max(w.shake, tier.rare ? 14 : 8);
  } else if (state.phase === 'active' && state.resultTierId && now >= state.activeEndsAt) {
    const tier = getHordeSpinTier(state.resultTierId);
    if (!state.rewardGranted) {
      state.rewardGranted = true;
      w.cred += tier.rewardCred;
      if (tier.grantsPet) spawnLokPet(w, rollLokPet(w.rng), 'chest');
      pushAlert(w, `HordeSpin reward — +${tier.rewardCred} cred`);
    }
    state.phase = 'idle';
    state.colorFluctuation = false;
    state.spinsThisRun += 1;
    state.nextSpinAt = now + HORDE_SPIN_INTERVAL_MS;
  }
}

/* ------------------------------------------------------------------ */
/* Director events                                                    */
/* ------------------------------------------------------------------ */

/**
 * Spawns a Director's whole faction roster together in one formation, the
 * same way `spawnHordeSpinBurst` above spawns a wave burst -- generic engine
 * plumbing, the actual cast lives in `data/enemies.ts`/`data/factions.ts`.
 * Returns the uid of the spawned boss enemy so the encounter can be tracked
 * to completion in `killEnemy`.
 */
function spawnDirectorSquad(w: World, def: (typeof DIRECTORS)[number]): number | null {
  const faction = getFaction(def.factionId);
  const positions = formationPositions(w, def.formation ?? 'ring', faction.roster.length);
  let bossUid: number | null = null;
  faction.roster.forEach((enemyId, i) => {
    spawnEnemy(w, getEnemy(enemyId), def.hpMult, positions[i]);
    if (enemyId === def.bossEnemyId) {
      bossUid = w.enemies[w.enemies.length - 1]!.uid;
    }
  });
  return bossUid;
}

/**
 * State machine for the (at most one) Director escalation:
 * pending -> active (once triggered, tracked until its boss dies) ->
 * resolved. Follows the same `w.now`-driven re-roll shape as
 * `updateWheelSpin` above. Runs unconditionally -- unlike HordeSpin this is
 * base content, not opt-in -- but `modifiers.directorModeEnabled` (only
 * offered once a Director has been defeated at least once, see
 * `MetaState.directorModeUnlocked`) raises the odds of a hit.
 */
function updateDirector(w: World) {
  const state = w.director;
  if (state.phase !== 'pending') return;
  if (w.now < state.nextRollAt) return;

  // A defeated personality selected at the Archive is guaranteed to cut in.
  // Until one is selected, any Director can invade, making every personality
  // discoverable and unlockable through ordinary play.
  const director = DIRECTORS.find((d) => d.id === w.activeDirectorPersonalityId)
    ?? DIRECTORS[Math.floor(w.rng() * DIRECTORS.length)];
  if (!director) return;

  if (w.time < director.triggerAfterSec) {
    state.nextRollAt = w.now + director.rerollIntervalSec * 1000;
    return;
  }

  state.nextRollAt = w.now + director.rerollIntervalSec * 1000;
  const chance = director.chance * (w.modifiers.directorModeEnabled ? director.directorModeChanceMult : 1);
  if (w.rng() >= chance) return;

  state.phase = 'active';
  state.activeDirectorId = director.id;
  pushAlert(w, director.warningText);
  pushSfx(w, 'bossWarning');
  w.shake = Math.max(w.shake, 10);
  state.bossUid = spawnDirectorSquad(w, director);
  // No boss in the roster (a data mistake) would otherwise strand the
  // encounter in 'active' forever with nothing left to clear it.
  if (state.bossUid === null) state.phase = 'resolved';
}

/* ------------------------------------------------------------------ */
/* The Running Man                                                    */
/* ------------------------------------------------------------------ */

const RUNNING_MAN_WARNING_MS = 1_350;
const RUNNING_MAN_CROSSING_MS = 1_050;
const RUNNING_MAN_PATH_HALF_LENGTH = 760;
const RUNNING_MAN_LANE_HALF_WIDTH = 86;

/**
 * Push everything near the newly crossed piece of the route away from the
 * route's center line. The signed perpendicular distance is what guarantees
 * actors above and below the same line are thrown to opposite sides.
 */
function sweepRunningManLane(w: World, state: RunningManState, fromProgress: number, toProgress: number) {
  const pathX = state.endX - state.startX;
  const pathY = state.endY - state.startY;
  const pathLength = Math.hypot(pathX, pathY);
  if (pathLength < 1) return;
  const dirX = pathX / pathLength;
  const dirY = pathY / pathLength;
  const normalX = -dirY;
  const normalY = dirX;
  const fromAlong = Math.min(fromProgress, toProgress) * pathLength - 30;
  const toAlong = Math.max(fromProgress, toProgress) * pathLength + 30;

  const sideFor = (cross: number, uidValue: number) => Math.abs(cross) > 0.001 ? Math.sign(cross) : (uidValue % 2 === 0 ? 1 : -1);

  for (const enemy of w.enemies) {
    if (enemy.dying || enemy.commanded || state.pushedEnemyUids.has(enemy.uid)) continue;
    const relX = enemy.x - state.startX;
    const relY = enemy.y - state.startY;
    const along = relX * dirX + relY * dirY;
    const cross = relX * normalX + relY * normalY;
    if (along < fromAlong - enemy.radius || along > toAlong + enemy.radius) continue;
    if (Math.abs(cross) > RUNNING_MAN_LANE_HALF_WIDTH + enemy.radius) continue;
    const side = sideFor(cross, enemy.uid);
    const launchSpeed = Math.max(220, resolveImpactTravel(4, enemy.mass, enemyImpactResistance(enemy)));
    enemy.kx += normalX * side * launchSpeed + dirX * 45;
    enemy.ky += normalY * side * launchSpeed + dirY * 45;
    state.pushedEnemyUids.add(enemy.uid);
    spawnParticles(w, enemy.x, enemy.y, '#f8fafc', 5, 95);
  }

  for (const prop of w.breakables) {
    if (prop.broken || !prop.movable || state.pushedPropUids.has(prop.uid)) continue;
    const relX = prop.x - state.startX;
    const relY = prop.y - state.startY;
    const along = relX * dirX + relY * dirY;
    const cross = relX * normalX + relY * normalY;
    const propRadius = Math.max(prop.w, prop.h) / 2;
    if (along < fromAlong - propRadius || along > toAlong + propRadius) continue;
    if (Math.abs(cross) > RUNNING_MAN_LANE_HALF_WIDTH + propRadius) continue;
    const side = sideFor(cross, prop.uid);
    const launchSpeed = Math.max(150, resolveImpactTravel(4, prop.mass));
    prop.vx += normalX * side * launchSpeed + dirX * 35;
    prop.vy += normalY * side * launchSpeed + dirY * 35;
    prop.impactIntensity = Math.max(prop.impactIntensity, 3) as ImpactIntensity;
    state.pushedPropUids.add(prop.uid);
    spawnParticles(w, prop.x, prop.y, '#fbbf24', 5, 90);
  }
}

/** Rare, one-shot phase machine. Exported for focused deterministic tests. */
export function updateRunningMan(w: World) {
  const state = w.runningMan;
  if (state.phase === 'complete') return;

  if (state.phase === 'waiting') {
    if (w.now < state.triggerAt) return;
    const centerX = w.player.x;
    const centerY = w.player.y;
    state.startX = centerX - state.directionX * RUNNING_MAN_PATH_HALF_LENGTH;
    state.startY = centerY - state.directionY * RUNNING_MAN_PATH_HALF_LENGTH;
    state.endX = centerX + state.directionX * RUNNING_MAN_PATH_HALF_LENGTH;
    state.endY = centerY + state.directionY * RUNNING_MAN_PATH_HALF_LENGTH;
    state.warningStartedAt = w.now;
    state.phase = 'warning';
    pushAlert(w, 'FOOTSTEPS — clear the crossing line');
    pushSfx(w, 'bossWarning');
    return;
  }

  if (state.phase === 'warning') {
    if (w.now - state.warningStartedAt < RUNNING_MAN_WARNING_MS) return;
    state.phase = 'running';
    state.startedAt = w.now;
    state.endsAt = w.now + RUNNING_MAN_CROSSING_MS;
    state.lastProgress = 0;
    pushAlert(w, 'THE RUNNING MAN');
    w.shake = Math.max(w.shake, 8);
  }

  if (state.phase !== 'running') return;
  const progress = clamp((w.now - state.startedAt) / RUNNING_MAN_CROSSING_MS, 0, 1);
  sweepRunningManLane(w, state, state.lastProgress, progress);
  state.lastProgress = progress;
  if (w.now >= state.endsAt) {
    // Finish the final sliver even when a low frame rate jumps past endsAt.
    sweepRunningManLane(w, state, progress, 1);
    state.lastProgress = 1;
    state.phase = 'complete';
  }
}

/** Resolves 'meteor' weapon strikes once their telegraph window elapses. See run-presentation.md. */
function updateMeteors(w: World) {
  for (let i = w.pendingMeteors.length - 1; i >= 0; i -= 1) {
    const m = w.pendingMeteors[i]!;
    if (w.now < m.impactAt) continue;
    novaDamage(w, m.x, m.y, m.radius, m.damage, m.impactIntensity, m.statusEffectId);
    damageBreakable(w, m.x, m.y, m.radius, m.damage, m.impactIntensity, m.x, m.y);
    w.effects.push({
      uid: uid(w), kind: 'nova', x: m.x, y: m.y, radius: m.radius, angle: 0, spread: 0,
      bornAt: w.now, expiresAt: w.now + 420, color: m.color, damage: 0, impactIntensity: 0,
      hitUids: new Set(), followPlayer: false,
    });
    spawnParticles(w, m.x, m.y, m.color, 16, 160);
    w.shake = Math.max(w.shake, 10);
    w.pendingMeteors.splice(i, 1);
  }
}

function updateEffects(w: World) {
  const p = w.player;

  for (let i = w.effects.length - 1; i >= 0; i -= 1) {
    const effect = w.effects[i]!;
    if (w.now < (effect.pausedUntil ?? 0)) continue;
    if (effect.followPlayer) {
      effect.x = p.x;
      effect.y = p.y;
    }

    const active = w.now >= effect.bornAt;
    if (active && (effect.kind === 'slash' || effect.kind === 'wave' || effect.kind === 'waveform' || effect.kind === 'dialup-carrier' || effect.kind === 'laser' || effect.kind === 'impact') && effect.damage > 0) {
      forEachNearby(w, effect.x, effect.y, effect.radius + 30, (enemy) => {
        if (enemy.dying || effect.hitUids.has(enemy.uid)) return;
        const reach = effect.radius + enemy.radius;
        if (dist2(enemy.x, enemy.y, effect.x, effect.y) > reach * reach) return;
        const angleTo = Math.atan2(enemy.y - effect.y, enemy.x - effect.x);
        let diff = Math.abs(angleTo - effect.angle);
        while (diff > Math.PI) diff = Math.abs(diff - Math.PI * 2);
        if (diff > effect.spread) return;
        effect.hitUids.add(enemy.uid);
        const hasBonusStatus = effect.bonusVsStatusId && enemy.activeEffects.some((e) => e.id === effect.bonusVsStatusId);
        const dealt = hasBonusStatus ? effect.damage * (effect.bonusVsStatusMult ?? 1) : effect.damage;
        if (hasBonusStatus) spawnParticles(w, enemy.x, enemy.y, '#ffffff', 6, 100);
        damageEnemy(w, enemy, dealt, effect.impactIntensity, effect.x, effect.y, effect.statusEffectId, 0, undefined, effect.weaponId);
        triggerEvolutionHit(
          w,
          effect.evolutionBehavior,
          enemy.x,
          enemy.y,
          dealt,
          effect.color,
          effect.impactIntensity,
          effect.statusEffectId,
          enemy.uid,
        );
      });
        damageBreakable(w, effect.x, effect.y, effect.radius, effect.damage, effect.impactIntensity, effect.x, effect.y, effect.impactTrigger);
    }

    if (active && effect.kind === 'glitch' && effect.damage > 0 && !effect.hitUids.has(-1)) {
      effect.hitUids.add(-1);
      const boxW = Math.max(90, effect.radius * 1.6);
      const boxH = Math.max(70, effect.radius * 1.2);
      forEachNearby(w, effect.x, effect.y, effect.radius * 1.2, (enemy) => {
        if (enemy.dying || effect.hitUids.has(enemy.uid)) return;
        if (Math.abs(enemy.x - effect.x) <= boxW / 2 && Math.abs(enemy.y - effect.y) <= boxH / 2) {
          effect.hitUids.add(enemy.uid);
          damageEnemy(w, enemy, effect.damage, effect.impactIntensity, effect.x, effect.y, effect.statusEffectId ?? 'freeze', 0, undefined, effect.weaponId);
          triggerEvolutionHit(
            w,
            effect.evolutionBehavior,
            enemy.x,
            enemy.y,
            effect.damage,
            effect.color,
            effect.impactIntensity,
            effect.statusEffectId,
            enemy.uid,
          );
        }
      });
      damageBreakable(w, effect.x, effect.y, effect.radius, effect.damage, effect.impactIntensity, effect.x, effect.y, effect.impactTrigger);
    }

    if (active && (effect.kind === 'hazard' || effect.kind === 'rickroll-disco' || effect.kind === 'matrix-rain') && effect.damage > 0 && w.now >= (effect.nextTickAt ?? effect.bornAt)) {
      effect.nextTickAt = w.now + 520;
      effect.hitUids.clear();
      forEachNearby(w, effect.x, effect.y, effect.radius + 30, (enemy) => {
        if (enemy.dying || effect.hitUids.has(enemy.uid)) return;
        const reach = effect.radius + enemy.radius;
        if (dist2(enemy.x, enemy.y, effect.x, effect.y) > reach * reach) return;
        effect.hitUids.add(enemy.uid);
        if (effect.pullStrength) {
          const dx = effect.x - enemy.x;
          const dy = effect.y - enemy.y;
          const distance = Math.hypot(dx, dy) || 1;
          enemy.kx += (dx / distance) * effect.pullStrength;
          enemy.ky += (dy / distance) * effect.pullStrength;
        }
        damageEnemy(w, enemy, effect.damage, 0, effect.x, effect.y, effect.statusEffectId ?? (effect.color.includes('b8ff') ? 'acid' : 'burning'), 0, undefined, effect.weaponId);
      });
      if (effect.hurtsPlayer && dist2(p.x, p.y, effect.x, effect.y) <= (effect.radius + p.radius) ** 2) {
        damagePlayer(w, Math.max(1, Math.round(effect.damage * 0.45)), effect.x, effect.y);
      }
    }

    if (w.now > effect.expiresAt) {
      if (effect.weaponId === 'singularity-core' || (effect.kind === 'hazard' && effect.pullStrength)) {
        const collapseRadius = effect.radius * 1.5;
        const collapseDamage = effect.damage * 2.4;
        novaDamage(w, effect.x, effect.y, collapseRadius, collapseDamage, 4);
        damageBreakable(w, effect.x, effect.y, collapseRadius, collapseDamage, 4, effect.x, effect.y);
        w.effects.push({
          uid: uid(w),
          kind: 'ring',
          x: effect.x,
          y: effect.y,
          radius: collapseRadius,
          angle: 0,
          spread: 0,
          bornAt: w.now,
          expiresAt: w.now + 260,
          color: effect.color,
          damage: 0,
          impactIntensity: 0,
          hitUids: new Set(),
          followPlayer: false,
        });
        spawnParticles(w, effect.x, effect.y, effect.color, 16, 140);
        pushSfx(w, 'obstacleBreak');
      }
      if (effect.evolutionBehavior?.kind === 'delayed-burst') {
        const burstRadius = effect.radius * (effect.evolutionBehavior.radius ?? 0.82);
        const burstDamage = effect.damage * 0.55;
        novaDamage(w, effect.x, effect.y, burstRadius, burstDamage, 0, effect.evolutionBehavior.statusEffectId ?? effect.statusEffectId);
        w.effects.push({
          uid: uid(w),
          kind: 'ring',
          x: effect.x,
          y: effect.y,
          radius: burstRadius,
          angle: 0,
          spread: 0,
          bornAt: w.now,
          expiresAt: w.now + 260,
          color: effect.color,
          damage: 0,
          impactIntensity: 0,
          hitUids: new Set(),
          followPlayer: false,
        });
        spawnParticles(w, effect.x, effect.y, effect.color, 8, 85);
      }
      w.effects.splice(i, 1);
    }
  }
}

export function claimRumorEmergencyHeal(w: World): boolean {
  if (w.activeCrewRumor?.rumorId !== 'pantry-surge' || !w.rumorPantryAvailable) return false;
  w.rumorPantryAvailable = false;
  w.rumorTriggered = true;
  w.rumorTriggeredAt = w.now;
  const amount = Math.max(12, Math.round(w.player.maxHp * 0.18));
  w.player.hp = clamp(w.player.hp + amount, 0, w.player.maxHp);
  w.rumorOutcome = `Pantry Surge restored ${amount} HP at the first level-up.`;
  w.popups.push({
    x: w.player.x,
    y: w.player.y + 26,
    text: `+${amount} EMERGENCY`,
    color: '#86efac',
    bornAt: w.now,
    vy: 30,
  });
  pushAlert(w, 'RUMOR — PANTRY SURGE');
  return true;
}

function updateRumorPulses(w: World) {
  if (
    w.activeCrewRumor?.rumorId !== 'magnet-parade' ||
    w.now < w.rumorMagnetNextAt
  ) return;

  w.rumorTriggered = true;
  w.rumorTriggeredAt = w.now;
  w.rumorOutcome = 'Magnet Parade pulled experience and cred toward the operative.';
  const radius = 280;
  for (const pickup of w.pickups) {
    if (pickup.kind !== 'xp' && pickup.kind !== 'cred') continue;
    const dx = w.player.x - pickup.x;
    const dy = w.player.y - pickup.y;
    const distance = Math.hypot(dx, dy) || 1;
    if (distance > radius) continue;
    pickup.vx += (dx / distance) * 520;
    pickup.vy += (dy / distance) * 520;
  }
  w.effects.push({
    uid: uid(w),
    kind: 'nova',
    x: w.player.x,
    y: w.player.y,
    radius,
    angle: 0,
    spread: 0,
    bornAt: w.now,
    expiresAt: w.now + 300,
    color: '#c4b5fd',
    damage: 0,
    impactIntensity: 0,
    hitUids: new Set(),
    followPlayer: false,
  });
  spawnParticles(w, w.player.x, w.player.y, '#c4b5fd', 12, 110);
  pushAlert(w, 'RUMOR — MAGNET PARADE');
  w.rumorMagnetNextAt += 8500;
}

// Skeleton keys ('coin') used to be 1 of 5 equal entries here, so random-drop arenas
// spawned one every ~25s -- each with a popup, alert and sfx -- and the "rare" currency
// felt like spam (common bug). They are now a rare easter-egg roll instead.
const AMBIENT_DROP_KINDS: readonly PickupKind[] = ['xp', 'xp', 'health', 'cred'];
const AMBIENT_KEY_EASTER_EGG_CHANCE = 0.02;

/**
 * area.randomDrops: pickups appear at random arena points on a cadence,
 * independent of kills or breakables -- "weird and wonky" item weather for
 * open flat maps with nothing else dropping loot. See oddity-arenas.md.
 */
function updateAmbientDrops(w: World) {
  if (w.now < w.nextAmbientDropAt) return;
  const config = w.area.randomDrops;
  if (!config) return;
  w.nextAmbientDropAt = w.now + config.intervalMs * randRange(w.rng, 0.7, 1.3);
  const halfW = w.bounds.w / 2 - 60;
  const halfH = w.bounds.h / 2 - 60;
  let x = 0;
  let y = 0;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    x = randRange(w.rng, -halfW, halfW);
    y = randRange(w.rng, -halfH, halfH);
    if (dist2(x, y, w.player.x, w.player.y) > 160 * 160) break;
  }
  const kind = w.rng() < AMBIENT_KEY_EASTER_EGG_CHANCE
    ? 'coin'
    : AMBIENT_DROP_KINDS[Math.floor(w.rng() * AMBIENT_DROP_KINDS.length)]!;
  const value = kind === 'xp' ? Math.round(randRange(w.rng, 6, 14))
    : kind === 'health' ? 18
    : kind === 'cred' ? Math.round(randRange(w.rng, 4, 10))
    : 1;
  w.pickups.push({ uid: uid(w), kind, x, y, vx: 0, vy: 0, value, bornAt: w.now });
  spawnParticles(w, x, y, '#ffe8a3', 6, 60);
}

/** Kinds whose collect branch spawns no particles of its own get a small burst. */
const PICKUP_BURST_COLOR: Partial<Record<PickupKind, string>> = {
  xp: '#9aefff',
  health: '#7dffb2',
  cred: '#ffd166',
  coin: '#e8d48a',
};

function updatePickups(w: World, dt: number) {
  const p = w.player;
  const baseMagnet = w.stats.magnet;
  const coilOn = w.now < w.magnetUntil;
  const pickupDrag = Math.pow(0.02, dt);
  const airborneDrag = Math.pow(0.7, dt);
  const groundDrag = Math.pow(0.12, dt);

  for (let i = w.pickups.length - 1; i >= 0; i -= 1) {
    const pickup = w.pickups[i]!;
    const dx = p.x - pickup.x;
    const dy = p.y - pickup.y;
    const distance = Math.sqrt(dx * dx + dy * dy) || 1;
    const magnet = pickup.kind === 'poison-coin' ? 0 : coilOn && (pickup.kind === 'xp' || pickup.kind === 'cred' || pickup.kind === 'coin' || pickup.kind === 'health') ? baseMagnet * 4 : baseMagnet;

    if (distance < magnet) {
      // Accelerate toward the player once inside the magnet radius.
      const pull = 260 + (magnet - distance) * 5;
      pickup.vx += (dx / distance) * pull * dt;
      pickup.vy += (dy / distance) * pull * dt;
    }

    pickup.x += pickup.vx * dt;
    pickup.y += pickup.vy * dt;
    if (pickup.bounce) {
      // Lok Bot coins arc, bounce off the ground and the arena edge, and slide to a stop.
      let z = (pickup.z ?? 0) + (pickup.vz ?? 0) * dt;
      let vz = (pickup.vz ?? 0) - 900 * dt;
      if (z <= 0) {
        z = 0;
        vz = Math.abs(vz) > 70 ? -vz * 0.55 : 0;
      }
      pickup.z = z;
      pickup.vz = vz;
      const slide = z > 0 ? airborneDrag : groundDrag;
      pickup.vx *= slide;
      pickup.vy *= slide;
      if (!w.area.endless) {
        const hw = w.bounds.w / 2 - 8;
        const hh = w.bounds.h / 2 - 8;
        if (pickup.x > hw || pickup.x < -hw) { pickup.x = clamp(pickup.x, -hw, hw); pickup.vx *= -0.7; }
        if (pickup.y > hh || pickup.y < -hh) { pickup.y = clamp(pickup.y, -hh, hh); pickup.vy *= -0.7; }
      }
    } else {
      pickup.vx *= pickupDrag;
      pickup.vy *= pickupDrag;
    }

    if (distance < p.radius + (pickup.kind === 'loot-box' || pickup.kind === 'card-pack' ? 18 : 10)) {
      switch (pickup.kind) {
        case 'xp':
          gainXp(w, pickup.value);
          pushSfx(w, 'pickupXp');
          break;
        case 'health':
          {
            const healing = Math.round(pickup.value * ((w.player.pollenHealingUntil ?? 0) > w.now ? 1.5 : 1));
            w.player.hp = clamp(w.player.hp + healing, 0, w.player.maxHp);
            w.popups.push({ x: p.x, y: p.y + 26, text: `+${healing}`, color: '#7dffb2', bornAt: w.now, vy: 30 });
          }
          pushSfx(w, 'pickupHealth');
          break;
        case 'cred':
          if (w.area.coinMayhem) {
            // Coins still level you up, but what they pay is capped for the run.
            gainXp(w, pickup.value * 3);
            w.cred = Math.min(MAYHEM_RUN_CRED_CAP, w.cred + Math.round(pickup.value * streetMod(w, 'credMult')));
          } else w.cred += Math.round(pickup.value * streetMod(w, 'credMult'));
          pushSfx(w, 'pickupCred');
          break;
        case 'coin':
          collectSkeletonKey(w, pickup.value);
          break;
        case 'poison-coin':
          // It looked wrong for a reason: it goes off and leaves you poisoned.
          spawnParticles(w, pickup.x, pickup.y, '#84cc16', 14, 120);
          w.popups.push({ x: p.x, y: p.y - 24, text: 'POISON', color: '#84cc16', bornAt: w.now, vy: 30 });
          damagePlayer(w, pickup.value, pickup.x, pickup.y, 'hazard');
          w.lokPoison = { until: w.now + 4000, nextTickAt: w.now + 1000 };
          break;
        case 'loot-box': {
          // The prize is deliberately not granted until its reel lands. RunScreen
          // settles any unseen prize before it hands the result back to meta.
          const prize = rollPrize(w.rng, w.character.lokPetCollector?.lokPetPrizeWeightMultiplier);
          w.lootBoxesOpened += 1;
          // Queue for the reel overlay in RunScreen.
          w.pendingReel.push(prize);
          spawnParticles(w, p.x, p.y + 10, '#3b82f6', 14, 120);
          w.shake = Math.max(w.shake, 8);
          pushAlert(w, `Box — ${prize.label}`);
          pushSfx(w, 'lootBox');
          break;
        }
        case 'card-pack': {
          const roll = w.rng();
          const collector = w.character.lokPetCollector;
          const packId: CardPackId = collector && collector.rank === 'LokApex' && roll < 0.12
            ? 'apex-binder'
            : collector && (collector.rank === 'LokArchivist' || collector.rank === 'LokApex' || collector.rank === 'LokSupreme') && roll < 0.28
            ? 'prism-lokpack'
            : roll < 0.14
            ? 'elemental-pack'
            : roll < 0.38
            ? 'street'
            : roll < 0.64
            ? 'lokpet'
            : roll < 0.84
            ? 'scenario'
            : 'collector';
          w.cardPacksFound.push(packId);
          w.popups.push({ x: p.x, y: p.y - 20, text: 'LOCK PACK', color: '#f0abfc', bornAt: w.now, vy: 30 });
          spawnParticles(w, p.x, p.y, '#f0abfc', 14, 110);
          pushAlert(w, 'Lock Pack secured');
          pushSfx(w, 'cardPack');
          break;
        }
        case 'sweep': {
          // A street sweep: everything on screen takes a hit.
          novaDamage(w, p.x, p.y, 320 * areaMult(w), 45 * w.stats.power, 5);
          damageBreakable(w, p.x, p.y, 320 * areaMult(w), 45 * w.stats.power, 5, p.x, p.y);
          w.effects.push({
            uid: uid(w), kind: 'ring', x: p.x, y: p.y, radius: 320 * areaMult(w),
            angle: 0, spread: 0, bornAt: w.now, expiresAt: w.now + 480,
            color: '#ffffff', damage: 0, impactIntensity: 0, hitUids: new Set(), followPlayer: false,
          });
          w.shake = Math.max(w.shake, 10);
          pushAlert(w, 'Street sweep');
          break;
        }
        case 'glitch-cache': {
          w.craftingMaterialsCollected['cyber-resin'] = (w.craftingMaterialsCollected['cyber-resin'] ?? 0) + 2;
          w.cardPacksFound.push('scenario');
          w.popups.push({ x: p.x, y: p.y - 20, text: 'GLITCH CACHE CRACKED', color: '#22d3ee', bornAt: w.now, vy: 30 });
          spawnParticles(w, p.x, p.y, '#22d3ee', 16, 120);
          w.shake = Math.max(w.shake, 8);
          pushAlert(w, 'Glitch Cache cracked: +2 Cyber Resin & Scenario Pack');
          pushSfx(w, 'lootBox');
          break;
        }
        case 'relic-vault-chest': {
          const hasKey = w.skeletonKeysGained > 0 || w.craftedRelicIds?.includes('overflow-service-key');
          if (!hasKey) {
            // The chest stays put while the player stands on it, so this runs every frame: show the hint once per beat, over the chest.
            if (w.now - w.lockedHintAt > LOCKED_HINT_COOLDOWN_MS) {
              w.lockedHintAt = w.now;
              w.popups.push({ x: pickup.x, y: pickup.y - 24, text: 'LOCKED (NEED SKELETON KEY)', color: '#f59e0b', bornAt: w.now, vy: 20 });
            }
            continue;
          }
          if (w.skeletonKeysGained > 0 && !w.craftedRelicIds?.includes('overflow-service-key')) {
            w.skeletonKeysGained -= 1;
          }
          w.craftingMaterialsCollected['prism-quartz'] = (w.craftingMaterialsCollected['prism-quartz'] ?? 0) + 2;
          w.cred += 250;
          w.popups.push({ x: p.x, y: p.y - 20, text: 'VAULT UNLOCKED! +2 PRISM QUARTZ', color: '#fbbf24', bornAt: w.now, vy: 35 });
          spawnParticles(w, p.x, p.y, '#fbbf24', 20, 140);
          w.shake = Math.max(w.shake, 10);
          pushAlert(w, 'Relic Vault Opened — 2 Prism Quartz & 250 Cred');
          pushSfx(w, 'pickupKey');
          break;
        }
        case 'firefly-amber-chest': {
          w.craftingMaterialsCollected['phosphor-ore'] = (w.craftingMaterialsCollected['phosphor-ore'] ?? 0) + 3;
          w.popups.push({ x: p.x, y: p.y - 20, text: 'AMBER CHEST! +3 PHOSPHOR ORE', color: '#fbbf24', bornAt: w.now, vy: 32 });
          spawnParticles(w, p.x, p.y, '#f59e0b', 18, 130);
          w.shake = Math.max(w.shake, 8);
          pushAlert(w, 'Amber Chest cracked: +3 Phosphor Ore & Firefly Swarm');
          pushSfx(w, 'lootBox');
          // Releases 12 protective bioluminescent fireflies
          for (let fi = 0; fi < 12; fi += 1) {
            const fAngle = (fi * Math.PI * 2) / 12;
            w.projectiles.push({
              uid: uid(w),
              customKind: 'firefly',
              x: p.x,
              y: p.y,
              vx: Math.cos(fAngle) * 220,
              vy: Math.sin(fAngle) * 220,
              radius: 5,
              damage: 15,
              impactIntensity: 2,
              fromPlayer: true,
              expiresAt: w.now + 3800,
              targetUid: null,
              turnRate: 3.5,
              color: '#fbbf24',
              trail: [],
              pierce: 2,
              hitUids: new Set(),
            });
          }
          break;
        }
        case 'mimic-chest': {
          pushAlert(w, 'MIMIC AMBUSH!');
          spawnParticles(w, p.x, p.y, '#dc2626', 16, 120);
          w.shake = Math.max(w.shake, 8);
          const mimicDef = getEnemy('mimic-chest');
          spawnEnemy(w, mimicDef, 1, { x: p.x + 30, y: p.y + 10 });
          break;
        }
        case 'phosphor-ore': {
          w.craftingMaterialsCollected['phosphor-ore'] = (w.craftingMaterialsCollected['phosphor-ore'] ?? 0) + 1;
          w.popups.push({ x: p.x, y: p.y - 18, text: '+1 PHOSPHOR ORE', color: '#fbbf24', bornAt: w.now, vy: 26 });
          spawnParticles(w, p.x, p.y, '#fbbf24', 6, 60);
          pushSfx(w, 'gemPickup');
          break;
        }
        case 'silicon-alloy': {
          w.craftingMaterialsCollected['silicon-alloy'] = (w.craftingMaterialsCollected['silicon-alloy'] ?? 0) + 1;
          w.popups.push({ x: p.x, y: p.y - 18, text: '+1 SILICON ALLOY', color: '#38bdf8', bornAt: w.now, vy: 26 });
          spawnParticles(w, p.x, p.y, '#38bdf8', 6, 60);
          pushSfx(w, 'gemPickup');
          break;
        }
        case 'cyber-resin': {
          w.craftingMaterialsCollected['cyber-resin'] = (w.craftingMaterialsCollected['cyber-resin'] ?? 0) + 1;
          w.popups.push({ x: p.x, y: p.y - 18, text: '+1 CYBER RESIN', color: '#c084fc', bornAt: w.now, vy: 26 });
          spawnParticles(w, p.x, p.y, '#c084fc', 6, 60);
          pushSfx(w, 'gemPickup');
          break;
        }
        case 'prism-quartz': {
          w.craftingMaterialsCollected['prism-quartz'] = (w.craftingMaterialsCollected['prism-quartz'] ?? 0) + 1;
          w.popups.push({ x: p.x, y: p.y - 20, text: '+1 PRISM QUARTZ', color: '#f43f5e', bornAt: w.now, vy: 30 });
          spawnParticles(w, p.x, p.y, '#f43f5e', 10, 90);
          pushSfx(w, 'pickupKey');
          break;
        }
        case 'water-flask': {
          p.hp = Math.min(p.maxHp, p.hp + 25);
          spawnFluidTile(w, p.x, p.y, 'water');
          w.popups.push({ x: p.x, y: p.y - 18, text: '+25 HP (QUENCHED)', color: '#38bdf8', bornAt: w.now, vy: 25 });
          spawnParticles(w, p.x, p.y, '#38bdf8', 8, 80);
          pushAlert(w, 'Water Flask used — flames quenched & health restored');
          pushSfx(w, 'heal');
          break;
        }
        case 'magnet-coil': {
          w.magnetUntil = Math.max(w.magnetUntil, w.now) + 12_000;
          w.popups.push({ x: p.x, y: p.y - 18, text: 'MAGNET COIL / PULLING LOOT', color: '#fb7185', bornAt: w.now, vy: 26 });
          spawnParticles(w, p.x, p.y, '#fb7185', 12, 90);
          pushSfx(w, 'gemPickup');
          break;
        }
        case 'rootglass-cell': {
          w.rootglassUntil = Math.max(w.rootglassUntil, w.now) + 20_000;
          w.popups.push({ x: p.x, y: p.y - 18, text: 'ROOTGLASS / FASTER WEAPONS', color: '#5eead4', bornAt: w.now, vy: 26 });
          spawnParticles(w, p.x, p.y, '#5eead4', 12, 90);
          pushSfx(w, 'gemPickup');
          break;
        }
      }
      const burstColor = PICKUP_BURST_COLOR[pickup.kind];
      if (burstColor) spawnParticles(w, pickup.x, pickup.y, burstColor, pickup.kind === 'xp' && pickup.value >= 10 ? 7 : 4, 55);
      w.pickups.splice(i, 1);
    }
  }

  // Removals above only ever splice a single index out, so the array stays
  // in the order pickups were born -- trimming the front evicts the oldest.
  if (w.pickups.length > PICKUP_CAP) {
    w.pickups.splice(0, w.pickups.length - PICKUP_CAP);
  }
}

function updateObjectives(w: World) {
  const e = w.endless;
  const freshlyCompleted: RunObjective[] = [];

  for (const obj of w.objectives) {
    if (obj.completed) continue;

    switch (obj.def.kind) {
      case 'kill-any': {
        const base = obj.baseKills ?? 0;
        obj.progress = Math.min(obj.def.targetCount, w.kills - base);
        break;
      }
      case 'kill-enemy': {
        const base = obj.baseEnemyKills ?? 0;
        const total = w.killsByEnemy[obj.def.enemyId ?? ''] ?? 0;
        obj.progress = Math.min(obj.def.targetCount, total - base);
        break;
      }
      case 'survive-sec': {
        const base = obj.baseTime ?? w.time;
        if (obj.baseTime === undefined) obj.baseTime = w.time;
        obj.progress = Math.min(obj.def.targetCount, w.time - base);
        break;
      }
      case 'walk-blocks': {
        if (!e) break;
        if (obj.baseDistancePx === undefined) obj.baseDistancePx = e.maxDistancePx;
        const blocksWalked = Math.round((e.maxDistancePx - obj.baseDistancePx) / CHUNK_SIZE);
        obj.progress = Math.min(obj.def.targetCount, blocksWalked);
        break;
      }
    }

    if (obj.progress >= obj.def.targetCount) {
      obj.completed = true;
      freshlyCompleted.push(obj);
    }
  }

  for (const obj of freshlyCompleted) {
    // Pay out rewards.
    w.cred += obj.def.rewardCred;
    w.lootTokensGained += obj.def.rewardTokens;
    w.completedObjectives.push({
      id: obj.def.id,
      label: obj.def.label,
      rewardCred: obj.def.rewardCred,
      rewardTokens: obj.def.rewardTokens,
    });
    pushAlert(w, `Objective done — ${obj.def.label}`);
    spawnParticles(w, w.player.x, w.player.y - 20, '#f59e0b', 12, 100);

    // Cycle to a new objective.
    const next = rollNextObjective(w.rng, w.objectives, w.completedObjectives, !!w.area.endless);
    if (next) {
      // Snapshot baselines when assigned.
      if (next.def.kind === 'kill-any') next.baseKills = w.kills;
      if (next.def.kind === 'kill-enemy') {
        next.baseEnemyKills = w.killsByEnemy[next.def.enemyId ?? ''] ?? 0;
      }
      if (next.def.kind === 'survive-sec') next.baseTime = w.time;
      if (next.def.kind === 'walk-blocks') next.baseDistancePx = w.endless?.maxDistancePx ?? 0;
      const idx = w.objectives.indexOf(obj);
      w.objectives[idx] = next;
    } else {
      w.objectives = w.objectives.filter((o) => o !== obj);
    }
  }
}

export function episodeSnapshot(w: World): NonNullable<HudSnapshot['episode']> | undefined {
  if (!w.episode) return undefined;
  const { def, startingProgress } = w.episode;
  let progress = startingProgress;
  switch (def.objective.kind) {
    case 'kill-any':
      progress += w.kills;
      break;
    case 'kill-enemy':
      progress += w.killsByEnemy[def.objective.enemyId ?? ''] ?? 0;
      break;
    case 'survive-sec':
      progress += w.time;
      break;
    case 'walk-blocks':
      progress += w.endless ? Math.round(w.endless.maxDistancePx / CHUNK_SIZE) : 0;
      break;
    case 'rescue-ally':
      if (w.rescue.status === 'freed' && w.rescue.allyId === def.objective.allyId) progress += 1;
      break;
    case 'discover':
      if (w.outcome === 'cleared' && w.area.discoveryId === def.objective.discoveryId) progress += 1;
      break;
    case 'clear-area':
      if (w.outcome === 'cleared' && w.area.id === (def.objective.areaId ?? def.areaId)) progress += 1;
      break;
  }
  const target = def.objective.targetCount;
  return {
    id: def.id,
    title: def.title,
    label: def.objective.label,
    progress: Math.min(target, Math.max(0, Math.floor(progress))),
    target,
    completed: progress >= target,
  };
}

function updateParticles(w: World, dt: number) {
  // Order-preserving compaction (one pass) instead of a splice per expired
  // item, and the drag factors computed once per step rather than per particle.
  const particles = w.particles;
  const drag = Math.pow(0.05, dt);
  let keep = 0;
  for (let i = 0; i < particles.length; i += 1) {
    const particle = particles[i]!;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vx *= drag;
    particle.vy *= drag;
    if (w.now - particle.bornAt > particle.lifeMs) continue;
    particles[keep++] = particle;
  }
  particles.length = keep;

  const popups = w.popups;
  const popupDrag = Math.pow(0.25, dt);
  keep = 0;
  for (let i = 0; i < popups.length; i += 1) {
    const popup = popups[i]!;
    popup.y += popup.vy * dt;
    popup.vy *= popupDrag;
    if (w.now - popup.bornAt > (popup.lifeMs ?? 700)) continue;
    popups[keep++] = popup;
  }
  popups.length = keep;

  if (w.keyStack && w.now - w.keyStack.lastAt > KEY_STACK_LIFE_MS) w.keyStack = null;

  for (let i = w.alerts.length - 1; i >= 0; i -= 1) {
    if (w.now - w.alerts[i]!.bornAt > 2600) w.alerts.splice(i, 1);
  }
}

/* ------------------------------------------------------------------ */
/* Rescue objective                                                    */
/* ------------------------------------------------------------------ */

function updateRescue(w: World, dt: number) {
  const rescue = w.rescue;
  if (rescue.status === 'freed') return;

  if (rescue.status === 'pending') {
    if (w.time < rescue.appearAtSec) return;
    const halfW = w.bounds.w / 2 - 60;
    const halfH = w.bounds.h / 2 - 60;
    // Place them away from the player so it is a trip, not a freebie.
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const x = randRange(w.rng, -halfW, halfW);
      const y = randRange(w.rng, -halfH, halfH);
      const clearOfScenery = w.obstacles.every(
        (box) => Math.abs(x - box.x) > box.w / 2 + 40 || Math.abs(y - box.y) > box.h / 2 + 40,
      );
      if (clearOfScenery && dist2(x, y, w.player.x, w.player.y) > 260 * 260) {
        rescue.x = x;
        rescue.y = y;
        break;
      }
    }
    rescue.status = 'available';
    rescue.appearedAt = w.now;
    pushSfx(w, 'waveStart');
    const ally = rescue.allyId ? ALLIES_BY_ID[rescue.allyId] : undefined;
    pushAlert(w, ally ? `${ally.name} is held in a digitization relay` : 'Someone is held in a digitization relay');
    return;
  }

  const distance = Math.hypot(w.player.x - rescue.x, w.player.y - rescue.y);
  if (distance < 46) {
    if (rescue.status !== 'freeing') pushSfx(w, 'uiNav');   // the player stepped into the ring
    rescue.status = 'freeing';
    const before = rescue.progress;
    rescue.progress = clamp(rescue.progress + dt / 2.4, 0, 1);
    w.shake = Math.max(w.shake, 1 + rescue.progress * 2.5);   // the cage works harder, the screen hums
    for (const q of [0.25, 0.5, 0.75]) if (before < q && rescue.progress >= q) pushSfx(w, 'uiClick');   // a tick per quarter
    if (rescue.progress >= 1) {
      // Breaking the relay early saves more of their Soul Sparks: up to double cred when it is fast.
      const siphon = rescueSiphon(w);
      const earlyBonus = Math.round(25 * (1 - siphon));
      rescue.status = 'freed';
      rescue.freedAt = w.now;
      w.shake = Math.max(w.shake, 7);
      pushSfx(w, 'obstacleBreak');
      pushSfx(w, 'lootBox');
      w.popups.push({ x: rescue.x, y: rescue.y - 30, text: 'FREED', color: ALLIES_BY_ID[rescue.allyId ?? '']?.palette.glow ?? '#ffe08a', bornAt: w.now, vy: 30 });
      const ally = rescue.allyId ? ALLIES_BY_ID[rescue.allyId] : undefined;
      pushAlert(w, ally ? `${ally.name} is rescued — get them home${siphon < 0.34 ? ', Soul Sparks intact' : siphon > 0.66 ? ', barely out before deletion' : ''}` : 'Rescued — get them home');
      spawnParticles(w, rescue.x, rescue.y + 12, ally?.palette.glow ?? '#ffe08a', 22, 130);
      w.cred += 25 + earlyBonus;
      w.popups.push({ x: rescue.x, y: rescue.y - 12, text: `+${25 + earlyBonus} CRED`, color: '#fde68a', bornAt: w.now, vy: 22 });
    }
  } else {
    rescue.status = 'available';
    rescue.progress = Math.max(0, rescue.progress - dt * 0.3);
  }
}

/* ------------------------------------------------------------------ */
/* Endless mode                                                        */
/* ------------------------------------------------------------------ */

function endlessDiffTier(e: EndlessState): number {
  return Math.min(12, Math.floor(e.maxDistancePx / 800) + Math.floor(e.dungeonDepth / 2));
}

/**
 * Deep night pushes endless-mode difficulty up slightly. Distance-from-
 * midnight on the 0..1 cycle (0/1 = midnight, 0.5 = neutral), so this is
 * 1.0 in daylight and rises to a hard 1.15 ceiling at true midnight --
 * multiplied *inside* updateEndlessSpawning's existing Math.min() caps
 * below, never stacked on top of them.
 */
function nightDifficultyMult(cyclePhase: number): number {
  const distFromMidnight = Math.min(cyclePhase, 1 - cyclePhase);
  const nightIntensity = clamp(1 - distFromMidnight / 0.5, 0, 1);
  return 1 + nightIntensity * 0.15;
}

function updateEndlessRoute(w: World) {
  const e = w.endless!;
  if (e.inDungeon || e.inBuilding) return;

  const themeId = w.area.endlessTheme ?? 'streets';
  const distance = Math.hypot(w.player.x, w.player.y);
  const band = getEndlessBand(distance, themeId);
  if (band.id !== e.currentBandId) {
    e.currentBandId = band.id;
    const firstBandVisit = !e.discoveredBandIds.has(band.id);
    if (firstBandVisit) {
      e.discoveredBandIds.add(band.id);
      pushAlert(w, `${band.label} — ${band.riskLabel}`);
    }
    const eventId = `beacon:${band.id}`;
    const themeBands = getEndlessBandsForTheme(themeId);
    const bandIndex = Math.max(0, themeBands.findIndex((candidate) => candidate.id === band.id));
    if (firstBandVisit && band.thresholdPx > 0 && !e.discoveredRouteEventIds.has(eventId)) {
      e.routeEvent = {
        id: eventId,
        bandId: band.id,
        title: band.eventTitle,
        description: band.eventDescription,
        x: w.player.x + 150,
        y: w.player.y,
        phase: 'available',
        rewardCred: 35 + bandIndex * 15,
        rewardTokens: 1 + Math.floor(bandIndex / 3),
      };
      pushAlert(w, `OPTIONAL ROUTE — ${band.eventTitle}`);
    }
  }

  const event = e.routeEvent;
  if (event?.phase === 'available' && Math.hypot(w.player.x - event.x, w.player.y - event.y) < 48) {
    event.phase = 'claimed';
    e.discoveredRouteEventIds.add(event.id);
    w.cred += event.rewardCred;
    w.lootTokensGained += event.rewardTokens;
    pushAlert(w, `${event.title} secured +${event.rewardCred} cred`);
    spawnParticles(w, event.x, event.y, band.accent, 26, 170);
  }
}

function updateEndlessBandHazard(w: World) {
  const e = w.endless!;
  if (e.inBuilding || w.now < e.hazardNextAt) return;
  if (e.inDungeon) {
    if (e.dungeonDepth < 2) return;
    const era = DUNGEON_ERAS[e.dungeonEraIndex];
    e.hazardNextAt = w.now + 3600;
    const hazardX = w.player.x + (e.dungeonRoom === 3 ? 0 : 76);
    const hazardY = w.player.y + Math.sin(w.now / 900) * 96;
    incursionEffect(w, hazardX, hazardY, 44, era?.ground.glow ?? '#b58cff', 520);
    if (e.dungeonRoom === 3) damagePlayer(w, 2, hazardX, hazardY, 'hazard');
    return;
  }
  const themeId = w.area.endlessTheme ?? 'streets';
  const band = getEndlessBandById(e.currentBandId, themeId);
  if (!band || band.thresholdPx === 0) return;

  const isOuter = band.thresholdPx >= 6000;
  e.hazardNextAt = w.now + (isOuter ? 2400 : 3100);
  const radius = band.id.includes('floodwall') || band.id.includes('canal') ? 70 : 54;
  const hazardX = w.player.x + (w.player.vx === 0 ? 80 : Math.sign(w.player.vx) * 90);
  const hazardY = w.player.y + (w.player.vy === 0 ? -40 : Math.sign(w.player.vy) * 90);
  incursionEffect(w, hazardX, hazardY, radius, band.accent, 520);
  if (isOuter) {
    damagePlayer(w, 3, hazardX, hazardY, 'hazard');
  } else if (band.thresholdPx >= 2800) {
    damagePlayer(w, 2, hazardX, hazardY, 'hazard');
  }
}

function updateEndlessChunks(w: World) {
  const e = w.endless!;
  if (e.inDungeon || e.inBuilding) return;

  // Track farthest distance for difficulty.
  const px = w.player.x;
  const py = w.player.y;
  const dist = Math.hypot(px, py);
  if (dist > e.maxDistancePx) e.maxDistancePx = dist;

  const VIEW_RADIUS = 2;
  const { cx: playerCx, cy: playerCy } = worldToChunkCoords(px, py);
  noteBlockEntered(w, chunkKey(playerCx, playerCy));

  const needed = new Set<string>();
  for (let dx = -VIEW_RADIUS; dx <= VIEW_RADIUS; dx += 1) {
    for (let dy = -VIEW_RADIUS; dy <= VIEW_RADIUS; dy += 1) {
      needed.add(chunkKey(playerCx + dx, playerCy + dy));
    }
  }

  let changed = false;

  // Unload distant chunks.
  for (const key of e.chunkObstacles.keys()) {
    if (!needed.has(key)) {
      e.chunkObstacles.delete(key);
      e.dungeonEntrances = e.dungeonEntrances.filter((en) => en.chunkKey !== key);
      unloadRingsForChunk(w, key);
      e.cityBlocks = e.cityBlocks.filter((block) => block.key !== key);
      e.buildings = e.buildings.filter((building) => !building.id.startsWith(`${key}:`));
      e.riverSegments = e.riverSegments.filter((segment) => !(
        Math.abs(segment.x - (parseInt(key.split(',')[0]!, 10) * CHUNK_SIZE)) < CHUNK_SIZE &&
        Math.abs(segment.y - (parseInt(key.split(',')[1]!, 10) * CHUNK_SIZE)) < CHUNK_SIZE
      ));
      e.buildingEntrances = e.buildingEntrances.filter((door) => {
        const cx = parseInt(key.split(',')[0]!, 10);
        const cy = parseInt(key.split(',')[1]!, 10);
        return Math.abs(door.x - cx * CHUNK_SIZE) >= CHUNK_SIZE || Math.abs(door.y - cy * CHUNK_SIZE) >= CHUNK_SIZE;
      });
      changed = true;
    }
  }

  // Generate and load nearby chunks.
  for (const key of needed) {
    if (e.chunkObstacles.has(key)) continue;
    const [cxStr, cyStr] = key.split(',');
    const cx = parseInt(cxStr!, 10);
    const cy = parseInt(cyStr!, 10);
    const chunk = generateChunk(cx, cy, e.rngSeed, w.area.endlessTheme ?? 'streets');
    const origin = chunkOrigin(cx, cy);
    const cwx = origin.x + CHUNK_SIZE / 2;
    const cwy = origin.y + CHUNK_SIZE / 2;

    const worldObs = chunk.obstacles.map((obs) => ({
      x: cwx + obs.x,
      y: cwy + obs.y,
      w: obs.w,
      h: obs.h,
      kind: obs.kind,
      propVariant: obs.propVariant,
        pothole: obs.pothole,
    }));
    e.chunkObstacles.set(key, worldObs);
    loadRingsForChunk(w, key, cx, cy, cwx, cwy, chunk.streetAxis);
    e.cityBlocks.push({
      key,
      cx,
      cy,
      kind: chunk.blockKind,
      x: cwx,
      y: cwy,
      w: CHUNK_SIZE,
      h: CHUNK_SIZE,
      river: chunk.hasRiver,
      crossing: chunk.riverCrossingX !== null,
      streetAxis: chunk.streetAxis,
      district: chunk.district,
      districtAccent: chunk.districtAccent,
      band: chunk.band,
      bandAccent: chunk.bandAccent,
      landmark: chunk.landmark,
    });
    for (const building of chunk.buildings) {
      e.buildings.push({
        id: building.id,
        prefabId: building.prefabId,
        name: building.name,
        sign: building.sign,
        accent: building.accent,
        x: cwx + building.x,
        y: cwy + building.y,
        w: building.w,
        h: building.h,
        doorSide: building.doorSide,
        supplyKind: building.supplyKind,
      });
    }
    if (chunk.hasRiver) {
      e.riverSegments.push({
        x: cwx,
        y: cwy,
        w: CHUNK_SIZE,
        h: 126,
        crossingX: chunk.riverCrossingX === null ? null : cwx + chunk.riverCrossingX,
      });
    }
    for (const door of chunk.buildingEntrances) {
      const building = chunk.buildings.find((candidate) => candidate.id === door.buildingId);
      if (!building) continue;
      e.buildingEntrances.push({
        x: cwx + door.x,
        y: cwy + door.y,
        w: 34,
        h: 28,
        label: door.label,
        returnX: cwx + door.x + (door.doorSide === 'west' ? -48 : door.doorSide === 'east' ? 48 : 0),
        returnY: cwy + door.y + (door.doorSide === 'north' ? -48 : door.doorSide === 'south' ? 48 : 0),
        buildingId: door.buildingId,
        prefabId: door.prefabId,
        doorSide: door.doorSide,
      });
    }

    if (chunk.hasDungeonEntrance && !e.consumedEntranceChunks.has(key)) {
      e.dungeonEntrances.push({
        x: cwx + chunk.entranceLocalX,
        y: cwy + chunk.entranceLocalY,
        w: 56,
        h: 16,
        chunkKey: key,
      });
    }
    changed = true;
  }

  if (changed) {
    resolvePotholes(w);
    w.obstacles = [];
    w.breakables = [];
    w.potholes = [];
    w.fluids = [];
    for (const obsArr of e.chunkObstacles.values()) {
      for (const o of obsArr) {
        if (o.kind === 'pothole') {
          w.potholes.push(createPothole(w, { ...o, kind: 'pothole' }));
        } else {
          w.obstacles.push(o);
          w.breakables.push(createBreakable(w, { ...o, kind: o.kind ?? 'crate' }));
        }
      }
    }
    w.obstacleGridDirty = true;
  }
}

function updateEndlessLandmarkCue(w: World) {
  const e = w.endless!;
  if (e.inDungeon || e.inBuilding) return;

  const { cx, cy } = worldToChunkCoords(w.player.x, w.player.y);
  const key = chunkKey(cx, cy);
  const block = e.cityBlocks.find((candidate) => candidate.key === key);
  if (e.lastLandmarkKey === key) return;

  e.lastLandmarkKey = key;
  if (!block?.landmark) return;

  const cue = block.landmark.kind === 'bridge'
    ? `${block.landmark.name} — crossing ahead`
    : `Entering ${block.landmark.name}`;
  pushAlert(w, cue);
}

function loadDungeonRoom(w: World, room: number, transition: 'enter' | 'exit' = 'exit') {
  const e = w.endless!;
  const p = w.player;
  // Re-anchor the movement-clamp center (clampToArena/arenaWallBounds read
  // dungeonCenterX/Y) to match wherever this room's geometry is about to be
  // placed below -- otherwise room 2+ centers its exit on the player's
  // drifted position while the clamp still confines them to room 1's box,
  // and the exit renders outside the reachable area.
  e.dungeonCenterX = p.x;
  e.dungeonCenterY = p.y;
  resolvePotholes(w);
  e.dungeonRoom = room;
  const era = DUNGEON_ERAS[e.dungeonEraIndex]!;
  e.dungeonBounds = { ...era.bounds };

  // Place dungeon obstacles in world space, centred on the entry point.
   w.obstacles = era.obstacles.filter((obs) => obs.kind !== 'pothole').map((obs) => ({
    x: p.x + obs.x,
    y: p.y + obs.y,
    w: obs.w,
    h: obs.h,
  }));
   w.breakables = era.obstacles.filter((obs) => obs.kind !== 'pothole').map((obs) => createBreakable(w, {
    ...obs,
    x: p.x + obs.x,
    y: p.y + obs.y,
   }));
   w.potholes = era.obstacles.filter((obs) => obs.kind === 'pothole').map((obs) => createPothole(w, {
     ...obs,
     x: p.x + obs.x,
     y: p.y + obs.y,
   }));
  w.fluids = [];
  w.obstacleGridDirty = true;

  // Exit doorway on the far side of the room.
  e.exitZone = {
    x: p.x + era.bounds.w / 2 - 40,
    y: p.y,
    w: 44,
    h: 64,
  };

  w.enemies = w.enemies.filter((en) => en.dying);
  w.corpses = [];
  w.pickups = [];
  w.projectiles = [];

  if (room === 3) {
    const boss = getEnemy('the-sire');
    spawnEnemy(w, boss, (1000 / boss.hp) * w.level, { x: p.x + 30, y: p.y });
    e.dungeonChest = { x: p.x + era.bounds.w / 2 - 92, y: p.y, unlocked: false, opened: false };
    pushAlert(w, `FINAL ROOM — ${boss.name} level ${w.level}`);
  } else {
    pushAlert(w, `${era.name} — room ${room} of 3`);
  }
  e.pendingTransition = transition;
  w.shake = Math.max(w.shake, 10);
}

function enterDungeon(w: World) {
  const e = w.endless!;
  e.walkInBuildingId = null;
  e.buildingLabel = '';
  e.streetReturnX = w.player.x;
  e.streetReturnY = w.player.y;
  e.dungeonDepth += 1;
  e.dungeonRoom = 1;
  e.dungeonBossDefeated = false;
  e.dungeonChest = null;
  const themeBands = getEndlessBandsForTheme(w.area.endlessTheme);
  const bandIndex = themeBands.findIndex((band) => band.id === e.currentBandId);
  e.dungeonEraIndex = (e.dungeonDepth - 1 + Math.max(0, bandIndex) * 2) % DUNGEON_ERAS.length;
  e.inDungeon = true;
  loadDungeonRoom(w, 1, 'enter');
}

function enterBuilding(w: World, door: EndlessState['buildingEntrances'][number]) {
  const e = w.endless!;
  const building = e.buildings.find((candidate) => candidate.id === door.buildingId);
  const prefab = getBuildingPrefab(door.prefabId as BuildingPrefabId);
  if (!building) return;

  resolvePotholes(w);
  e.buildingReturnX = door.returnX;
  e.buildingReturnY = door.returnY;
  e.buildingCenterX = building.x;
  e.buildingCenterY = building.y;
  e.dungeonCenterX = building.x;
  e.dungeonCenterY = building.y;
  e.buildingLabel = prefab.name;
  e.buildingPrefabId = prefab.id;
  e.inBuilding = true;
  e.dungeonBounds = { ...prefab.interiorBounds };

  const exitOffset = Math.max(22, Math.min(prefab.interiorBounds.w, prefab.interiorBounds.h) / 2 - 24);
  const exitX = building.x + (door.doorSide === 'west' ? -exitOffset : door.doorSide === 'east' ? exitOffset : 0);
  const exitY = building.y + (door.doorSide === 'north' ? -exitOffset : door.doorSide === 'south' ? exitOffset : 0);
  e.exitZone = { x: exitX, y: exitY, w: 52, h: 42 };

  const interiorShell = buildingWallObstacles({
    x: building.x,
    y: building.y,
    w: prefab.interiorBounds.w,
    h: prefab.interiorBounds.h,
    doorX: building.x,
    doorY: building.y,
    doorSide: door.doorSide,
  });
  const interiorProps = prefab.interiorProps.map((obs) => ({
    ...obs,
    x: building.x + obs.x,
    y: building.y + obs.y,
  }));
  w.obstacles = [...interiorShell, ...interiorProps];
  w.breakables = [...interiorShell, ...interiorProps].map((obs) => createBreakable(w, { ...obs, kind: obs.kind }));
  w.obstacleGridDirty = true;
  w.potholes = [];
  w.fluids = [];
  w.enemies = w.enemies.filter((en) => en.dying);
  w.corpses = [];
  w.pickups = [];
  w.projectiles = [];
  w.player.x = exitX + (door.doorSide === 'west' ? 28 : door.doorSide === 'east' ? -28 : 0);
  w.player.y = exitY + (door.doorSide === 'north' ? 28 : door.doorSide === 'south' ? -28 : 0);
  w.player.vx = 0;
  w.player.vy = 0;
  e.pendingTransition = 'enter';
  pushAlert(w, `${prefab.name} — inside`);
}

function exitDungeon(w: World) {
  const e = w.endless!;

  if (e.inBuilding) {
    w.player.x = e.buildingReturnX;
    w.player.y = e.buildingReturnY;
    w.player.vx = 0;
    w.player.vy = 0;
    e.inBuilding = false;
    e.buildingPrefabId = null;
    e.buildingLabel = '';
    e.exitZone = null;
    restoreStreetObstacles(w);
    e.pendingTransition = 'exit';
    pushAlert(w, 'Back on the block');
    return;
  }

  if (e.dungeonRoom < 3) {
    loadDungeonRoom(w, e.dungeonRoom + 1);
    return;
  }

  // Return player to just past the entry point so they won't re-trigger.
  w.player.x = e.streetReturnX - 90;
  w.player.y = e.streetReturnY;
  w.player.vx = 0;
  w.player.vy = 0;

  restoreStreetObstacles(w);

  e.inDungeon = false;
  e.dungeonRoom = 0;
  e.dungeonChest = null;
  e.exitZone = null;
  w.enemies = w.enemies.filter((en) => en.dying);
  w.corpses = [];
  w.pickups = [];
  w.projectiles = [];
  e.pendingTransition = 'exit';
  pushAlert(w, 'Back on the block');
  w.shake = Math.max(w.shake, 8);
}

function restoreStreetObstacles(w: World) {
  const e = w.endless!;
  resolvePotholes(w);
  w.obstacles = [];
  w.breakables = [];
  w.potholes = [];
  w.fluids = [];
  for (const obsArr of e.chunkObstacles.values()) {
    for (const o of obsArr) {
      if (o.kind === 'pothole') w.potholes.push(createPothole(w, { ...o, kind: 'pothole' }));
      else {
        w.obstacles.push(o);
        w.breakables.push(createBreakable(w, { ...o, kind: o.kind ?? 'crate' }));
      }
    }
  }
  w.obstacleGridDirty = true;
}

function updateEndlessDungeon(w: World) {
  const e = w.endless!;
  const p = w.player;

  if (!e.inDungeon && !e.inBuilding) {
    if (e.buildingEntryStyle === 'seamless') {
      const occupied = e.buildings.find((building) =>
        Math.abs(p.x - building.x) < building.w / 2 - p.radius &&
        Math.abs(p.y - building.y) < building.h / 2 - p.radius,
      );
      e.walkInBuildingId = occupied?.id ?? null;
      e.buildingLabel = occupied?.name ?? '';
      if (occupied) {
        if (occupied.supplyKind && !e.claimedBuildingSupplies.has(occupied.id) &&
          (occupied.supplyKind !== 'health' || p.hp < p.maxHp)) {
          const supply = buildingSupplyPoint(occupied);
          if (Math.hypot(p.x - supply.x, p.y - supply.y) < p.radius + 18) {
            e.claimedBuildingSupplies.add(occupied.id);
            w.pickups.push({
              uid: uid(w),
              kind: occupied.supplyKind,
              x: supply.x,
              y: supply.y,
              vx: 0,
              vy: 0,
              value: occupied.supplyKind === 'health' ? 16 : occupied.supplyKind === 'cred' ? 12 : 1,
              bornAt: w.now,
            });
            pushAlert(w, `${occupied.name} supply found`);
          }
        }
        return;
      }
    } else {
      for (const door of e.buildingEntrances) {
        if (
          Math.abs(p.x - door.x) < door.w / 2 + p.radius &&
          Math.abs(p.y - door.y) < door.h / 2 + p.radius
        ) {
          enterBuilding(w, door);
          return;
        }
      }
    }
    for (const entrance of e.dungeonEntrances) {
      const hw = entrance.w / 2;
      const hh = entrance.h / 2;
      if (
        Math.abs(p.x - entrance.x) < hw + p.radius &&
        Math.abs(p.y - entrance.y) < hh + p.radius
      ) {
        e.consumedEntranceChunks.add(entrance.chunkKey);
        e.dungeonEntrances = e.dungeonEntrances.filter((en) => en !== entrance);
        enterDungeon(w);
        return;
      }
    }
  } else {
    const exit = e.exitZone;
    if (exit) {
      const hw = exit.w / 2;
      const hh = exit.h / 2;
      if (
        Math.abs(p.x - exit.x) < hw + p.radius &&
        Math.abs(p.y - exit.y) < hh + p.radius
      ) {
        exitDungeon(w);
        return;
      }
    }
    const chest = e.dungeonChest;
    if (e.inDungeon && chest?.unlocked && !chest.opened &&
      Math.hypot(p.x - chest.x, p.y - chest.y) < 34 + p.radius) {
      chest.opened = true;
      for (let i = 0; i < 3; i += 1) {
        const prize = rollPrize(w.rng, w.character.lokPetCollector?.lokPetPrizeWeightMultiplier);
        w.pendingReel.push(prize);
      }
      w.lootBoxesOpened += 1;
      const depthBonus = 10 + e.dungeonDepth * 8;
      w.cred += depthBonus;
      pushAlert(w, 'Chest opened — 3 rewards waiting');
      pushAlert(w, `Depth bonus +${depthBonus} cred`);
      spawnParticles(w, chest.x, chest.y, '#ffd166', 24, 150);
    }
  }
}

const ENDLESS_ENEMY_POOLS: string[][] = [
  ['nightcrawler'],
  ['nightcrawler', 'neon-leech'],
  ['nightcrawler', 'neon-leech', 'ash-wisp'],
  ['neon-leech', 'ash-wisp', 'bloodhound'],
  ['ash-wisp', 'bloodhound', 'crypt-spitter'],
  ['bloodhound', 'crypt-spitter', 'belfry-bat'],
  ['crypt-spitter', 'belfry-bat', 'corner-cutter', 'bridge-lookout'],
  ['belfry-bat', 'crypt-bouncer', 'lightless-prowler', 'river-wraith'],
  ['bass-bruiser', 'bridge-lookout', 'river-wraith', 'lightless-prowler'],
];

/** Fixed cadence for the enemy-burst "surge" event -- deliberately not
 * tier-scaled, so its frequency can't run away as tier climbs. */
const SURGE_CYCLE_SEC = 20;
const ELITE_ROTATION = ['crypt-bouncer', 'smoke-horn'];

function updateEndlessSpawning(w: World, dt: number) {
  const e = w.endless!;
  const tier = endlessDiffTier(e);
  const contractSpawnMultiplier = w.challenges.reduce((multiplier, challenge) => multiplier * challenge.enemySpawnMultiplier, 1);
  const nightMult = nightDifficultyMult(w.cycle.phase);
  // Automatic/environmental multipliers (tier, night) stay inside this cap
  // per endless-mode-engine.md. modifierSpawnMult is folded in here to match
  // how w.challenges' own enemySpawnMultiplier is already capped alongside
  // it -- but modifierHpMult is deliberately NOT added to the hp cap below:
  // w.challenges' enemyHealthMultiplier already stacks on top of this hp cap
  // uncapped (inside spawnEnemy), and run modifiers are the same kind of
  // player-opted-in multiplier as challenges, not an automatic one. Adding
  // it here would also double-apply it, since spawnEnemy applies it too.
  const spawnRateCap = w.modifiers.millionHordeMode ? 24 : w.modifiers.unleashedMode ? 12 : 3.2;
  const spawnRate = Math.min(spawnRateCap, (0.8 + tier * 0.2) * nightMult * contractSpawnMultiplier * modifierSpawnMult(w));
  const hpMult = Math.min(1.7, (1 + tier * 0.07) * nightMult * w.cardEffects.enemyHpMult);

  const bandPool = getEndlessBandById(e.currentBandId, w.area.endlessTheme)?.enemyPool;
  const pool = bandPool?.length
    ? bandPool
    : ENDLESS_ENEMY_POOLS[Math.min(tier, ENDLESS_ENEMY_POOLS.length - 1)]!;

  e.spawnBudget += spawnRate * dt;
  while (e.spawnBudget >= 1) {
    e.spawnBudget -= 1;
    const enemyId = pool[Math.floor(w.rng() * pool.length)]!;
    if (w.hordeField) {
      if (w.hordeFedThisStep < HORDE_FEED_BUDGET_PER_STEP) feedHorde(w, getEnemy(enemyId), hpMult, MILLION_HORDE_REPRESENTATION_PER_SPAWN);
    } else {
      spawnEnemy(w, getEnemy(enemyId), hpMult);
    }
  }

  // Periodic multi-enemy surge -- the "wave" endless mode is otherwise
  // missing next to authored timed-area bursts. Fixed cadence, bounded
  // burst size; spawnEnemy's own MAX_ENEMIES guard keeps it in check.
  if (w.time > 0 && Math.floor((w.time - dt) / SURGE_CYCLE_SEC) < Math.floor(w.time / SURGE_CYCLE_SEC)) {
    const surgeCount = 4 + Math.floor(w.rng() * 3);
    for (let i = 0; i < surgeCount; i += 1) {
      const enemyId = pool[Math.floor(w.rng() * pool.length)]!;
      spawnEnemy(w, getEnemy(enemyId), hpMult);
    }
    pushAlert(w, 'Surge incoming');
  }

  // Periodic elite wave at higher tiers.
  if (tier >= 5) {
    const bossCycle = Math.max(30, 60 - tier * 2);
    if (w.time > 0 && Math.floor((w.time - dt) / bossCycle) < Math.floor(w.time / bossCycle)) {
      const eliteId = ELITE_ROTATION[Math.floor(w.time / bossCycle) % ELITE_ROTATION.length]!;
      spawnEnemy(w, getEnemy(eliteId), hpMult * 1.4);
      pushAlert(w, 'Elite incoming');
    }
  }
}

/* ------------------------------------------------------------------ */
/* Music reactivity                                                    */
/* ------------------------------------------------------------------ */

/** Below this confidence the detected grid is too shaky to drive gameplay. */
export const BEAT_TRUST_THRESHOLD = 0.35;
/** Half-width of the on-beat crit window, in milliseconds. */
export const ON_BEAT_WINDOW_MS = 90;
/** Damage multiplier granted for landing a hit on the beat. */
export const ON_BEAT_CRIT_MULT = 1.5;

/**
 * Advances the decaying envelopes the reaction system reads. Edge-triggered
 * sources retrigger here, once per rendered frame, so a frame that runs
 * several fixed substeps still only fires one pulse.
 */
function updateAudioState(w: World, frame: AudioFrame, dt: number) {
  w.audio = frame;

  if (frame.beatIndex > w.lastBeatIndex) {
    w.beatPulse = 1;
    if (frame.downbeat) w.downbeatPulse = 1;
    w.lastBeatIndex = frame.beatIndex;
  } else if (frame.beatIndex < w.lastBeatIndex) {
    // The source restarted (new track, transport rewind).
    w.lastBeatIndex = frame.beatIndex;
  }
  if (frame.onset) w.onsetPulse = 1;

  // ~200ms to fall away; fast enough to read as a hit, slow enough to see.
  const decay = Math.exp(-dt / 0.2);
  w.beatPulse *= decay;
  w.downbeatPulse *= decay;
  w.onsetPulse *= decay;
}

/** The envelope bundle the reaction helpers take. */
function audioPulses(w: World) {
  return { beat: w.beatPulse, downbeat: w.downbeatPulse, onset: w.onsetPulse };
}

/**
 * Multiplier a def's `react` list applies to one target right now. Content
 * declares the reaction; this is the only place the loop consults it.
 */
export function musicMultiplier(
  w: World,
  reactions: readonly BeatReaction[] | undefined,
  target: ReactionTarget,
): number {
  if (!reactions || w.audio.source === 'none') return 1;
  return reactionMultiplier(reactions, target, w.audio, audioPulses(w));
}

/**
 * True when the world clock sits inside the on-beat window. Used for the crit
 * bonus. When the tempo estimate is not trustworthy this returns false and the
 * caller falls back to the normal crit roll, so a badly analysed track never
 * silently penalises the player.
 */
export function isOnBeat(w: World): boolean {
  if (w.audio.source === 'none' || w.audio.confidence < BEAT_TRUST_THRESHOLD) return false;
  return msFromNearestBeat(w.audio) <= ON_BEAT_WINDOW_MS;
}

/* ------------------------------------------------------------------ */
/* Main step                                                           */
/* ------------------------------------------------------------------ */

export interface StepInput {
  moveX: number;
  moveY: number;
  ultimate: boolean;
  interact?: boolean;
  /**
   * The music frame for this rendered frame. Optional so tests and any caller
   * that does not care about audio can omit it and get silence.
   */
  audio?: AudioFrame;
  /**
   * LokSurvivorArena: one entry per `World.guests[i]`, local-device or
   * network in origin -- the engine doesn't care which. Missing entries (or
   * a missing array entirely) just mean "no input this frame," same as
   * `moveX`/`moveY` defaulting to 0 would.
   */
  guestInputs?: Array<{ moveX: number; moveY: number }>;
}

function updateThreatEvents(w: World, dt: number) {
  const events = w.threatCalibrations?.activeEvents;
  if (!events || events.length === 0 || !w.threatEventTimers) return;
  const timers = w.threatEventTimers;

  // 1. EMP Storm: Periodic lightning strike discharges that blast nearby enemies
  if (events.includes('emp-storm') && w.now >= timers.nextEmpAt) {
    timers.nextEmpAt = w.now + randRange(w.rng, 7000, 11000);
    const targetX = w.player.x + randRange(w.rng, -180, 180);
    const targetY = w.player.y + randRange(w.rng, -180, 180);
    w.effects.push({
      uid: uid(w), kind: 'spark', x: targetX, y: targetY, radius: 95, angle: 0, spread: 0,
      bornAt: w.now, expiresAt: w.now + 280, color: '#38bdf8', damage: 0, impactIntensity: 0,
      hitUids: new Set(), followPlayer: false,
    });
    spawnParticles(w, targetX, targetY, '#38bdf8', 16, 120);
    pushSfx(w, 'bossWarning');
    w.shake = Math.max(w.shake, 8);
    forEachNearby(w, targetX, targetY, 95, (enemy) => {
      damageEnemy(w, enemy, 35, 2, targetX, targetY, 'shock');
    });
  }

  // 2. Gravity Anomaly: Creates an implosion point drawing in surrounding enemies & drops
  if (events.includes('gravity-anomaly') && w.now >= timers.nextGravityAt) {
    timers.nextGravityAt = w.now + randRange(w.rng, 12000, 16000);
    const gX = w.player.x + randRange(w.rng, -150, 150);
    const gY = w.player.y + randRange(w.rng, -150, 150);
    w.effects.push({
      uid: uid(w), kind: 'nova', x: gX, y: gY, radius: 140, angle: 0, spread: 0,
      bornAt: w.now, expiresAt: w.now + 450, color: '#a855f7', damage: 0, impactIntensity: 0,
      hitUids: new Set(), followPlayer: false,
    });
    spawnParticles(w, gX, gY, '#c084fc', 20, 80);
    pushAlert(w, 'GRAVITY ANOMALY');
    pushSfx(w, 'ultimate');
    forEachNearby(w, gX, gY, 180, (enemy) => {
      const edx = gX - enemy.x;
      const edy = gY - enemy.y;
      const elen = Math.hypot(edx, edy) || 1;
      enemy.kx += (edx / elen) * 110;
      enemy.ky += (edy / elen) * 110;
    });
  }

  // 3. Glitch Surge: Visual static pulses across the field, increasing speed and crit
  if (events.includes('glitch-surge')) {
    if (w.now >= timers.nextGlitchAt) {
      timers.nextGlitchAt = w.now + randRange(w.rng, 16000, 22000);
      timers.glitchActiveUntil = w.now + 4000;
      pushAlert(w, 'GLITCH SURGE ACTIVE');
      pushSfx(w, 'waveStart');
      w.shake = Math.max(w.shake, 6);
    }
    if (w.now < timers.glitchActiveUntil) {
      if (w.rng() < 0.3) {
        spawnParticles(w, w.player.x + randRange(w.rng, -120, 120), w.player.y + randRange(w.rng, -120, 120), '#ec4899', 2, 40);
      }
    }
  }

  // 4. Solar Flare: Periodic flash incinerating minor enemy projectiles
  if (events.includes('solar-flare') && w.now >= timers.nextSolarAt) {
    timers.nextSolarAt = w.now + randRange(w.rng, 18000, 24000);
    pushAlert(w, 'SOLAR FLARE BURST');
    pushSfx(w, 'bossKill');
    w.effects.push({
      uid: uid(w), kind: 'nova', x: w.player.x, y: w.player.y, radius: 320, angle: 0, spread: 0,
      bornAt: w.now, expiresAt: w.now + 350, color: '#f59e0b', damage: 0, impactIntensity: 0,
      hitUids: new Set(), followPlayer: false,
    });
    spawnParticles(w, w.player.x, w.player.y, '#f59e0b', 24, 180);
    for (let pi = w.projectiles.length - 1; pi >= 0; pi -= 1) {
      const proj = w.projectiles[pi]!;
      if (!proj.fromPlayer) {
        spawnParticles(w, proj.x, proj.y, '#fbbf24', 4, 30);
        w.projectiles.splice(pi, 1);
      }
    }
  }
}

function updateLlamaMamaPassive(w: World) {
  if (w.character.id !== 'llama-mama') return;
  const p = w.player;
  if (p.hp > 0 && p.hp / p.maxHp <= 0.24 && !w.llamaMamaEnraged) {
    w.llamaMamaEnraged = true;
    w.llamaMamaRageUntil = w.now + 14000;
    pushAlert(w, "WE'RE OVER IT! PERIOD!");
    pushSfx(w, 'ultimate');
    w.shake = Math.max(w.shake, 14);
    spawnParticles(w, p.x, p.y, '#ff4500', 30, 220);
  }

  if (w.llamaMamaRageUntil && w.now < w.llamaMamaRageUntil) {
    if (!w.llamaMamaLastBlastAt || w.now - w.llamaMamaLastBlastAt >= 320) {
      w.llamaMamaLastBlastAt = w.now;
      const radius = 240 * areaMult(w);
      const blastDamage = 28 * damageMult(w);
      novaDamage(w, p.x, p.y, radius, blastDamage, 3, 'burn');
      damageBreakable(w, p.x, p.y, radius, blastDamage, 3, p.x, p.y);
      w.effects.push({
        uid: uid(w),
        kind: 'wave',
        x: p.x,
        y: p.y,
        radius,
        angle: 0,
        spread: Math.PI * 2,
        bornAt: w.now,
        expiresAt: w.now + 320,
        color: '#ff4500',
        damage: 0,
        impactIntensity: 0,
        hitUids: new Set(),
        followPlayer: true,
      });
      spawnParticles(w, p.x, p.y, '#ff7700', 8, 140);
    }
  } else if (w.llamaMamaRageUntil && w.now >= w.llamaMamaRageUntil) {
    if (p.hp / p.maxHp > 0.24) {
      w.llamaMamaEnraged = false;
    }
  }
}

export function nearbyMapInteractable(w: World) {
  const relays = w.area.mapInteractables?.filter((entry) => entry.kind === 'relay') ?? [];
  return (w.area.mapInteractables ?? [])
    .filter((entry) => entry.kind !== 'root-anchor' && !w.mapActivated.has(entry.id))
    .filter((entry) => entry.kind !== 'plate' || relays.every((relay) => w.mapActivated.has(relay.id)))
    .filter((entry) => dist2(w.player.x, w.player.y, entry.x, entry.y) <= 92 * 92)
    .sort((a, b) => dist2(w.player.x, w.player.y, a.x, a.y) - dist2(w.player.x, w.player.y, b.x, b.y))[0] ?? null;
}

export function interactWithMap(w: World): boolean {
  const entry = nearbyMapInteractable(w);
  if (!entry) return false;
  w.mapActivated.add(entry.id);
  if (entry.kind === 'relay') {
    pushAlert(w, 'Relay restored');
    pushSfx(w, 'pickupCred');
    const relays = w.area.mapInteractables?.filter((candidate) => candidate.kind === 'relay') ?? [];
    if (relays.every((relay) => w.mapActivated.has(relay.id))) {
      const gate = w.breakables.find((prop) => prop.kind === 'map-prop' && prop.artAssetId === 'barricade' && Math.abs(prop.x) < 20 && Math.abs(prop.y + 490) < 20);
      if (gate && !gate.broken) { gate.broken = true; gate.brokenAt = w.now; syncObstacleAabbs(w); }
      pushAlert(w, 'Floodline shortcut opened');
    }
  } else if (entry.kind === 'cache') {
    w.pickups.push(
      { uid: uid(w), kind: 'health', x: entry.x - 25, y: entry.y + 38, vx: 0, vy: 0, value: 25, bornAt: w.now },
      { uid: uid(w), kind: 'cred', x: entry.x + 25, y: entry.y + 38, vx: 0, vy: 0, value: 45, bornAt: w.now },
    );
    pushAlert(w, 'Transit cache opened');
    pushSfx(w, 'lootBox');
  } else if (entry.kind === 'plate') {
    w.mapFindIds.add('breach-616-plate');
    pushAlert(w, 'Breach 616 theme found');
    pushSfx(w, 'lootBox');
  } else if (entry.kind === 'arcade-box') {
    // Spawns every Neon Arcade run, so it stays reachable on return runs.
    w.mapFindIds.add('arcade-box');
    pushAlert(w, 'Arcade Box picked up');
    pushSfx(w, 'lootBox');
  } else if (entry.kind === 'coil') {
    w.mapFindIds.add('transit-coil-found');
    const def = WEAPONS_BY_ID['catenary-harpoon'];
    if (def && !w.weapons.some((weapon) => weapon.def.id === def.id)) w.weapons.push({ def, level: 1, count: 1, readyAt: w.now + 300 });
    pushAlert(w, 'Catenary Harpoon acquired');
    pushSfx(w, 'lootBox');
  }
  return true;
}

function updateMapAnchors(w: World) {
  for (const entry of w.area.mapInteractables ?? []) {
    if (entry.kind !== 'root-anchor' || w.mapActivated.has(entry.id)) continue;
    const anchor = w.breakables.find((prop) => prop.artAssetId === 'node-pylon' && Math.abs(prop.x - entry.x) < 8 && Math.abs(prop.y - entry.y) < 8);
    if (anchor?.broken) {
      w.mapActivated.add(entry.id);
      pushAlert(w, 'Root anchor destroyed');
      pushSfx(w, 'pickupCred');
    }
  }
}

export function stepWorld(w: World, dtSeconds: number, input: StepInput) {
  if (w.outcome !== 'running') return;

  const dt = Math.min(dtSeconds, 1 / 30);
  w.time += dt;
  w.now += dt * 1000;
  updateQuirkSurge(w);
  updateRunEvents(w);
  w.cycle.phase = (w.cycle.phase + (dt * 1000) / w.cycle.cycleMs) % 1;

  updateAudioState(w, input.audio ?? SILENT_FRAME, dt);
  rebuildObstacleGrid(w);

  if (
    w.firstNightChapter &&
    !w.firstNightBeatTriggered &&
    w.time >= w.firstNightChapter.beatAtSec
  ) {
    w.firstNightBeatTriggered = true;
    w.firstNightBeatTriggeredAt = w.now;
    pushAlert(w, `${w.firstNightChapter.beatTitle} — ${w.firstNightChapter.beatText}`);
  }

  if (input.ultimate) activateUltimate(w);

  updatePlayer(w, dt, input.moveX, input.moveY);
  if (input.interact) interactWithMap(w);
  if (w.arenaMode) {
    for (let i = 0; i < w.guests.length; i += 1) {
      const gi = input.guestInputs?.[i];
      updateGuest(w, dt, gi?.moveX ?? 0, gi?.moveY ?? 0, w.guests[i]!);
    }
  }
  // A heartbeat, not a per-frame alarm: `shouldPlayCue`'s throttle (see
  // sfxCues.ts's MIN_RETRIGGER_MS) turns this plain per-frame condition into
  // a slow pulse rather than a constant tone while low.
  if (w.outcome === 'running' && w.player.hp > 0 && w.player.hp <= w.player.maxHp * 0.25) {
    pushSfx(w, 'lowHealth');
  }
  if (w.now >= w.nextPlayerTrailAt) {
    w.playerTrail.push({ x: w.player.x, y: w.player.y, at: w.now });
    w.nextPlayerTrailAt = w.now + 100;
    while (w.playerTrail.length > 0 && w.now - w.playerTrail[0]!.at > 2800) w.playerTrail.shift();
  }
  updateStealth(w);
  updateLlamaMamaPassive(w);
  updateDistrictIncursion(w, dt);

  w.hordeFedThisStep = 0;
  if (w.area.endless && w.endless) {
    updateEndlessChunks(w);
    updateRings(w, dt);
    updateStreetEvents(w);
    updateEndlessRoute(w);
    updateEndlessBandHazard(w);
    updateEndlessLandmarkCue(w);
    updateEndlessDungeon(w);
    updateEndlessSpawning(w, dt);
  } else {
    updateSpawning(w, dt);
  }
  updateHorde(w);

  updateStatusEffects(w);
  updatePlayerConeEffects(w);
  updateAmbient(w, dt);
  updateWalkAlong(w, dt);
  updateLokBots(w, dt);
  updateTwists(w, dt);
  updateLokPets(w, dt);
  updateFollowers(w, dt);
  updateStormCloud(w, dt);
  updateWheelSpin(w);
  updateDirector(w);
  updateRunningMan(w);
  updateRawDataBreakage(w, dt);
  updateEnemies(w, dt);
  updateArchiveCombat(w);
  updateRoamingDetectors(w, dt);
  updateBreakables(w, dt);
  updateMapAnchors(w);
  updateFluids(w);
  updateDustMites(w, dt);
  updateBubbleWash(w, dt);
  updateThreatEvents(w, dt);
  // Runs after enemies/breakables so objectives read this frame's state.
  updateCapturePriming(w);
  updateFog(w);
  updateBeacons(w, dt);
  updateMission(w, dt);

  // Weapon cadence.
  syncWeaponMilestones(w);
  updateOrbiters(w, dt);
  for (const weapon of w.weapons) {
    if (weapon.def.kind === 'orbit') continue;
    if (w.now >= weapon.readyAt) {
      fireWeapon(w, weapon);
      weapon.readyAt = w.now + Math.max(70, weapon.def.cooldownMs * cooldownMult(w));
    }
  }

  updateProjectiles(w, dt);
  updateEffects(w);
  updateMeteors(w);
  updateDashSkill(w);
  updatePotholes(w);
  updateRumorPulses(w);
  updatePickups(w, dt);
  updateAmbientDrops(w);
  updateObjectives(w);
  updateParticles(w, dt);
  updateRescue(w, dt);

  // Camera lags slightly behind and leads the direction of travel. In arena
  // mode this leads off the centroid of every player sharing the screen
  // instead of just the host, so everyone stays in frame.
  let targetX = w.player.x + w.player.vx * 0.12;
  let targetY = w.player.y + w.player.vy * 0.12;
  if (w.arenaMode && w.guests.length > 0) {
    let sumX = targetX;
    let sumY = targetY;
    for (const guest of w.guests) {
      sumX += guest.x + guest.vx * 0.12;
      sumY += guest.y + guest.vy * 0.12;
    }
    const count = w.guests.length + 1;
    targetX = sumX / count;
    targetY = sumY / count;
  }
  const follow = 1 - Math.pow(0.0001, dt);
  w.camera.x += (targetX - w.camera.x) * follow;
  w.camera.y += (targetY - w.camera.y) * follow;
  w.shake *= Math.pow(0.02, dt);
  if (w.shake < 0.2) w.shake = 0;

  // Time-based clear (timed areas only — endless runs end via "head home").
  // `infiniteMode` also skips this: the run only ends by death or abort.
  if (!w.area.endless && !w.modifiers.infiniteMode && w.time >= w.area.durationSec && w.outcome === 'running') {
    w.outcome = 'cleared';
  }
}

/* ------------------------------------------------------------------ */
/* Read models                                                         */
/* ------------------------------------------------------------------ */

export function hudSnapshot(w: World): HudSnapshot {
  const ultRemaining = Math.max(0, w.ultReadyAt - w.now);
  const ultTotal = w.character.ultimate.cooldownMs * w.ultCooldownMult;
  const pressureSystems = w.area.id === 'rapid-pressure-rooms'
    ? w.breakables.filter((prop) => ['digi-arch', 'data-pipe', 'pressure-door'].includes(prop.kind))
    : [];
  const pressureRescue = pressureSystems.length > 0
    ? {
      integrityPct: Math.round(
        pressureSystems.reduce((total, prop) => total + (prop.broken ? 0 : 1 - prop.rawDataBreakage), 0)
        / pressureSystems.length * 100,
      ),
      exposedSystems: pressureSystems.filter((prop) => !prop.broken).length,
      criticalSystems: pressureSystems.filter((prop) => prop.broken || prop.rawDataBreakage >= 0.7).length,
    }
    : undefined;
  const e = w.endless;
  const effectCounts = new Map<string, number>();
  for (const enemy of w.enemies) {
    for (const effect of enemy.activeEffects) {
      effectCounts.set(effect.id, (effectCounts.get(effect.id) ?? 0) + 1);
    }
  }
  return {
    hp: Math.max(0, Math.round(w.player.hp)),
    maxHp: Math.round(w.player.maxHp),
    level: w.level,
    xp: Math.round(w.xp),
    xpToNext: Math.round(w.xpToNext),
    rerollsRemaining: w.rerollsRemaining,
    elapsedSec: w.time,
    durationSec: w.area.durationSec,
    kills: w.kills,
    millionHorde: w.millionHorde
      ? {
          population: (w.hordeField?.count ?? 0) + w.enemies.filter((enemy) => !enemy.dying).length,
          peakPopulation: w.millionHorde.peakPopulation,
          defeatedPopulation: w.millionHorde.defeatedPopulation,
          liveActors: w.enemies.length,
        }
      : undefined,
    cred: w.cred,
    ultimateReadyPct: ultTotal <= 0 ? 100 : clamp(100 - (ultRemaining / ultTotal) * 100, 0, 100),
    callIn: w.callIns.roster.length > 0
      ? {
          name: ALLIES_BY_ID[w.callIns.roster[w.callIns.index]!]?.name ?? '',
          label: CALL_INS[w.callIns.roster[w.callIns.index]!]?.label ?? '',
          readyPct: clamp(100 - (Math.max(0, w.callIns.readyAt - w.now) / CALL_IN_COOLDOWN_MS) * 100, 0, 100),
        }
      : undefined,
    dashReadyPct: clamp(100 - (Math.max(0, w.player.dashReadyAt - w.now) / DASH_COOLDOWN_MS) * 100, 0, 100),
    ultimateActive: w.now < w.ultActiveUntil,
    weaponLevel: w.weaponLevel,
    stormCloud: w.stormCloud ? { mode: w.stormCloud.mode, autoCycle: w.stormCloud.autoCycle } : undefined,
    hazardImmune: w.hazardImmune,
    loadout: {
      weapons: w.weapons.map((weapon) => ({ id: weapon.def.id, name: weapon.def.name, level: weapon.level, kind: weapon.def.kind, color: weapon.def.color })),
      passives: w.passives.map((passive) => ({ id: passive.def.id, name: passive.def.name, stacks: passive.stacks })),
    },
    alerts: w.alerts.map((a) => a.text),
    rescueAvailable: w.rescue.status === 'available' || w.rescue.status === 'freeing',
    rescueProgressPct: Math.round(w.rescue.progress * 100),
    rescueAllyName: w.rescue.allyId ? ALLIES_BY_ID[w.rescue.allyId]?.name : undefined,
    pressureRescue,
    lootBoxesOpened: w.lootBoxesOpened,
    lokPets: w.lokPets.map((pet) => ({
      uid: pet.uid,
      name: pet.name,
      family: pet.family,
      silhouette: pet.silhouette,
      rarity: pet.rarity,
      attackKind: pet.attackKind,
      element: pet.element,
      traitLabel: pet.traitLabel,
      health: pet.stats.health,
      damage: Math.round(pet.stats.damage),
      cooldownMs: pet.stats.cooldownMs,
      range: pet.stats.range,
      ghost: pet.ghost,
      ghostPct: pet.ghost ? 100 : clamp((w.now - pet.bornAt) / Math.max(1, pet.ghostAt - pet.bornAt) * 100, 0, 100),
      expiresInSec: Number.isFinite(pet.expiresAt) ? Math.max(0, Math.ceil((pet.expiresAt - w.now) / 1000)) : null,
      attackReadyInMs: Math.max(0, Math.ceil(pet.readyAt - w.now)),
      color: LOKPET_ELEMENT_COLORS[pet.element],
    })),
    activeEffects: [...effectCounts.entries()].map(([id, count]) => ({
      id,
      name: STATUS_EFFECTS_BY_ID[id]?.name ?? id,
      color: STATUS_EFFECTS_BY_ID[id]?.color ?? '#fff',
      count,
    })),
    episode: (() => {
      const snapshot = episodeSnapshot(w);
      return snapshot
        ? {
            id: snapshot.id,
            title: snapshot.title,
            label: snapshot.label,
            progress: snapshot.progress,
            target: snapshot.target,
            completed: snapshot.completed,
          }
        : undefined;
    })(),
    evolution: w.activeEvolution
      ? {
          id: w.activeEvolution.id,
          name: w.activeEvolution.name,
          identity: w.activeEvolution.identity,
          color: w.activeEvolution.color,
        }
      : undefined,
    relicWorkshop: {
      knownRelicIds: [...w.knownRelicIds],
      readyRecipeIds: RELIC_RECIPES
        .filter((recipe) => relicRecipeEligibility(w, recipe).eligible)
        .map((recipe) => recipe.id),
      activeRecipe: w.activeRelicRecipe
        ? {
            id: w.activeRelicRecipe.id,
            name: w.activeRelicRecipe.name,
            identity: w.activeRelicRecipe.identity,
            color: w.activeRelicRecipe.color,
          }
        : undefined,
    },
    crewRumor: w.activeCrewRumor &&
      (!w.rumorTriggered || w.rumorPantryAvailable || w.now - w.rumorTriggeredAt < HUD_STORY_BEAT_MS)
      ? (() => {
          const rumor = getCrewRumor(w.activeCrewRumor.rumorId);
          if (!rumor) return undefined;
          return {
            rumorId: rumor.id,
            name: rumor.name,
            icon: rumor.icon,
            effectLabel: rumor.effectLabel,
            triggered: w.rumorTriggered,
            ready: w.rumorPantryAvailable,
            outcome: w.rumorOutcome,
          };
        })()
      : undefined,
    // Shown only for a short window after it fires -- the same beat is
    // already announced transiently via `alerts`, so leaving this up for
    // the rest of the run would just duplicate that text permanently.
    firstNightBeat: w.firstNightChapter && w.firstNightBeatTriggered &&
      w.now - w.firstNightBeatTriggeredAt < HUD_STORY_BEAT_MS
      ? {
          chapter: w.firstNightChapter.chapter,
          title: w.firstNightChapter.beatTitle,
          text: w.firstNightChapter.beatText,
        }
      : undefined,
    // Live states (pending/warning/active) always show; a finished incursion
    // (complete/failed) is only shown briefly -- its outcome text already
    // went out via `alerts`, and "FAILED" sitting on screen for the rest of
    // the run reads as an ongoing problem rather than a resolved event.
    districtIncursion: w.districtIncursion &&
      (w.districtIncursion.phase !== 'complete' && w.districtIncursion.phase !== 'failed'
        || w.now - w.districtIncursion.endedAt < HUD_STORY_BEAT_MS)
      ? {
          id: w.districtIncursion.id,
          title: w.districtIncursion.title,
          landmark: w.districtIncursion.landmark,
          objectiveLabel: w.districtIncursion.objectiveLabel,
          phase: w.districtIncursion.phase,
          progress: Math.min(w.districtIncursion.target, Math.floor(w.districtIncursion.progress)),
          target: w.districtIncursion.target,
          accent: w.districtIncursion.accent,
          remainingSec: w.districtIncursion.phase === 'active'
            ? Math.max(0, Math.ceil((w.districtIncursion.endsAt - w.now) / 1000))
            : 0,
        }
      : undefined,
    wheelSpin: w.wheelSpin
      ? (() => {
          const tier = w.wheelSpin!.resultTierId ? getHordeSpinTier(w.wheelSpin!.resultTierId) : undefined;
          return {
            phase: w.wheelSpin!.phase,
            resultTierId: w.wheelSpin!.resultTierId,
            resultLabel: tier?.label,
            rewardCred: tier?.rewardCred ?? 0,
            rare: Boolean(tier?.rare),
            celebration: tier?.celebration ?? 'mild',
            secondsToNextSpin: w.wheelSpin!.phase === 'idle' ? Math.max(0, Math.ceil((w.wheelSpin!.nextSpinAt - w.now) / 1000)) : 0,
            activeRemainingSec: w.wheelSpin!.phase === 'active' ? Math.max(0, Math.ceil((w.wheelSpin!.activeEndsAt - w.now) / 1000)) : 0,
            colorFluctuation: w.wheelSpin!.colorFluctuation,
          };
        })()
      : undefined,
    objectives: w.objectives.map((o) => ({
      label: o.def.label,
      progress: Math.min(o.def.targetCount, Math.round(o.progress)),
      target: o.def.targetCount,
      completed: o.completed,
    })),
    endless: e
      ? {
          blocksWalked: Math.round(e.maxDistancePx / CHUNK_SIZE),
          distancePx: Math.round(e.maxDistancePx),
          dungeonDepth: e.dungeonDepth,
          inDungeon: e.inDungeon,
          dungeonRoom: e.dungeonRoom,
          dungeonBossDefeated: e.dungeonBossDefeated,
          dungeonChestUnlocked: Boolean(e.dungeonChest?.unlocked),
          dungeonChestOpened: Boolean(e.dungeonChest?.opened),
          dungeonEraName: e.dungeonEraIndex >= 0 && e.inDungeon
            ? (DUNGEON_ERAS[e.dungeonEraIndex]?.name ?? 'Unknown')
            : '',
          currentBandId: e.currentBandId,
          currentBandLabel: getEndlessBandById(e.currentBandId, w.area.endlessTheme)?.label ?? 'Unknown edge',
          currentBandAccent: getEndlessBandById(e.currentBandId, w.area.endlessTheme)?.accent ?? '#fff',
          riskLabel: getEndlessBandById(e.currentBandId, w.area.endlessTheme)?.riskLabel ?? '',
          hazardLabel: getEndlessBandById(e.currentBandId, w.area.endlessTheme)?.hazardLabel ?? '',
          routeEvent: e.routeEvent
            ? { ...e.routeEvent }
            : undefined,
          currentBlock: e.cityBlocks.find((block) => block.key === chunkKey(
            worldToChunkCoords(w.player.x, w.player.y).cx,
            worldToChunkCoords(w.player.x, w.player.y).cy,
          ))?.kind ?? 'street',
          currentDistrict: e.cityBlocks.find((block) => block.key === chunkKey(
            worldToChunkCoords(w.player.x, w.player.y).cx,
            worldToChunkCoords(w.player.x, w.player.y).cy,
          ))?.district ?? 'Unmapped district',
          inBuilding: e.inBuilding || Boolean(e.walkInBuildingId),
          buildingLabel: e.buildingLabel,
          playerX: w.player.x,
          playerY: w.player.y,
          cityBlocks: e.cityBlocks.map(({ x, y, w: width, h: height, kind, river, crossing, streetAxis, district, districtAccent, band, bandAccent, landmark }) => ({
            x, y, w: width, h: height, kind, river, crossing, streetAxis, district, districtAccent, band, bandAccent, landmark,
          })),
          riverSegments: [...e.riverSegments],
          buildingEntrances: e.buildingEntrances.map(({ x, y, label, prefabId, doorSide }) => ({ x, y, label, prefabId, doorSide })),
          buildings: e.buildings.map(({ id, prefabId, name, sign, accent, x, y, w: width, h: height, doorSide }) => ({
            id, prefabId, name, sign, accent, x, y, w: width, h: height, doorSide,
          })),
          nearbyEnemies: w.minimapEnemyRadar
            ? w.enemies.filter((enemy) => !enemy.dying).map((enemy) => ({ x: enemy.x, y: enemy.y }))
            : [],
          nearbyPickups: w.minimapLootSense
            ? w.pickups
                .filter((pickup) => pickup.kind !== 'xp' && pickup.kind !== 'sweep')
                .map((pickup) => ({ x: pickup.x, y: pickup.y, kind: pickup.kind }))
            : [],
          nearbyHazards: w.minimapHazardSense
            ? w.enemies
                .filter((enemy) => !enemy.dying && (enemy.telegraphUntil > w.now || enemy.specialUntil > w.now))
                .map((enemy) => ({ x: enemy.x, y: enemy.y, radius: enemy.specialRadius || enemy.radius * 3 }))
            : [],
        }
      : undefined,
  };
}

export function buildResult(w: World, utilityRewardMultiplier = 1): RunResult {
  const cleared = w.outcome === 'cleared';
  const survival = w.area.endless ? w.time : Math.min(w.time, w.area.durationSec);
  const bonus = cleared ? 120 : 0;
  const e = w.endless;
  const baseCred = w.cred + bonus + Math.floor(survival / 4);
  const challengeMultiplier = w.challenges.reduce((multiplier, challenge) => multiplier * challenge.rewardMultiplier, 1);
  const uncapped = Math.floor(baseCred * challengeMultiplier * utilityRewardMultiplier);
  const finalCred = w.area.coinMayhem ? Math.min(MAYHEM_RUN_CRED_CAP, uncapped) : uncapped;
  return {
    areaId: w.area.id,
    characterId: w.character.id,
    cleared,
    killedByEnemyId: cleared ? undefined : w.killedByEnemyId,
    // Sector Command: campaign credit follows the mission, never the run's
    // generic `cleared` -- surviving the clock is not completing objectives.
    missionId: w.mission?.def.id,
    missionComplete: w.mission ? w.mission.complete : undefined,
    survivedSec: survival,
    kills: w.kills,
    level: w.level,
    cred: finalCred,
    lokBotsTapped: w.lokBotTaps || undefined,
    killsByEnemy: { ...w.killsByEnemy },
    weaponKills: { ...w.weaponKills },
    killsByQuirk: { ...w.killsByQuirk },
    quirkEverywhereRun: w.enemyQuirks.everywhere.some((id) => !w.enemyQuirks.disabled.has(id)),
    quirkTakenRun: w.enemyQuirks.taken.size > 0,
    quirkSurgeSurvived: w.quirkSurgePhase === 2,
    runEventsSurvived: [...w.runEvents.survived],
    callInsUsed: w.callIns.used,
    rescuedAllyId: w.rescue.status === 'freed' ? w.rescue.allyId : undefined,
    discoveryId: w.area.discoveryId,
    neutrals: {
      survivedKindIds: [...new Set(w.ambient.filter((n) => n.diedAt === undefined).map((n) => n.kindId))],
      present: w.ambient.length + w.neutralsDied,
      died: w.neutralsDied,
      walkAlongKindId: w.walkAlong?.kindId ?? null,
      safeHaven: w.safeHaven,
    },
    mapFindIds: [...w.mapFindIds],
    newlyUnlockedCharacterIds: [],
    loadout: {
      weapons: w.weapons.map((weapon) => ({ id: weapon.def.id, name: weapon.def.name, level: weapon.level, kind: weapon.def.kind, color: weapon.def.color })),
      passives: w.passives.map((passive) => ({ id: passive.def.id, name: passive.def.name, stacks: passive.stacks })),
    },
    directorEncounterId: w.director.activeDirectorId ?? undefined,
    directorDefeated: w.director.victorious,
    lootBoxesOpened: w.lootBoxesOpened,
    openedPrizes: [...w.openedPrizes],
    cardPacksFound: [...w.cardPacksFound],
    lokPets: w.lokPetHistory.map((pet) => ({
      origin: pet.origin,
      roll: {
        name: pet.name, variantId: pet.variantId, family: pet.family, silhouette: pet.silhouette, palette: pet.palette,
        rarity: pet.rarity, rarityLabel: pet.rarityLabel, attackKind: pet.attackKind, element: pet.element,
        elementLabel: pet.elementLabel, description: pet.description, stats: { ...pet.stats }, traitLabel: pet.traitLabel,
      },
      name: pet.name,
      variantId: pet.variantId,
      family: pet.family,
      silhouette: pet.silhouette,
      palette: pet.palette,
      rarity: pet.rarity,
      rarityLabel: pet.rarityLabel,
      attackKind: pet.attackKind,
      element: pet.element,
      elementLabel: pet.elementLabel,
      traitLabel: pet.traitLabel,
      health: pet.stats.health,
      damage: Math.round(pet.stats.damage),
      cooldownMs: pet.stats.cooldownMs,
      range: pet.stats.range,
      ghosted: pet.ghost,
    })),
    lokPetDiscoveries: [],
    lootTokensGained: w.lootTokensGained,
    skeletonKeysGained: w.skeletonKeysGained,
    craftingMaterialsCollected: { ...w.craftingMaterialsCollected },
    completedObjectives: [...w.completedObjectives],
    episode: (() => {
      const snapshot = episodeSnapshot(w);
      return snapshot
        ? {
            id: snapshot.id,
            title: snapshot.title,
            objectiveLabel: snapshot.label,
            progress: snapshot.progress,
            target: snapshot.target,
            completed: snapshot.completed,
            completedThisRun: snapshot.completed && (w.episode?.startingProgress ?? 0) < snapshot.target,
          }
        : undefined;
    })(),
    evolution: w.activeEvolution
      ? {
          id: w.activeEvolution.id,
          name: w.activeEvolution.name,
          identity: w.activeEvolution.identity,
        }
      : undefined,
    relicRecipe: w.activeRelicRecipe
      ? {
          id: w.activeRelicRecipe.id,
          name: w.activeRelicRecipe.name,
          identity: w.activeRelicRecipe.identity,
        }
      : undefined,
    crewRumor: w.activeCrewRumor
      ? (() => {
          const rumor = getCrewRumor(w.activeCrewRumor.rumorId);
          return rumor
            ? {
                rumorId: rumor.id,
                rumorName: rumor.name,
                icon: rumor.icon,
                allyId: w.activeCrewRumor.allyId,
                effectLabel: rumor.effectLabel,
                triggered: w.rumorTriggered,
                outcome: w.rumorTriggered
                  ? w.rumorOutcome
                  : `${rumor.name} was carried through the run without firing.`,
              }
            : undefined;
        })()
      : undefined,
    firstNight: w.firstNightChapter
      ? {
          chapter: w.firstNightChapter.chapter,
          label: w.firstNightChapter.label,
          goal: w.firstNightChapter.goal,
          consequence: w.firstNightChapter.consequence,
          beatTitle: w.firstNightChapter.beatTitle,
          beatTriggered: w.firstNightBeatTriggered,
          thread: w.firstNightChapter.thread,
        }
      : undefined,
    districtIncursion: w.districtIncursion
      ? {
          id: w.districtIncursion.id,
          title: w.districtIncursion.title,
          landmark: w.districtIncursion.landmark,
          phase: w.districtIncursion.phase,
          progress: Math.min(w.districtIncursion.target, Math.floor(w.districtIncursion.progress)),
          target: w.districtIncursion.target,
          rewardCred: w.districtIncursion.rewardCred,
          rewardTokens: w.districtIncursion.rewardTokens,
        }
      : undefined,
    challenges: w.challenges.map((challenge) => ({
      id: challenge.id,
      name: challenge.name,
      rewardMultiplier: challenge.rewardMultiplier,
      bonusCred: Math.max(0, Math.floor(baseCred * challengeMultiplier) - baseCred),
    })),
    endless: e
      ? {
          maxDistancePx: e.maxDistancePx,
          dungeonDepth: e.dungeonDepth,
          blocksWalked: Math.round(e.maxDistancePx / CHUNK_SIZE),
          currentBandId: e.currentBandId,
          discoveredBandIds: [...e.discoveredBandIds],
          discoveredRouteEventIds: [...e.discoveredRouteEventIds],
        }
      : undefined,
  };
}
