/**
 * Attract mode: a bot-piloted run of the real simulation, played behind the
 * intro screen while nobody's touching the controls yet.
 *
 * This intentionally reuses the exact engine a real run uses --
 * `createWorld` / `stepWorld` / `renderWorld` from `game/engine/world` and
 * `game/render/draw` -- rather than a separate fake renderer. That keeps it
 * truthful to what the game actually looks like today and means it can
 * never drift out of sync with balance, content, or visual changes; it also
 * means every character, weapon, and area the roster ships is automatically
 * eligible for a scene with zero extra authoring.
 *
 * Scenes rotate on their own: pick a random character + random area, let a
 * lightweight steering bot play it until it dies or clears, then start a
 * new one. Level-ups are resolved immediately with a random upgrade (same
 * pattern as the `random-live` presentation option in `RunScreen`) so the
 * run never stalls waiting on input that will never come. A fraction of
 * rotations instead show a non-combat "showcase" scene (see
 * `attractShowcase.ts`) -- 2-3 characters posed together for a few seconds.
 *
 * Zone: basement/front-door presentation layer, not the protected baseline.
 * It shares the world/render contracts read-only and never touches saved
 * progression except the one persistent `meta.attractModeEnabled` toggle
 * (surfaced both here and in Settings) -- turning it off, or deleting this
 * file, changes nothing else about the game.
 */
import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Eye, EyeOff } from 'lucide-react';

import { SILENT_FRAME } from '@/game/audio/beatBus';
import { AREAS } from '@/game/data/areas';
import { CHARACTERS } from '@/game/data/characters';
import {
  applyUpgrade,
  createWorld,
  rollUpgradeChoices,
  stepWorld,
  type EnemyActor,
  type Pickup,
  type World,
} from '@/game/engine/world';
import { renderWorld, type Viewport } from '@/game/render/draw';
import { useMeta } from '@/game/state/metaStore';
import { createShowcaseScene, drawShowcaseScene, stepShowcaseScene, type ShowcaseScene } from './attractShowcase';
import { liveFeedPausedByDevice, setMotionMode } from '@/anim/motion';

const FIXED_STEP = 1 / 60;
const MAX_SUBSTEPS = 6;
const SCENE_RESTART_DELAY_MS = 2200;
const ULTIMATE_ATTEMPT_INTERVAL_MS = 3000;
const KITE_RADIUS = 100;
const ENGAGE_RADIUS = 340;
const EDGE_MARGIN = 80;
const SHOWCASE_CHANCE = 0.08;
const SHOWCASE_COOLDOWN_MS = 90_000;
const SHOWCASE_DURATION_MS = 7000;
/**
 * Total world units this decorative backdrop shows vertically, regardless of
 * device aspect. A real run's camera correctly shows *more* vertical field
 * on a tall phone screen -- but for a purely decorative loop that just
 * reveals empty void/map edges past a typical area's populated extent (the
 * "bugged out at the top" report: content clusters near the map's authored
 * region, everything past it is dead space). Capping the vertical span here
 * keeps a portrait phone's crop close to what desktop already shows.
 */
const MAX_VERTICAL_WORLD_SPAN = 700;

interface BotState {
  wanderAngle: number;
  nextUltimateAt: number;
}

/** Uniformly random scene, nudged away from repeating the immediately previous pick. */
function pickScene(previousCharacterId?: string, previousAreaId?: string) {
  const characterPool = CHARACTERS.length > 1 ? CHARACTERS.filter((c) => c.id !== previousCharacterId) : CHARACTERS;
  const areaPool = AREAS.length > 1 ? AREAS.filter((a) => a.id !== previousAreaId) : AREAS;
  const character = characterPool[Math.floor(Math.random() * characterPool.length)];
  const area = areaPool[Math.floor(Math.random() * areaPool.length)];
  return { character, area };
}

function nearestOf<T extends { x: number; y: number }>(
  items: T[],
  fromX: number,
  fromY: number,
): { item: T; distSq: number } | null {
  let best: { item: T; distSq: number } | null = null;
  for (const item of items) {
    const dx = item.x - fromX;
    const dy = item.y - fromY;
    const distSq = dx * dx + dy * dy;
    if (!best || distSq < best.distSq) best = { item, distSq };
  }
  return best;
}

/**
 * Chase the nearest living enemy at a readable mid-range, back off and
 * strafe when something gets too close, drift toward loose XP when the
 * screen is briefly clear, and wander with smooth noise otherwise. Movement
 * is the only thing this bot drives -- attacks fire on their own cooldowns
 * exactly like a real run, so this stays a steering problem, not a combat AI.
 */
