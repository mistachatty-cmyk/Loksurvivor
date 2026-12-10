import assert from 'node:assert/strict';
import test from 'node:test';

import { AREAS } from '@/game/data/areas';
import { CHARACTERS, getCharacter } from '@/game/data/characters';
import { CHARACTER_EPISODES_BY_ID } from '@/game/data/episodes';
import { EVOLUTIONS_BY_ID } from '@/game/data/evolutions';
import { getEnemy } from '@/game/data/enemies';
import {
  crewActivityEffects,
  normalizeCrewActivities,
  preferredActivitiesForAlly,
  rollCrewActivities,
} from '@/game/data/crewActivities';
import { getCrewRumor, rollCrewRumor } from '@/game/data/crewRumors';
import { FIRST_NIGHT_CHAPTERS, recommendedFirstNightChapter } from '@/game/data/firstNight';
import { rollLokPet } from '@/game/data/lokPets';
import { CHALLENGE_CONTRACTS_BY_ID, VENDOR_CATALOG_BY_ID } from '@/game/data/vendor';
import { WEAPONS_BY_ID } from '@/game/data/weapons';
import { RELIC_RECIPES, RELIC_RECIPES_BY_ID } from '@/game/data/relics';
import { getFaction } from '@/game/data/factions';
import { DEFAULT_PALETTE_ID, THEMED_PALETTES_BY_ID } from '@/game/data/themedPalettes';
import { DISTRICT_INCURSIONS, DISTRICT_INCURSIONS_BY_ID, chooseDistrictIncursion } from '@/game/data/incursions';
import { ENDLESS_BANDS, getEndlessBand } from '@/game/data/endlessBands';
import {
  armArtisteDraw,
  addGuestPlayer,
  createWorld,
  beginArtisteDraw,
  damageEnemy,
  dashPlayer,
  buildResult,
  claimLootPrize,
  claimRumorEmergencyHeal,
  applyUpgrade,
  episodeSnapshot,
  hudSnapshot,
  primePhysicsObject,
  spawnLokPet,
  resolveImpactTravel,
  relicRecipeEligibility,
  setStormCloudMode,
  captureEnemy,
  commandedUnits,
  missionSnapshot,
  orderSelectedUnits,
  selectAllCommandedUnits,
  squadCostUsed,
  assignControlGroup,
  fogAt,
  selectCommandedUnitAt,
  selectCommandedUnitByUid,
  selectControlGroup,
  updateCommandSelection,
  castFreezeCone,
  updateFreezeSelection,
  throwSelectedFrozenEnemies,
  type EnemyActor,
  type Projectile,
  stepWorld,
  isOnBeat,
  isWeaponUnlockedForLoot,
  musicMultiplier,
  weaponLootWeight,
  updateRunningMan,
  updateArtisteDraw,
  commitArtisteDraw,
  cancelArtisteDraw,
} from '@/game/engine/world';
import { SILENT_FRAME, type AudioFrame } from '@/game/audio/beatBus';
import { buildingSupplyPoint, generateChunk } from '@/game/engine/chunks';
import { createRng } from '@/game/engine/math';
import {
  createInitialMeta,
  effectiveStats,
  getCharacterFatigueSummary,
  getLokPetDiscoveries,
  loadMeta,
  normalizeMeta,
  rewardCredMultiplier,
  reducer,
  startingWeaponLevel,
} from '@/game/state/metaStore';
import type { AreaDef, CharacterDef, LokPetRoll, RunResult, SectorMissionDef } from '@/game/types';

const neutralInput = { moveX: 0, moveY: 0, ultimate: false };

function testArea(obstacle: AreaDef['obstacles'][number]): AreaDef {
  return {
    ...AREAS[0],
    id: 'combat-test-area',
    durationSec: 300,
    obstacles: [obstacle],
    waves: [],
    rescueAllyId: undefined,
    // Isolate from AREAS[0] (monroe-strip)'s own authored music events, same
    // reason `waves` is cleared above.
    musicEvents: undefined,
  };
}

function testCharacter(weaponId: string): CharacterDef {
  const weapon = WEAPONS_BY_ID[weaponId]!;
  return { ...CHARACTERS[0], weapon };
}

function freezeThrowTestCharacter(): CharacterDef {
  return {
    ...CHARACTERS[0]!,
    freezeThrow: {
      coneRangeUnits: 260,
      coneAngleDeg: 90,
      maxFreezeTargets: 7,
      freezeDurationMs: 5000,
      castCooldownMs: 8000,
      throwDamage: 40,
      throwSpeed: 500,
    },
  };
}

function addEnemy(
  world: ReturnType<typeof createWorld>,
  defId = 'nightcrawler',
  x = 28,
  y = 0,
): EnemyActor {
  const def = getEnemy(defId);
  const enemy: EnemyActor = {
    uid: 900,
    defId: def.id,
    def,
    x,
    y,
    vx: 0,
    vy: 0,
    kx: 0,
    ky: 0,
    radius: def.radius,
    hp: 100,
    maxHp: 100,
    facing: -1,
    anim: 'idle',
    animStartedAt: 0,
    hitFlashUntil: 0,
    falling: false,
    fallStartedAt: 0,
    speed: def.speed,
    damage: def.damage,
    xp: def.xp,
    mass: def.mass,
    contactReadyAt: 0,
    chargeReadyAt: Number.POSITIVE_INFINITY,
    chargeUntil: 0,
    fireReadyAt: Number.POSITIVE_INFINITY,
    weave: 0,
    wobblePhase: 0,
    specialReadyAt: Number.POSITIVE_INFINITY,
    telegraphUntil: 0,
    specialUntil: 0,
    specialRadius: 0,
    specialKind: null,
    convertedUntil: 0,
    convertedAttackReadyAt: 0,
    dying: false,
    deathAt: 0,
    activeEffects: [],
    // These five default to 0 on every real spawn. Leaving them off made
    // `w.now >= enemy.invisibleUntil` compare against undefined, which is
    // false, so a fixture enemy could never land contact damage -- the
    // reason the bell-shock rumor looked broken in tests while working in
    // the actual game.
    ghostUntil: 0,
    invisibleUntil: 0,
    phaseUntil: 0,
    shieldedUntil: 0,
    commanderLocked: false,
    burstUntil: 0,
    baseRadius: def.radius,
    frozenUntil: 0,
    selectedForThrow: false,
    commanded: false,
    orderKind: 'none',
    orderX: 0,
    orderY: 0,
    selectedForCommand: false,
    capturableUntil: 0,
  };
  world.enemies.push(enemy);
  return enemy;
}

test('Lev enemy attacks are reproducible regardless of ambient Math.random', () => {
  const area = { ...AREAS[0]!, obstacles: [], waves: [], musicEvents: undefined, rescueAllyId: undefined };
  const simulate = (ambientRandom: number) => {
    const world = createWorld(area, CHARACTERS[0]!, CHARACTERS[0]!.stats, 616);
    const phantom = addEnemy(world, 'lev-nanite-phantom', 120, 20);
    phantom.chargeReadyAt = 0;
    const colossus = addEnemy(world, 'lev-singularity-colossus', -220, 0);
    colossus.uid = 901;
    world.player.invulnUntil = Infinity;
    const original = Math.random;
    Math.random = () => ambientRandom;
    try {
      for (let i = 0; i < 40; i++) stepWorld(world, 1 / 60, neutralInput);
      return { phantom: [phantom.x, phantom.y, phantom.chargeReadyAt], player: [world.player.x, world.player.y], particles: world.particles.map(p => [p.x, p.y]), nextRoll: world.rng() };
    } finally {
      Math.random = original;
    }
  };
  assert.deepEqual(simulate(0.01), simulate(0.99));
});

function addProjectile(
  world: ReturnType<typeof createWorld>,
  interaction: Projectile['obstacleInteraction'],
  impactIntensity: Projectile['impactIntensity'] = 3,
): Projectile {
  const projectile: Projectile = {
    uid: 700,
    x: -50,
    y: 0,
    vx: 420,
    vy: 0,
    radius: 5,
    damage: 20,
    impactIntensity,
    fromPlayer: true,
    expiresAt: Number.POSITIVE_INFINITY,
    targetUid: null,
    turnRate: 0,
    color: '#fff',
    trail: [],
    pierce: 0,
    hitUids: new Set(),
    obstacleUids: new Set(),
    obstacleInteraction: interaction,
  };
  world.projectiles.push(projectile);
  return projectile;
}

test('DigiFrog Lance carries a target, throws it, and leaves sticky and grossed-out enemies', () => {
  const area = { ...testArea({ x: 900, y: 900, w: 20, h: 20, kind: 'cover' as const }), obstacles: [] };
  const world = createWorld(area, testCharacter('digifrog-lance'), CHARACTERS[0]!.stats, 616);
  const caught = addEnemy(world, 'nightcrawler', 70, 0);
  caught.hp = caught.maxHp = 1000;
  const witness = addEnemy(world, 'nightcrawler', 200, 200);
  witness.uid = 901;
  witness.hp = witness.maxHp = 1000;
  world.weapons[0]!.readyAt = 0;
  stepWorld(world, 1 / 30, neutralInput);
  assert.ok(world.frogSwing);
  for (let frame = 0; frame < 18; frame += 1) stepWorld(world, 1 / 30, neutralInput);
  assert.equal(world.frogSwing, null);
  assert.ok(world.frogThrows.length > 0);
  assert.ok(caught.activeEffects.some((effect) => effect.id === 'sticky'));
  witness.x = caught.x + 8;
  witness.y = caught.y + 8;
  stepWorld(world, 1 / 30, neutralInput);
  assert.ok(witness.activeEffects.some((effect) => effect.id === 'sticky'));
  assert.ok(witness.activeEffects.some((effect) => effect.id === 'grossed-out'));
});

test('the Digi-Tana Trinity has three distinct combat paths', () => {
  const area = { ...testArea({ x: 900, y: 900, w: 20, h: 20, kind: 'cover' as const }), obstacles: [] };
  const fire = createWorld(area, testCharacter('firewall-verse'), CHARACTERS[0]!.stats, 617);
  addEnemy(fire, 'nightcrawler', 80, 0);
  fire.weapons[0]!.readyAt = 0;
  stepWorld(fire, 1 / 30, neutralInput);
  assert.ok(fire.effects.some((effect) => effect.weaponId === 'firewall-verse' && effect.kind === 'hazard'));

  const rewind = createWorld(area, testCharacter('rewind-mercy'), CHARACTERS[0]!.stats, 618);
  const marked = addEnemy(rewind, 'nightcrawler', 80, 0);
  marked.hp = marked.maxHp = 1000;
  rewind.weapons[0]!.readyAt = 0;
  stepWorld(rewind, 1 / 30, neutralInput);
  assert.equal(rewind.rewindMarks.length, 1);
  marked.x = 180;
  for (let frame = 0; frame < 13; frame += 1) stepWorld(rewind, 1 / 30, neutralInput);
  assert.equal(rewind.rewindMarks.length, 0);
  assert.ok(marked.x < 130, 'the marked threat returns near its earlier position');

  const eclipse = createWorld(area, testCharacter('eclipse-severance'), CHARACTERS[0]!.stats, 619);
  addEnemy(eclipse, 'nightcrawler', 80, 0);
  eclipse.weapons[0]!.readyAt = 0;
  stepWorld(eclipse, 1 / 30, neutralInput);
  assert.ok(eclipse.effects.some((effect) => effect.weaponId === 'eclipse-severance' && effect.kind === 'laser'));
});

test('six Volume I archive weapons create their intended combat patterns', () => {
  const area = { ...testArea({ x: 900, y: 900, w: 20, h: 20, kind: 'cover' as const }), obstacles: [] };
  const expectations = [
    ['cipher-cathedral', 'hazard', 3],
    ['subwoofer-railstaff', 'laser', 3],
    ['pitch-reaper', 'wave', 2],
    ['cache-of-lost-hooks', 'hazard', 3],
    ['breakpoint-hands', 'slash', 2],
  ] as const;
  for (const [id, kind, count] of expectations) {
    const world = createWorld(area, testCharacter(id), CHARACTERS[0]!.stats, 620);
    addEnemy(world, 'nightcrawler', 80, 0);
    world.weapons[0]!.readyAt = 0;
    stepWorld(world, 1 / 30, neutralInput);
    assert.equal(world.effects.filter((effect) => effect.weaponId === id && effect.kind === kind).length, count, id);
  }

  const crown = createWorld(area, testCharacter('commentstorm-crown'), CHARACTERS[0]!.stats, 621);
  assert.ok(crown.weapons[0]!.def.kind === 'orbit');
  assert.ok(crown.orbiters.some((orb) => orb.weaponId === 'commentstorm-crown'));
});

test('new Volume I evolutions add visible combat layers', () => {
  const area = { ...testArea({ x: 900, y: 900, w: 20, h: 20, kind: 'cover' as const }), obstacles: [] };
  const cases = [
    ['cipher-cathedral', 'cipher-sanctuary', 'hazard', 6],
    ['subwoofer-railstaff', 'bassline-overdrive', 'laser', 5],
    ['cache-of-lost-hooks', 'chorus-cache', 'hazard', 4],
    ['breakpoint-hands', 'breakpoint-finale', 'slash', 3],
  ] as const;
  for (const [baseId, evolutionId, kind, count] of cases) {
    const world = createWorld(area, testCharacter(baseId), CHARACTERS[0]!.stats, 622);
    world.weapons[0]!.def = EVOLUTIONS_BY_ID[evolutionId]!.result;
    world.weapons[0]!.readyAt = 0;
    addEnemy(world, 'nightcrawler', 80, 0);
    stepWorld(world, 1 / 30, neutralInput);
    assert.equal(world.effects.filter((effect) => effect.weaponId === evolutionId && effect.kind === kind).length, count, evolutionId);
  }
});

test('impact travel respects authored force, mass, and resistance', () => {
  const light = resolveImpactTravel(3, 0.6);
  const heavy = resolveImpactTravel(3, 3.2);
  const resisted = resolveImpactTravel(3, 0.6, 0.6);
  assert.ok(light > heavy);
  assert.ok(heavy > 0);
  assert.ok(resisted < light);
  assert.equal(resolveImpactTravel(0, 1), 0);
});

function runResult(lokPets: RunResult['lokPets'], cleared: boolean): RunResult {
  return {
    areaId: AREAS[0]!.id,
    characterId: CHARACTERS[0]!.id,
    cleared,
    survivedSec: 30,
    kills: 4,
    level: 2,
    cred: 10,
    killsByEnemy: {},
    newlyUnlockedCharacterIds: [],
    loadout: { weapons: [], passives: [] },
    lootBoxesOpened: lokPets.length,
    openedPrizes: lokPets.map((pet) => pet.name),
    lokPets,
    lokPetDiscoveries: [],
    lootTokensGained: 0,
    completedObjectives: [],
  };
}

function runPet(
  roll: LokPetRoll,
  overrides: Partial<RunResult['lokPets'][number]> = {},
): RunResult['lokPets'][number] {
  return {
    origin: 'chest',
    name: roll.name,
    variantId: roll.variantId,
    family: roll.family,
    silhouette: roll.silhouette,
    palette: roll.palette,
    rarity: roll.rarity,
    rarityLabel: roll.rarityLabel,
    attackKind: roll.attackKind,
    element: roll.element,
    elementLabel: roll.elementLabel,
    traitLabel: roll.traitLabel,
    health: roll.stats.health,
    damage: roll.stats.damage,
    cooldownMs: roll.stats.cooldownMs,
    range: roll.stats.range,
    ghosted: false,
    ...overrides,
  };
}

function withStoredMeta<T>(payload: unknown, callback: () => T): T {
  const hadWindow = 'window' in globalThis;
  const previousWindow = globalThis.window;
  const localStorage = {
    getItem: () => (payload === null ? null : JSON.stringify(payload)),
    setItem: () => undefined,
  };
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { localStorage },
  });
  try {
    return callback();
  } finally {
    if (hadWindow) {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: previousWindow,
      });
    } else {
      delete (globalThis as { window?: unknown }).window;
    }
  }
}

test('a projectile is absorbed by heavy cover', () => {
  const world = createWorld(
    testArea({ x: 0, y: 0, w: 24, h: 40, kind: 'cover' }),
    testCharacter('chain-whip'),
    CHARACTERS[0].stats,
    1,
  );
  world.weapons[0]!.readyAt = Number.POSITIVE_INFINITY;
  addProjectile(world, 'block');

  for (let i = 0; i < 10 && world.projectiles.length > 0; i += 1) {
    stepWorld(world, 1 / 30, neutralInput);
  }

  assert.equal(world.projectiles.length, 0);
  assert.equal(world.breakables[0]!.broken, false);
  assert.equal(world.breakables[0]!.hp, 263);
});

test('a grouped wave releases its mixed formation together', () => {
  const groupedArea: AreaDef = {
    ...AREAS[0]!,
    id: 'grouped-wave-test',
    durationSec: 30,
    waves: [
      { fromSec: 0, toSec: 30, enemyId: 'nightcrawler', ratePerSec: 1, burst: 2, group: ['spiral-moth'] },
    ],
    obstacles: [],
    rescueAllyId: undefined,
  };
  const world = createWorld(groupedArea, testCharacter('chain-whip'), CHARACTERS[0]!.stats, 616);
  for (let i = 0; i < 31; i += 1) stepWorld(world, 1 / 30, neutralInput);

  assert.equal(world.enemies.length, 4);
  assert.equal(world.enemies.filter((enemy) => enemy.defId === 'nightcrawler').length, 2);
  assert.equal(world.enemies.filter((enemy) => enemy.defId === 'spiral-moth').length, 2);
});

test('the Director escalation triggers on schedule and spawns its registered squad', () => {
  const area: AreaDef = { ...AREAS[0]!, id: 'director-trigger-test', durationSec: 999, waves: [], obstacles: [], rescueAllyId: undefined };
  const world = createWorld(area, testCharacter('chain-whip'), CHARACTERS[0]!.stats, 1);
  // Deterministic: any chance roll passes, so the Director fires on its
  // first eligible reroll rather than depending on the seed.
  world.rng = () => 0;

  for (let i = 0; i < 8000 && world.director.phase === 'pending'; i += 1) {
    stepWorld(world, 1 / 30, neutralInput);
  }

  assert.equal(world.director.phase, 'active');
  assert.equal(world.director.activeDirectorId, 'take-two');
  assert.ok(world.director.bossUid !== null);
  assert.ok(world.enemies.some((enemy) => enemy.defId === 'the-director'));
  assert.ok(world.enemies.some((enemy) => enemy.defId === 'boom-mic-runner'));
  assert.ok(world.enemies.some((enemy) => enemy.defId === 'gaffer-brute'));
});

test('killing the Director boss resolves the encounter and marks the run result defeated', () => {
  const area: AreaDef = { ...AREAS[0]!, id: 'director-defeat-test', durationSec: 999, waves: [], obstacles: [], rescueAllyId: undefined };
  const world = createWorld(area, testCharacter('chain-whip'), CHARACTERS[0]!.stats, 1);
  const boss = addEnemy(world, 'the-director', 30, 0);
  boss.hp = 1;
  world.director.phase = 'active';
  world.director.activeDirectorId = 'take-two';
  world.director.bossUid = boss.uid;
  world.weapons[0]!.readyAt = 0;

  for (let i = 0; i < 20; i += 1) stepWorld(world, 1 / 60, neutralInput);

  assert.equal(world.director.phase, 'resolved');
  assert.equal(world.director.victorious, true);
  const result = buildResult(world);
  assert.equal(result.directorEncounterId, 'take-two');
  assert.equal(result.directorDefeated, true);
});

test('The Running Man schedule is deterministic and never creates a targetable enemy', () => {
  const area = testArea({ x: 260, y: 220, w: 20, h: 20, kind: 'barrier' });
  const first = createWorld(area, CHARACTERS[0]!, CHARACTERS[0]!.stats, 616158);
  const second = createWorld(area, CHARACTERS[0]!, CHARACTERS[0]!.stats, 616158);

  assert.equal(first.runningMan.triggerAt, second.runningMan.triggerAt);
  assert.equal(first.runningMan.directionX, second.runningMan.directionX);
  assert.equal(first.runningMan.directionY, second.runningMan.directionY);
  assert.equal(first.enemies.some((enemy) => enemy.defId === 'running-man'), false);
});

test('The Running Man throws enemies and movable props to opposite sides of his line exactly once', () => {
  const world = createWorld(
    testArea({ x: -35, y: -24, w: 54, h: 44, kind: 'dumpster' }),
    CHARACTERS[0]!,
    CHARACTERS[0]!.stats,
    616159,
  );
  const above = addEnemy(world, 'nightcrawler', -45, 24);
  const below = addEnemy(world, 'nightcrawler', -45, -24);
  below.uid = 901;
  const prop = world.breakables[0]!;
  assert.equal(prop.movable, true);
  const playerStart = { x: world.player.x, y: world.player.y };

  Object.assign(world.runningMan, {
    phase: 'running' as const,
    startedAt: 0,
    endsAt: 1_050,
    startX: -100,
    startY: 0,
    endX: 100,
    endY: 0,
    directionX: 1,
    directionY: 0,
    lastProgress: 0,
  });
  world.now = 525;
  updateRunningMan(world);

  assert.ok(above.ky > 0, 'an enemy above the route should be thrown upward');
  assert.ok(below.ky < 0, 'an enemy below the route should be thrown downward');
  assert.ok(prop.vy < 0, 'a movable prop below the route should be thrown downward');
  assert.deepEqual({ x: world.player.x, y: world.player.y }, playerStart, 'the sighting should never shove the player');
  assert.equal(world.runningMan.pushedEnemyUids.size, 2);
  assert.equal(world.runningMan.pushedPropUids.size, 1);

  world.now = 1_100;
  updateRunningMan(world);
  const settledVelocity = { above: above.ky, below: below.ky, prop: prop.vy };
  updateRunningMan(world);
  assert.equal(world.runningMan.phase, 'complete');
  assert.deepEqual({ above: above.ky, below: below.ky, prop: prop.vy }, settledVelocity);
});

test('Data-Gobs chew exposed world props and deepen raw data breakage', () => {
  const area: AreaDef = {
    ...AREAS[0]!,
    id: 'data-gob-chew-test',
    durationSec: 999,
    waves: [],
    obstacles: [{ x: 40, y: 0, w: 48, h: 48, kind: 'fuse-box' }],
    rawDataBreakage: { ambientPerSec: 0.001, damageVulnerability: 1 },
    rescueAllyId: undefined,
  };
  const world = createWorld(area, testCharacter('chain-whip'), CHARACTERS[0]!.stats, 616);
  world.weapons[0]!.readyAt = Number.POSITIVE_INFINITY;
  const gob = addEnemy(world, 'data-gob-nibbler', 58, 0);
  gob.fireReadyAt = 0;
  const prop = world.breakables[0]!;
  const startingHp = prop.hp;

  for (let i = 0; i < 90; i += 1) stepWorld(world, 1 / 60, neutralInput);

  assert.ok(prop.rawDataBreakage > 0.1, 'the prop should visibly expose raw data');
  assert.ok(prop.hp < startingHp, 'the Data-Gob should chew structural HP');
  assert.ok(world.player.hp > world.player.maxHp * 0.95, 'an edible prop keeps the Data-Gob focused away from the survivor');
});

