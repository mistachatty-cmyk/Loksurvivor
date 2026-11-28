/**
 * Reads the live `World` once per rendered frame and decides which world
 * sounds to fire: footsteps from distance walked, idle enemy voices from who
 * is close, heavy footfalls from giants and bosses, and night vs day for the
 * map bed. Render-side only -- the simulation never knows any of this exists,
 * so it cannot change gameplay or determinism.
 *
 * Browser-only glue between `RunScreen` and `worldSound.ts`; the decisions it
 * leans on (stride, voice by family, spatial falloff) live in the pure
 * `worldSoundPlan.ts` and are tested there.
 */

import type { World, EnemyActor } from '@/game/engine/world';
import { getWorldSoundEnabled } from '@/game/state/audioLevelSettings';
import { createWorldSoundEngine, type WorldSoundEngine } from './worldSound';
import {
  CHATTER_RADIUS,
  advanceStride,
  isNightPhase,
  nextChatterDelaySec,
  soundscapeForArea,
  spatialize,
  voiceForEnemy,
  type EnemyVoice,
  type StrideState,
  type WorldSoundscape,
} from './worldSoundPlan';

export interface WorldSoundFrame {
  /** True while the run is live (not paused, not counting down, not in a reel). */
  playing: boolean;
  musicPlaying: boolean;
  sfxEnabled: boolean;
}

const SIZE_PITCH: Record<string, number> = { mini: 1.3, standard: 1, elite: 0.9, giant: 0.78, boss: 0.7 };

export class WorldSoundDirector {
  private engine: WorldSoundEngine | null = null;
  private readonly scape: WorldSoundscape;
  private readonly stride: StrideState = { travelled: 0, foot: 0 };
  private lastX = Number.NaN;
  private lastY = 0;
  private lastNow = 0;
  private nextChatterAt = 1500;
  private nextHeavyAt = 0;
  private nearby = 0;
  private readonly voiceCache = new Map<string, EnemyVoice>();
  private readonly pick: EnemyActor[] = [];
  private readonly heavies: EnemyActor[] = [];
  private disposed = false;

  constructor(
    private readonly world: World,
    private readonly getContext: () => AudioContext | null,
  ) {
    this.scape = soundscapeForArea(world.area);
    // rAF stops in a background tab, so `update` can't fade the bed there.
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this.onVisibility);
  }

  private readonly onVisibility = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') this.engine?.setAmbienceEnabled(false);
  };

  update(frame: WorldSoundFrame): void {
    if (this.disposed) return;
    const enabled = getWorldSoundEnabled();
    if (!this.engine) {
      if (!enabled || !frame.playing) return;
      const ctx = this.getContext();
      if (!ctx || ctx.state !== 'running') return;
      this.engine = createWorldSoundEngine(ctx, this.scape, (this.world.area.id.length * 31 + 7) | 0);
    }
    const engine = this.engine;
    engine.setAmbienceEnabled(enabled);
    engine.setActionEnabled(enabled && frame.sfxEnabled && frame.playing);
    engine.setMusicPlaying(frame.musicPlaying);
    if (!enabled) return;

    const w = this.world;
    const p = w.player;
    engine.tick(isNightPhase(w.cycle.phase), Math.min(1, this.nearby / 40));
    if (!frame.playing || !frame.sfxEnabled) {
      this.lastX = Number.NaN;
      return;
    }

    /* Footsteps. */
    const dtMs = Math.max(1, w.now - this.lastNow);
    this.lastNow = w.now;
    if (Number.isNaN(this.lastX)) {
      this.lastX = p.x;
      this.lastY = p.y;
    } else {
      const dist = Math.hypot(p.x - this.lastX, p.y - this.lastY);
      this.lastX = p.x;
      this.lastY = p.y;
      const dashing = w.now < p.dashUntil;
      if (!p.falling && !dashing && p.hp > 0 && advanceStride(this.stride, dist)) {
        const speed = dist / dtMs; // units per ms
        engine.footstep(this.scape.footstep, this.stride.foot, Math.min(2, speed * 10));
      }
    }

    /* Enemy voices: one at a time, from someone close enough to matter. */
    if (w.now >= this.nextChatterAt) {
      this.pick.length = 0;
      this.heavies.length = 0;
      const r2 = CHATTER_RADIUS * CHATTER_RADIUS;
      for (const e of w.enemies) {
        if (e.dying || e.hp <= 0 || w.now < e.invisibleUntil) continue;
        const dx = e.x - p.x;
        const dy = e.y - p.y;
        if (dx * dx + dy * dy > r2) continue;
        this.pick.push(e);
        const size = e.def.sizeClass;
        if (size === 'giant' || size === 'boss' || e.def.family === 'Boss') this.heavies.push(e);
      }
      this.nearby = this.pick.length;
      const rand = Math.random();
      this.nextChatterAt = w.now + nextChatterDelaySec(this.nearby, rand) * 1000;
      if (this.pick.length > 0) {
        // Bosses get the floor more often than their share.
        const e =
          this.heavies.length > 0 && Math.random() < 0.35
            ? this.heavies[Math.floor(Math.random() * this.heavies.length)]!
            : this.pick[Math.floor(Math.random() * this.pick.length)]!;
        let voice = this.voiceCache.get(e.defId);
        if (!voice) {
          voice = voiceForEnemy(e.def);
          this.voiceCache.set(e.defId, voice);
        }
        const { gain, pan } = spatialize(e.x - p.x, e.y - p.y);
        const pitch = (SIZE_PITCH[e.def.sizeClass ?? 'standard'] ?? 1) * (0.9 + Math.random() * 0.2);
        engine.enemyVoice(voice, gain * (voice === 'roar' ? 1 : 0.85), pan, pitch);
      }
    }

    /* Heavy footfalls from giants and bosses on the move. */
    if (this.heavies.length > 0 && w.now >= this.nextHeavyAt) {
      this.nextHeavyAt = w.now + 520 + Math.random() * 260;
      const e = this.heavies[0]!;
      if (!e.dying && Math.hypot(e.vx, e.vy) > 4) {
        const { gain, pan } = spatialize(e.x - p.x, e.y - p.y);
        engine.heavyStep(gain * 0.8, pan);
      }
    }
  }

  dispose(): void {
    this.disposed = true;
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.onVisibility);
    this.engine?.dispose();
    this.engine = null;
  }
}
