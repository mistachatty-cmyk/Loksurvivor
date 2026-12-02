/**
 * Reads the live `World` and the music clock once per rendered frame and
 * drives the shared Lok sound engine (`@lok/sound`): footsteps from distance
 * walked, creature voices from who is close (locked to the beat when the
 * music has one), giants' footfalls, the map bed breathing against the
 * music's loudness, a soft grid pulse on loud downbeats, and a short duck of
 * the whole world on big moments (boss kill, ultimate, going down).
 *
 * Render-side only: the simulation never knows any of this exists, so it
 * cannot change gameplay or determinism. Music playback itself is never
 * touched -- the beat bus is only read (see `.agents/memory/music-reactivity.md`).
 */

import { createSoundscapeEngine, WORLD_STYLES, type CreatureVoice, type SoundscapeEngine } from '@lok/sound';
import type { EnemyActor, World } from '@/game/engine/world';
import { ambienceVolumeGain, getWorldSoundEnabled, sfxVolumeGain } from '@/game/state/audioLevelSettings';
import { haptic } from '../../../../../lib/lok-universe/src/haptics';
import { beatBus } from './beatBus';
import type { SfxEvent } from './sfxCues';
import { publishWorldSoundStatus } from './worldSoundStatus';
import {
  BUDGET,
  VOICE_DIGITIZE,
  advanceStride,
  isNightPhase,
  nextChatterDelaySec,
  soundscapeForArea,
  spatialize,
  voiceForEnemy,
  type StrideState,
  type WorldSoundscape,
} from './worldSoundPlan';

export interface WorldSoundFrame {
  /** True while the run is live (not paused, not counting down, not in a reel). */
  playing: boolean;
  musicPlaying: boolean;
  sfxEnabled: boolean;
  /** This frame's drained gameplay cues, so big moments can duck the world. */
  events?: readonly SfxEvent[];
}

const SIZE_PITCH: Record<string, number> = { mini: 1.3, standard: 1, elite: 0.9, giant: 0.78, boss: 0.7 };
const DUCK_CUES: Partial<Record<SfxEvent['cue'], number>> = { bossKill: 0.6, ultimate: 0.45, playerDown: 0.7, bossWarning: 0.35 };

export class WorldSoundDirector {
  private engine: SoundscapeEngine | null = null;
  readonly scape: WorldSoundscape;
  private readonly stride: StrideState = { travelled: 0, foot: 0 };
  private lastX = Number.NaN;
  private lastY = 0;
  private lastNow = 0;
  private nextChatterAt = 1500;
  private nextHeavyAt = 0;
  private lastBeatIndex = -1;
  private nearby = 0;
  private readonly voiceCache = new Map<string, CreatureVoice>();
  private readonly pick: EnemyActor[] = [];
  private readonly heavies: EnemyActor[] = [];
  private disposed = false;

  constructor(
    private readonly world: World,
    private readonly getContext: () => AudioContext | null,
  ) {
    this.scape = soundscapeForArea(world.area);
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this.onVisibility);
  }

  /** rAF stops in a background tab, so `update` can't fade the bed there. */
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
      this.engine = createSoundscapeEngine(ctx, this.scape, {
        seed: (this.world.area.id.length * 31 + 7) | 0,
        style: 'digital-dystopia',
        ambienceGain: ambienceVolumeGain,
        actionGain: sfxVolumeGain,
      });
    }
    const engine = this.engine;
    const w = this.world;
    engine.setAmbienceEnabled(enabled);
    engine.setActionEnabled(enabled && frame.sfxEnabled && frame.playing);

    // The music clock: the bed follows loudness, voices and digital accents lock to the beat.
    const clock = beatBus.read();
    engine.setMusic({
      playing: frame.musicPlaying,
      energy: clock.energy,
      bpm: clock.bpm,
      phase: clock.phase,
      confidence: clock.confidence,
    });
    publishWorldSoundStatus({
      active: enabled,
      soundscapeId: this.scape.id,
      night: isNightPhase(w.cycle.phase),
      beatLocked: frame.musicPlaying && clock.bpm > 0 && clock.confidence >= 0.5,
    });
    if (!enabled) return;

    engine.tick(isNightPhase(w.cycle.phase), Math.min(1, this.nearby / 40));

    // The city breathes with the music: a soft pulse on loud downbeats.
    if (
      frame.musicPlaying &&
      WORLD_STYLES['digital-dystopia'].pulseWithMusic &&
      clock.downbeat &&
      clock.beatIndex !== this.lastBeatIndex &&
      clock.energy > 0.35
    ) {
      this.lastBeatIndex = clock.beatIndex;
      engine.accentNow('gridPulse', Math.min(1, clock.energy), 0);
    }

    if (frame.events) {
      let duck = 0;
      for (const ev of frame.events) duck = Math.max(duck, DUCK_CUES[ev.cue] ?? 0);
      if (duck > 0) engine.duck(duck, duck > 0.5 ? 1.8 : 1);
    }

    if (!frame.playing || !frame.sfxEnabled) {
      this.lastX = Number.NaN;
      return;
    }

    /* Footsteps. */
    const p = w.player;
    const dtMs = Math.max(1, w.now - this.lastNow);
    this.lastNow = w.now;
    if (Number.isNaN(this.lastX)) {
      this.lastX = p.x;
      this.lastY = p.y;
    } else {
      const dist = Math.hypot(p.x - this.lastX, p.y - this.lastY);
      this.lastX = p.x;
      this.lastY = p.y;
      if (!p.falling && w.now >= p.dashUntil && p.hp > 0 && advanceStride(this.stride, dist)) {
        engine.footstep(this.scape.footstep, this.stride.foot, Math.min(2, (dist / dtMs) * 10));
      }
    }

    /* Creature voices: one at a time, from someone close enough to matter. */
    if (w.now >= this.nextChatterAt) {
      this.pick.length = 0;
      this.heavies.length = 0;
      const r2 = BUDGET.chatterRadius * BUDGET.chatterRadius;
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
      this.nextChatterAt = w.now + nextChatterDelaySec(this.nearby, Math.random()) * 1000;
      if (this.pick.length > 0) {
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
        engine.voice(voice, gain * (voice === 'roar' ? 1 : 0.85), pan, pitch, VOICE_DIGITIZE[voice]);
      }
    }

    /* Heavy footfalls from giants and bosses on the move. */
    if (this.heavies.length > 0 && w.now >= this.nextHeavyAt) {
      this.nextHeavyAt = w.now + 520 + Math.random() * 260;
      const e = this.heavies[0]!;
      if (!e.dying && Math.hypot(e.vx, e.vy) > 4) {
        const { gain, pan } = spatialize(e.x - p.x, e.y - p.y);
        engine.heavyStep(gain * 0.8, pan);
        // You feel a giant walking before you see it.
        haptic('heavy', { intensity: gain * 0.7 });
      }
    }
  }

  dispose(): void {
    this.disposed = true;
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.onVisibility);
    publishWorldSoundStatus(null);
    this.engine?.dispose();
    this.engine = null;
  }
}