test('the Rapid pressure wing exposes a live integrity readout for the rescue route', () => {
  const area = AREAS.find((candidate) => candidate.id === 'rapid-pressure-rooms');
  assert.ok(area);
  const world = createWorld(area, testCharacter('chain-whip'), CHARACTERS[0]!.stats, 616);
  const intact = hudSnapshot(world).pressureRescue;
  assert.ok(intact);
  assert.equal(intact.exposedSystems, 12);
  assert.equal(intact.criticalSystems, 0);
  assert.ok(intact.integrityPct >= 99);

  const arch = world.breakables.find((prop) => prop.kind === 'digi-arch');
  assert.ok(arch);
  arch.rawDataBreakage = 0.8;
  const damaged = hudSnapshot(world).pressureRescue;
  assert.ok(damaged);
  assert.equal(damaged.criticalSystems, 1);
  assert.ok(damaged.integrityPct < intact.integrityPct);
});

test('Supabuilda grapplers pull the player into slam range', () => {
  const area: AreaDef = { ...AREAS[0]!, id: 'grapple-test', durationSec: 999, waves: [], obstacles: [], rescueAllyId: undefined };
  const world = createWorld(area, testCharacter('chain-whip'), CHARACTERS[0]!.stats, 616);
  world.weapons[0]!.readyAt = Number.POSITIVE_INFINITY;
  const grappler = addEnemy(world, 'supabuilda-deadlift-bruiser', 120, 0);
  grappler.fireReadyAt = 0;

  stepWorld(world, 1 / 60, neutralInput);

  assert.ok(world.player.kx > 0, 'the grapple should pull the player toward the bruiser');
  assert.ok(world.alerts.some((alert) => alert.text === 'GRAPPLE'));
});

test('a reflective surface redirects a compatible projectile', () => {
  const world = createWorld(
    testArea({ x: 0, y: 0, w: 24, h: 40, kind: 'reflective-surface' }),
    testCharacter('riot-disc'),
    CHARACTERS[0].stats,
    2,
  );
  world.weapons[0]!.readyAt = Number.POSITIVE_INFINITY;
  const projectile = addProjectile(world, 'reflect');

  for (let i = 0; i < 10 && world.alerts.length === 0; i += 1) {
    stepWorld(world, 1 / 30, neutralInput);
  }

  assert.ok(world.projectiles.includes(projectile));
  assert.ok(projectile.vx < 0);
  assert.ok(projectile.obstacleUids?.has(world.breakables[0]!.uid));
  assert.ok(world.alerts.some((alert) => alert.text === 'Ricochet'));
});

test('an enemy projectile is absorbed by heavy cover', () => {
  const world = createWorld(
    testArea({ x: 60, y: 0, w: 24, h: 40, kind: 'cover' }),
    testCharacter('chain-whip'),
    CHARACTERS[0].stats,
    7,
  );
  world.weapons[0]!.readyAt = Number.POSITIVE_INFINITY;
  const enemy = addEnemy(world, 'crypt-spitter', 120);
  enemy.fireReadyAt = 0;
  const hpBefore = world.player.hp;

  for (let i = 0; i < 30 && world.projectiles.length === 0; i += 1) {
    stepWorld(world, 1 / 30, neutralInput);
  }
  assert.equal(world.projectiles.length, 1);

  for (let i = 0; i < 30 && world.projectiles.length > 0; i += 1) {
    stepWorld(world, 1 / 30, neutralInput);
  }

  assert.equal(world.projectiles.length, 0);
  assert.equal(world.player.hp, hpBefore);
  assert.equal(world.breakables[0]!.broken, false);
});

test('an enemy projectile is absorbed by a reflective surface instead of ricocheting', () => {
  const world = createWorld(
    testArea({ x: 60, y: 0, w: 24, h: 40, kind: 'reflective-surface' }),
    testCharacter('chain-whip'),
    CHARACTERS[0].stats,
    8,
  );
  world.weapons[0]!.readyAt = Number.POSITIVE_INFINITY;
  const enemy = addEnemy(world, 'crypt-spitter', 120);
  enemy.fireReadyAt = 0;
  const hpBefore = world.player.hp;

  for (let i = 0; i < 30 && world.projectiles.length === 0; i += 1) {
    stepWorld(world, 1 / 30, neutralInput);
  }
  assert.equal(world.projectiles.length, 1);

  for (let i = 0; i < 30 && world.projectiles.length > 0; i += 1) {
    stepWorld(world, 1 / 30, neutralInput);
  }

  assert.equal(world.projectiles.length, 0);
  assert.equal(world.player.hp, hpBefore);
  assert.equal(world.alerts.some((alert) => alert.text === 'Ricochet'), false);
});

test('Freeze applies, refreshes, caps at three stacks, stops movement, and expires', () => {
  const world = createWorld(
    testArea({ x: 320, y: 200, w: 20, h: 20, kind: 'barrier' }),
    testCharacter('spray-can'),
    CHARACTERS[0].stats,
    3,
  );
  const enemy = addEnemy(world);
  const weapon = world.weapons[0]!;
  weapon.readyAt = 0;

  stepWorld(world, 1 / 30, neutralInput);
  const freeze = enemy.activeEffects[0]!;
  const firstExpiry = freeze.expiresAt;
  assert.equal(freeze.id, 'freeze');
  assert.equal(freeze.stacks, 1);

  weapon.readyAt = world.now;
  stepWorld(world, 1 / 30, neutralInput);
  assert.equal(freeze.stacks, 2);
  assert.ok(freeze.expiresAt > firstExpiry);

  weapon.readyAt = world.now;
  stepWorld(world, 1 / 30, neutralInput);
  weapon.readyAt = world.now;
  stepWorld(world, 1 / 30, neutralInput);
  assert.equal(freeze.stacks, 3);

  weapon.readyAt = Number.POSITIVE_INFINITY;
  // Isolate the status movement contract from the weapon's intentional
  // knockback impulse.
  enemy.kx = 0;
  enemy.ky = 0;
  const frozenX = enemy.x;
  stepWorld(world, 1 / 30, neutralInput);
  assert.equal(enemy.x, frozenX);

  for (let i = 0; i < 80; i += 1) stepWorld(world, 1 / 30, neutralInput);
  assert.equal(enemy.activeEffects.length, 0);
  const unfrozenX = enemy.x;
  stepWorld(world, 1 / 30, neutralInput);
  assert.ok(enemy.x < unfrozenX);
});

test('ordinary weapons damage enemies without applying Freeze', () => {
  const world = createWorld(
    testArea({ x: 320, y: 200, w: 20, h: 20, kind: 'barrier' }),
    testCharacter('freestyle-mic'),
    CHARACTERS[0].stats,
    4,
  );
  const enemy = addEnemy(world);
  world.weapons[0]!.readyAt = 0;

  stepWorld(world, 1 / 30, neutralInput);

  assert.ok(enemy.hp < enemy.maxHp);
  assert.deepEqual(enemy.activeEffects, []);
});

test('persistent hazard fields tick enemies, apply Burning, and hurt the player', () => {
  const world = createWorld(
    testArea({ x: 320, y: 200, w: 20, h: 20, kind: 'barrier' }),
    testCharacter('emberback'),
    CHARACTERS[0]!.stats,
    5,
  );
  const enemy = addEnemy(world, 34, 0);
  world.weapons[0]!.readyAt = 0;
  const hpBefore = enemy.hp;
  for (let i = 0; i < 25; i += 1) stepWorld(world, 1 / 30, neutralInput);
  assert.ok(world.effects.some((effect) => effect.kind === 'hazard'));
  assert.ok(enemy.hp < hpBefore);
  assert.ok(enemy.activeEffects.some((effect) => effect.id === 'burning' || effect.id === 'acid'));
  assert.ok(world.player.hp < world.player.maxHp);
});

test('native characters take no self-damage from their own hazard weapon', () => {
  const nativeHazards = [
    ['emberback', 'emberback'],
    ['acid-botanist', 'acid-garden'],
    ['vinyl-hex', 'infinite-cassette'],
    ['vector-lev', 'singularity-core'],
    ['hook-ghost', 'rickroll-resonance'],
    ['zero-day', 'matrix-digital-rain'],
  ] as const;
  for (const [characterId, weaponId] of nativeHazards) {
    const character = getCharacter(characterId);
    const world = createWorld(
      testArea({ x: 320, y: 200, w: 20, h: 20, kind: 'barrier' }),
      { ...character, weapon: WEAPONS_BY_ID[weaponId]! },
      CHARACTERS[0]!.stats,
      8,
    );
    // Far enough that the enemy cannot close to contact range inside the 25
    // steps below: this test is about hazard *self*-damage, so contact damage
    // from the target must not muddy the reading.
    addEnemy(world, 'nightcrawler', 220, 0);
    world.weapons[0]!.readyAt = 0;
    for (let i = 0; i < 25; i += 1) stepWorld(world, 1 / 30, neutralInput);
    assert.ok(world.effects.some((effect) => ['hazard', 'rickroll-disco', 'matrix-rain'].includes(effect.kind)));
    assert.equal(world.player.hp, world.player.maxHp);
  }
});

test('special presentation hazards still damage non-native wielders', () => {
  for (const weaponId of ['rickroll-resonance', 'matrix-digital-rain'] as const) {
    const world = createWorld(
      testArea({ x: 320, y: 200, w: 20, h: 20, kind: 'barrier' }),
      testCharacter(weaponId),
      CHARACTERS[0]!.stats,
      81,
    );
    world.weapons[0]!.readyAt = 0;
    for (let i = 0; i < 25; i += 1) stepWorld(world, 1 / 30, neutralInput);
    assert.ok(world.player.hp < world.player.maxHp, `${weaponId} should hurt a non-native wielder`);
  }
});

test('hazard loot is rarer and waits for its associated character unlock', () => {
  const acid = WEAPONS_BY_ID['acid-garden']!;
  const emberback = WEAPONS_BY_ID.emberback!;
  const projectile = WEAPONS_BY_ID['chain-whip']!;

  assert.equal(isWeaponUnlockedForLoot(acid, []), false);
  assert.equal(isWeaponUnlockedForLoot(acid, ['acid-botanist']), true);
  assert.equal(isWeaponUnlockedForLoot(emberback, []), true);
  assert.ok(weaponLootWeight(acid) < weaponLootWeight(projectile));
});

test('Let Me Hold This grants universal hazard self-immunity to non-native wielders', () => {
  const worldWithoutAbility = createWorld(
    testArea({ x: 320, y: 200, w: 20, h: 20, kind: 'barrier' }),
    testCharacter('acid-garden'),
    CHARACTERS[0]!.stats,
    9,
  );
  worldWithoutAbility.weapons[0]!.readyAt = 0;
  for (let i = 0; i < 25; i += 1) stepWorld(worldWithoutAbility, 1 / 30, neutralInput);
  assert.ok(worldWithoutAbility.player.hp < worldWithoutAbility.player.maxHp);

  const worldWithAbility = createWorld(
    testArea({ x: 320, y: 200, w: 20, h: 20, kind: 'barrier' }),
    testCharacter('acid-garden'),
    CHARACTERS[0]!.stats,
    9,
    undefined,
    undefined,
    undefined,
    null,
    { hazardImmune: true },
  );
  worldWithAbility.weapons[0]!.readyAt = 0;
  for (let i = 0; i < 25; i += 1) stepWorld(worldWithAbility, 1 / 30, neutralInput);
  assert.equal(worldWithAbility.player.hp, worldWithAbility.player.maxHp);
});

test('teleport weapons blink near a target and damage on arrival', () => {
  const world = createWorld(
    testArea({ x: 320, y: 200, w: 20, h: 20, kind: 'barrier' }),
    testCharacter('glass-eel'),
    CHARACTERS[0]!.stats,
    6,
  );
  const enemy = addEnemy(world, 120, 0);
  world.weapons[0]!.readyAt = 0;
  stepWorld(world, 1 / 30, neutralInput);
  assert.ok(Math.abs(world.player.x - enemy.x) < 45);
  assert.ok(enemy.hp < enemy.maxHp);
  assert.ok(world.effects.some((effect) => effect.kind === 'teleport'));
});

test('converted enemies attack nearby hostiles while conversion is active', () => {
  const world = createWorld(
    testArea({ x: 0, y: 0, w: 24, h: 40, kind: 'cover' }),
    testCharacter('allymaker'),
    CHARACTERS[0].stats,
    1,
  );
  const converted = addEnemy(world, 'nightcrawler', 40, 0);
  const hostile = addEnemy(world, 'nightcrawler', 100, 0);
  hostile.uid = 901;
  converted.convertedUntil = 5_000;
  converted.convertedAttackReadyAt = 0;

  stepWorld(world, 1 / 30, neutralInput);

  assert.ok(hostile.hp < hostile.maxHp);
  assert.equal(converted.hp, converted.maxHp);
  assert.equal(world.effects.at(-1)?.kind, 'laser');
  assert.equal(world.effects.at(-1)?.color, '#65f6d1');
  assert.ok((world.effects.at(-1)?.radius ?? 0) > 0);
});

test('converted enemy stops attacking when conversion expires', () => {
  const world = createWorld(
    testArea({ x: 0, y: 0, w: 24, h: 40, kind: 'cover' }),
    testCharacter('allymaker'),
    CHARACTERS[0].stats,
    1,
  );
  const converted = addEnemy(world, 'nightcrawler', 40, 0);
  const hostile = addEnemy(world, 'nightcrawler', 100, 0);
  hostile.uid = 901;
  converted.convertedUntil = 1;
  converted.convertedAttackReadyAt = 0;

  stepWorld(world, 1 / 30, neutralInput);
  const hpAfterExpiry = hostile.hp;
  const allyAttackEffectsAfterExpiry = world.effects.filter((effect) => effect.kind === 'laser').length;
  stepWorld(world, 1 / 30, neutralInput);

  assert.equal(hostile.hp, hpAfterExpiry);
  assert.equal(world.effects.filter((effect) => effect.kind === 'laser').length, allyAttackEffectsAfterExpiry);
});

test('a breakable box blocks a shot, breaks, and drops a pickup', () => {
  const world = createWorld(
    testArea({ x: 0, y: 0, w: 40, h: 40, kind: 'crate-breakable' }),
    testCharacter('chain-whip'),
    CHARACTERS[0].stats,
    5,
  );
  world.weapons[0]!.readyAt = Number.POSITIVE_INFINITY;
  world.breakables[0]!.hp = 1;
  addProjectile(world, 'block');

  for (let i = 0; i < 10 && world.projectiles.length > 0; i += 1) {
    stepWorld(world, 1 / 30, neutralInput);
  }

  assert.equal(world.breakables[0]!.broken, true);
  assert.ok(world.pickups.length >= 1);
  assert.equal(world.obstacles.length, 0);
});

test('a heavy metal box absorbs a hit, moves under strong impact, and never breaks', () => {
  const world = createWorld(
    testArea({ x: 0, y: 0, w: 56, h: 56, kind: 'metal-box', propVariant: 'heavy-metal' }),
    testCharacter('the-bus'),
    CHARACTERS[0].stats,
    616,
  );
  world.weapons[0]!.readyAt = Number.POSITIVE_INFINITY;
  addProjectile(world, 'block', 5);

  for (let i = 0; i < 12 && world.projectiles.length > 0; i += 1) {
    stepWorld(world, 1 / 30, neutralInput);
  }
  const box = world.breakables[0]!;
  assert.ok(box.vx > 0);
  assert.equal(box.broken, false);
  assert.equal(box.hp, Number.POSITIVE_INFINITY);

  const xBefore = box.x;
  for (let i = 0; i < 20; i += 1) stepWorld(world, 1 / 30, neutralInput);
  assert.ok(box.x > xBefore);
});

test('ambient street life flees the player, stays in the arena, and never joins combat', () => {
  const world = createWorld(
    testArea({ x: 300, y: 200, w: 40, h: 40, kind: 'crate' }),
    testCharacter('the-bus'),
    CHARACTERS[0].stats,
    4242,
  );
  world.weapons[0]!.readyAt = Number.POSITIVE_INFINITY;
  stepWorld(world, 1 / 60, neutralInput);

  assert.ok(world.ambient.length > 0, 'a run should populate background life');
  assert.equal(world.enemies.length, 0, 'ambient actors must never enter the enemy list');

  // Park one on top of the player: it should bolt away, not drift closer.
  const startled = world.ambient[0]!;
  startled.x = world.player.x + 20;
  startled.y = world.player.y;
  const before = Math.hypot(startled.x - world.player.x, startled.y - world.player.y);
  for (let i = 0; i < 30; i += 1) stepWorld(world, 1 / 60, neutralInput);
  const after = Math.hypot(startled.x - world.player.x, startled.y - world.player.y);
  assert.ok(after > before, 'a startled civilian should put distance between itself and the player');

  const halfW = world.bounds.w / 2;
  const halfH = world.bounds.h / 2;
  for (let i = 0; i < 600; i += 1) stepWorld(world, 1 / 60, neutralInput);
  assert.equal(world.enemies.length, 0);
  for (const actor of world.ambient) {
    assert.ok(Math.abs(actor.x) <= halfW, `ambient actor left the arena on x: ${actor.x}`);
    assert.ok(Math.abs(actor.y) <= halfH, `ambient actor left the arena on y: ${actor.y}`);
  }
});

test('wildlifeSheltersInRain defaults true and honors an explicit setup override', () => {
  const defaulted = createWorld(AREAS[0]!, testCharacter('the-bus'), CHARACTERS[0].stats, 5);
  assert.equal(defaulted.wildlifeSheltersInRain, true);

  const overridden = createWorld(
    AREAS[0]!,
    testCharacter('the-bus'),
    CHARACTERS[0].stats,
    5,
    [],
    1,
    true,
    null,
    { wildlifeSheltersInRain: false },
  );
  assert.equal(overridden.wildlifeSheltersInRain, false);
});

test('a roofed area gets no street life', () => {
  const cellar = AREAS.find((a) => a.id === 'crystal-cellar');
  assert.ok(cellar, 'the crystal cellar should still exist');
  assert.equal(cellar.sky, 'roofed', 'a cave under the city has no sky');

  const world = createWorld(cellar, testCharacter('the-bus'), CHARACTERS[0].stats, 99);
  for (let i = 0; i < 180; i += 1) stepWorld(world, 1 / 60, neutralInput);
  assert.equal(world.ambient.length, 0, 'pedestrians should not wander through a sealed cellar');
});

test('ambient life uses its own rng stream so it cannot shift gameplay rolls', () => {
  // Same seed, but one world burns a pile of ambient rolls first. Wave and
  // objective rolls come off `rng` and must be identical either way.
  const build = () => createWorld(AREAS[0]!, testCharacter('the-bus'), CHARACTERS[0].stats, 8080);
  const plain = build();
  const drained = build();
  for (let i = 0; i < 500; i += 1) drained.ambientRng();

  assert.deepEqual(
    drained.objectives.map((o) => o.def.id),
    plain.objectives.map((o) => o.def.id),
  );
  for (let i = 0; i < 200; i += 1) {
    assert.equal(drained.rng(), plain.rng());
  }
});

test('a launched prop bounces off the arena wall instead of flying through it', () => {
  const halfW = AREAS[0]!.bounds.w / 2;
  const world = createWorld(
    testArea({ x: halfW - 60, y: 0, w: 56, h: 42, kind: 'car', propVariant: 'medium-movable' }),
    testCharacter('the-bus'),
    CHARACTERS[0].stats,
    701,
  );
  world.weapons[0]!.readyAt = Number.POSITIVE_INFINITY;
  const prop = world.breakables[0]!;
  prop.vx = 2000;

  const maxX = halfW - prop.w / 2;
  let sawNegativeVx = false;
  for (let i = 0; i < 60; i += 1) {
    stepWorld(world, 1 / 30, neutralInput);
    assert.ok(prop.x <= maxX + 0.01, `prop crossed the wall at step ${i}: x=${prop.x}, wall=${maxX}`);
    if (prop.vx < 0) sawNegativeVx = true;
  }
  assert.ok(sawNegativeVx, 'the wall should bounce the prop back with reversed velocity');
});

test('clicking a movable prop primes one reverse launch and gives it a damaging path', () => {
  const world = createWorld(
    testArea({ x: 80, y: 0, w: 56, h: 42, kind: 'car', propVariant: 'medium-movable' }),
    testCharacter('chain-whip'),
    CHARACTERS[0].stats,
    623,
  );
  world.weapons[0]!.readyAt = Number.POSITIVE_INFINITY;
  const prop = world.breakables[0]!;

  addShockEffect(world, prop.x);
  stepWorld(world, 1 / 60, neutralInput);
  const ordinarySpeed = Math.abs(prop.vx);
  assert.ok(ordinarySpeed > 0);
  prop.vx = 0;
  prop.vy = 0;

  const enemy = addEnemy(world, 'nightcrawler', 116, 0);
  enemy.speed = 0;
  world.breakables[0]!.nextEnemyImpactAt = Number.POSITIVE_INFINITY;
  const primed = primePhysicsObject(world, prop.x, prop.y);
  assert.equal(primed, prop);
  assert.equal(prop.clickPrimed, true);

  addShockEffect(world, prop.x);
  stepWorld(world, 1 / 60, neutralInput);
  assert.equal(prop.clickPrimed, false);
  assert.ok(prop.vx < 0, 'the boosted launch should reverse the previous rightward impact');
  assert.ok(Math.abs(prop.vx) > ordinarySpeed * 3);

  for (let i = 0; i < 20; i += 1) stepWorld(world, 1 / 60, neutralInput);
  assert.ok(enemy.hp < enemy.maxHp, 'the moving prop should damage an enemy along its travel path');
});

test('enemy contact launches an impact chain and lethal hits accelerate the follow-through', () => {
  const world = createWorld(
    testArea({ x: 0, y: 0, w: 56, h: 42, kind: 'car', propVariant: 'medium-movable' }),
    testCharacter('chain-whip'),
    CHARACTERS[0].stats,
    628,
  );
  world.weapons[0]!.readyAt = Number.POSITIVE_INFINITY;
  world.player.x = -350;
  const prop = world.breakables[0]!;
  const bumper = addEnemy(world, 'nightcrawler', 28, 0);
  bumper.speed = 0;

  stepWorld(world, 1 / 60, neutralInput);
  assert.equal(prop.chainActive, true);
  assert.ok(prop.vx < 0, 'the enemy should launch the prop away from its contact point');
  assert.ok(prop.chainCycles >= 0);
  assert.ok(world.popups.some((popup) => popup.text === 'IMPACT CHAIN'));

  prop.vx = 960;
  prop.vy = 0;
  prop.chainActive = true;
  prop.chainCycles = 0;
  prop.chainVelocityBudget = 1800;
  prop.nextEnemyImpactAt = Number.POSITIVE_INFINITY;
  prop.chainHitUids.clear();
  world.player.x = -350;
  bumper.x = 80;
  bumper.uid = 901;
  bumper.hp = bumper.maxHp = 1;
  const follow = addEnemy(world, 'nightcrawler', 100, 0);
  follow.uid = 902;
  follow.speed = 0;
  follow.hp = follow.maxHp = 1;
  const final = addEnemy(world, 'nightcrawler', 120, 0);
  final.uid = 903;
  final.speed = 0;
  final.hp = final.maxHp = 1;

  for (let i = 0; i < 2400 && !prop.landedHeatActive; i += 1) {
    stepWorld(world, 1 / 60, neutralInput);
  }
  assert.equal(bumper.dying, true);
  assert.equal(follow.dying, true);
  assert.equal(final.dying, true);
  assert.ok(Math.abs(prop.chainVelocityBudget - 1800 * 0.9 ** 3) < 1, 'each lethal cycle should lose 10% of its available velocity');
  assert.ok(prop.chainCycles >= 3);
  assert.equal(prop.landedHeatActive, true);
  assert.equal(world.kills, 3, 'the chain should use one reward path per enemy');
});