function computeBotMove(world: World, bot: BotState, dt: number): { moveX: number; moveY: number } {
  const player = world.player;
  const liveEnemies = world.enemies.filter(
    (enemy: EnemyActor) => !enemy.dying && world.now >= enemy.invisibleUntil,
  );
  const nearestEnemy = nearestOf(liveEnemies, player.x, player.y);

  let dirX = 0;
  let dirY = 0;

  if (nearestEnemy) {
    const dist = Math.sqrt(nearestEnemy.distSq) || 1;
    const dx = (nearestEnemy.item.x - player.x) / dist;
    const dy = (nearestEnemy.item.y - player.y) / dist;
    if (dist < KITE_RADIUS) {
      dirX = -dx + dy * 0.6;
      dirY = -dy - dx * 0.6;
    } else if (dist > ENGAGE_RADIUS) {
      dirX = dx;
      dirY = dy;
    } else {
      dirX = dy;
      dirY = -dx;
    }
  } else {
    const nearestPickup = nearestOf(world.pickups as Pickup[], player.x, player.y);
    if (nearestPickup) {
      const dist = Math.sqrt(nearestPickup.distSq) || 1;
      dirX = (nearestPickup.item.x - player.x) / dist;
      dirY = (nearestPickup.item.y - player.y) / dist;
    } else {
      bot.wanderAngle += (Math.random() - 0.5) * dt * 2.4;
      dirX = Math.cos(bot.wanderAngle);
      dirY = Math.sin(bot.wanderAngle);
    }
  }

  const bounds = world.bounds;
  if (Number.isFinite(bounds.w) && Number.isFinite(bounds.h)) {
    if (player.x > bounds.w - EDGE_MARGIN) dirX = Math.min(dirX, 0);
    if (player.x < -bounds.w + EDGE_MARGIN) dirX = Math.max(dirX, 0);
    if (player.y > bounds.h - EDGE_MARGIN) dirY = Math.min(dirY, 0);
    if (player.y < -bounds.h + EDGE_MARGIN) dirY = Math.max(dirY, 0);
  }

  const len = Math.hypot(dirX, dirY) || 1;
  return { moveX: dirX / len, moveY: dirY / len };
}

export interface AttractModeProps {
  className?: string;
  /** Menu-free arcade presentation; no saved toggle or progression provider. */
  card?: boolean;
}