test('dense chain contacts keep a readable hit cadence and resist duplicate launch beats', () => {
  const world = createWorld(
    testArea({ x: 0, y: 0, w: 56, h: 42, kind: 'car', propVariant: 'medium-movable' }),
    testCharacter('chain-whip'),
    CHARACTERS[0].stats,
    630,
  );
  world.weapons[0]!.readyAt = Number.POSITIVE_INFINITY;
  world.player.x = -350;
  const prop = world.breakables[0]!;
  prop.chainActive = true;
  prop.chainVelocityBudget = 1800;
  prop.impactIntensity = 3;
  prop.vx = 420;
  prop.nextImpactDamageAt = 0;
  prop.nextEnemyImpactAt = Number.POSITIVE_INFINITY;

  const enemies = [44, 160, 276].map((x, index) => {
    const enemy = addEnemy(world, 'nightcrawler', x, 0);
    enemy.uid = 1000 + index;
    enemy.speed = 0;
    enemy.hp = enemy.maxHp = 1;
    return enemy;
  });
  const hitTimes: number[] = [];
  for (let i = 0; i < 180 && hitTimes.length < enemies.length; i += 1) {
    stepWorld(world, 1 / 60, neutralInput);
    while (hitTimes.length < enemies.filter((enemy) => enemy.dying).length) hitTimes.push(world.now);
  }

  assert.equal(hitTimes.length, 3);
  assert.ok(hitTimes[1]! - hitTimes[0]! >= 110, 'chain hits should have a readable minimum gap');
  assert.ok(hitTimes[2]! - hitTimes[1]! >= 110, 'dense chains should not machine-gun contacts');
  assert.equal(world.kills, 3);
  assert.ok(prop.chainCycles >= 3);
});

test('heavy props remain a useful slow hazard without one-shotting elites', () => {
  const world = createWorld(
    testArea({ x: 0, y: 0, w: 56, h: 56, kind: 'metal-box', propVariant: 'heavy-metal' }),
    testCharacter('chain-whip'),
    CHARACTERS[0].stats,
    631,
  );
  world.weapons[0]!.readyAt = Number.POSITIVE_INFINITY;
  world.player.x = -350;
  const prop = world.breakables[0]!;
  const elite = addEnemy(world, 'crypt-bouncer', 30, 0);
  elite.speed = 0;
  elite.hp = elite.maxHp = 110;

  for (let i = 0; i < 30; i += 1) stepWorld(world, 1 / 60, neutralInput);

  assert.equal(prop.chainActive, true);
  assert.ok(Math.hypot(prop.vx, prop.vy) > 0, 'heavy contact should launch a moving hazard');
  assert.ok(elite.hp < elite.maxHp, 'the heavy hazard should still contribute damage');
  assert.ok(elite.hp > elite.maxHp * 0.65, 'elite damage should stay below a burst-sized chunk');
  assert.equal(world.kills, 0);
});

test('a landed three-cycle prop becomes a pulsing heat hazard that burns nearby enemies', () => {
  const world = createWorld(
    testArea({ x: 0, y: 0, w: 56, h: 56, kind: 'car', propVariant: 'medium-movable' }),
    testCharacter('chain-whip'),
    CHARACTERS[0].stats,
    629,
  );
  world.weapons[0]!.readyAt = Number.POSITIVE_INFINITY;
  world.player.x = -100;
  const prop = world.breakables[0]!;
  prop.chainActive = true;
  prop.chainCycles = 3;
  prop.landedHeatActive = true;
  prop.heatNextTickAt = 0;
  const enemy = addEnemy(world, 'nightcrawler', 100, 0);
  enemy.speed = 0;
  const enemyHp = enemy.hp;
  const playerHp = world.player.hp;

  stepWorld(world, 1 / 60, neutralInput);

  assert.ok(enemy.hp < enemyHp);
  assert.ok(enemy.activeEffects.some((effect) => effect.id === 'burning'));
  assert.ok(world.player.hp < playerHp);
  assert.equal(prop.landedHeatActive, true);
});

test('physics object click priming respects the saved setting', () => {
  const world = createWorld(
    testArea({ x: 80, y: 0, w: 56, h: 42, kind: 'car' }),
    testCharacter('chain-whip'),
    CHARACTERS[0].stats,
    624,
  );
  world.physicsObjectClicksEnabled = false;
  assert.equal(primePhysicsObject(world, 80, 0), null);
  assert.equal(world.breakables[0]?.clickPrimed, false);
});

test('physics object click setting persists and safely defaults for older saves', () => {
  const enabled = normalizeMeta({ version: 4 });
  assert.equal(enabled.physicsObjectClicksEnabled, true);
  const disabled = normalizeMeta({ version: 4, physicsObjectClicksEnabled: false });
  assert.equal(disabled.physicsObjectClicksEnabled, false);
  const updated = reducer(
    { meta: enabled, lastRun: null },
    { type: 'setPhysicsObjectClicks', enabled: false },
  );
  assert.equal(updated.meta.physicsObjectClicksEnabled, false);
});

test('a dash moves the player diagonally and knocks back each enemy in its swept path once', () => {
  const world = createWorld(
    testArea({ x: 320, y: 200, w: 20, h: 20, kind: 'barrier' }),
    testCharacter('chain-whip'),
    CHARACTERS[0]!.stats,
    625,
  );
  world.weapons[0]!.readyAt = Number.POSITIVE_INFINITY;
  const enemy = addEnemy(world, 'nightcrawler', 48, 48);
  enemy.speed = 0;
  const initialPlayerX = world.player.x;
  const initialPlayerY = world.player.y;

  assert.equal(dashPlayer(world, 1, 1), true);
  assert.equal(dashPlayer(world, 1, 0), false, 'a second dash should be blocked during recovery');
  for (let i = 0; i < 8; i += 1) stepWorld(world, 1 / 60, neutralInput);

  assert.ok(world.player.x > initialPlayerX);
  assert.ok(world.player.y > initialPlayerY);
  assert.ok(enemy.kx > 0);
  assert.ok(enemy.ky > 0);
  assert.equal(world.player.dashHitUids.has(enemy.uid), true);
  const knockbackX = enemy.kx;
  const knockbackY = enemy.ky;
  for (let i = 0; i < 8; i += 1) stepWorld(world, 1 / 60, neutralInput);
  assert.ok(enemy.kx < knockbackX);
  assert.ok(enemy.ky < knockbackY);
  assert.equal(world.player.dashHitUids.has(enemy.uid), true);
});

test('dash input is ignored after a run ends and becomes available after recovery', () => {
  const world = createWorld(
    testArea({ x: 320, y: 200, w: 20, h: 20, kind: 'barrier' }),
    testCharacter('chain-whip'),
    CHARACTERS[0]!.stats,
    626,
  );
  assert.equal(dashPlayer(world, 1, 0), true);
  for (let i = 0; i < 55; i += 1) stepWorld(world, 1 / 60, neutralInput);
  assert.equal(dashPlayer(world, -1, 0), true);
  world.outcome = 'dead';
  assert.equal(dashPlayer(world, 1, 0), false);

  const endlessArea = AREAS.find((area) => area.endless);
  assert.ok(endlessArea);
  const transitionWorld = createWorld(endlessArea, testCharacter('chain-whip'), CHARACTERS[0]!.stats, 627);
  transitionWorld.endless!.pendingTransition = 'enter';
  assert.equal(dashPlayer(transitionWorld, 1, 0), false);
});

test('a fixed bench blocks but ignores impact and damage', () => {
  const world = createWorld(
    testArea({ x: 0, y: 0, w: 112, h: 28, kind: 'bench', propVariant: 'fixed-bench' }),
    testCharacter('the-bus'),
    CHARACTERS[0].stats,
    617,
  );
  world.weapons[0]!.readyAt = Number.POSITIVE_INFINITY;
  addProjectile(world, 'block', 5);

  for (let i = 0; i < 12 && world.projectiles.length > 0; i += 1) {
    stepWorld(world, 1 / 30, neutralInput);
  }
  const bench = world.breakables[0]!;
  assert.equal(bench.vx, 0);
  assert.equal(bench.vy, 0);
  assert.equal(bench.broken, false);
  assert.equal(bench.hp, Number.POSITIVE_INFINITY);
  assert.equal(world.projectiles.length, 0);
});

test('a moving prop can damage an enemy without creating a second kill reward', () => {
  const world = createWorld(
    testArea({ x: 0, y: 0, w: 56, h: 56, kind: 'metal-box', propVariant: 'heavy-metal' }),
    testCharacter('the-bus'),
    CHARACTERS[0].stats,
    618,
  );
  world.weapons[0]!.readyAt = Number.POSITIVE_INFINITY;
  const primary = addEnemy(world, 'nightcrawler', 70, 0);
  const nearby = addEnemy(world, 'nightcrawler', 30, 0);
  primary.speed = 0;
  nearby.speed = 0;
  primary.hp = primary.maxHp = 500;
  nearby.hp = nearby.maxHp = 500;
  world.breakables[0]!.vx = 180;
  world.breakables[0]!.impactIntensity = 5;

  for (let i = 0; i < 3; i += 1) stepWorld(world, 1 / 30, neutralInput);
  assert.ok(nearby.hp < nearby.maxHp);
  assert.equal(world.kills, 0);
});

test('a lethal impact burst damages nearby enemies once without duplicating rewards', () => {
  const world = createWorld(
    testArea({ x: 260, y: 200, w: 20, h: 20, kind: 'barrier' }),
    testCharacter('the-bus'),
    CHARACTERS[0].stats,
    619,
  );
  world.weapons[0]!.readyAt = Number.POSITIVE_INFINITY;
  const primary = addEnemy(world, 'nightcrawler', 28, 0);
  const nearby = addEnemy(world, 'nightcrawler', 62, 0);
  primary.speed = 0;
  nearby.speed = 0;
  primary.hp = primary.maxHp = 500;
  nearby.hp = nearby.maxHp = 500;
  addProjectile(world, 'block', 5);

  for (let i = 0; i < 8; i += 1) stepWorld(world, 1 / 30, neutralInput);
  assert.ok(primary.hp < primary.maxHp);
  assert.ok(nearby.hp < nearby.maxHp);
  assert.equal(world.kills, 0);
  assert.ok(world.effects.some((effect) => effect.kind === 'nova'));
});

test('a destroyed street lamp becomes a temporary electricity hazard', () => {
  const world = createWorld(
    testArea({ x: 0, y: 0, w: 28, h: 30, kind: 'street-lamp' }),
    testCharacter('chain-whip'),
    CHARACTERS[0].stats,
    6,
  );
  world.weapons[0]!.readyAt = Number.POSITIVE_INFINITY;
  world.breakables[0]!.hp = 1;
  world.player.x = 150;
  addProjectile(world, 'block');

  for (let i = 0; i < 10 && world.projectiles.length > 0; i += 1) {
    stepWorld(world, 1 / 30, neutralInput);
  }

  const pole = world.breakables[0]!;
  assert.equal(pole.broken, true);
  assert.ok((pole.hazardUntil ?? 0) > world.now);
  assert.equal(world.obstacles.length, 0);

  const hpBefore = world.player.hp;
  world.player.x = 0;
  stepWorld(world, 1 / 30, neutralInput);
  assert.ok(world.player.hp < hpBefore);

  for (let i = 0; i < 180; i += 1) stepWorld(world, 1 / 30, neutralInput);
  assert.ok((pole.hazardUntil ?? 0) <= world.now);
});

function addShockEffect(
  world: ReturnType<typeof createWorld>,
  x: number,
  impactTrigger?: 'stomp' | 'ground-shock',
  durationMs = 16,
) {
  world.effects.push({
    uid: 12_000 + world.effects.length,
    kind: 'slash',
    x,
    y: 0,
    radius: 48,
    angle: 0,
    spread: Math.PI,
    bornAt: world.now,
    expiresAt: world.now + durationMs,
    color: '#fff',
    damage: 1,
    impactIntensity: 4,
    impactTrigger,
    hitUids: new Set(),
    followPlayer: false,
  });
}

test('dormant potholes stay harmless and only tagged ground attacks open them', () => {
  const world = createWorld(
    testArea({ x: 0, y: 0, w: 72, h: 54, kind: 'pothole', pothole: { trigger: 'ground-shock' } }),
    testCharacter('chain-whip'),
    CHARACTERS[0]!.stats,
    620,
  );
  world.weapons[0]!.readyAt = Number.POSITIVE_INFINITY;

  stepWorld(world, 1 / 60, neutralInput);
  assert.equal(world.potholes[0]?.state, 'dormant');
  assert.equal(world.outcome, 'running');
  assert.equal(world.player.hp, world.player.maxHp);

  addShockEffect(world, 0);
  stepWorld(world, 1 / 60, neutralInput);
  assert.equal(world.potholes[0]?.state, 'dormant');

  addShockEffect(world, 0, 'ground-shock');
  stepWorld(world, 1 / 60, neutralInput);
  assert.equal(world.potholes[0]?.state, 'opening');
  assert.equal(world.outcome, 'running');
});

test('open potholes telegraph, then resolve a player fall exactly once', () => {
  const world = createWorld(
    testArea({ x: 0, y: 0, w: 72, h: 54, kind: 'pothole', pothole: { trigger: 'stomp', openingMs: 120 } }),
    testCharacter('chain-whip'),
    CHARACTERS[0]!.stats,
    621,
  );
  world.weapons[0]!.readyAt = Number.POSITIVE_INFINITY;
  addShockEffect(world, 0, 'stomp');
  stepWorld(world, 1 / 60, neutralInput);
  assert.equal(world.potholes[0]?.state, 'opening');

  for (let i = 0; i < 12; i += 1) stepWorld(world, 1 / 60, neutralInput);
  assert.equal(world.potholes[0]?.state, 'open');
  assert.equal(world.outcome, 'dead');
  assert.equal(world.deathCause, 'lethal-pothole');
  assert.equal(world.player.falling, true);
  const fallStartedAt = world.player.fallStartedAt;
  const result = buildResult(world);
  stepWorld(world, 1, neutralInput);
  assert.equal(world.player.fallStartedAt, fallStartedAt);
  assert.equal(buildResult(world).deathCause, result.deathCause);
});

test('enemies fall through an open pothole and use the single reward path', () => {
  const world = createWorld(
    testArea({ x: 100, y: 0, w: 72, h: 54, kind: 'pothole', pothole: { trigger: 'ground-shock', openingMs: 80 } }),
    testCharacter('chain-whip'),
    CHARACTERS[0]!.stats,
    622,
  );
  world.weapons[0]!.readyAt = Number.POSITIVE_INFINITY;
  const enemy = addEnemy(world, 'nightcrawler', 100, 0);
  enemy.speed = 0;
  addShockEffect(world, 100, 'ground-shock');
  stepWorld(world, 1 / 60, neutralInput);
  for (let i = 0; i < 8; i += 1) stepWorld(world, 1 / 60, neutralInput);

  assert.equal(world.potholes[0]?.state, 'open');
  assert.equal(enemy.falling, true);
  assert.equal(enemy.dying, true);
  assert.equal(world.kills, 1);
  assert.equal(world.killsByEnemy[enemy.defId], 1);
  assert.equal(world.pickups.filter((pickup) => pickup.kind === 'xp').length, 1);
  stepWorld(world, 1 / 60, neutralInput);
  assert.equal(world.kills, 1);
  assert.equal(world.killsByEnemy[enemy.defId], 1);
});

test('followers spawn, grow, attack, and expire without exceeding the cap', () => {
  const world = createWorld(
    testArea({ x: 320, y: 200, w: 20, h: 20, kind: 'barrier' }),
    testCharacter('allymaker'),
    CHARACTERS[0]!.stats,
    44,
  );
  const enemy = addEnemy(world, 'nightcrawler', 70, 0);
  world.weapons[0]!.readyAt = 0;
  stepWorld(world, 1 / 30, neutralInput);
  assert.equal(world.followers.length, 4);
  world.weapons[0]!.readyAt = Number.POSITIVE_INFINITY;
  const smallRadius = world.followers[0]!.radius;
  for (let i = 0; i < 40; i += 1) stepWorld(world, 1 / 30, neutralInput);
  assert.ok(world.followers[0]!.radius > smallRadius);
  assert.ok(enemy.hp < enemy.maxHp);
  for (let i = 0; i < 240; i += 1) stepWorld(world, 1 / 30, neutralInput);
  assert.equal(world.followers.length, 0);
});

test('LokPet rolls are deterministic, bounded, and carry a complete variant sheet', () => {
  const first = rollLokPet(createRng(616));
  const second = rollLokPet(createRng(616));
  assert.deepEqual(first, second);
  assert.ok(['animal', 'ghoul', 'bat', 'mote', 'blob', 'mechanical'].includes(first.family));
  assert.ok(first.name.includes('·'));
  assert.ok(first.stats.health >= 18);
  assert.ok(first.stats.damage >= 1);
  assert.ok(first.stats.cooldownMs >= 400);
  assert.ok(first.stats.lifetimeMs >= 90_000);
  assert.ok(first.traitLabel.includes(first.elementLabel) || first.element === 'none');
});

test('generated LokPets are recorded after both cleared and failed runs', () => {
  const roll = rollLokPet(createRng(616));
  let state = { meta: createInitialMeta(), lastRun: null };

  state = reducer(state, {
    type: 'completeRun',
    result: runResult([runPet(roll)], true),
  });
  assert.equal(state.lastRun?.lokPetDiscoveries?.[0]?.newVariant, true);
  assert.equal(state.meta.lokPetHistory.length, 1);
  assert.equal(state.meta.lokPetHistory[0]?.runNumber, 1);
  assert.equal(state.meta.lokPetHistory[0]?.discoveries[0]?.newVariant, true);
  state = reducer(state, {
    type: 'completeRun',
    result: runResult([runPet(roll)], false),
  });

  assert.equal(state.meta.totalRuns, 2);
  assert.equal(state.meta.lokPetCatalog.length, 1);
  assert.equal(state.meta.lokPetCatalog[0]?.variantId, roll.variantId);
  assert.equal(state.meta.lokPetCatalog[0]?.sightings, 2);
  assert.equal(state.lastRun?.lokPetDiscoveries?.[0]?.newVariant, false);
  assert.equal(state.meta.lokPetHistory.length, 2);
  assert.equal(state.meta.lokPetHistory[0]?.runNumber, 2);
  assert.equal(state.meta.lokPetHistory[0]?.discoveries[0]?.newVariant, false);
});

test('repeated LokPet sightings merge rarities and distinct traits without duplicates', () => {
  const roll = rollLokPet(createRng(44));
  const first = runPet(roll, {
    rarity: 'common',
    attackKind: 'shot',
    element: 'none',
    elementLabel: 'untrusted element',
    traitLabel: 'untrusted trait',
  });
  const second = runPet(roll, {
    rarity: 'mythic',
    attackKind: 'pulse',
    element: 'freeze',
    elementLabel: 'untrusted element',
    traitLabel: 'untrusted trait',
  });
  let state = { meta: createInitialMeta(), lastRun: null };

  state = reducer(state, { type: 'completeRun', result: runResult([first], false) });
  state = reducer(state, { type: 'completeRun', result: runResult([second], false) });
  const entry = state.meta.lokPetCatalog[0]!;

  assert.equal(state.meta.lokPetCatalog.length, 1);
  assert.equal(entry.sightings, 2);
  assert.deepEqual(entry.rarities, ['common', 'mythic']);
  assert.deepEqual(
    entry.traits.map(({ attackKind, element }) => `${attackKind}:${element}`),
    ['shot:none', 'pulse:freeze'],
  );
  assert.equal(entry.traits[0]?.label, 'single shot');
  assert.equal(entry.traits[1]?.label, 'pulsating field · freeze');
});

test('LokPet run discoveries separate new intel from repeat progress', () => {
  const roll = rollLokPet(createRng(44));
  const first = runPet(roll, {
    rarity: 'common',
    attackKind: 'shot',
    element: 'none',
  });
  const second = runPet(roll, {
    rarity: 'mythic',
    attackKind: 'pulse',
    element: 'freeze',
  });
  const firstDelta = getLokPetDiscoveries([], [first, first]);
  assert.equal(firstDelta.length, 1);
  assert.equal(firstDelta[0]?.newVariant, true);
  assert.deepEqual(firstDelta[0]?.newRarities, ['common']);
  assert.deepEqual(firstDelta[0]?.newTraits.map(({ attackKind, element }) => `${attackKind}:${element}`), ['shot:none']);
  assert.equal(firstDelta[0]?.sightings, 2);
  assert.equal(firstDelta[0]?.totalSightings, 2);

  let state = { meta: createInitialMeta(), lastRun: null };
  state = reducer(state, { type: 'completeRun', result: runResult([first], false) });
  const secondDelta = getLokPetDiscoveries(state.meta.lokPetCatalog, [second, second]);
  assert.equal(secondDelta[0]?.newVariant, false);
  assert.deepEqual(secondDelta[0]?.newRarities, ['mythic']);
  assert.deepEqual(secondDelta[0]?.newTraits.map(({ attackKind, element }) => `${attackKind}:${element}`), ['pulse:freeze']);
  assert.equal(secondDelta[0]?.sightings, 2);
  assert.equal(secondDelta[0]?.totalSightings, 3);
});

test('version 1 and version 2 saves retain progression and initialize the catalog', () => {
  for (const version of [1, 2]) {
    const legacySave = {
      version,
      selectedCharacterId: CHARACTERS[0]!.id,
      unlockedCharacterIds: [CHARACTERS[0]!.id],
      clearedAreaIds: [AREAS[0]!.id],
      rescuedAllyIds: [],
      discoveryIds: [],
      bestiary: {},
      totalKills: 17,
      totalRuns: 3,
      bestSurvivalSec: 42,
      cred: 12,
      lootTokens: 2,
      onboarded: true,
    };
    const loaded = withStoredMeta(legacySave, loadMeta);

    assert.equal(loaded.version, 26);
    assert.deepEqual(loaded.clearedAreaIds, [AREAS[0]!.id]);
    assert.equal(loaded.totalKills, 17);
    assert.equal(loaded.totalRuns, 3);
    assert.equal(loaded.cred, 12);
    assert.equal(loaded.lokPetCatalog.length, 0);
  }
});

test('run-control preferences normalize safely and reducer updates persistable settings', () => {
  const normalized = normalizeMeta({
    version: 8,
    levelUpPausesEnabled: false,
    minimapVisible: false,
    minimapExpanded: false,
    minimapPosition: { x: 4, y: -2 },
  });
  assert.equal(normalized.levelUpPausesEnabled, false);
  assert.equal(normalized.minimapVisible, false);
  assert.equal(normalized.minimapExpanded, false);
  assert.deepEqual(normalized.minimapPosition, { x: 1, y: 0 });

  const repairedLiveMode = normalizeMeta({
    version: 12,
    liveModeEnabled: true,
    lootPresentation: 'auto-pause',
    levelUpPausesEnabled: true,
    levelUpPresentation: 'pause-focus',
  });
  assert.equal(repairedLiveMode.levelUpPausesEnabled, false);
  assert.equal(repairedLiveMode.lootPresentation, 'queue');
  assert.equal(repairedLiveMode.levelUpPresentation, 'compact-live');

  const store = { meta: createInitialMeta(), lastRun: null };
  const updated = reducer(
    reducer(
      reducer(
        reducer(store, { type: 'setLevelUpPauses', enabled: false }),
        { type: 'setMinimapVisible', enabled: false },
      ),
      { type: 'setMinimapExpanded', enabled: false },
    ),
    { type: 'setMinimapPosition', position: { x: 0.4, y: 0.6 } },
  );
  assert.equal(updated.meta.levelUpPausesEnabled, false);
  assert.equal(updated.meta.minimapVisible, false);
  assert.equal(updated.meta.minimapExpanded, false);
  assert.deepEqual(updated.meta.minimapPosition, { x: 0.4, y: 0.6 });
});