/** Full-bleed background layer: mount behind intro/menu copy, e.g. as the first child of a `relative` container. */
function AttractPresentation({ className, card = false, enabled, setAttractMode }: AttractModeProps & { enabled: boolean; setAttractMode: (enabled: boolean) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef<World | null>(null);
  const botRef = useRef<BotState>({ wanderAngle: Math.random() * Math.PI * 2, nextUltimateAt: 0 });
  const sceneRef = useRef<{ characterId?: string; areaId?: string }>({});
  const showcaseRef = useRef<ShowcaseScene | null>(null);


  const reducedMotion = card ? window.matchMedia("(prefers-reduced-motion: reduce)").matches : liveFeedPausedByDevice();
  const cardBalanced = card && new URLSearchParams(location.search).get("quality") === "balanced";
  const pausedByDevice = enabled && reducedMotion;
  const playing = enabled && !reducedMotion;

  useEffect(() => {
    if (!enabled || reducedMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    let cancelled = false;
    let raf = 0;
    let last = performance.now();
    let drawnAt = 0;
    let announced = false;
    const announce = () => { if (card && !announced) { announced = true; window.parent.postMessage({ type: "gsix-card-ready" }, "*"); } };
    let accumulator = 0;
    let sizeCheckedAt = 0;
    let restartAt = 0;
    let mode: 'combat' | 'showcase' = 'combat';
    let showcaseEndsAt = 0;
    let nextShowcaseAt = performance.now() + SHOWCASE_COOLDOWN_MS;
    let view: Viewport = { width: 1, height: 1, dpr: 1 };

    const resize = (): Viewport => {
      // Attract mode never needs to be pin-sharp -- capping dpr lower than a
      // real run keeps a decorative background cheap on phones.
      const ratio = Math.min(window.devicePixelRatio || 1, cardBalanced ? 1 : 1.5);
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, rect.width);
      const height = Math.max(1, rect.height);
      const backingW = Math.max(1, Math.round(width * ratio));
      const backingH = Math.max(1, Math.round(height * ratio));
      if (canvas.width !== backingW || canvas.height !== backingH) {
        canvas.width = backingW;
        canvas.height = backingH;
      }
      // Cap the effective vertical world-span shown on a tall/narrow (portrait
      // phone) viewport -- see MAX_VERTICAL_WORLD_SPAN's comment above.
      const targetViewOverride = height > width
        ? MAX_VERTICAL_WORLD_SPAN * (width / height)
        : undefined;
      return { width, height, dpr: backingW / width, targetViewOverride };
    };

    const startScene = () => {
      worldRef.current = null;
      showcaseRef.current = null;
      if (performance.now() >= nextShowcaseAt && Math.random() < SHOWCASE_CHANCE) {
        nextShowcaseAt = performance.now() + SHOWCASE_COOLDOWN_MS;
        mode = 'showcase';
        showcaseEndsAt = performance.now() + SHOWCASE_DURATION_MS;
        showcaseRef.current = createShowcaseScene(performance.now(), view.width, view.height);
        return;
      }
      mode = 'combat';
      const { character, area } = pickScene(sceneRef.current.characterId, sceneRef.current.areaId);
      sceneRef.current = { characterId: character.id, areaId: area.id };
      worldRef.current = createWorld(area, character, character.stats, Math.floor(Math.random() * 1_000_000));
      botRef.current = { wanderAngle: Math.random() * Math.PI * 2, nextUltimateAt: 0 };
    };

    view = resize();
    startScene();

    const frame = (time: number) => {
      if (cancelled) return;
      raf = requestAnimationFrame(frame);
      if (cardBalanced && time - drawnAt < 1000 / 30) return;
      drawnAt = time;
      const dt = Math.min((time - last) / 1000, 0.1);
      last = time;

      if (time - sizeCheckedAt > 500) {
        sizeCheckedAt = time;
        view = resize();
      }

      if (mode === 'showcase') {
        const scene = showcaseRef.current;
        if (!scene) return;
        stepShowcaseScene(scene, time);
        const safeDpr = Number.isFinite(view.dpr) && view.dpr > 0 ? view.dpr : 1;
        ctx.setTransform(safeDpr, 0, 0, safeDpr, 0, 0);
        ctx.fillStyle = '#06060a';
        ctx.fillRect(0, 0, view.width, view.height);
        drawShowcaseScene(ctx, scene, time, view.width, view.height);
        announce();
        if (time >= showcaseEndsAt) startScene();
        return;
      }

      const world = worldRef.current;
      if (!world) return;

      if (world.outcome !== 'running') {
        // Let the death/clear beat land on screen for a moment, same as a
        // real run does, before cutting to the next scene.
        if (!restartAt) restartAt = time + SCENE_RESTART_DELAY_MS;
        if (time >= restartAt) {
          restartAt = 0;
          startScene();
        }
      } else {
        const { moveX, moveY } = computeBotMove(world, botRef.current, dt);
        let ultimate = false;
        if (time >= botRef.current.nextUltimateAt) {
          ultimate = true;
          botRef.current.nextUltimateAt = time + ULTIMATE_ATTEMPT_INTERVAL_MS;
        }

        accumulator = Math.min(accumulator + dt, FIXED_STEP * MAX_SUBSTEPS);
        while (accumulator >= FIXED_STEP) {
          accumulator -= FIXED_STEP;
          stepWorld(world, FIXED_STEP, { moveX, moveY, ultimate, audio: SILENT_FRAME });
          ultimate = false;
          if (world.outcome !== 'running') break;
          if (world.pendingLevelUps > 0) {
            const choices = rollUpgradeChoices(world);
            const pick = choices[Math.floor(world.rng() * choices.length)] ?? choices[0];
            if (pick) applyUpgrade(world, pick);
          }
        }
      }

      renderWorld(ctx, world, view);
      announce();
    };

    raf = requestAnimationFrame(frame);

    const handleVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(raf);
      } else {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    // Mobile browsers resize the *visual* viewport (toolbar show/hide)
    // without necessarily firing a `resize` on `window` promptly -- catch it
    // immediately instead of waiting up to 500ms on the poll above.
    const handleViewportResize = () => {
      view = resize();
    };
    window.visualViewport?.addEventListener('resize', handleViewportResize);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.visualViewport?.removeEventListener('resize', handleViewportResize);
    };
  }, [enabled, reducedMotion, cardBalanced, card]);

  return (
    <div className={`absolute inset-0 overflow-hidden ${className ?? ''}`}>
      <AnimatePresence>
        {playing && (
          <motion.canvas
            key="attract-canvas"
            ref={canvasRef}
            initial={{ opacity: 0 }}
            animate={{ opacity: card ? 1 : 0.55 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.4, ease: 'easeOut' }}
            className="absolute inset-0 w-full h-full"
            data-testid="attract-mode-canvas"
          />
        )}
      </AnimatePresence>

      {/* Dim + soft blur so the sim reads as atmosphere and never competes with copy above it. */}
      {!card && <div className="absolute inset-0 bg-black/55 backdrop-blur-[1px] pointer-events-none" />}

      {!card && <button
        type="button"
        onClick={() => {
          if (pausedByDevice) {
            setMotionMode('full');
            window.location.reload();
          } else {
            setAttractMode(!enabled);
          }
        }}
        aria-pressed={playing}
        aria-label={pausedByDevice ? 'Turn on live feed paused by device setting' : enabled ? 'Turn off background gameplay' : 'Turn on background gameplay'}
        data-testid="button-attract-mode-toggle"
        className="absolute bottom-4 right-4 z-20 flex items-center gap-1.5 rounded-full border border-white/15 bg-black/40 px-3 py-1.5 text-[10px] uppercase tracking-widest text-white/60 hover:text-white/90 hover:border-white/30 transition-colors"
      >
        {playing ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
        {pausedByDevice ? 'Feed paused' : enabled ? 'Live feed' : 'Feed off'}
      </button>}
    </div>
  );
}

function SavedAttractMode({ className }: AttractModeProps) {
  const { meta, setAttractMode } = useMeta();
  return <AttractPresentation className={className} enabled={meta.attractModeEnabled} setAttractMode={setAttractMode} />;
}
const ignoreToggle = () => {};
export function AttractMode(props: AttractModeProps) {
  return props.card ? <AttractPresentation {...props} enabled setAttractMode={ignoreToggle} /> : <SavedAttractMode {...props} />;
}
export default AttractMode;