test('relic knowledge normalizes safely and clears unlock the matching recipe forever', () => {
  const normalized = normalizeMeta({
    version: 6,
    knownRelicIds: ['mural-pigment', 'not-a-relic', 'mural-pigment'],
  });
  assert.deepEqual(normalized.knownRelicIds, ['mural-pigment']);

  const result = runResult([], true);
  result.areaId = 'monroe-strip';
  result.discoveryId = 'strip-mural';
  const first = reducer({ meta: createInitialMeta(), lastRun: null }, { type: 'completeRun', result });
  assert.deepEqual(first.meta.knownRelicIds, ['mural-pigment']);
  assert.deepEqual(first.lastRun?.newlyDiscoveredRelicIds, ['mural-pigment']);

  const repeat = reducer(first, { type: 'completeRun', result });
  assert.deepEqual(repeat.meta.knownRelicIds, ['mural-pigment']);
  assert.deepEqual(repeat.lastRun?.newlyDiscoveredRelicIds, []);
});

test('Training Arena target modes retain observed damage and credit lethal hits to their weapon', () => {
  const world = createWorld(testArea({ x: 300, y: 300, w: 30, h: 30, kind: 'crate' }), testCharacter('spray-can'), CHARACTERS[0]!.stats, 616, [], 1, true);
  const nonlethal = addEnemy(world);
  nonlethal.hp = 5;
  nonlethal.trainingDummyMode = 'nonlethal';
  damageEnemy(world, nonlethal, 10, 0, 0, 0, undefined, 0, undefined, 'spray-can');
  assert.equal(nonlethal.hp, 1);
  assert.equal(nonlethal.dying, false);
  assert.equal(world.trainingDamage, 10);
  assert.equal(world.trainingHits, 1);

  const infinite = addEnemy(world, 'nightcrawler', 40, 0);
  infinite.hp = 100;
  infinite.trainingDummyMode = 'infinite';
  damageEnemy(world, infinite, 10, 0, 0, 0, undefined, 0, undefined, 'spray-can');
  assert.equal(infinite.hp, infinite.maxHp);
  assert.equal(world.trainingDamage, 20);

  const lethal = addEnemy(world, 'nightcrawler', 60, 0);
  lethal.hp = 5;
  damageEnemy(world, lethal, 10, 0, 0, 0, undefined, 0, undefined, 'spray-can');
  assert.equal(world.weaponKills['spray-can'], 1);

  const environmentalFinish = addEnemy(world, 'nightcrawler', 80, 0);
  environmentalFinish.hp = 5;
  damageEnemy(world, environmentalFinish, 1, 0, 0, 0, undefined, 0, undefined, 'spray-can');
  damageEnemy(world, environmentalFinish, 10, 0, 0, 0);
  assert.equal(world.weaponKills['spray-can'], 1, 'an uncredited final hit must clear earlier weapon attribution');
});

test('weapon kill unlock progress commits only when a non-training run ends', () => {
  const initial = { meta: createInitialMeta(), lastRun: null };
  const withRack = reducer(initial, { type: 'grantTrainingWeaponRack' });
  const result = runResult([], true);
  result.weaponKills = { 'spray-can': 616 };
  const trainingResult = { ...result, areaId: 'training-arena' };
  const ignored = reducer(withRack, { type: 'completeRun', result: trainingResult });
  assert.equal(ignored.meta.trainingWeaponKills['spray-can'], undefined);

  result.areaId = AREAS[0]!.id;
  const completed = reducer(withRack, { type: 'completeRun', result });
  assert.equal(completed.meta.trainingWeaponKills['spray-can'], 616);
  assert.equal(completed.meta.pendingNotifications.some((notification) => notification.iconId === 'spray-can'), true);
  assert.equal(completed.meta.trainingMailbox.some((notification) => notification.iconId === 'spray-can' && !notification.read), true);
});

test('known relic recipes enter level-up eligibility, apply once, and keep the normal kill path', () => {
  const recipe = RELIC_RECIPES_BY_ID['pigment-bloom']!;
  const world = createWorld(
    testArea({ x: 300, y: 300, w: 30, h: 30, kind: 'crate' }),
    testCharacter('spray-can'),
    CHARACTERS[0]!.stats,
    616,
    [],
    1,
    true,
    null,
    { knownRelicIds: [recipe.relicId] },
  );
  world.weapons[0]!.level = recipe.minWeaponLevel;

  assert.equal(relicRecipeEligibility(world, recipe).eligible, true);
  const staleWorld = createWorld(
    world.area,
    testCharacter('spray-can'),
    CHARACTERS[0]!.stats,
    617,
    [],
    1,
    true,
    null,
    { knownRelicIds: [recipe.relicId] },
  );
  assert.equal(relicRecipeEligibility(staleWorld, recipe).eligible, false);
  assert.match(relicRecipeEligibility(staleWorld, recipe).reason, /Level the base weapon/);

  const card = {
    id: `relic-${recipe.id}`,
    name: recipe.name,
    description: recipe.description,
    weight: 1,
    maxStacks: 1,
    effects: [],
    cardKind: 'relic-evolution' as const,
    relicRecipeId: recipe.id,
  };
  applyUpgrade(world, card);
  assert.equal(world.weapons[0]!.def.id, recipe.result.id);
  assert.equal(world.activeRelicRecipe?.id, recipe.id);
  assert.equal(relicRecipeEligibility(world, recipe).eligible, false);

  const snapshot = hudSnapshot(world);
  assert.deepEqual(snapshot.relicWorkshop.readyRecipeIds, []);
  assert.equal(snapshot.relicWorkshop.activeRecipe?.id, recipe.id);

  const enemy = addEnemy(world, 'nightcrawler', 28, 0);
  enemy.hp = 1;
  world.now = 500;
  stepWorld(world, 0.016, neutralInput);
  assert.equal(world.kills, 1);
  assert.equal(world.lootTokensGained, 0);
});

test('signature evolutions do not duplicate a relic recipe slot', () => {
  const recipe = RELIC_RECIPES.find((candidate) => candidate.baseWeaponId === 'glacier-staff')!;
  const signature = EVOLUTIONS_BY_ID['glacier-constellation']!;
  const signatureCharacter = CHARACTERS.find((candidate) => candidate.id === 'glacierwarden')!;
  const world = createWorld(
    testArea({ x: 300, y: 300, w: 30, h: 30, kind: 'crate' }),
    signatureCharacter,
    signatureCharacter.stats,
    618,
    [],
    1,
    true,
    null,
    { knownRelicIds: [recipe.relicId], unlockedEvolutionIds: [signature.id] },
  );
  assert.equal(world.activeEvolution?.baseWeaponId, recipe.baseWeaponId);
  assert.equal(relicRecipeEligibility(world, recipe).eligible, false);
  assert.match(relicRecipeEligibility(world, recipe).reason, /signature evolution/i);
});

test('First Night recommendations follow authored ordering while preserving replay', () => {
  assert.deepEqual(
    FIRST_NIGHT_CHAPTERS.slice(0, 5).map((chapter) => chapter.areaId),
    ['monroe-strip', 'back-alley', 'rooftops', 'crystal-cellar', 'bar-siege'],
  );

  const first = recommendedFirstNightChapter([], ['monroe-strip']);
  assert.equal(first?.areaId, 'monroe-strip');

  const afterMonroe = recommendedFirstNightChapter(
    ['monroe-strip'],
    ['monroe-strip', 'back-alley'],
  );
  assert.equal(afterMonroe?.areaId, 'back-alley');

  const replayStillAvailable = recommendedFirstNightChapter(
    ['monroe-strip', 'back-alley'],
    ['monroe-strip', 'back-alley', 'rooftops'],
  );
  assert.equal(replayStillAvailable?.areaId, 'rooftops');

  const skipsLockedLeads = recommendedFirstNightChapter(
    ['monroe-strip'],
    ['monroe-strip', 'crystal-cellar'],
  );
  assert.equal(skipsLockedLeads?.areaId, 'crystal-cellar');

  assert.equal(
    recommendedFirstNightChapter(
      FIRST_NIGHT_CHAPTERS.map((chapter) => chapter.areaId),
      FIRST_NIGHT_CHAPTERS.map((chapter) => chapter.areaId),
    ),
    undefined,
  );
});

test('First Night cue hands off from the run engine into the result', () => {
  const area = {
    ...AREAS.find((candidate) => candidate.id === 'monroe-strip')!,
    durationSec: 120,
    waves: [],
    rescueAllyId: undefined,
  };
  const world = createWorld(area, testCharacter('chain-whip'), CHARACTERS[0]!.stats, 616);
  world.weapons[0]!.readyAt = Number.POSITIVE_INFINITY;

  for (let i = 0; i < 27 * 30; i += 1) stepWorld(world, 1 / 30, neutralInput);
  assert.equal(world.firstNightBeatTriggered, false);
  assert.equal(hudSnapshot(world).firstNightBeat, undefined);

  for (let i = 0; i < 3 * 30; i += 1) stepWorld(world, 1 / 30, neutralInput);
  assert.equal(world.firstNightBeatTriggered, true);
  assert.equal(hudSnapshot(world).firstNightBeat?.title, 'The mural is a map');
  assert.ok(world.alerts.some((alert) => alert.text.includes('The mural is a map')));

  const result = buildResult(world);
  assert.equal(result.firstNight?.chapter, 1);
  assert.equal(result.firstNight?.beatTriggered, true);
  assert.equal(result.firstNight?.goal.includes('Monroe'), true);
});

test('First Night rescue and discovery handoff stays attached to the shared thread', () => {
  const area = AREAS.find((candidate) => candidate.id === 'monroe-strip')!;
  const world = createWorld(area, testCharacter('chain-whip'), CHARACTERS[0]!.stats, 617);
  world.rescue.status = 'freed';
  world.outcome = 'cleared';

  const result = buildResult(world);
  assert.equal(result.rescuedAllyId, area.rescueAllyId);
  assert.equal(result.discoveryId, area.discoveryId);
  assert.equal(result.firstNight?.label, 'The lights stay on');
  assert.equal(result.firstNight?.consequence.includes('Vee'), true);

  let state = { meta: createInitialMeta(), lastRun: null };
  state = reducer(state, { type: 'completeRun', result });
  assert.equal(state.meta.rescuedAllyIds.includes(area.rescueAllyId!), true);
  assert.equal(state.meta.discoveryIds.includes(area.discoveryId!), true);
  assert.equal(state.meta.clearedAreaIds.includes(area.id), true);
});

test('First Night data stays optional for older and malformed save-shaped state', () => {
  const loaded = normalizeMeta({
    version: 1,
    clearedAreaIds: ['monroe-strip', 'not-an-area'],
    discoveryIds: ['mural', 'not-a-discovery'],
  });
  assert.deepEqual(loaded.clearedAreaIds, ['monroe-strip']);
  assert.deepEqual(loaded.discoveryIds, []);
  assert.equal(
    recommendedFirstNightChapter(loaded.clearedAreaIds, ['monroe-strip', 'back-alley'])?.areaId,
    'back-alley',
  );
});

test('crew activities stay autonomous, preferred, seeded, and safely normalized', () => {
  const allies = ['vee', 'deacon', 'nyx', 'sable', 'mamajo'];
  const first = rollCrewActivities(allies, 12);
  const repeat = rollCrewActivities(allies, 12);
  const next = rollCrewActivities(allies, 13);

  assert.deepEqual(first, repeat);
  assert.notDeepEqual(first, next);
  for (const allyId of allies) {
    assert.ok(preferredActivitiesForAlly(allyId).some((activity) => activity.id === first[allyId]));
  }

  const repaired = normalizeCrewActivities(
    { vee: 'not-an-activity', deacon: 'fortify-doors', unknown: 'field-rations' },
    allies,
    12,
  );
  assert.equal(repaired.vee, first.vee);
  assert.equal(repaired.deacon, 'fortify-doors');
  assert.equal('unknown' in repaired, false);

  const meta = createInitialMeta();
  const crewMeta = {
    ...meta,
    rescuedAllyIds: allies,
    crewActivitySeed: 12,
    crewActivityByAlly: first,
  };
  const effects = crewActivityEffects(crewMeta);
  assert.ok(effects.length >= allies.length);
  assert.ok(effects.every((effect) => ['maxHp', 'armor', 'magnet', 'speed', 'area', 'haste', 'power'].includes(effect.stat)));
  const entered = reducer({ meta: crewMeta, lastRun: null }, { type: 'enterHideout' });
  assert.equal(entered.meta.crewActivitySeed, 13);
  assert.deepEqual(
    entered.meta.crewActivityByAlly,
    rollCrewActivities(allies, 13),
  );
});

test('crew rumors roll once, survive reloads, and consume only on completed runs', () => {
  const activities = { vee: 'fortify-doors' as const, nyx: 'scout-routes' as const };
  const first = rollCrewRumor(['vee', 'nyx'], activities, 8);
  const repeat = rollCrewRumor(['vee', 'nyx'], activities, 8);
  assert.deepEqual(first, repeat);
  assert.ok(first);
  assert.ok(getCrewRumor(first.rumorId)?.activityAffinities.includes(activities[first.allyId as 'vee' | 'nyx']));
  assert.equal(rollCrewRumor([], activities, 8), null);

  let state = {
    meta: {
      ...createInitialMeta(),
      rescuedAllyIds: ['vee', 'nyx'],
      crewActivityByAlly: activities,
      crewActivitySeed: 7,
    },
    lastRun: null,
  };
  state = reducer(state, { type: 'enterHideout' });
  assert.ok(state.meta.activeCrewRumor);
  const reloaded = normalizeMeta(state.meta);
  assert.deepEqual(reloaded.activeCrewRumor, state.meta.activeCrewRumor);
  assert.equal(
    normalizeMeta({
      ...state.meta,
      activeCrewRumor: { rumorId: 'not-real', allyId: 'vee', generatedAtSeed: 8 },
    }).activeCrewRumor,
    null,
  );

  const rumor = state.meta.activeCrewRumor!;
  const world = createWorld(
    AREAS[0]!,
    testCharacter('chain-whip'),
    CHARACTERS[0]!.stats,
    616,
    [],
    1,
    true,
    rumor,
  );
  const result = buildResult(world);
  assert.equal(result.crewRumor?.rumorId, rumor.rumorId);
  state = reducer(state, { type: 'completeRun', result });
  assert.equal(state.meta.activeCrewRumor, null);
});

test('crew rumors apply bounded effects through existing run systems', () => {
  const bellWorld = createWorld(
    testArea({ x: 300, y: 300, w: 30, h: 30, kind: 'crate' }),
    testCharacter('chain-whip'),
    CHARACTERS[0]!.stats,
    616,
    [],
    1,
    true,
    { rumorId: 'bell-shock', allyId: 'vee', generatedAtSeed: 1 },
  );
  const bellEnemy = addEnemy(bellWorld, 'nightcrawler', 18, 0);
  bellEnemy.ghostUntil = 0;
  stepWorld(bellWorld, 1 / 30, neutralInput);
  stepWorld(bellWorld, 1 / 30, neutralInput);
  assert.equal(bellWorld.rumorTriggered, true);
  assert.ok(bellWorld.effects.some((effect) => effect.color === '#fbbf24'));
  assert.ok(Math.abs(bellEnemy.kx) + Math.abs(bellEnemy.ky) > 0);

  const baseWorld = createWorld(testArea({ x: 300, y: 300, w: 30, h: 30, kind: 'crate' }), testCharacter('chain-whip'), CHARACTERS[0]!.stats, 616);
  const shortcutWorld = createWorld(testArea({ x: 300, y: 300, w: 30, h: 30, kind: 'crate' }), testCharacter('chain-whip'), CHARACTERS[0]!.stats, 616, [], 1, true, { rumorId: 'painted-shortcut', allyId: 'nyx', generatedAtSeed: 1 });
  stepWorld(baseWorld, 1 / 60, { moveX: 1, moveY: 0, ultimate: false });
  stepWorld(shortcutWorld, 1 / 60, { moveX: 1, moveY: 0, ultimate: false });
  assert.equal(shortcutWorld.player.vx - baseWorld.player.vx, 44);
  assert.equal(shortcutWorld.rumorTriggered, true);

  const pantryWorld = createWorld(testArea({ x: 300, y: 300, w: 30, h: 30, kind: 'crate' }), testCharacter('chain-whip'), CHARACTERS[0]!.stats, 616, [], 1, true, { rumorId: 'pantry-surge', allyId: 'vee', generatedAtSeed: 1 });
  pantryWorld.player.hp = 1;
  assert.equal(claimRumorEmergencyHeal(pantryWorld), true);
  assert.ok(pantryWorld.player.hp > 1);
  assert.equal(claimRumorEmergencyHeal(pantryWorld), false);

  const magnetWorld = createWorld(testArea({ x: 300, y: 300, w: 30, h: 30, kind: 'crate' }), testCharacter('chain-whip'), CHARACTERS[0]!.stats, 616, [], 1, true, { rumorId: 'magnet-parade', allyId: 'nyx', generatedAtSeed: 1 });
  magnetWorld.rumorMagnetNextAt = 0;
  magnetWorld.pickups.push({ uid: 990, kind: 'xp', x: 200, y: 0, vx: 0, vy: 0, value: 4, bornAt: 0 });
  stepWorld(magnetWorld, 1 / 60, neutralInput);
  assert.equal(magnetWorld.rumorTriggered, true);
  assert.ok(Math.abs(magnetWorld.pickups[0]?.vx ?? 0) > 0);

  const broadcastWorld = createWorld(AREAS.find((area) => area.endless)!, testCharacter('chain-whip'), CHARACTERS[0]!.stats, 616, [], 1, true, { rumorId: 'basement-broadcast', allyId: 'sable', generatedAtSeed: 1 });
  broadcastWorld.endless!.maxDistancePx = 4000;
  broadcastWorld.time = 49.99;
  broadcastWorld.now = 49_990;
  stepWorld(broadcastWorld, 1 / 30, neutralInput);
  assert.equal(broadcastWorld.rumorBroadcastAvailable, false);
  assert.ok(broadcastWorld.alerts.some((alert) => alert.text.includes('RUMOR')));
});

test('vendor purchases spend cred exactly once and stop at the catalog cap', () => {
  const item = VENDOR_CATALOG_BY_ID['running-shoes']!;
  let state = { meta: { ...createInitialMeta(), cred: item.cost * 3 }, lastRun: null };

  state = reducer(state, { type: 'buyVendorItem', id: item.id });
  assert.equal(state.meta.cred, item.cost * 2);
  assert.equal(state.meta.vendorPurchases[item.id], 1);

  state = reducer(state, { type: 'buyVendorItem', id: item.id });
  assert.equal(state.meta.cred, item.cost);
  assert.equal(state.meta.vendorPurchases[item.id], 2);

  state = reducer(state, { type: 'buyVendorItem', id: item.id });
  assert.equal(state.meta.cred, 0);
  assert.equal(state.meta.vendorPurchases[item.id], 3);
  state = reducer(state, { type: 'buyVendorItem', id: item.id });
  assert.equal(state.meta.cred, 0);
  assert.equal(state.meta.vendorPurchases[item.id], 3);
});

test('vendor save migration sanitizes unknown ids and clamps stacks', () => {
  const item = VENDOR_CATALOG_BY_ID['reinforced-hoodie']!;
  const normalized = normalizeMeta({
    version: 4,
    cred: 40,
    vendorPurchases: {
      [item.id]: 999,
      'not-a-real-item': 80,
      'negative-item': -4,
    },
  });

  assert.equal(normalized.vendorPurchases[item.id], item.maxStacks);
  assert.equal(normalized.vendorPurchases['not-a-real-item'], undefined);
  assert.equal(normalized.vendorPurchases['negative-item'], undefined);

  const refreshed = withStoredMeta(
    { version: 4, cred: 40, vendorPurchases: { [item.id]: 2 } },
    loadMeta,
  );
  assert.equal(refreshed.vendorPurchases[item.id], 2);
});

test('vendor stat caps and utilities affect runs without developer unlock grants', () => {
  const base = createInitialMeta();
  const meta = {
    ...base,
    devModeAllUnlocks: true,
    vendorPurchases: {
      'reinforced-hoodie': 99,
      'plated-vest': 99,
      'starting-edge': 2,
      'scavenger-cut': 3,
    },
  };
  const armoredCharacter = {
    ...CHARACTERS[0]!,
    stats: { ...CHARACTERS[0]!.stats, armor: 0.55 },
  };
  const stats = effectiveStats(armoredCharacter, meta);

  assert.equal(stats.armor, 0.6);
  assert.ok(stats.maxHp <= 300);
  assert.equal(startingWeaponLevel(meta), 3);
  assert.equal(rewardCredMultiplier(meta), 1.3);

  const noPurchases = effectiveStats(CHARACTERS[0]!, { ...base, devModeAllUnlocks: true });
  assert.equal(noPurchases.maxHp, CHARACTERS[0]!.stats.maxHp);
});

test('character fatigue summary accurately reflects current fatigue penalties on stats before starting a run', () => {
  const base = createInitialMeta();
  const character = CHARACTERS[0]!;

  // 1. Fresh character
  const freshSummary = getCharacterFatigueSummary(character, base);
  assert.equal(freshSummary.isFatigued, false);
  assert.equal(freshSummary.fatiguePct, 0);
  assert.equal(freshSummary.effectiveStats.maxHp, character.stats.maxHp);
  assert.equal(freshSummary.diffs.maxHp, 0);

  // 2. Fatigued character (e.g. 4% fatigue)
  const fatiguedMeta = {
    ...base,
    fatigueByCharacter: {
      [character.id]: 4,
    },
  };
  const fatiguedSummary = getCharacterFatigueSummary(character, fatiguedMeta);
  assert.equal(fatiguedSummary.isFatigued, true);
  assert.equal(fatiguedSummary.fatiguePct, 4);
  assert.equal(fatiguedSummary.maxFatiguePct, 5);

  // HP should be reduced by exactly 4%
  const expectedHp = character.stats.maxHp * (1 - 0.04);
  assert.equal(fatiguedSummary.effectiveStats.maxHp, expectedHp);
  assert.ok(Math.abs(fatiguedSummary.diffs.maxHp - (-0.04 * character.stats.maxHp)) < 1e-6);

  // Speed should be reduced by 4%
  const expectedSpeed = character.stats.speed * (1 - 0.04);
  assert.equal(fatiguedSummary.effectiveStats.speed, expectedSpeed);

  // Power should be reduced by 4%
  const expectedPower = character.stats.power * (1 - 0.04);
  assert.equal(fatiguedSummary.effectiveStats.power, expectedPower);

  // Cooldown delay should increase haste by 4%
  const expectedHaste = character.stats.haste * (1 + 0.04);
  assert.equal(fatiguedSummary.effectiveStats.haste, expectedHaste);

  // Unaffected stats like crit and lifesteal should remain unchanged
  assert.equal(fatiguedSummary.effectiveStats.crit, character.stats.crit);
  assert.equal(fatiguedSummary.effectiveStats.lifesteal, character.stats.lifesteal);
});

test('owned challenge contracts scale enemy pressure and payout', () => {
  const area: AreaDef = {
    ...AREAS[0]!,
    id: 'challenge-test-area',
    durationSec: 30,
    waves: [{ fromSec: 0, toSec: 30, enemyId: 'nightcrawler', ratePerSec: 1, burst: 1 }],
    obstacles: [],
    rescueAllyId: undefined,
  };
  const redline = CHALLENGE_CONTRACTS_BY_ID.redline!;
  const world = createWorld(area, testCharacter('chain-whip'), CHARACTERS[0]!.stats, 616, [redline]);
  world.cred = 100;
  const result = buildResult(world);

  assert.equal(world.challenges[0]?.id, 'redline');
  assert.equal(result.cred, 130);
  assert.equal(result.challenges?.[0]?.name, redline.name);
  assert.equal(result.challenges?.[0]?.bonusCred, 30);
});

test('malformed catalog records are ignored and cannot inject presentation fields', () => {
  const roll = rollLokPet(createRng(616));
  const loaded = withStoredMeta({
    version: 3,
    lokPetCatalog: [
      null,
      { variantId: 'unknown-variant', sightings: 99 },
      {
        variantId: roll.variantId,
        family: 'unsafe-family',
        silhouette: 'unsafe-silhouette',
        palette: { body: '<script>bad</script>' },
        rarities: ['rare', 'not-a-rarity', 'rare'],
        sightings: 2,
        traits: [
          {
            attackKind: 'shot',
            element: 'fire',
            elementLabel: '<script>bad</script>',
            label: '<img src=x onerror=alert(1)>',
          },
          {
            attackKind: 'shot',
            element: 'fire',
            elementLabel: 'duplicate',
            label: 'duplicate',
          },
          { attackKind: 'not-an-attack', element: 'fire' },
        ],
      },
    ],
    lokPetHistory: [
      null,
      {
        runNumber: 4,
        recordedAt: Date.now(),
        areaId: 'not-a-real-area',
        characterId: 'not-a-real-character',
        discoveries: [{
          variantId: roll.variantId,
          sightings: 2,
          totalSightings: 2,
          newVariant: true,
          newRarities: ['mythic', 'not-a-rarity', 'mythic'],
          newTraits: [
            {
              attackKind: 'pulse',
              element: 'freeze',
              elementLabel: 'untrusted',
              label: '<script>bad</script>',
            },
            { attackKind: 'bad-attack', element: 'freeze' },
          ],
        }],
      },
    ],
  }, loadMeta);
  const entry = loaded.lokPetCatalog[0]!;

  assert.equal(loaded.lokPetCatalog.length, 1);
  assert.deepEqual(entry.palette, roll.palette);
  assert.deepEqual(entry.rarities, ['rare']);
  assert.deepEqual(entry.traits, [{
    attackKind: 'shot',
    element: 'fire',
    elementLabel: 'fire',
    label: 'single shot · fire',
  }]);
  assert.equal(entry.sightings, 2);
  assert.equal(loaded.lokPetHistory.length, 1);
  assert.deepEqual(loaded.lokPetHistory[0]?.discoveries[0]?.newRarities, ['mythic']);
  assert.deepEqual(loaded.lokPetHistory[0]?.discoveries[0]?.newTraits, [{
    attackKind: 'pulse',
    element: 'freeze',
    elementLabel: 'freeze',
    label: 'pulsating field · freeze',
  }]);
});

test('a LokPet chest prize spawns a generated companion and exposes it to the HUD', () => {
  const world = createWorld(
    testArea({ x: 320, y: 200, w: 20, h: 20, kind: 'barrier' }),
    testCharacter('chain-whip'),
    CHARACTERS[0]!.stats,
    616,
  );
  world.weapons[0]!.readyAt = Number.POSITIVE_INFINITY;
  assert.equal(world.lokPets.length, 0);
  const prize = { kind: 'lokpet' as const, label: 'LokPet hatch', lokPet: rollLokPet(createRng(616)) };
  claimLootPrize(world, prize);
  assert.equal(world.lokPets.length, 1);
  assert.equal(prize.lokPet.variantId, world.lokPets[0]?.variantId);
  claimLootPrize(world, prize);
  assert.equal(world.lokPets.length, 1, 'a replayed reel landing cannot duplicate the companion');
  const snapshot = hudSnapshot(world);
  assert.equal(snapshot.lokPets.length, 1);
  assert.equal(snapshot.lokPets[0]?.ghost, false);
});

test('saved LokPets enter as loadout companions, consume stamina, and never clone themselves', () => {
  const roll = rollLokPet(createRng(617));
  const world = createWorld(
    testArea({ x: 320, y: 200, w: 20, h: 20, kind: 'barrier' }),
    testCharacter('chain-whip'),
    CHARACTERS[0]!.stats,
    617,
    [],
    1,
    true,
    null,
    { startingLokPets: [roll] },
  );
  const result = buildResult(world);
  assert.equal(result.lokPets.length, 1);
  assert.equal(result.lokPets[0]?.origin, 'loadout');

  const startedAt = Date.now();
  const state = {
    meta: {
      ...createInitialMeta(),
      savedLokPets: [{ id: 'packed-pet', roll, stamina: 1 }],
      selectedLokPetIds: ['packed-pet'],
      petElixirs: 0,
      petElixirUpdatedAt: startedAt,
    },
    lastRun: null,
  };
  const afterRun = reducer(state, { type: 'completeRun', result });
  assert.equal(afterRun.meta.savedLokPets.length, 1, 'loadout pets are not re-saved as chest captures');
  assert.equal(afterRun.meta.savedLokPets[0]?.stamina, 0);
  assert.deepEqual(afterRun.meta.selectedLokPetIds, []);

  const restored = reducer(afterRun, { type: 'restoreSavedLokPet', id: 'packed-pet', now: startedAt + 20 * 60 * 1000 });
  assert.equal(restored.meta.petElixirs, 2, 'one of the three regenerated elixirs restores the pet');
  assert.equal(restored.meta.savedLokPets[0]?.stamina, 1);
});

test('LokPets follow, apply elemental attacks, explode, and become transparent ghosts', () => {
  const world = createWorld(
    testArea({ x: 320, y: 200, w: 20, h: 20, kind: 'barrier' }),
    testCharacter('chain-whip'),
    CHARACTERS[0]!.stats,
    44,
  );
  world.weapons[0]!.readyAt = Number.POSITIVE_INFINITY;
  const base = rollLokPet(createRng(44));
  const petRoll = {
    ...base,
    attackKind: 'explosion' as const,
    element: 'freeze' as const,
    elementLabel: 'freeze',
    stats: { ...base.stats, cooldownMs: 120, range: 260, explosionRadius: 110 },
  };
  const pet = spawnLokPet(world, petRoll);
  const firstEnemy = addEnemy(world, 'nightcrawler', 78, 0);
  const secondEnemy = addEnemy(world, 'nightcrawler', 98, 0);
  pet.readyAt = 0;

  for (let i = 0; i < 100; i += 1) stepWorld(world, 1 / 60, neutralInput);

  assert.ok(firstEnemy.hp < firstEnemy.maxHp);
  assert.ok(secondEnemy.hp < secondEnemy.maxHp);
  assert.ok(firstEnemy.activeEffects.some((effect) => effect.id === 'freeze') || firstEnemy.dying);
  pet.ghostAt = world.now + 10;
  for (let i = 0; i < 3; i += 1) stepWorld(world, 1 / 60, neutralInput);
  assert.equal(pet.ghost, true);
  assert.equal(hudSnapshot(world).lokPets[0]?.ghost, true);

  pet.expiresAt = world.now + 10;
  for (let i = 0; i < 3; i += 1) stepWorld(world, 1 / 60, neutralInput);
  assert.equal(world.lokPets.length, 0);
  assert.equal(world.lokPetHistory.length, 1);
});

test('legendary LokPet specials affect pickups, recovery, and combat time', () => {
  const makeWorld = () => createWorld(
    testArea({ x: 400, y: 400, w: 20, h: 20, kind: 'barrier' }),
    testCharacter('chain-whip'),
    CHARACTERS[0]!.stats,
    616,
  );
  const base = rollLokPet(createRng(44));

  const prismWorld = makeWorld();
  prismWorld.weapons[0]!.readyAt = Number.POSITIVE_INFINITY;
  prismWorld.pickups.push({ uid: 801, kind: 'xp', x: 200, y: 0, vx: 0, vy: 0, value: 1, bornAt: 0 });
  const prism = spawnLokPet(prismWorld, { ...base, variantId: 'prism-moth', specialAbility: 'prism-collect', legendary: true });
  prism.specialReadyAt = 0;
  stepWorld(prismWorld, 1 / 60, neutralInput);
  assert.ok(prismWorld.pickups[0]!.vx < 0, 'Prism Moth must pull pickups toward the player');

  const voidWorld = makeWorld();
  voidWorld.weapons[0]!.readyAt = Number.POSITIVE_INFINITY;
  voidWorld.pickups.push({ uid: 802, kind: 'xp', x: 220, y: 0, vx: 0, vy: 0, value: 1, bornAt: 0 });
  const voidPup = spawnLokPet(voidWorld, { ...base, variantId: 'void-pup', specialAbility: 'void-fetch', legendary: true });
  voidPup.specialReadyAt = 0;
  stepWorld(voidWorld, 1 / 60, neutralInput);
  assert.ok(voidWorld.pickups.length === 0 || Math.abs(voidWorld.pickups[0]!.x - voidWorld.player.x) < 30, 'Void Pup must fetch a reward');

  const emberWorld = makeWorld();
  emberWorld.weapons[0]!.readyAt = Number.POSITIVE_INFINITY;
  emberWorld.player.hp = emberWorld.player.maxHp - 10;
  const ember = spawnLokPet(emberWorld, { ...base, variantId: 'ember-koi', specialAbility: 'ember-rescue', legendary: true });
  ember.specialReadyAt = 0;
  stepWorld(emberWorld, 1 / 60, neutralInput);
  assert.equal(emberWorld.player.hp, emberWorld.player.maxHp - 6, 'Ember Koi must restore four HP');

  const clockWorld = makeWorld();
  clockWorld.weapons[0]!.readyAt = 5000;
  clockWorld.projectiles.push({
    uid: 803, x: 90, y: 0, vx: -50, vy: 0, radius: 4, damage: 5, impactIntensity: 0,
    fromPlayer: false, expiresAt: 5000, targetUid: null, turnRate: 0, color: '#fff', trail: [],
    pierce: 0, hitUids: new Set(), obstacleUids: new Set(),
  });
  const clock = spawnLokPet(clockWorld, { ...base, variantId: 'clockwork-beetle', specialAbility: 'clock-pause', legendary: true });
  clock.specialReadyAt = 0;
  stepWorld(clockWorld, 1 / 60, neutralInput);
  assert.ok(clock.specialActiveUntil > clockWorld.now, 'Clockwork Beetle must enter its accelerated-face state');
  assert.ok(clockWorld.projectiles[0]!.pausedUntil! > clockWorld.now, 'Clockwork Beetle must pause hostile projectiles');
  assert.ok(clockWorld.weapons[0]!.readyAt < 5000, 'Clockwork Beetle must borrow weapon cooldown time');
});

test('every legendary signature enters its distinct combat path in a real world', () => {
  const ids = [
    'bellwright',
    'mawheel',
    'lantern-widow',
    'brassback',
    'paper-saint',
    'eclipse-pilgrim',
    'bloomheart',
    'marionette-king',
    'cryo-mantis',
    'neon-leviathan',
  ] as const;

  const worlds = Object.fromEntries(ids.map((id) => {
    const character = getCharacter(id);
    const world = createWorld(
      testArea({ x: 400, y: 400, w: 20, h: 20, kind: 'barrier' }),
      character,
      character.stats,
      616,
    );
    addEnemy(world, 'nightcrawler', 72, 0);
    addEnemy(world, 'nightcrawler', 92, 18).uid += 1;
    addEnemy(world, 'nightcrawler', 108, -18).uid += 2;
    world.weapons[0]!.readyAt = 0;
    stepWorld(world, 1 / 60, neutralInput);
    assert.ok(world.weapons[0]!.readyAt > world.now, `${id} must fire through normal weapon cadence`);
    return [id, world];
  })) as Record<(typeof ids)[number], ReturnType<typeof createWorld>>;

  assert.ok(worlds.bellwright.projectiles.some((projectile) => projectile.reverseAt));
  assert.ok(worlds.mawheel.player.dashUntil > worlds.mawheel.now);
  assert.ok(worlds['lantern-widow'].effects.some((effect) => effect.kind === 'web'));
  assert.ok(worlds.brassback.enemies[0]!.kx < 0, 'Steam Harpoon must pull toward the player');
  assert.ok(worlds['paper-saint'].projectiles.length >= 3 && worlds['paper-saint'].followers.length >= 2);
  assert.ok(worlds['eclipse-pilgrim'].effects.some((effect) => effect.kind === 'hazard' && effect.pullStrength));
  assert.ok(worlds.bloomheart.effects.some((effect) => effect.kind === 'hazard') && worlds.bloomheart.effects.some((effect) => effect.kind === 'web'));
  assert.ok(worlds['marionette-king'].enemies.filter((enemy) => enemy.convertedUntil > worlds['marionette-king'].now).length >= 2);
  assert.equal(worlds['cryo-mantis'].effects.filter((effect) => effect.kind === 'laser').length, 2);
  assert.ok(worlds['neon-leviathan'].effects.some((effect) => effect.kind === 'ring'), 'Tidal Memory must replay the sampled route');
});

test('formation-tagged waves release deterministic positions', () => {
  const area = {
    ...testArea({ x: 320, y: 200, w: 20, h: 20, kind: 'barrier' }),
    waves: [{ fromSec: 0, toSec: 10, enemyId: 'nightcrawler', ratePerSec: 1, burst: 3, formation: 'wall' as const }],
  };
  const first = createWorld(area, testCharacter('chain-whip'), CHARACTERS[0]!.stats, 91);
  const second = createWorld(area, testCharacter('chain-whip'), CHARACTERS[0]!.stats, 91);
  for (let i = 0; i < 31; i += 1) {
    stepWorld(first, 1 / 30, neutralInput);
    stepWorld(second, 1 / 30, neutralInput);
  }
  assert.equal(first.enemies.length, 3);
  assert.deepEqual(first.enemies.map((enemy) => [enemy.x, enemy.y]), second.enemies.map((enemy) => [enemy.x, enemy.y]));
});

test('city blocks are deterministic and keep a central crossing through river rows', () => {
  const first = generateChunk(4, 3, 616);
  const second = generateChunk(4, 3, 616);
  assert.deepEqual(first, second);
  assert.equal(first.hasRiver, true);
  assert.equal(first.buildings.length, 4);
  assert.ok(first.obstacles.filter((obstacle) => obstacle.kind === 'building').length >= 16);
  assert.equal(first.obstacles.filter((obstacle) => obstacle.kind === 'river').length, 2);
  assert.ok(first.buildingEntrances.length > 0);
  assert.equal(first.buildings.filter((building) => building.supplyKind).length, 1);
});

test('a block supply spot is inside its building and clear of solid props', () => {
  for (const seed of [616, 617, 618, 619]) {
    const chunk = generateChunk(0, 0, seed);
    const building = chunk.buildings.find((candidate) => candidate.supplyKind);
    if (!building) continue;
    const supply = buildingSupplyPoint(building);
    assert.ok(Math.abs(supply.x - building.x) < building.w / 2 - 14);
    assert.ok(Math.abs(supply.y - building.y) < building.h / 2 - 14);
    assert.ok(chunk.obstacles.every((obstacle) =>
      Math.abs(supply.x - obstacle.x) >= obstacle.w / 2 + 10 ||
      Math.abs(supply.y - obstacle.y) >= obstacle.h / 2 + 10,
    ));
  }
});

test('river rows reserve bridges and mark non-crossing edges', () => {
  const bridge = generateChunk(4, 3, 616);
  const riverEdge = generateChunk(5, 3, 616);

  assert.equal(bridge.blockKind, 'bridge');
  assert.equal(bridge.riverCrossingX, 0);
  assert.equal(bridge.landmark?.kind, 'bridge');
  assert.equal(riverEdge.blockKind, 'river-edge');
  assert.equal(riverEdge.riverCrossingX, null);
  assert.equal(riverEdge.obstacles.filter((obstacle) => obstacle.kind === 'river').length, 1);
});

test('endless distance bands are seeded, readable, and distinct', () => {
  assert.deepEqual(ENDLESS_BANDS.map((band) => getEndlessBand(band.thresholdPx).id), ENDLESS_BANDS.map((band) => band.id));
  const core = generateChunk(0, 0, 616);
  const floodwall = generateChunk(0, 2, 616);
  const railShadow = generateChunk(4, 0, 616);
  const threshold = generateChunk(9, 0, 616);
  assert.equal(core.band, 'core');
  assert.equal(floodwall.band, 'floodwall');
  assert.equal(railShadow.band, 'rail-shadow');
  assert.equal(threshold.band, 'outer-threshold');
  assert.notEqual(floodwall.bandAccent, core.bandAccent);
  assert.deepEqual(threshold, generateChunk(9, 0, 616));
  assert.ok(threshold.obstacles.some((obstacle) => obstacle.kind === 'reflective-surface'));
});

test('endless band discovery creates an optional beacon and pays it once', () => {
  const area = AREAS.find((entry) => entry.endless)!;
  const world = createWorld(area, testCharacter('chain-whip'), CHARACTERS[0]!.stats, 616);
  world.player.x = 950;
  stepWorld(world, 1 / 60, neutralInput);
  assert.equal(world.endless?.currentBandId, 'floodwall');
  assert.equal(world.endless?.routeEvent?.phase, 'available');
  const event = world.endless!.routeEvent!;
  world.player.x = event.x;
  world.player.y = event.y;
  stepWorld(world, 1 / 60, neutralInput);
  assert.equal(world.endless?.routeEvent?.phase, 'claimed');
  const cred = world.cred;
  const tokens = world.lootTokensGained;
  stepWorld(world, 1 / 60, neutralInput);
  assert.equal(world.cred, cred);
  assert.equal(world.lootTokensGained, tokens);
  assert.ok(world.endless?.discoveredRouteEventIds.has('beacon:floodwall'));
});

test('endless discoveries survive save normalization and reject unknown entries', () => {
  const meta = normalizeMeta({
    version: 8,
    endlessDiscoveryIds: ['core', 'floodwall', 'beacon:floodwall', 'not-a-band', 'beacon:made-up'],
  });
  assert.deepEqual(meta.endlessDiscoveryIds, ['core', 'floodwall', 'beacon:floodwall']);
});

test('endless snapshot exposes loaded blocks, river crossings, and doors', () => {
  const area = AREAS.find((entry) => entry.endless)!;
  const world = createWorld(area, testCharacter('chain-whip'), CHARACTERS[0]!.stats, 616);
  stepWorld(world, 1 / 60, neutralInput);
  const snapshot = hudSnapshot(world);
  assert.ok(snapshot.endless);
  assert.ok(snapshot.endless.cityBlocks.length >= 9);
  assert.ok(snapshot.endless.buildingEntrances.length > 0);
  assert.equal(snapshot.endless.playerX, world.player.x);
  assert.equal(snapshot.endless.currentBandId, 'core');
  assert.ok(snapshot.endless.cityBlocks.some((block) => block.x === 0 && block.y === 0 && block.band === 'core'));
});

test('endless buildings expose distinct facades and enterable prefab interiors', () => {
  const area = AREAS.find((entry) => entry.endless)!;
  const world = createWorld(area, testCharacter('chain-whip'), CHARACTERS[0].stats, 616, [], 1, true, null, { buildingEntryStyle: 'classic' });
  stepWorld(world, 1 / 60, neutralInput);

  const endless = world.endless!;
  assert.ok(endless.buildings.length >= 8);
  assert.ok(new Set(endless.buildings.map((building) => building.prefabId)).size >= 3);
  const door = endless.buildingEntrances[0]!;
  world.player.x = door.x;
  world.player.y = door.y;
  stepWorld(world, 1 / 60, neutralInput);

  assert.equal(endless.inBuilding, true);
  assert.equal(endless.claimedBuildingSupplies.size, 0);
  assert.ok(endless.buildingLabel.length > 0);
  assert.ok(world.obstacles.some((obstacle) => obstacle.w > 300 || obstacle.h > 300));
  assert.ok(world.obstacles.some((obstacle) => obstacle.w < 30 && obstacle.h > 100));

  endless.exitZone = { x: world.player.x, y: world.player.y, w: 52, h: 42 };
  stepWorld(world, 1 / 60, neutralInput);
  assert.equal(endless.inBuilding, false);
});

test('endless walk-in buildings keep the street and combat state in place', () => {
  const area = AREAS.find((entry) => entry.endless)!;
  const world = createWorld(area, testCharacter('chain-whip'), CHARACTERS[0].stats, 616);
  stepWorld(world, 1 / 60, neutralInput);

  const endless = world.endless!;
  assert.equal(endless.buildingEntryStyle, 'seamless');
  const building = endless.buildings.find((candidate) => candidate.id.startsWith('0,0:') && candidate.x > 0 && candidate.y > 0)!;
  const enemy = addEnemy(world, 'nightcrawler', building.x + 55, building.y);
  const enemies = world.enemies;
  const pickups = world.pickups;
  const projectiles = world.projectiles;
  const obstacleCount = world.obstacles.length;
  world.player.x = building.x;
  world.player.y = building.y;
  stepWorld(world, 1 / 60, neutralInput);

  assert.equal(endless.inBuilding, false);
  assert.equal(endless.walkInBuildingId, building.id);
  assert.equal(endless.buildingLabel, building.name);
  assert.equal(endless.pendingTransition, null);
  assert.equal(world.player.x, building.x);
  assert.equal(world.player.y, building.y);
  assert.equal(world.enemies, enemies);
  assert.ok(world.enemies.some((candidate) => candidate.uid === enemy.uid));
  assert.equal(world.pickups, pickups);
  assert.equal(world.projectiles, projectiles);
  assert.equal(world.obstacles.length, obstacleCount);

  world.player.x = 0;
  world.player.y = 0;
  stepWorld(world, 1 / 60, neutralInput);
  assert.equal(endless.walkInBuildingId, null);
  assert.equal(world.obstacles.length, obstacleCount);
});

test('endless walk-in door can be crossed through its wall opening', () => {
  const area = AREAS.find((entry) => entry.endless)!;
  const world = createWorld(area, testCharacter('chain-whip'), CHARACTERS[0].stats, 616);
  stepWorld(world, 1 / 60, neutralInput);
  const door = world.endless!.buildingEntrances.find((candidate) => candidate.buildingId.startsWith('0,0:'))!;
  const building = world.endless!.buildings.find((candidate) => candidate.id === door.buildingId)!;
  const dx = door.doorSide === 'west' ? 1 : door.doorSide === 'east' ? -1 : 0;
  const dy = door.doorSide === 'north' ? 1 : door.doorSide === 'south' ? -1 : 0;
  world.player.x = door.x - dx * 20;
  world.player.y = door.y - dy * 20;

  for (let frame = 0; frame < 40 && world.endless!.walkInBuildingId !== building.id; frame += 1) {
    stepWorld(world, 1 / 60, { ...neutralInput, moveX: dx, moveY: dy });
  }

  assert.equal(world.endless!.walkInBuildingId, building.id);
  assert.equal(world.endless!.inBuilding, false);
});

test('a walk-in building pays its supply once per run', () => {
  const area = AREAS.find((entry) => entry.endless)!;
  const world = createWorld(area, testCharacter('chain-whip'), CHARACTERS[0].stats, 616);
  stepWorld(world, 1 / 60, neutralInput);
  const building = world.endless!.buildings.find((candidate) => candidate.id.startsWith('0,0:') && candidate.supplyKind)!;
  const supply = buildingSupplyPoint(building);
  world.player.hp = world.player.maxHp - 30;
  world.player.x = supply.x;
  world.player.y = supply.y;
  stepWorld(world, 1 / 60, neutralInput);

  assert.equal(world.endless!.claimedBuildingSupplies.has(building.id), true);
  assert.ok(world.alerts.some((alert) => alert.text === `${building.name} supply found`));
  const cred = world.cred;
  const hp = world.player.hp;
  const materials = { ...world.craftingMaterialsCollected };

  world.player.x = 0;
  world.player.y = 0;
  stepWorld(world, 1 / 60, neutralInput);
  world.player.x = supply.x;
  world.player.y = supply.y;
  stepWorld(world, 1 / 60, neutralInput);

  assert.equal(world.endless!.claimedBuildingSupplies.size, 1);
  assert.equal(world.cred, cred);
  assert.equal(world.player.hp, hp);
  assert.deepEqual(world.craftingMaterialsCollected, materials);
  assert.equal(world.alerts.filter((alert) => alert.text === `${building.name} supply found`).length, 1);

  world.player.x = 3200;
  world.player.y = 3200;
  stepWorld(world, 1 / 60, neutralInput);
  world.player.x = supply.x;
  world.player.y = supply.y;
  stepWorld(world, 1 / 60, neutralInput);
  assert.equal(world.endless!.claimedBuildingSupplies.has(building.id), true);
});

test('a healing supply waits until the operator needs it', () => {
  const area = AREAS.find((entry) => entry.endless)!;
  const seed = Array.from({ length: 32 }, (_, index) => 616 + index)
    .find((candidate) => generateChunk(0, 0, candidate).buildings.some((building) => building.supplyKind === 'health'))!;
  assert.ok(seed);
  const world = createWorld(area, testCharacter('chain-whip'), CHARACTERS[0].stats, seed);
  stepWorld(world, 1 / 60, neutralInput);
  const building = world.endless!.buildings.find((candidate) => candidate.id.startsWith('0,0:') && candidate.supplyKind === 'health')!;
  const supply = buildingSupplyPoint(building);
  world.player.x = supply.x;
  world.player.y = supply.y;
  stepWorld(world, 1 / 60, neutralInput);
  assert.equal(world.endless!.claimedBuildingSupplies.has(building.id), false);

  world.player.hp -= 20;
  stepWorld(world, 1 / 60, neutralInput);
  assert.equal(world.endless!.claimedBuildingSupplies.has(building.id), true);
  assert.ok(world.player.hp > world.player.maxHp - 20);
});

test('entering a landmark block adds a non-blocking navigation cue', () => {
  const area = AREAS.find((entry) => entry.endless)!;
  const world = createWorld(area, testCharacter('chain-whip'), CHARACTERS[0]!.stats, 616);
  stepWorld(world, 1 / 60, neutralInput);

  const landmark = world.endless!.cityBlocks.find((block) => block.landmark);
  assert.ok(landmark);
  world.player.x = landmark!.x;
  world.player.y = landmark!.y;
  stepWorld(world, 1 / 60, neutralInput);

  assert.match(world.alerts.at(-1)?.text ?? '', /Entering|crossing ahead/);
  assert.equal(world.outcome, 'running');
});

test('dungeon visits progress through three rooms and scale the final boss by level', () => {
  const area = AREAS.find((entry) => entry.endless)!;
  const world = createWorld(area, testCharacter('chain-whip'), CHARACTERS[0]!.stats, 616);
  world.level = 7;
  world.endless!.dungeonEntrances = [{ x: 0, y: 0, w: 56, h: 16, chunkKey: 'test' }];
  stepWorld(world, 1 / 60, neutralInput);
  assert.equal(world.endless!.inDungeon, true);
  assert.equal(world.endless!.dungeonRoom, 1);
  for (let room = 2; room <= 3; room += 1) {
    world.endless!.exitZone = { x: world.player.x, y: world.player.y, w: 44, h: 64 };
    stepWorld(world, 1 / 60, neutralInput);
    assert.equal(world.endless!.dungeonRoom, room);
  }
  const boss = world.enemies.find((enemy) => enemy.def.family === 'Boss');
  assert.ok(boss);
  assert.equal(boss.maxHp, 7000);
  assert.equal(world.endless!.dungeonChest?.unlocked, false);
});

test('final dungeon chest is boss-gated and idempotent', () => {
  const area = AREAS.find((entry) => entry.endless)!;
  const world = createWorld(area, testCharacter('chain-whip'), CHARACTERS[0]!.stats, 616);
  world.endless!.inDungeon = true;
  world.endless!.dungeonRoom = 3;
  world.endless!.dungeonCenterX = 0;
  world.endless!.dungeonCenterY = 0;
  world.endless!.dungeonBounds = { w: 560, h: 440 };
  world.endless!.exitZone = { x: 240, y: 0, w: 44, h: 64 };
  world.endless!.dungeonChest = { x: 190, y: 0, unlocked: false, opened: false };
  const boss = getEnemy('the-sire');
  const bossActor = addEnemy(world, boss.id, 30, 0);
  bossActor.hp = 1;
  bossActor.maxHp = 1000;
  world.weapons[0]!.readyAt = 0;

  for (let i = 0; i < 20; i += 1) stepWorld(world, 1 / 60, neutralInput);
  assert.equal(world.endless!.dungeonChest?.unlocked, true);
  const prizesBeforeChest = world.openedPrizes.length;
  const pendingBeforeChest = world.pendingReel.length;

  world.player.x = 190;
  world.player.y = 0;
  stepWorld(world, 1 / 60, neutralInput);
  assert.equal(world.endless!.dungeonChest?.opened, true);
  assert.equal(world.openedPrizes.length - prizesBeforeChest, 0);
  const pendingDungeonPrizes = world.pendingReel.splice(pendingBeforeChest);
  pendingDungeonPrizes.forEach((prize) => claimLootPrize(world, prize));
  assert.equal(world.openedPrizes.length - prizesBeforeChest, 3);
  const prizesAfterChest = world.openedPrizes.length;
  assert.ok(world.lootBoxesOpened >= 1);
  const boxesAfterOpen = world.lootBoxesOpened;
  stepWorld(world, 1 / 60, neutralInput);
  assert.equal(world.lootBoxesOpened, boxesAfterOpen);
  assert.equal(world.openedPrizes.length, prizesAfterChest);
});

test('unlocked signature evolutions replace the starting weapon without changing its kind', () => {
  const character = CHARACTERS.find((candidate) => candidate.id === 'prismrunner')!;
  const evolution = EVOLUTIONS_BY_ID['prism-splinter']!;
  const world = createWorld(
    AREAS[0]!,
    character,
    character.stats,
    616,
    [],
    1,
    true,
    null,
    { unlockedEvolutionIds: [evolution.id] },
  );

  assert.equal(world.activeEvolution?.id, evolution.id);
  assert.equal(world.weapons[0]?.def.id, evolution.id);
  assert.equal(world.weapons[0]?.def.kind, character.weapon.kind);
});

test('character episode snapshots combine persisted progress with run progress', () => {
  const episode = CHARACTER_EPISODES_BY_ID['shade-afterglow']!;
  const character = CHARACTERS.find((candidate) => candidate.id === episode.characterId)!;
  const world = createWorld(
    AREAS.find((candidate) => candidate.id === episode.areaId)!,
    character,
    character.stats,
    616,
    [],
    1,
    true,
    null,
    { episode, episodeProgress: 3 },
  );
  world.killsByEnemy.nightcrawler = 5;
  world.kills = 5;
  const snapshot = episodeSnapshot(world);

  assert.equal(snapshot?.id, episode.id);
  assert.equal(snapshot?.progress, 8);
  assert.equal(snapshot?.completed, true);
});

test('completed character episodes persist progress and unlock their signature account-wide', () => {
  const episode = CHARACTER_EPISODES_BY_ID['shade-afterglow']!;
  const result = runResult([], true);
  result.areaId = episode.areaId;
  result.characterId = episode.characterId;
  result.episode = {
    id: episode.id,
    title: episode.title,
    objectiveLabel: episode.objective.label,
    progress: episode.objective.targetCount,
    target: episode.objective.targetCount,
    completed: true,
    completedThisRun: true,
  };
  const state = reducer(
    { meta: createInitialMeta(), lastRun: null },
    { type: 'completeRun', result },
  );

  assert.ok(state.meta.completedEpisodeIds.includes(episode.id));
  assert.ok(state.meta.unlockedEvolutionIds.includes(episode.evolutionId));
  assert.equal(state.meta.episodeProgressById[episode.id], episode.objective.targetCount);
});

function activateIncursion(world: ReturnType<typeof createWorld>, id: string) {
  const def = DISTRICT_INCURSIONS_BY_ID[id]!;
  world.time = def.triggerAtSec - def.warningLeadSec;
  world.now = world.time * 1000;
  for (let elapsed = 0; elapsed < def.warningLeadSec; elapsed += 1 / 30) {
    stepWorld(world, 1 / 30, neutralInput);
  }
  assert.equal(world.districtIncursion?.phase, 'active');
}

test('district incursions are optional by seed and every authored landmark has a fixed-step trigger', () => {
  assert.equal(chooseDistrictIncursion('riverfront', () => 0.99), undefined);
  assert.equal(chooseDistrictIncursion('riverfront', () => 0), DISTRICT_INCURSIONS_BY_ID['floodwall-surge']);

  for (const def of DISTRICT_INCURSIONS) {
    const area = AREAS.find((candidate) => candidate.id === def.areaId)!;
    const world = createWorld(area, CHARACTERS[0]!, CHARACTERS[0]!.stats, 616, [], 1, true, null, {
      districtIncursionId: def.id,
    });
    assert.equal(world.districtIncursion?.id, def.id);
    activateIncursion(world, def.id);
    assert.equal(world.districtIncursion?.phase, 'active');
    if (def.kind === 'freight-arrival') assert.equal(world.districtIncursion?.propUids.length, 3);
  }
});

test('market bell completion pays once and remains safe after the encounter ends', () => {
  const def = DISTRICT_INCURSIONS_BY_ID['market-bell']!;
  const area = AREAS.find((candidate) => candidate.id === def.areaId)!;
  const world = createWorld(area, CHARACTERS[0]!, CHARACTERS[0]!.stats, 616, [], 1, true, null, {
    districtIncursionId: def.id,
  });
  activateIncursion(world, def.id);
  world.kills += def.target;
  stepWorld(world, 1 / 30, neutralInput);

  assert.equal(world.districtIncursion?.phase, 'complete');
  assert.equal(world.cred, def.rewardCred);
  assert.equal(world.lootTokensGained, def.rewardTokens);
  const paidTokens = world.lootTokensGained;
  for (let elapsed = 0; elapsed < 4; elapsed += 1 / 30) stepWorld(world, 1 / 30, neutralInput);
  // Ordinary kill drops can still land while the player idles, so assert the
  // incursion reward was not paid a second time rather than that cred is frozen.
  assert.ok(world.cred >= def.rewardCred && world.cred < def.rewardCred * 2);
  assert.equal(world.lootTokensGained, paidTokens);
});

test('floodwall failure recovers without ending the normal run', () => {
  const def = DISTRICT_INCURSIONS_BY_ID['floodwall-surge']!;
  const area = AREAS.find((candidate) => candidate.id === def.areaId)!;
  const world = createWorld(area, CHARACTERS[0]!, CHARACTERS[0]!.stats, 616, [], 1, true, null, {
    districtIncursionId: def.id,
  });
  activateIncursion(world, def.id);
  world.player.x = 330;
  for (let elapsed = 0; elapsed < 5; elapsed += 1 / 30) stepWorld(world, 1 / 30, neutralInput);

  assert.equal(world.districtIncursion?.phase, 'failed');
  assert.equal(world.outcome, 'running');
  assert.equal(world.cred, 0);
});

test('freight cover moves inside bounds and stops cleanly on completion', () => {
  const def = DISTRICT_INCURSIONS_BY_ID['freight-arrival']!;
  const area = AREAS.find((candidate) => candidate.id === def.areaId)!;
  const world = createWorld(area, CHARACTERS[0]!, CHARACTERS[0]!.stats, 616, [], 1, true, null, {
    districtIncursionId: def.id,
  });
  activateIncursion(world, def.id);
  const initialX = world.breakables.find((prop) => prop.uid === world.districtIncursion?.propUids[0])?.x;
  for (let elapsed = 0; elapsed < 1; elapsed += 1 / 30) stepWorld(world, 1 / 30, neutralInput);
  const freight = world.breakables.filter((prop) => world.districtIncursion?.propUids.includes(prop.uid));
  assert.ok(freight.length === 3);
  assert.ok(freight.every((prop) => Math.abs(prop.x) <= world.bounds.w / 2));
  assert.notEqual(freight[0]?.x, initialX);

  world.districtIncursion!.progress = def.target;
  stepWorld(world, 1 / 30, neutralInput);
  assert.equal(world.districtIncursion?.phase, 'complete');
  assert.ok(freight.every((prop) => prop.vx === 0 && prop.vy === 0));
});

test('completed or dead outcomes do not advance a pending district incursion', () => {
  const def = DISTRICT_INCURSIONS_BY_ID['fountain-ritual']!;
  const area = AREAS.find((candidate) => candidate.id === def.areaId)!;
  const world = createWorld(area, CHARACTERS[0]!, CHARACTERS[0]!.stats, 616, [], 1, true, null, {
    districtIncursionId: def.id,
  });
  world.outcome = 'dead';
  world.time = def.triggerAtSec + 2;
  world.now = world.time * 1000;
  stepWorld(world, 1, neutralInput);
  assert.equal(world.districtIncursion?.phase, 'pending');
});
/* ------------------------------------------------------------------ */
/* Music reactivity                                                    */
/* ------------------------------------------------------------------ */

/** A synthetic music frame, so the audio path is testable without a browser. */
function audioFrame(overrides: Partial<AudioFrame> = {}): AudioFrame {
  return { ...SILENT_FRAME, source: 'studio', bpm: 120, confidence: 1, ...overrides };
}

test('a run with no music behaves exactly as before', () => {
  const world = createWorld(testArea({ x: 400, y: 400, w: 10, h: 10, kind: 'cover' }), testCharacter('chain-whip'), CHARACTERS[0]!.stats, 7);
  stepWorld(world, 1 / 30, neutralInput);

  assert.equal(world.audio.source, 'none');
  assert.equal(world.beatPulse, 0);
  assert.equal(world.onBeatHits, 0);
  assert.equal(musicMultiplier(world, getEnemy('bass-bruiser').react, 'speed'), 1);
});

test('crossing into a new beat retriggers the pulse, which then decays', () => {
  const world = createWorld(testArea({ x: 400, y: 400, w: 10, h: 10, kind: 'cover' }), testCharacter('chain-whip'), CHARACTERS[0]!.stats, 7);

  stepWorld(world, 1 / 30, { ...neutralInput, audio: audioFrame({ beatIndex: 1, phase: 0 }) });
  const struck = world.beatPulse;
  assert.ok(struck > 0.8, `expected a fresh pulse, got ${struck}`);

  // Same beat index on later frames must not retrigger, only decay.
  for (let i = 0; i < 5; i += 1) {
    stepWorld(world, 1 / 30, { ...neutralInput, audio: audioFrame({ beatIndex: 1, phase: 0.5 }) });
  }
  assert.ok(world.beatPulse < struck, 'pulse should decay while the beat index holds');
});

test('a rewound source resets the beat index instead of firing every beat between', () => {
  const world = createWorld(testArea({ x: 400, y: 400, w: 10, h: 10, kind: 'cover' }), testCharacter('chain-whip'), CHARACTERS[0]!.stats, 7);
  stepWorld(world, 1 / 30, { ...neutralInput, audio: audioFrame({ beatIndex: 64 }) });
  stepWorld(world, 1 / 30, { ...neutralInput, audio: audioFrame({ beatIndex: 0 }) });
  assert.equal(world.lastBeatIndex, 0);
});

test('the on-beat window opens near a beat and only when tempo is trusted', () => {
  const world = createWorld(testArea({ x: 400, y: 400, w: 10, h: 10, kind: 'cover' }), testCharacter('chain-whip'), CHARACTERS[0]!.stats, 7);

  // 120bpm => a 500ms beat, so the +-90ms window is phase <= 0.18.
  stepWorld(world, 1 / 30, { ...neutralInput, audio: audioFrame({ phase: 0.02 }) });
  assert.equal(isOnBeat(world), true);

  stepWorld(world, 1 / 30, { ...neutralInput, audio: audioFrame({ phase: 0.5 }) });
  assert.equal(isOnBeat(world), false, 'halfway between beats is off-beat');

  // Just off the grid but still inside the window on the trailing side.
  stepWorld(world, 1 / 30, { ...neutralInput, audio: audioFrame({ phase: 0.98 }) });
  assert.equal(isOnBeat(world), true, 'just before the next beat still counts');

  // A shaky tempo estimate must never gate damage.
  stepWorld(world, 1 / 30, { ...neutralInput, audio: audioFrame({ phase: 0.01, confidence: 0.1 }) });
  assert.equal(isOnBeat(world), false, 'low confidence disables the bonus entirely');
});

test('reaction records drive multipliers without touching enemies that declare none', () => {
  const world = createWorld(testArea({ x: 400, y: 400, w: 10, h: 10, kind: 'cover' }), testCharacter('chain-whip'), CHARACTERS[0]!.stats, 7);
  stepWorld(world, 1 / 30, { ...neutralInput, audio: audioFrame({ beatIndex: 1, downbeat: true, bands: { ...SILENT_FRAME.bands, sub: 1 } }) });

  // 'crypt-bouncer' declares downbeatLunge, so its speed rises on a downbeat.
  assert.ok(musicMultiplier(world, getEnemy('crypt-bouncer').react, 'speed') > 1);
  // 'ash-wisp' declares nothing and must be untouched.
  assert.equal(musicMultiplier(world, getEnemy('ash-wisp').react, 'speed'), 1);
  // A declared reaction only drives the target it names.
  assert.equal(musicMultiplier(world, getEnemy('bass-bruiser').react, 'speed'), 1);
});

/* ------------------------------------------------------------------ */
/* Music-driven spawns                                                  */
/* ------------------------------------------------------------------ */

function areaWithMusicEvents(musicEvents: AreaDef['musicEvents']): AreaDef {
  return {
    ...testArea({ x: 400, y: 400, w: 10, h: 10, kind: 'cover' }),
    musicEvents,
  };
}

test('a music event is a no-op when the area declares none, or when no music is playing', () => {
  const noEvents = createWorld(testArea({ x: 400, y: 400, w: 10, h: 10, kind: 'cover' }), testCharacter('chain-whip'), CHARACTERS[0]!.stats, 7);
  stepWorld(noEvents, 1 / 30, { ...neutralInput, audio: audioFrame({ bands: { ...SILENT_FRAME.bands, bass: 1 }, energy: 1 }) });
  assert.equal(noEvents.enemies.length, 0);

  const silent = createWorld(
    areaWithMusicEvents([{ id: 'burst', trigger: { source: 'energy', threshold: 0.1, cooldownMs: 1000 }, effect: { kind: 'burst', enemyId: 'nightcrawler', count: 3 } }]),
    testCharacter('chain-whip'),
    CHARACTERS[0]!.stats,
    7,
  );
  stepWorld(silent, 1 / 30, neutralInput); // no `audio` -> source stays 'none'
  assert.equal(silent.enemies.length, 0);
});

test('a band-threshold music event fires a burst on crossing', () => {
  const world = createWorld(
    areaWithMusicEvents([
      { id: 'bass-burst', trigger: { source: 'band', band: 'bass', threshold: 0.5, cooldownMs: 20_000 }, effect: { kind: 'burst', enemyId: 'nightcrawler', count: 3, formation: 'ring' } },
    ]),
    testCharacter('chain-whip'),
    CHARACTERS[0]!.stats,
    7,
  );
  assert.equal(world.enemies.length, 0);
  stepWorld(world, 1 / 30, { ...neutralInput, audio: audioFrame({ bands: { ...SILENT_FRAME.bands, bass: 0.9 } }) });
  assert.equal(world.enemies.length, 3);
});

test("a music event's cooldown prevents an immediate re-fire", () => {
  const world = createWorld(
    areaWithMusicEvents([
      { id: 'bass-burst', trigger: { source: 'band', band: 'bass', threshold: 0.5, cooldownMs: 20_000 }, effect: { kind: 'burst', enemyId: 'nightcrawler', count: 3 } },
    ]),
    testCharacter('chain-whip'),
    CHARACTERS[0]!.stats,
    7,
  );
  const loudBass = audioFrame({ bands: { ...SILENT_FRAME.bands, bass: 0.9 } });
  stepWorld(world, 1 / 30, { ...neutralInput, audio: loudBass });
  assert.equal(world.enemies.length, 3, 'first crossing fires once');
  stepWorld(world, 1 / 30, { ...neutralInput, audio: loudBass });
  assert.equal(world.enemies.length, 3, 'still within cooldown, no re-fire');
});

test('a squad music event spawns the whole named faction roster', () => {
  const world = createWorld(
    areaWithMusicEvents([
      { id: 'choir', trigger: { source: 'energy', threshold: 0.5, cooldownMs: 20_000 }, effect: { kind: 'squad', factionId: 'afterimage-choir', formation: 'wedge' } },
    ]),
    testCharacter('chain-whip'),
    CHARACTERS[0]!.stats,
    7,
  );
  stepWorld(world, 1 / 30, { ...neutralInput, audio: audioFrame({ energy: 0.9 }) });
  assert.equal(world.enemies.length, getFaction('afterimage-choir').roster.length);
});

test('a palette music event overrides rendering without mutating the settings-driven base palette', () => {
  const world = createWorld(
    areaWithMusicEvents([
      { id: 'palette-shift', trigger: { source: 'energy', threshold: 0.5, cooldownMs: 20_000 }, effect: { kind: 'palette', paletteId: DEFAULT_PALETTE_ID } },
    ]),
    testCharacter('chain-whip'),
    CHARACTERS[0]!.stats,
    7,
  );
  assert.equal(world.worldColorFullRecolor, undefined);
  assert.equal(world.worldColorPalette, undefined);
  assert.equal(world.musicColorOverride, undefined);

  stepWorld(world, 1 / 30, { ...neutralInput, audio: audioFrame({ energy: 0.9 }) });

  assert.deepEqual(world.musicColorOverride, THEMED_PALETTES_BY_ID[DEFAULT_PALETTE_ID]!.palette);
  // The player's own (unset, in this test) theme settings are untouched.
  assert.equal(world.worldColorFullRecolor, undefined);
  assert.equal(world.worldColorPalette, undefined);
});

/* ------------------------------------------------------------------ */
/* Director personality effects                                        */
/* ------------------------------------------------------------------ */

function areaWithWave(ratePerSec: number): AreaDef {
  return {
    ...testArea({ x: 400, y: 400, w: 10, h: 10, kind: 'cover' }),
    waves: [{ enemyId: 'nightcrawler', fromSec: 0, toSec: 300, ratePerSec, burst: 1 }],
  };
}

test('an unknown activeDirectorPersonalityId reads as no ambient Director effect', () => {
  const world = createWorld(areaWithWave(45), testCharacter('chain-whip'), CHARACTERS[0]!.stats, 7, [], 1, true, null, {
    activeDirectorPersonalityId: 'not-a-real-director',
  });
  stepWorld(world, 1 / 30, neutralInput);
  assert.equal(world.enemies.length, 1);
});

test("the Cutting Room's spawnBias spawns more, individually squishier enemies", () => {
  const baseline = createWorld(areaWithWave(45), testCharacter('chain-whip'), CHARACTERS[0]!.stats, 7);
  stepWorld(baseline, 1 / 30, neutralInput);
  assert.equal(baseline.enemies.length, 1, 'baseline: one spawn credit crosses 1 this step');

  const biased = createWorld(areaWithWave(45), testCharacter('chain-whip'), CHARACTERS[0]!.stats, 7, [], 1, true, null, {
    activeDirectorPersonalityId: 'cutting-room',
  });
  stepWorld(biased, 1 / 30, neutralInput);
  assert.equal(biased.enemies.length, 2, 'spawnRateMult 1.35 crosses a second spawn credit this step');
  assert.ok(biased.enemies[0]!.hp < baseline.enemies[0]!.hp, 'hpMult 0.85 makes each spawn individually squishier');
});

function areaWithFactionWave(ratePerSec: number, faction?: string): AreaDef {
  return {
    ...testArea({ x: 400, y: 400, w: 10, h: 10, kind: 'cover' }),
    waves: [{ enemyId: 'nightcrawler', fromSec: 0, toSec: 300, ratePerSec, burst: 1, faction }],
  };
}

test("Continuity's factionFavor boosts spawn rate only on a wave labeled with its favored faction", () => {
  const favoredFactionName = getFaction('afterimage-choir').name;

  const baseline = createWorld(areaWithFactionWave(45, favoredFactionName), testCharacter('chain-whip'), CHARACTERS[0]!.stats, 7);
  stepWorld(baseline, 1 / 30, neutralInput);
  assert.equal(baseline.enemies.length, 1, 'baseline: one spawn credit crosses 1 this step');

  const boosted = createWorld(areaWithFactionWave(45, favoredFactionName), testCharacter('chain-whip'), CHARACTERS[0]!.stats, 7, [], 1, true, null, {
    activeDirectorPersonalityId: 'continuity',
  });
  stepWorld(boosted, 1 / 30, neutralInput);
  assert.equal(boosted.enemies.length, 2, 'spawnRateMult 1.5 on a favored-faction wave crosses a second spawn credit this step');
});

test("Continuity's factionFavor does not boost a wave labeled with a different faction", () => {
  const world = createWorld(areaWithFactionWave(45, 'Some Other Faction'), testCharacter('chain-whip'), CHARACTERS[0]!.stats, 7, [], 1, true, null, {
    activeDirectorPersonalityId: 'continuity',
  });
  stepWorld(world, 1 / 30, neutralInput);
  assert.equal(world.enemies.length, 1, 'a wave not labeled with the favored faction spawns at the normal rate');
});

test("Static Nomad's pulse-shield fires an all-direction burst the instant the character dashes", () => {
  const character = getCharacter('staticnomad');
  const world = createWorld(testArea({ x: 320, y: 200, w: 20, h: 20, kind: 'barrier' }), character, character.stats, 701);
  world.weapons[0]!.readyAt = Number.POSITIVE_INFINITY;
  const enemy = addEnemy(world, 'nightcrawler', 40, 0);
  enemy.speed = 0;
  // `novaDamage` reads the spatial grid, which is only rebuilt inside
  // `stepWorld` -- prime it once before dashing so the burst can see the enemy.
  stepWorld(world, 1 / 60, neutralInput);
  const hpBefore = enemy.hp;

  assert.equal(dashPlayer(world, 1, 0), true);

  assert.ok(enemy.hp < hpBefore, 'the dash burst should immediately damage a nearby enemy');
  assert.ok(world.effects.some((e) => e.kind === 'nova' && !e.followPlayer), 'a cosmetic burst ring should be queued');
});

test("Static Nomad's pulse-shield keeps pulsing a wedge on its own even without dashing", () => {
  const character = getCharacter('staticnomad');
  const world = createWorld(testArea({ x: 320, y: 200, w: 20, h: 20, kind: 'barrier' }), character, character.stats, 702);
  world.weapons[0]!.readyAt = Number.POSITIVE_INFINITY;
  for (let i = 0; i < 40; i += 1) stepWorld(world, 1 / 30, neutralInput);
  assert.ok(world.effects.some((e) => e.kind === 'wave'), 'the passive pulse should have fired at least once');
});

test("Ember Ascetic's directional wall deals bonus damage on a dash push and detonates a delayed landing explosion", () => {
  const character = getCharacter('emberascetic');
  const world = createWorld(testArea({ x: 320, y: 200, w: 20, h: 20, kind: 'barrier' }), character, character.stats, 703);
  world.weapons[0]!.readyAt = Number.POSITIVE_INFINITY;
  const enemy = addEnemy(world, 'nightcrawler', 40, 0);
  enemy.speed = 0;
  const hpBeforeDash = enemy.hp;

  assert.equal(dashPlayer(world, 1, 0), true);
  for (let i = 0; i < 4; i += 1) stepWorld(world, 1 / 60, neutralInput);

  assert.ok(enemy.hp < hpBeforeDash, 'the dash push should deal bonus damage on top of the knockback hit');
  assert.equal(world.dashSkill?.pendingLandings.length, 1, 'the hit enemy should be queued for a landing explosion');
  const hpAfterPush = enemy.hp;

  for (let i = 0; i < 40; i += 1) stepWorld(world, 1 / 60, neutralInput);

  assert.ok(enemy.hp < hpAfterPush, 'the delayed landing explosion should deal further damage');
  assert.equal(world.dashSkill?.pendingLandings.length, 0, 'the landing explosion should have resolved and cleared');
});

test("Storm Chaser's weather cloud can be locked to a mode manually, overriding the auto-cycle", () => {
  const character = getCharacter('storm-chaser');
  const world = createWorld(testArea({ x: 320, y: 200, w: 20, h: 20, kind: 'barrier' }), character, character.stats, 810);
  world.weapons[0]!.readyAt = Number.POSITIVE_INFINITY;
  const enemy = addEnemy(world, 'nightcrawler', 0, -50);
  // High HP so repeated frost-rain ticks over two full cycles can't kill it before the assertion.
  enemy.hp = 5000;
  enemy.maxHp = 5000;

  setStormCloudMode(world, 'frost-rain');
  assert.equal(world.stormCloud?.mode, 'frost-rain');
  assert.equal(world.stormCloud?.autoCycle, false);

  const stepsPastTwoCycles = Math.ceil((character.stormCloud!.cycleMs * 2) / (1000 / 30));
  for (let i = 0; i < stepsPastTwoCycles; i += 1) stepWorld(world, 1 / 30, neutralInput);

  assert.equal(world.stormCloud?.mode, 'frost-rain', 'manual selection should survive well past cycleMs without auto-cycling away');
  assert.ok(enemy.activeEffects.some((effect) => effect.id === 'freeze'), 'frost-rain should apply freeze to anything underneath');
});

test("Storm Chaser's cloud paints a lingering ground stain that still affects an enemy who arrives after it moves on", () => {
  const character = getCharacter('storm-chaser');
  const world = createWorld(testArea({ x: 320, y: 200, w: 20, h: 20, kind: 'barrier' }), character, character.stats, 811);
  world.weapons[0]!.readyAt = Number.POSITIVE_INFINITY;
  setStormCloudMode(world, 'fire-rain');

  for (let i = 0; i < 30; i += 1) stepWorld(world, 1 / 30, neutralInput);

  const stain = world.fluids.find((tile) => tile.kind === 'fire-storm');
  assert.ok(stain, 'fire-rain mode should paint a fire-storm ground stain near the cloud');

  const enemy = addEnemy(world, 'nightcrawler', stain!.x, stain!.y);
  for (let i = 0; i < 15; i += 1) stepWorld(world, 1 / 30, neutralInput);

  assert.ok(enemy.activeEffects.some((effect) => effect.id === 'burning'), 'walking into the painted stain later should still catch fire, with no cloud tick required');
});

test('switching Storm Chaser to rain washes an existing fire/acid/frost ground stain and its status off enemies', () => {
  const character = getCharacter('storm-chaser');
  const world = createWorld(testArea({ x: 320, y: 200, w: 20, h: 20, kind: 'barrier' }), character, character.stats, 812);
  world.weapons[0]!.readyAt = Number.POSITIVE_INFINITY;
  const enemy = addEnemy(world, 'nightcrawler', 0, -50);

  setStormCloudMode(world, 'acid-rain');
  for (let i = 0; i < 40; i += 1) stepWorld(world, 1 / 30, neutralInput);

  assert.ok(world.fluids.some((tile) => tile.kind === 'acid-storm'), 'acid-rain should have painted an acid-storm stain');
  assert.ok(enemy.activeEffects.some((effect) => effect.id === 'acid'), 'the enemy under the cloud should have picked up acid');

  setStormCloudMode(world, 'rain');
  for (let i = 0; i < 40; i += 1) stepWorld(world, 1 / 30, neutralInput);

  assert.ok(!world.fluids.some((tile) => tile.kind === 'acid-storm'), 'rain should wash the acid-storm stain off the ground');
  assert.ok(!enemy.activeEffects.some((effect) => effect.id === 'acid'), 'rain should also wash the acid status off the enemy standing in it');
});

function sectorWorld(squadCap = 6) {
  return createWorld(
    testArea({ x: 320, y: 200, w: 20, h: 20, kind: 'barrier' }),
    CHARACTERS[0]!,
    CHARACTERS[0]!.stats,
    21,
    [],
    1,
    true,
    null,
    { sectorSquadCap: squadCap },
  );
}

test('capture refuses healthy enemies, takes weakened ones, and forfeits the kill', () => {
  const world = sectorWorld();
  const enemy = addEnemy(world, 'nightcrawler', 60, 0);
  const killsBefore = world.kills;

  assert.equal(captureEnemy(world, enemy), false, 'a healthy enemy cannot be captured');

  enemy.hp = enemy.maxHp * 0.2;
  assert.equal(captureEnemy(world, enemy), true);
  assert.equal(enemy.commanded, true);
  assert.equal(commandedUnits(world).length, 1);
  assert.equal(world.kills, killsBefore, 'capturing must not count as a kill');
  assert.equal(world.sectorCommand?.captures, 1);
});

test('capture refuses bosses, unlisted enemies, and anything over the squad cap', () => {
  const world = sectorWorld(2);
  const boss = addEnemy(world, 'the-sire', 60, 0);
  boss.hp = 1;
  assert.equal(captureEnemy(world, boss), false, 'bosses are never capturable');

  const unlisted = addEnemy(world, 'belfry-bat', 60, 20);
  unlisted.uid = 901;
  unlisted.hp = 1;
  assert.equal(captureEnemy(world, unlisted), false, 'enemies without a capture profile are refused');

  // Two 1-cost units fit a cap of 2; a third does not.
  const first = addEnemy(world, 'nightcrawler', 40, 0);
  first.uid = 902;
  first.hp = 1;
  const second = addEnemy(world, 'corner-cutter', 40, 20);
  second.uid = 903;
  second.hp = 1;
  const third = addEnemy(world, 'nightcrawler', 40, 40);
  third.uid = 904;
  third.hp = 1;

  assert.equal(captureEnemy(world, first), true);
  assert.equal(captureEnemy(world, second), true);
  assert.equal(squadCostUsed(world), 2);
  assert.equal(captureEnemy(world, third), false, 'the squad cap is enforced');
});

test('captured units are excluded from player targeting, then take orders and walk to them', () => {
  const world = sectorWorld();
  const unit = addEnemy(world, 'nightcrawler', 60, 0);
  unit.hp = 1;
  assert.equal(captureEnemy(world, unit), true);

  // Selection: a box around the unit picks it up; a box elsewhere does not.
  updateCommandSelection(world, 0, -60, 120, 60);
  assert.deepEqual(world.sectorCommand?.selectedUids, [unit.uid]);
  updateCommandSelection(world, 400, 400, 500, 500);
  assert.deepEqual(world.sectorCommand?.selectedUids, []);

  assert.equal(selectAllCommandedUnits(world), 1);
  assert.equal(orderSelectedUnits(world, 260, 0), 1);
  assert.equal(unit.orderKind, 'move');

  const startX = unit.x;
  for (let i = 0; i < 60; i += 1) stepWorld(world, 1 / 30, neutralInput);
  assert.ok(unit.x > startX, 'a commanded unit should walk toward its order');
});

test('Fragmented Backup restores 25% HP once instead of ending the run, then a second lethal hit ends it normally', () => {
  const world = createWorld(
    testArea({ x: 320, y: 200, w: 20, h: 20, kind: 'barrier' }),
    CHARACTERS[0]!,
    CHARACTERS[0]!.stats,
    11,
    [],
    1,
    true,
    null,
    { extraLifeAvailable: true },
  );
  const enemy = addEnemy(world, 'nightcrawler', 10, 0);
  enemy.damage = 999;
  world.player.hp = 1;

  stepWorld(world, 1 / 30, neutralInput);

  assert.equal(world.outcome, 'running', 'the extra life should have absorbed the lethal hit');
  assert.ok(world.player.hp > 0, 'HP should be restored, not left at 0');
  assert.equal(world.extraLifeUsed, true);

  world.player.invulnUntil = 0;
  world.player.hp = 1;
  enemy.contactReadyAt = 0;
  stepWorld(world, 1 / 30, neutralInput);

  assert.equal(world.outcome, 'dead', 'a second lethal hit should end the run -- the extra life is spent');
});

test('the Corrupted status periodically relocates the enemy it is applied to', () => {
  const world = createWorld(testArea({ x: 320, y: 200, w: 20, h: 20, kind: 'barrier' }), CHARACTERS[0]!, CHARACTERS[0]!.stats, 12);
  const enemy = addEnemy(world, 'nightcrawler', 400, 400);
  enemy.activeEffects.push({ id: 'corrupted', stacks: 1, appliedAt: 0, expiresAt: 5000 });
  const startX = enemy.x;
  const startY = enemy.y;

  for (let i = 0; i < 40 && enemy.x === startX && enemy.y === startY; i += 1) {
    stepWorld(world, 1 / 30, neutralInput);
  }

  assert.ok(enemy.x !== startX || enemy.y !== startY, 'Corrupted should have relocated the enemy within a second');
});

test('castFreezeCone freezes enemies ahead of a facing-right player, skips ones behind and bosses', () => {
  const character = freezeThrowTestCharacter();
  const world = createWorld(testArea({ x: 320, y: 200, w: 20, h: 20, kind: 'barrier' }), character, character.stats, 3);
  const ahead = addEnemy(world, 'nightcrawler', 120, 0);
  const behind = addEnemy(world, 'nightcrawler', -120, 0);
  behind.uid = 901;
  const boss = addEnemy(world, 'the-sire', 100, 10);
  boss.uid = 902;
  world.player.facing = 1;

  const frozenCount = castFreezeCone(world);

  assert.equal(frozenCount, 1);
  assert.ok(ahead.frozenUntil > world.now, 'the enemy ahead of the player should be frozen');
  assert.equal(behind.frozenUntil, 0, 'an enemy behind the player is outside the cone');
  assert.equal(boss.frozenUntil, 0, 'bosses are exempt from freezing');
});

test('castFreezeCone respects its cooldown and caps at maxFreezeTargets', () => {
  const character = freezeThrowTestCharacter();
  const world = createWorld(testArea({ x: 320, y: 200, w: 20, h: 20, kind: 'barrier' }), character, character.stats, 4);
  for (let i = 0; i < 9; i += 1) {
    const enemy = addEnemy(world, 'nightcrawler', 60 + i * 5, i * 4 - 16);
    enemy.uid = 900 + i;
  }
  world.player.facing = 1;

  const firstCast = castFreezeCone(world);
  assert.equal(firstCast, 7, 'capped at maxFreezeTargets even though 9 enemies are in range');

  const secondCast = castFreezeCone(world);
  assert.equal(secondCast, 0, 'still on cooldown immediately after the first cast');
});

test('updateFreezeSelection marks only frozen enemies inside the drag box', () => {
  const character = freezeThrowTestCharacter();
  const world = createWorld(testArea({ x: 320, y: 200, w: 20, h: 20, kind: 'barrier' }), character, character.stats, 5);
  const frozenInBox = addEnemy(world, 'nightcrawler', 100, 0);
  const frozenOutsideBox = addEnemy(world, 'nightcrawler', 400, 400);
  frozenOutsideBox.uid = 901;
  const unfrozenInBox = addEnemy(world, 'nightcrawler', 110, 5);
  unfrozenInBox.uid = 902;
  frozenInBox.frozenUntil = world.now + 5000;
  frozenOutsideBox.frozenUntil = world.now + 5000;
  // unfrozenInBox stays unfrozen -- selection should skip it even though it's inside the box.

  updateFreezeSelection(world, 50, -50, 150, 50);

  assert.equal(frozenInBox.selectedForThrow, true);
  assert.equal(frozenOutsideBox.selectedForThrow, false);
  assert.equal(unfrozenInBox.selectedForThrow, false);
  assert.deepEqual(world.freezeThrow?.selectedUids, [frozenInBox.uid]);
});

test('throwSelectedFrozenEnemies damages what it hits and grants a kill; a whiff grants no credit', () => {
  const character = freezeThrowTestCharacter();

  // Hit case: a target enemy sits directly in the thrown enemy's flight path.
  const hitWorld = createWorld(testArea({ x: 320, y: 200, w: 20, h: 20, kind: 'barrier' }), character, character.stats, 6);
  const projectile = addEnemy(hitWorld, 'nightcrawler', 50, 0);
  const target = addEnemy(hitWorld, 'nightcrawler', 150, 0);
  target.uid = 901;
  projectile.frozenUntil = hitWorld.now + 5000;
  projectile.selectedForThrow = true;
  hitWorld.freezeThrow!.selectedUids = [projectile.uid];
  const targetHpBefore = target.hp;
  const killsBefore = hitWorld.kills;

  const thrownCount = throwSelectedFrozenEnemies(hitWorld, 300, 0);
  assert.equal(thrownCount, 1);
  for (let i = 0; i < 60 && hitWorld.enemies.some((e) => e.uid === projectile.uid); i += 1) {
    stepWorld(hitWorld, 1 / 30, neutralInput);
  }
  assert.ok(target.hp < targetHpBefore, 'the struck enemy should take damage');
  assert.equal(hitWorld.kills, killsBefore + 1, 'a successful throw grants the normal kill reward for the carried enemy');
  assert.ok(!hitWorld.enemies.some((e) => e.uid === projectile.uid), 'the thrown enemy is resolved, not left lingering');

  // Whiff case: nothing else on the arena for the thrown enemy to hit.
  const missWorld = createWorld(testArea({ x: 320, y: 200, w: 20, h: 20, kind: 'barrier' }), character, character.stats, 7);
  const missProjectile = addEnemy(missWorld, 'nightcrawler', 50, 0);
  missProjectile.frozenUntil = missWorld.now + 5000;
  missWorld.freezeThrow!.selectedUids = [missProjectile.uid];
  const killsBeforeMiss = missWorld.kills;

  throwSelectedFrozenEnemies(missWorld, 900, 900);
  for (let i = 0; i < 90 && missWorld.enemies.some((e) => e.uid === missProjectile.uid); i += 1) {
    stepWorld(missWorld, 1 / 30, neutralInput);
  }
  assert.equal(missWorld.kills, killsBeforeMiss, 'a whiff grants no kill credit');
  assert.ok(!missWorld.enemies.some((e) => e.uid === missProjectile.uid), 'the thrown enemy is still removed once it expires');
});

test('captured units are immune to every player damage path, not just targeting', () => {
  const world = sectorWorld();
  const unit = addEnemy(world, 'nightcrawler', 40, 0);
  unit.hp = unit.maxHp * 0.2;
  assert.equal(captureEnemy(world, unit), true);
  unit.hp = unit.maxHp;

  // Nothing hostile is on the arena, so any hp loss over a long stretch of
  // simulation could only have come from the player's own weapons.
  const hpBefore = unit.hp;
  for (let i = 0; i < 240; i += 1) stepWorld(world, 1 / 30, neutralInput);
  assert.equal(unit.hp, hpBefore, 'a captured unit must not be shot by its own side');
  assert.equal(unit.dying, false);
});

test('a mission tracks its objectives and clears the run when the required ones are done', () => {
  const missionDef: SectorMissionDef = {
    id: 'test-mission',
    name: 'Test Mission',
    factionId: 'afterimage-choir',
    commanderAllyId: 'vee',
    mapId: 'sector-map-loading-dock',
    economyTier: 'stolen',
    durationSec: 120,
    squadCap: 4,
    briefing: 'b',
    debrief: 'd',
    objectives: [
      { id: 'turn', kind: 'capture-units', label: 'Turn 1', targetCount: 1 },
      { id: 'bonus', kind: 'kill-any', label: 'Down 99', targetCount: 99, optional: true },
    ],
    beats: [{ id: 'open', trigger: { kind: 'at-sec', sec: 0 }, line: 'Vee: go.' }],
    unlock: { kind: 'default' },
  };
  const world = createWorld(
    testArea({ x: 320, y: 200, w: 20, h: 20, kind: 'barrier' }),
    CHARACTERS[0]!,
    CHARACTERS[0]!.stats,
    41,
    [],
    1,
    true,
    null,
    { sectorSquadCap: 4, mission: missionDef },
  );

  stepWorld(world, 1 / 30, neutralInput);
  assert.equal(missionSnapshot(world)?.lastBeatLine, 'Vee: go.', 'an at-0s beat fires on the first frame');
  assert.equal(world.outcome, 'running');

  const unit = addEnemy(world, 'nightcrawler', 40, 0);
  unit.hp = unit.maxHp * 0.2;
  assert.equal(captureEnemy(world, unit), true);
  stepWorld(world, 1 / 30, neutralInput);

  const snapshot = missionSnapshot(world)!;
  assert.equal(snapshot.objectives.find((objective) => objective.id === 'turn')?.done, true);
  assert.equal(snapshot.objectives.find((objective) => objective.id === 'bonus')?.done, false);
  assert.equal(world.outcome, 'cleared', 'an unfinished optional objective must not hold the mission open');
});

test('select-all then order sends every unit walking to the ordered point', () => {
  const world = sectorWorld();
  const unit = addEnemy(world, 'nightcrawler', 40, 0);
  unit.hp = unit.maxHp * 0.2;
  captureEnemy(world, unit);

  assert.equal(selectAllCommandedUnits(world), 1);
  assert.equal(orderSelectedUnits(world, -120, -60), 1);
  assert.equal(unit.orderKind, 'move');

  const distanceBefore = Math.hypot(unit.x - -120, unit.y - -60);
  for (let i = 0; i < 60; i += 1) stepWorld(world, 1 / 30, neutralInput);
  assert.ok(Math.hypot(unit.x - -120, unit.y - -60) < distanceBefore, 'the unit should close on its order');
});

test('a primed enemy survives player damage so the capture window is winnable', () => {
  const world = sectorWorld();
  const enemy = addEnemy(world, 'nightcrawler', 30, 0);
  enemy.hp = enemy.maxHp * 0.2;

  // Standing next to a weakened enemy primes it.
  stepWorld(world, 1 / 30, neutralInput);
  assert.ok(enemy.capturableUntil > world.now, 'a weakened enemy in reach should prime');

  // Now let the player's own auto-fire pound it for two full seconds. This
  // goes through the real weapon path on purpose -- the floor lives in
  // `damageEnemy`, so anything that reaches it must respect the window.
  for (let i = 0; i < 60; i += 1) stepWorld(world, 1 / 30, neutralInput);
  assert.equal(enemy.dying, false, 'a primed enemy must not be killed by player damage');
  assert.equal(enemy.hp, 1, 'it is floored at 1 hp instead');
  assert.equal(captureEnemy(world, enemy), true, 'and it is still capturable afterwards');
});

test('capture priming only applies inside reach, and only in a mission', () => {
  const world = sectorWorld();
  const farAway = addEnemy(world, 'nightcrawler', 900, 900);
  farAway.hp = farAway.maxHp * 0.2;
  stepWorld(world, 1 / 30, neutralInput);
  assert.equal(farAway.capturableUntil, 0, 'an enemy out of reach is never primed');

  // No sectorCommand -> no priming at all, so ordinary runs are untouched.
  const plain = createWorld(testArea({ x: 320, y: 200, w: 20, h: 20, kind: 'barrier' }), CHARACTERS[0]!, CHARACTERS[0]!.stats, 71);
  const ordinary = addEnemy(plain, 'nightcrawler', 30, 0);
  ordinary.hp = 1;
  stepWorld(plain, 1 / 30, neutralInput);
  assert.equal(ordinary.capturableUntil, 0, 'priming must not leak outside Sector Command');
});

test('the marquee catches units it crosses, not only ones it fully contains', () => {
  const world = sectorWorld();
  const unit = addEnemy(world, 'nightcrawler', 100, 0);
  unit.hp = 1;
  captureEnemy(world, unit);

  // A box that stops short of the unit's centre but visibly crosses it.
  updateCommandSelection(world, 40, -30, unit.x - unit.radius - 4, 30);
  assert.equal(world.sectorCommand?.selectedUids.length, 1, 'an overlapping box should select the unit');

  // A box nowhere near it still selects nothing.
  updateCommandSelection(world, -400, -400, -300, -300);
  assert.equal(world.sectorCommand?.selectedUids.length, 0);
});

test('tapping a unit selects just that unit', () => {
  const world = sectorWorld();
  const a = addEnemy(world, 'nightcrawler', 100, 0);
  a.hp = 1;
  captureEnemy(world, a);
  const b = addEnemy(world, 'corner-cutter', -100, 0);
  b.uid = 950;
  b.hp = 1;
  captureEnemy(world, b);
  selectAllCommandedUnits(world);
  assert.equal(world.sectorCommand?.selectedUids.length, 2);

  // A tap that misses slightly still lands on the nearer unit.
  assert.equal(selectCommandedUnitAt(world, a.x + 20, a.y + 10), 1);
  assert.deepEqual(world.sectorCommand?.selectedUids, [a.uid]);
  assert.equal(b.selectedForCommand, false, 'tap-select replaces the selection, it does not add');

  // A tap in open ground selects nothing and leaves the selection alone.
  assert.equal(selectCommandedUnitAt(world, 600, 600), 0);
  assert.deepEqual(world.sectorCommand?.selectedUids, [a.uid]);
});

test('running out the clock with objectives outstanding fails the mission and banks nothing', () => {
  const missionDef: SectorMissionDef = {
    id: 'test-timeout-mission',
    name: 'Timeout Mission',
    factionId: 'afterimage-choir',
    commanderAllyId: 'vee',
    mapId: 'sector-map-loading-dock',
    economyTier: 'stolen',
    durationSec: 5,
    squadCap: 4,
    briefing: 'b',
    debrief: 'd',
    // Never satisfied by standing still, which is exactly the exploit.
    objectives: [{ id: 'turn', kind: 'capture-units', label: 'Turn 1', targetCount: 1 }],
    beats: [],
    unlock: { kind: 'default' },
  };
  const area = { ...testArea({ x: 320, y: 200, w: 20, h: 20, kind: 'barrier' }), durationSec: 5 };
  const world = createWorld(
    area, CHARACTERS[0]!, CHARACTERS[0]!.stats, 43, [], 1, true, null,
    { sectorSquadCap: 4, mission: missionDef },
  );

  // Idle until the clock expires.
  for (let i = 0; i < 200 && world.outcome === 'running'; i += 1) {
    stepWorld(world, 1 / 30, neutralInput);
  }

  assert.equal(world.outcome, 'cleared', 'the run still ends through the ordinary timed path');
  assert.equal(world.mission?.complete, false, 'but the mission is not complete');
  assert.equal(world.mission?.failed, true, 'it is explicitly failed');

  const result = buildResult(world);
  assert.equal(result.cleared, true, 'the run result keeps its generic cleared flag');
  assert.equal(result.missionComplete, false, 'and campaign credit is withheld');
  assert.equal(result.missionId, 'test-timeout-mission');
});

/** A world with one beacon, which requires a 'beacon'-tier mission to activate. */
function beaconWorld(squadCap = 6) {
  const missionDef: SectorMissionDef = {
    id: 'test-beacon-mission',
    name: 'Beacon Mission',
    factionId: 'afterimage-choir',
    commanderAllyId: 'vee',
    mapId: 'sector-map-loading-dock',
    economyTier: 'beacon',
    durationSec: 600,
    squadCap,
    briefing: 'b',
    debrief: 'd',
    objectives: [{ id: 'survive', kind: 'survive-sec', label: 'Survive', targetCount: 599 }],
    beats: [],
    unlock: { kind: 'default' },
  };
  const area = { ...testArea({ x: 320, y: 200, w: 20, h: 20, kind: 'barrier' }), durationSec: 600 };
  return createWorld(
    area, CHARACTERS[0]!, CHARACTERS[0]!.stats, 61, [], 1, true, null,
    {
      sectorSquadCap: squadCap,
      mission: missionDef,
      missionBeacons: [{ beaconId: 'relay-beacon', x: 240, y: 0 }],
    },
  );
}

test('a beacon trickles commanded reinforcements on its own timer', () => {
  const world = beaconWorld();
  assert.equal(world.beacons.length, 1);
  assert.equal(commandedUnits(world).length, 0);

  // Long enough for the staggered first spawn plus one interval.
  for (let i = 0; i < 60 * 20; i += 1) stepWorld(world, 1 / 30, neutralInput);
  const units = commandedUnits(world);
  assert.ok(units.length > 0, 'the beacon should have produced at least one unit');
  assert.ok(units.every((unit) => unit.commanded), 'beacon output is an ordinary commanded unit');
});

test('a beacon refills a squad but never inflates it past the cap', () => {
  const world = beaconWorld(2);
  for (let i = 0; i < 60 * 90; i += 1) stepWorld(world, 1 / 30, neutralInput);
  assert.ok(squadCostUsed(world) <= 2, 'the squad cap is absolute, beacons included');
});

test('a beacon is mortal, and stops reinforcing once broken', () => {
  const world = beaconWorld();
  const beacon = world.beacons[0]!;
  // Park a hostile on top of it.
  const attacker = addEnemy(world, 'nightcrawler', beacon.x, beacon.y);
  attacker.damage = 500;
  for (let i = 0; i < 120 && !beacon.broken; i += 1) stepWorld(world, 1 / 30, neutralInput);
  assert.equal(beacon.broken, true, 'hostiles standing on a beacon should break it');

  const unitsAfterBreak = commandedUnits(world).length;
  for (let i = 0; i < 60 * 30; i += 1) stepWorld(world, 1 / 30, neutralInput);
  assert.equal(commandedUnits(world).length, unitsAfterBreak, 'a broken beacon produces nothing');
});

test('beacons stay inert for a stolen-economy mission even if the map places them', () => {
  const missionDef: SectorMissionDef = {
    id: 'test-stolen-mission',
    name: 'Stolen Mission',
    factionId: 'afterimage-choir',
    commanderAllyId: 'vee',
    mapId: 'sector-map-loading-dock',
    economyTier: 'stolen',
    durationSec: 600,
    squadCap: 6,
    briefing: 'b',
    debrief: 'd',
    objectives: [{ id: 'survive', kind: 'survive-sec', label: 'Survive', targetCount: 599 }],
    beats: [],
    unlock: { kind: 'default' },
  };
  const world = createWorld(
    { ...testArea({ x: 320, y: 200, w: 20, h: 20, kind: 'barrier' }), durationSec: 600 },
    CHARACTERS[0]!, CHARACTERS[0]!.stats, 62, [], 1, true, null,
    { sectorSquadCap: 6, mission: missionDef, missionBeacons: [{ beaconId: 'relay-beacon', x: 240, y: 0 }] },
  );
  assert.equal(world.beacons.length, 0, 'economyTier gates whether beacons exist at all');
});

test('a commanded unit fights back, and its kills count like the player’s', () => {
  const world = sectorWorld();
  const unit = addEnemy(world, 'nightcrawler', 200, 0);
  unit.hp = 1;
  captureEnemy(world, unit);
  unit.damage = 40;

  const foe = addEnemy(world, 'nightcrawler', 210, 0);
  foe.uid = 960;
  const foeHpBefore = foe.hp;
  const killsBefore = world.kills;

  for (let i = 0; i < 30; i += 1) stepWorld(world, 1 / 30, neutralInput);
  assert.ok(foe.hp < foeHpBefore || foe.dying, 'a unit in contact should damage the hostile');

  for (let i = 0; i < 60 * 12 && !foe.dying; i += 1) stepWorld(world, 1 / 30, neutralInput);
  assert.equal(foe.dying, true, 'and eventually kill it');
  assert.ok(world.kills > killsBefore, 'a unit kill counts toward the run, like the player’s');
});

test('attack-move breaks off to engage, plain move does not', () => {
  const world = sectorWorld();
  const unit = addEnemy(world, 'nightcrawler', -200, 0);
  unit.hp = 1;
  captureEnemy(world, unit);
  unit.damage = 1;

  // A hostile sitting just off the unit's path.
  const bystander = addEnemy(world, 'nightcrawler', -140, 0);
  bystander.uid = 961;
  bystander.hp = bystander.maxHp * 20;
  bystander.speed = 0;

  selectAllCommandedUnits(world);
  orderSelectedUnits(world, 300, 0, 'attack-move');
  assert.equal(unit.orderKind, 'attack-move');

  for (let i = 0; i < 90; i += 1) stepWorld(world, 1 / 30, neutralInput);
  // It should have stopped at the bystander rather than run past to x=300.
  assert.ok(unit.x < 0, `attack-move should hold at the contact, got x=${unit.x}`);
});

test('control groups store and recall a selection, pruning the dead', () => {
  const world = sectorWorld();
  const a = addEnemy(world, 'nightcrawler', 100, 0);
  a.hp = 1;
  captureEnemy(world, a);
  const b = addEnemy(world, 'corner-cutter', -100, 0);
  b.uid = 962;
  b.hp = 1;
  captureEnemy(world, b);

  selectAllCommandedUnits(world);
  assert.equal(assignControlGroup(world, 0), 2);

  selectCommandedUnitByUid(world, a.uid);
  assert.equal(world.sectorCommand?.selectedUids.length, 1);

  assert.equal(selectControlGroup(world, 0), 2, 'recalling the group restores both');

  // Lose one, and the group forgets it.
  b.dying = true;
  assert.equal(selectControlGroup(world, 0), 1, 'a dead unit is pruned from its group');
  assert.deepEqual(world.sectorCommand?.groups[0], [a.uid]);
});

/** A fog-enabled mission world. */
function fogWorld() {
  const missionDef: SectorMissionDef = {
    id: 'test-fog-mission',
    name: 'Fog Mission',
    factionId: 'afterimage-choir',
    commanderAllyId: 'vee',
    mapId: 'sector-map-loading-dock',
    economyTier: 'stolen',
    fogOfWar: true,
    durationSec: 600,
    squadCap: 6,
    briefing: 'b',
    debrief: 'd',
    objectives: [{ id: 'survive', kind: 'survive-sec', label: 'Survive', targetCount: 599 }],
    beats: [],
    unlock: { kind: 'default' },
  };
  return createWorld(
    { ...testArea({ x: 320, y: 200, w: 20, h: 20, kind: 'barrier' }), durationSec: 600 },
    CHARACTERS[0]!, CHARACTERS[0]!.stats, 63, [], 1, true, null,
    { sectorSquadCap: 6, mission: missionDef },
  );
}

test('fog starts dark, lights around the player, and remembers where you have been', () => {
  const world = fogWorld();
  assert.ok(world.fog, 'the mission asked for fog');
  assert.equal(fogAt(world, 900, 900), 0, 'far ground starts unseen');

  stepWorld(world, 1 / 30, neutralInput);
  assert.equal(fogAt(world, world.player.x, world.player.y), 2, 'the player lights their own cell');

  // Walk right, then check the ground behind is remembered but no longer lit.
  for (let i = 0; i < 200; i += 1) stepWorld(world, 1 / 30, { moveX: 1, moveY: 0, ultimate: false });
  assert.equal(fogAt(world, 0, 0), 1, 'ground you have left is explored, not visible');
  assert.equal(fogAt(world, world.player.x, world.player.y), 2);
});

test('fog is presentation only — it never changes the simulation', () => {
  const seed = 64;
  const build = (fogOn: boolean) => {
    const missionDef: SectorMissionDef = {
      id: 'test-fog-parity',
      name: 'Fog Parity',
      factionId: 'afterimage-choir',
      commanderAllyId: 'vee',
      mapId: 'sector-map-loading-dock',
      economyTier: 'stolen',
      fogOfWar: fogOn,
      durationSec: 600,
      squadCap: 6,
      briefing: 'b',
      debrief: 'd',
      objectives: [{ id: 'survive', kind: 'survive-sec', label: 'Survive', targetCount: 599 }],
      beats: [],
      unlock: { kind: 'default' },
    };
    return createWorld(
      { ...testArea({ x: 320, y: 200, w: 20, h: 20, kind: 'barrier' }), durationSec: 600 },
      CHARACTERS[0]!, CHARACTERS[0]!.stats, seed, [], 1, true, null,
      { sectorSquadCap: 6, mission: missionDef },
    );
  };
  const foggy = build(true);
  const clear = build(false);
  assert.ok(foggy.fog);
  assert.equal(clear.fog, null);

  for (let i = 0; i < 600; i += 1) {
    stepWorld(foggy, 1 / 30, { moveX: 1, moveY: 0, ultimate: false });
    stepWorld(clear, 1 / 30, { moveX: 1, moveY: 0, ultimate: false });
  }

  // Same seed, same inputs: fog must not have perturbed anything the sim does.
  assert.equal(foggy.kills, clear.kills, 'fog changed the kill count');
  assert.equal(foggy.enemies.length, clear.enemies.length, 'fog changed enemy spawning');
  assert.equal(Math.round(foggy.player.x), Math.round(clear.player.x), 'fog changed player movement');
  assert.equal(Math.round(foggy.player.hp), Math.round(clear.player.hp), 'fog changed incoming damage');
});

test('crazy internet culture and canvas weapons are defined, fire properly, and generate projectiles/effects', () => {
  const crazyIds = [
    'nyan-stream',
    'popup-ad-storm',
    'dialup-handshake',
    'dom-tree-slicer',
    'rickroll-resonance',
    'bsod-annihilator',
  ] as const;

  for (const id of crazyIds) {
    const def = WEAPONS_BY_ID[id];
    assert.ok(def, `weapon ${id} must exist in WEAPONS_BY_ID`);
    assert.ok(def.name.length > 0, `weapon ${id} must have a name`);
    assert.ok(def.description.length > 0, `weapon ${id} must have a description`);
    assert.ok(def.damage > 0, `weapon ${id} must have positive damage`);
  }

  const area = {
    ...AREAS[0]!,
    durationSec: 120,
    waves: [],
  };

  for (const id of crazyIds) {
    const world = createWorld(area, testCharacter(id), CHARACTERS[0]!.stats, 777);
    assert.equal(world.weapons[0]?.def.id, id);
    if (world.weapons[0]) world.weapons[0].readyAt = 0;

    let fired = false;
    // Step world to allow weapon to trigger
    for (let s = 0; s < 30; s += 1) {
      stepWorld(world, 1 / 30, neutralInput);
      if (world.projectiles.length > 0 || world.effects.length > 0) {
        fired = true;
      }
    }

    assert.ok(fired, `weapon ${id} should spawn projectiles or effects upon firing`);
  }
});

test('Clock fires three staggered hands and slows enemies it strikes', () => {
  const clock = WEAPONS_BY_ID.clock;
  assert.ok(clock, 'Clock must be registered in WEAPONS_BY_ID');
  assert.equal(clock.kind, 'wave');
  assert.equal(clock.count, 3);
  assert.equal(clock.statusEffectId, 'slow');

  const area = { ...AREAS[0]!, durationSec: 120, waves: [], obstacles: [] };
  const world = createWorld(area, testCharacter('clock'), CHARACTERS[0]!.stats, 616);
  const enemy = addEnemy(world, 'nightcrawler', 80, 0);
  world.weapons[0]!.readyAt = 0;

  stepWorld(world, 1 / 30, neutralInput);

  const hands = world.effects.filter((effect) => effect.weaponId === 'clock');
  assert.equal(hands.length, 3);
  assert.deepEqual(hands.map((hand) => Math.round(hand.bornAt - hands[0]!.bornAt)), [0, 120, 240]);
  assert.ok(enemy.hp < enemy.maxHp, 'the first active clock hand should damage its target');
  assert.ok(enemy.activeEffects.some((effect) => effect.id === 'slow'), 'Clock hits should apply slow');
});

test('Artiste resolves a bounded freeform route as one damaging invulnerable dodge', () => {
  const artiste = getCharacter('artiste');
  assert.ok(artiste.artisteDraw);
  const area = { ...AREAS[0]!, durationSec: 120, waves: [], obstacles: [] };
  const world = createWorld(area, artiste, artiste.stats, 617);
  const crossed = addEnemy(world, 'nightcrawler', 180, 0);

  assert.ok(world.artisteDraw);
  assert.equal(armArtisteDraw(world), true);
  assert.equal(beginArtisteDraw(world, 90, 0), true);
  assert.equal(updateArtisteDraw(world, 900, 0), true);
  assert.equal(world.artisteDraw.pathLength, artiste.artisteDraw.maxPathLength);
  assert.equal(commitArtisteDraw(world), true);

  assert.equal(Math.round(world.player.x), artiste.artisteDraw.maxPathLength);
  assert.ok(crossed.hp < crossed.maxHp, 'the painted route should damage a crossed enemy');
  assert.ok(world.player.invulnUntil >= world.now + artiste.artisteDraw.invulnerabilityMs);
  assert.equal(world.artisteDraw.nextReadyAt, world.now + artiste.artisteDraw.cooldownMs);
  assert.equal(armArtisteDraw(world), false, 'a committed route should start the cooldown');
});

test('Artiste can cancel or discard a short mark without consuming cooldown', () => {
  const artiste = getCharacter('artiste');
  const world = createWorld({ ...AREAS[0]!, waves: [], obstacles: [] }, artiste, artiste.stats, 618);

  assert.equal(armArtisteDraw(world), true);
  assert.equal(beginArtisteDraw(world, 2, 0), true);
  assert.equal(commitArtisteDraw(world), false);
  assert.equal(world.artisteDraw?.nextReadyAt, 0);

  assert.equal(armArtisteDraw(world), true);
  cancelArtisteDraw(world);
  assert.equal(world.artisteDraw?.armed, false);
  assert.equal(world.artisteDraw?.nextReadyAt, 0);
});

test('cascade damage numbers stack above the enemy, colour by tier and last longer than classic', () => {
  const area = { ...testArea({ x: 900, y: 900, w: 20, h: 20, kind: 'cover' as const }), obstacles: [] };
  const classic = createWorld(area, testCharacter('digifrog-lance'), CHARACTERS[0]!.stats, 41);
  const cascade = createWorld(area, testCharacter('digifrog-lance'), CHARACTERS[0]!.stats, 41, [], 1, true, null, undefined);
  cascade.damageNumberStyle = 'cascade';
  for (const w of [classic, cascade]) {
    w.stats.crit = 0;
    const e = addEnemy(w, 'nightcrawler', 120, 0);
    e.hp = e.maxHp = 100000;
    for (const amount of [3, 30, 300]) damageEnemy(w, e, amount, 0, 0, 0);
  }
  assert.ok(classic.popups.every((p) => p.tier === undefined && p.lifeMs === undefined), 'classic popups are unchanged');
  assert.equal(cascade.popups.length, 3);
  assert.deepEqual(cascade.popups.map((p) => p.tier), [0, 2, 5]);
  assert.equal(new Set(cascade.popups.map((p) => p.color)).size, 3, 'each tier has its own color');
  assert.ok(cascade.popups[0]!.y < cascade.popups[1]!.y && cascade.popups[1]!.y < cascade.popups[2]!.y, 'older numbers sit higher');
  assert.ok(cascade.popups.every((p) => (p.lifeMs ?? 0) > 700));
  const e = cascade.enemies[0]!;
  for (let i = 0; i < 12; i += 1) damageEnemy(cascade, e, 5, 0, 0, 0);
  assert.ok(cascade.popups.filter((p) => p.ownerUid === e.uid).length <= 6, 'one enemy keeps at most six stacked numbers');
});

test('LokPet HUD distinguishes permanent partners, timed guests and attack readiness', () => {
  const world = createWorld({ ...AREAS[0]!, waves: [], obstacles: [] }, CHARACTERS[0]!, CHARACTERS[0]!.stats, 616);
  const roll = rollLokPet(createRng(9));
  const partner = spawnLokPet(world, { ...roll, specialAbility: 'cutify-getaway' }, 'loadout');
  const guest = spawnLokPet(world, roll, 'chest');
  let rows = hudSnapshot(world).lokPets;
  assert.equal(rows.find(p => p.uid === partner.uid)?.expiresInSec, null);
  assert.equal(rows.find(p => p.uid === guest.uid)?.expiresInSec, Math.ceil(roll.stats.lifetimeMs / 1000));
  assert.equal(rows.find(p => p.uid === guest.uid)?.attackReadyInMs, 500);
  world.now += 600;
  guest.ghost = true;
  rows = hudSnapshot(world).lokPets;
  assert.equal(rows.find(p => p.uid === guest.uid)?.attackReadyInMs, 0);
  assert.equal(rows.find(p => p.uid === guest.uid)?.ghost, true);
  assert.ok(Number.isFinite(rows.find(p => p.uid === guest.uid)?.expiresInSec));
});

test('primary Lotus Hum pulses cue a full attack without restarting it', () => {
  const character = getCharacter('llamaste');
  const area = { ...AREAS[0]!, obstacles: [], waves: [], musicEvents: undefined, rescueAllyId: undefined };
  const world = createWorld(area, character, character.stats, 616);
  world.weapons[0]!.readyAt = 0;
  stepWorld(world, 1 / 30, neutralInput);
  assert.equal(world.player.anim, 'attack');
  const started = world.player.animStartedAt;
  world.weapons[0]!.readyAt = world.now;
  stepWorld(world, 1 / 30, neutralInput);
  assert.equal(world.player.animStartedAt, started);
  world.weapons[0]!.readyAt = Infinity;
  for (let frame = 0; frame < 10; frame++) stepWorld(world, 1 / 30, neutralInput);
  assert.equal(world.player.anim, 'idle');
});

test('arena guest retains an attack pose while still walking', () => {
  const character = getCharacter('shade');
  const area = { ...AREAS[0]!, obstacles: [], waves: [], musicEvents: undefined, rescueAllyId: undefined };
  const world = createWorld(area, character, character.stats, 616);
  world.weapons[0]!.readyAt = Infinity;
  const guest = addGuestPlayer(world, 'guest-motion', character, 0, 0);
  guest.anim = 'attack';
  guest.animStartedAt = world.now;
  guest.attackReadyAt = Infinity;
  for (let frame = 0; frame < 5; frame++) stepWorld(world, 1 / 30, { ...neutralInput, guestInputs: [{ moveX: 1, moveY: 0 }] });
  assert.equal(guest.anim, 'attack');
  assert.equal(guest.animStartedAt, 0);
  assert.ok(guest.x > 0);
  for (let frame = 0; frame < 5; frame++) stepWorld(world, 1 / 30, neutralInput);
  assert.equal(guest.anim, 'idle');
});
