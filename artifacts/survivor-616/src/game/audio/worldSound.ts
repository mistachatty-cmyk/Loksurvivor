/**
 * World sound -- the live half of in-run atmosphere (see `worldSoundPlan.ts`
 * for the pure decisions). Browser-only, not covered by `node:test`.
 *
 * Three things the run never had:
 *  1. A per-map ambience bed (wind, rain, water, hum, room tone) with
 *     scattered accents -- birds and fly-bys by day, crickets and owls at
 *     night, drips, leaves, gulls, creaks, sparks, distant thunder.
 *  2. Footsteps that change with the ground (concrete, grass, wet, wood,
 *     stone, metal, digital).
 *  3. Enemy voices: nearby enemies growl, screech, gurgle, buzz, moan or
 *     whir by family, panned to where they are, and bosses roar.
 *
 * Same rules as `ambience.ts` and `sfxEngine.ts`: reuse the app's one
 * `AudioContext`, synthesize everything (no files), never throw, and a
 * null/closed context means a silent no-op.
 *
 * Mixing: the bed sits under the soundtrack. When no music is playing the
 * bed rises (`setMusicPlaying(false)`), so a silent run is never dead air.
 */

import {
  CHATTER_RADIUS,
  MAX_ACCENTS_PER_WINDOW,
  planAccents,
  type EnemyVoice,
  type FootstepSurface,
  type WorldAccentKind,
  type WorldSoundscape,
} from './worldSoundPlan';
import { ambienceVolumeGain, sfxVolumeGain } from '@/game/state/audioLevelSettings';

export interface WorldSoundEngine {
  /** Call every rendered frame. Schedules the next window of accents. */
  tick(night: boolean, combat: number): void;
  footstep(surface: FootstepSurface, foot: 0 | 1, speedMult: number): void;
  enemyVoice(voice: EnemyVoice, gain: number, pan: number, pitch: number): void;
  /** Heavy enemies landing near the player. */
  heavyStep(gain: number, pan: number): void;
  setMusicPlaying(playing: boolean): void;
  setAmbienceEnabled(enabled: boolean): void;
  setActionEnabled(enabled: boolean): void;
  dispose(): void;
}

/** Bed levels. Louder with no soundtrack -- that is the whole point. */
const BED_LEVEL_WITH_MUSIC = 0.14;
const BED_LEVEL_SOLO = 0.3;
const ACTION_LEVEL = 0.6;
const WINDOW_SEC = 4;
/** Hard ceiling on one-shot world voices at once. */
const MAX_VOICES = 10;

const NOOP: WorldSoundEngine = {
  tick() {},
  footstep() {},
  enemyVoice() {},
  heavyStep() {},
  setMusicPlaying() {},
  setAmbienceEnabled() {},
  setActionEnabled() {},
  dispose() {},
};

/** Brown-ish noise: a soft rush rather than hiss -- better wind and water. */
function brownNoise(context: AudioContext, seconds: number): AudioBuffer {
  const length = Math.max(1, Math.floor(context.sampleRate * seconds));
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i += 1) {
    last = last * 0.985 + (Math.random() * 2 - 1) * 0.15;
    data[i] = last * 1.4;
  }
  return buffer;
}

function whiteNoise(context: AudioContext, seconds: number): AudioBuffer {
  const length = Math.max(1, Math.floor(context.sampleRate * seconds));
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  return buffer;
}

export function createWorldSoundEngine(
  context: AudioContext | null,
  scape: WorldSoundscape,
  seed: number,
): WorldSoundEngine {
  if (!context || context.state === 'closed') return NOOP;
  const ac = context;

  let disposed = false;
  let ambienceOn = true;
  let actionOn = true;
  let musicPlaying = false;
  let windowIndex = 0;
  let nextWindowAt = ac.currentTime + 0.5;

  let bedOut: GainNode;
  let bedIn: GainNode;
  let accentOut: GainNode;
  let actionOut: GainNode;
  const white = whiteNoise(ac, 2);
  const brown = brownNoise(ac, 4);
  const sources: AudioScheduledSourceNode[] = [];

  try {
    bedOut = ac.createGain();
    bedOut.gain.value = 0;
    // The bed is air, not rumble: cut the low end so it never muddies the
    // mix or masks footsteps and hits (the first pass sounded like a cave).
    // Accents skip this EQ so thunder and heavy creaks keep their weight.
    bedIn = ac.createGain();
    const bedEq = ac.createBiquadFilter();
    bedEq.type = 'highpass';
    bedEq.frequency.value = 140;
    bedEq.Q.value = 0.6;
    bedIn.connect(bedEq).connect(bedOut);
    bedOut.connect(ac.destination);
    accentOut = ac.createGain();
    accentOut.gain.value = 2.2;
    accentOut.connect(bedOut);
    actionOut = ac.createGain();
    actionOut.gain.value = ACTION_LEVEL * sfxVolumeGain();
    actionOut.connect(ac.destination);
  } catch {
    return NOOP;
  }

  /* ----------------------------- the bed ----------------------------- */

  const loop = (buffer: AudioBuffer, type: BiquadFilterType, freq: number, q: number, level: number) => {
    const src = ac.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const f = ac.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ac.createGain();
    g.gain.value = level;
    src.connect(f).connect(g).connect(bedIn);
    src.start(ac.currentTime, Math.random() * (buffer.duration - 0.1));
    sources.push(src);
    return { f, g };
  };

  /** Slow LFO on a param -- wind swells, water laps. */
  const lfo = (target: AudioParam, hz: number, depth: number) => {
    const o = ac.createOscillator();
    o.frequency.value = hz;
    const d = ac.createGain();
    d.gain.value = depth;
    o.connect(d).connect(target);
    o.start();
    sources.push(o);
  };

  try {
    const b = scape.bed;
    if (b.wind > 0) {
      const wind = loop(brown, 'bandpass', 520, 1.3, 0.3 * b.wind);
      lfo(wind.g.gain, 0.07, 0.16 * b.wind);
      lfo(wind.f.frequency, 0.045, 220);
      // A thin whistle on top of the rush, so wind reads as wind.
      const whistle = loop(white, 'bandpass', 1500, 6, 0.012 * b.wind);
      lfo(whistle.f.frequency, 0.06, 500);
      lfo(whistle.g.gain, 0.09, 0.01 * b.wind);
    }
    if (b.rain > 0) {
      loop(white, 'highpass', 3200, 0.4, 0.045 * b.rain);
      loop(white, 'bandpass', 1400, 0.8, 0.05 * b.rain);
    }
    if (b.water > 0) {
      const water = loop(brown, 'bandpass', 600, 1.4, 0.25 * b.water);
      lfo(water.g.gain, 0.18, 0.14 * b.water);
      const shimmer = loop(white, 'bandpass', 1800, 3, 0.03 * b.water);
      lfo(shimmer.g.gain, 0.31, 0.02 * b.water);
    }
    if (b.room > 0) {
      // Still, close air: a soft band where a room resonates, not a sub rumble.
      loop(brown, 'bandpass', 320, 1.1, 0.12 * b.room);
    }
    if (b.hum > 0) {
      const hum = ac.createOscillator();
      hum.type = 'sine';
      hum.frequency.value = 174;
      const hum2 = ac.createOscillator();
      hum2.type = 'triangle';
      hum2.frequency.value = 348;
      const hg = ac.createGain();
      hg.gain.value = 0.02 * b.hum;
      const hg2 = ac.createGain();
      hg2.gain.value = 0.012 * b.hum;
      hum.connect(hg).connect(bedIn);
      hum2.connect(hg2).connect(bedIn);
      hum.start();
      hum2.start();
      sources.push(hum, hum2);
      // Far-off city traffic wash rides on the hum.
      const traffic = loop(brown, 'bandpass', 380, 0.9, 0.07 * b.hum);
      lfo(traffic.g.gain, 0.05, 0.03 * b.hum);
    }
    if (b.buzz > 0) {
      const buzz = ac.createOscillator();
      buzz.type = 'sawtooth';
      buzz.frequency.value = 120;
      const bf = ac.createBiquadFilter();
      bf.type = 'bandpass';
      bf.frequency.value = 900;
      bf.Q.value = 4;
      const bg = ac.createGain();
      bg.gain.value = 0.02 * b.buzz;
      buzz.connect(bf).connect(bg).connect(bedIn);
      buzz.start();
      sources.push(buzz);
      lfo(bg.gain, 0.23, 0.012 * b.buzz);
    }
  } catch {
    // A partial bed is still better than none.
  }

  const applyBedLevel = () => {
    const level = ambienceOn ? (musicPlaying ? BED_LEVEL_WITH_MUSIC : BED_LEVEL_SOLO) * ambienceVolumeGain() : 0;
    try {
      bedOut.gain.setTargetAtTime(level, ac.currentTime, 1.2);
    } catch {
      bedOut.gain.value = level;
    }
  };
  applyBedLevel();

  /* ---------------------------- primitives --------------------------- */

  /** Output node with stereo placement. */
  const panned = (dest: AudioNode, pan: number): AudioNode => {
    if (typeof ac.createStereoPanner !== 'function') return dest;
    const p = ac.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    p.connect(dest);
    return p;
  };

  const tone = (
    dest: AudioNode,
    type: OscillatorType,
    f0: number,
    f1: number,
    t: number,
    dur: number,
    peak: number,
    attack = 0.006,
  ) => {
    const o = ac.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, f0), t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + Math.min(attack, dur * 0.5));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.03);
    return o;
  };

  const noise = (
    dest: AudioNode,
    type: BiquadFilterType,
    f0: number,
    f1: number,
    t: number,
    dur: number,
    peak: number,
    q = 1,
    attack = 0.004,
    buffer: AudioBuffer = white,
  ) => {
    const src = ac.createBufferSource();
    src.buffer = buffer;
    const f = ac.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(Math.max(20, f0), t);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + Math.min(attack, dur * 0.5));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(dest);
    src.start(t, Math.random() * Math.max(0, buffer.duration - dur - 0.05), dur + 0.05);
    return src;
  };

  /**
   * Counts a voice in and out so swarms can never pile up nodes. Tracked on
   * the audio clock, not timers, so a throttled tab can't leak voice slots.
   */
  const voiceEnds: number[] = [];
  const claim = (seconds: number): boolean => {
    const now = ac.currentTime;
    for (let i = voiceEnds.length - 1; i >= 0; i -= 1) if (voiceEnds[i]! <= now) voiceEnds.splice(i, 1);
    if (voiceEnds.length >= MAX_VOICES) return false;
    voiceEnds.push(now + seconds + 0.05);
    return true;
  };

  /* ----------------------------- accents ----------------------------- */

  const accent = (kind: WorldAccentKind, t: number, vel: number, pitch: number, pan: number) => {
    let outNode: AudioNode | null = null;
    const out = () => (outNode ??= panned(accentOut, pan));
    const v = vel;
    switch (kind) {
      case 'bird': {
        const base = 2300 + pitch * 1800;
        const n = 2 + Math.floor(pitch * 3);
        for (let i = 0; i < n; i += 1) {
          const s = t + i * (0.09 + pitch * 0.06);
          const up = i % 2 === 0 ? 1.35 : 0.85;
          tone(out(), 'sine', base, base * up, s, 0.07, 0.05 * v);
        }
        return 0.6;
      }
      case 'birdFlyby': {
        // Wing beats: rapid noise flutters while the panner sweeps across.
        if (typeof ac.createStereoPanner === 'function') {
          const p = ac.createStereoPanner();
          const from = pan < 0 ? -0.95 : 0.95;
          p.pan.setValueAtTime(from, t);
          p.pan.linearRampToValueAtTime(-from, t + 1.4);
          p.connect(accentOut);
          const beats = 9 + Math.floor(pitch * 6);
          for (let i = 0; i < beats; i += 1) {
            const s = t + i * 0.085;
            const swell = Math.sin((i / beats) * Math.PI);
            noise(p, 'bandpass', 900 + pitch * 500, 600, s, 0.05, 0.09 * v * (0.3 + swell), 1.4);
          }
          tone(p, 'sine', 3000 + pitch * 800, 3600, t + 0.4, 0.06, 0.025 * v);
        }
        return 1.5;
      }
      case 'crow': {
        const n = 1 + Math.floor(pitch * 3);
        for (let i = 0; i < n; i += 1) {
          const s = t + i * 0.38;
          tone(out(), 'sawtooth', 620 + pitch * 120, 420, s, 0.22, 0.018 * v, 0.02);
          noise(out(), 'bandpass', 1400, 900, s, 0.2, 0.03 * v, 3, 0.02);
        }
        return 1.3;
      }
      case 'gull': {
        tone(out(), 'triangle', 1500 + pitch * 300, 2200, t, 0.18, 0.04 * v, 0.03);
        tone(out(), 'triangle', 2100, 1300, t + 0.2, 0.32, 0.035 * v, 0.02);
        tone(out(), 'triangle', 1900, 1200, t + 0.6, 0.25, 0.025 * v, 0.02);
        return 1;
      }
      case 'cricket': {
        const f = 4200 + pitch * 900;
        for (let i = 0; i < 6; i += 1) tone(out(), 'sine', f, f, t + i * 0.045, 0.03, 0.022 * v, 0.003);
        return 0.4;
      }
      case 'owl': {
        tone(out(), 'sine', 420 + pitch * 40, 360, t, 0.24, 0.07 * v, 0.04);
        tone(out(), 'sine', 400 + pitch * 40, 330, t + 0.34, 0.36, 0.06 * v, 0.05);
        return 0.8;
      }
      case 'drip': {
        const f = 900 + pitch * 1400;
        tone(out(), 'sine', f, f * 2.2, t, 0.06, 0.07 * v, 0.002);
        noise(out(), 'bandpass', 2400, 1200, t, 0.03, 0.03 * v, 2);
        return 0.15;
      }
      case 'leaves': {
        for (let i = 0; i < 14; i += 1) {
          const s = t + Math.random() * 1.1;
          noise(out(), 'highpass', 3000 + Math.random() * 3000, 2500, s, 0.04 + Math.random() * 0.05, 0.03 * v, 0.7);
        }
        noise(out(), 'bandpass', 600, 1100, t, 1.2, 0.08 * v, 0.8, 0.4, brown);
        return 1.3;
      }
      case 'gust': {
        noise(out(), 'bandpass', 280, 800 + pitch * 400, t, 2.6, 0.3 * v, 0.6, 1.1, brown);
        return 2.7;
      }
      case 'creak': {
        const f = 140 + pitch * 160;
        tone(out(), 'sawtooth', f, f * 1.18, t, 0.45, 0.012 * v, 0.08);
        noise(out(), 'bandpass', 600 + pitch * 400, 500, t, 0.4, 0.02 * v, 6, 0.06);
        return 0.5;
      }
      case 'clank': {
        const f = 300 + pitch * 400;
        tone(out(), 'triangle', f, f * 0.98, t, 0.9, 0.03 * v, 0.002);
        tone(out(), 'sine', f * 2.76, f * 2.7, t, 0.6, 0.012 * v, 0.002);
        noise(out(), 'highpass', 2500, 2000, t, 0.05, 0.04 * v);
        return 1;
      }
      case 'car': {
        if (typeof ac.createStereoPanner === 'function') {
          const p = ac.createStereoPanner();
          const from = pan < 0 ? -0.9 : 0.9;
          p.pan.setValueAtTime(from, t);
          p.pan.linearRampToValueAtTime(-from, t + 3);
          p.connect(accentOut);
          const src = ac.createBufferSource();
          src.buffer = brown;
          const f = ac.createBiquadFilter();
          f.type = 'lowpass';
          f.frequency.setValueAtTime(260, t);
          f.frequency.linearRampToValueAtTime(700, t + 1.5);
          f.frequency.linearRampToValueAtTime(240, t + 3);
          const g = ac.createGain();
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(0.22 * v, t + 1.5);
          g.gain.linearRampToValueAtTime(0.0001, t + 3);
          src.connect(f).connect(g).connect(p);
          src.start(t, Math.random(), 3.1);
        }
        return 3.1;
      }
      case 'siren': {
        const o = ac.createOscillator();
        o.type = 'triangle';
        const l = ac.createOscillator();
        l.frequency.value = 0.6;
        const ld = ac.createGain();
        ld.gain.value = 160;
        l.connect(ld).connect(o.frequency);
        o.frequency.value = 760;
        const lp = ac.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 1200;
        const g = ac.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.012 * v, t + 1.2);
        g.gain.linearRampToValueAtTime(0.0001, t + 4);
        o.connect(lp).connect(g).connect(out());
        o.start(t);
        l.start(t);
        o.stop(t + 4.1);
        l.stop(t + 4.1);
        return 4.1;
      }
      case 'thunder': {
        noise(out(), 'lowpass', 220, 60, t, 3.2, 0.5 * v, 0.7, 0.25, brown);
        noise(out(), 'lowpass', 500, 90, t + 0.15 + pitch * 0.3, 1.6, 0.3 * v, 0.7, 0.05, brown);
        return 3.3;
      }
      case 'spark': {
        for (let i = 0; i < 5; i += 1) {
          const s = t + Math.random() * 0.25;
          noise(out(), 'highpass', 4000 + Math.random() * 3000, 5000, s, 0.015, 0.05 * v, 0.7, 0.001);
        }
        tone(out(), 'square', 2200 + pitch * 1500, 900, t, 0.05, 0.008 * v);
        return 0.35;
      }
      case 'glitch': {
        const steps = 3 + Math.floor(pitch * 4);
        for (let i = 0; i < steps; i += 1) {
          const f = 400 + Math.floor(Math.random() * 8) * 220;
          tone(out(), 'square', f, f, t + i * 0.035, 0.03, 0.012 * v, 0.001);
        }
        return 0.3;
      }
      case 'rat': {
        tone(out(), 'sine', 3800 + pitch * 800, 4600, t, 0.05, 0.02 * v);
        tone(out(), 'sine', 4200, 3600, t + 0.08, 0.06, 0.018 * v);
        noise(out(), 'highpass', 4000, 5000, t + 0.2, 0.25, 0.01 * v, 0.6, 0.02);
        return 0.5;
      }
      case 'murmur': {
        for (let i = 0; i < 5; i += 1) {
          noise(out(), 'bandpass', 380 + i * 90, 460 + i * 70, t + i * 0.2, 1.6, 0.04 * v, 5, 0.4, brown);
        }
        return 2.6;
      }
      case 'bubble': {
        const f = 180 + pitch * 260;
        tone(out(), 'sine', f, f * 2.6, t, 0.08, 0.06 * v, 0.004);
        return 0.12;
      }
      default:
        return 0.1;
    }
  };

  /* -------------------------- action sounds -------------------------- */

  const STEP: Record<FootstepSurface, (d: AudioNode, t: number, v: number, p: number) => void> = {
    concrete: (d, t, v, p) => {
      // Heel then toe: a soft knock and a gritty scuff right behind it.
      tone(d, 'sine', 190 * p, 90, t, 0.05, 0.2 * v);
      noise(d, 'bandpass', 2600 * p, 1600, t, 0.03, 0.16 * v, 1.2, 0.002);
      noise(d, 'highpass', 3500, 3000, t + 0.035, 0.05, 0.07 * v, 0.7, 0.004);
    },
    stone: (d, t, v, p) => {
      tone(d, 'triangle', 280 * p, 130, t, 0.05, 0.14 * v);
      noise(d, 'highpass', 2000, 1500, t, 0.04, 0.12 * v, 0.8, 0.002);
      noise(d, 'bandpass', 900, 700, t + 0.04, 0.12, 0.03 * v, 2, 0.01);
    },
    grass: (d, t, v, p) => {
      noise(d, 'bandpass', 1500 * p, 800, t, 0.1, 0.2 * v, 0.7, 0.008);
      noise(d, 'highpass', 4500, 3800, t + 0.02, 0.07, 0.07 * v, 0.6, 0.006);
    },
    wet: (d, t, v, p) => {
      tone(d, 'sine', 170 * p, 80, t, 0.05, 0.14 * v);
      noise(d, 'bandpass', 1000 * p, 2600, t, 0.12, 0.2 * v, 1.4, 0.005);
      tone(d, 'sine', 800 * p, 1700 * p, t + 0.04, 0.05, 0.05 * v);
    },
    wood: (d, t, v, p) => {
      tone(d, 'triangle', 230 * p, 150, t, 0.08, 0.2 * v);
      noise(d, 'bandpass', 1400, 600, t, 0.05, 0.1 * v, 1, 0.002);
    },
    metal: (d, t, v, p) => {
      tone(d, 'triangle', 520 * p, 480, t, 0.12, 0.09 * v);
      tone(d, 'sine', 1430 * p, 1400, t, 0.09, 0.04 * v);
      noise(d, 'highpass', 3000, 2500, t, 0.03, 0.1 * v);
    },
    digital: (d, t, v, p) => {
      tone(d, 'square', 200 * p, 120, t, 0.04, 0.05 * v);
      tone(d, 'sine', 1600 * p, 2400 * p, t, 0.03, 0.05 * v);
    },
  };

  const VOICE: Record<EnemyVoice, (d: AudioNode, t: number, v: number, p: number) => number> = {
    growl: (d, t, v, p) => {
      const o = ac.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(95 * p, t);
      o.frequency.linearRampToValueAtTime(80 * p, t + 0.45);
      const am = ac.createOscillator();
      am.frequency.value = 28;
      const amg = ac.createGain();
      amg.gain.value = 0.5;
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.035 * v, t + 0.08);
      g.gain.linearRampToValueAtTime(0.0001, t + 0.5);
      am.connect(amg).connect(g.gain);
      const lp = ac.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 700;
      o.connect(lp).connect(g).connect(d);
      o.start(t);
      am.start(t);
      o.stop(t + 0.52);
      am.stop(t + 0.52);
      return 0.55;
    },
    screech: (d, t, v, p) => {
      tone(d, 'sawtooth', 2600 * p, 3800 * p, t, 0.08, 0.02 * v, 0.004);
      tone(d, 'sine', 5200 * p, 4400 * p, t + 0.06, 0.07, 0.02 * v);
      noise(d, 'bandpass', 1100, 700, t, 0.12, 0.04 * v, 1.5);
      return 0.2;
    },
    servo: (d, t, v, p) => {
      tone(d, 'square', 220 * p, 520 * p, t, 0.18, 0.018 * v, 0.02);
      tone(d, 'sine', 880 * p, 660 * p, t + 0.2, 0.08, 0.02 * v);
      noise(d, 'bandpass', 3000, 1800, t, 0.18, 0.02 * v, 4, 0.02);
      return 0.3;
    },
    gurgle: (d, t, v, p) => {
      for (let i = 0; i < 4; i += 1) {
        const f = (160 + Math.random() * 180) * p;
        tone(d, 'sine', f, f * 2.4, t + i * 0.07, 0.07, 0.05 * v, 0.004);
      }
      return 0.35;
    },
    glitch: (d, t, v, p) => {
      for (let i = 0; i < 5; i += 1) {
        const f = (300 + Math.floor(Math.random() * 6) * 180) * p;
        tone(d, 'square', f, f, t + i * 0.03, 0.025, 0.018 * v, 0.001);
      }
      noise(d, 'highpass', 5000, 6000, t + 0.1, 0.04, 0.02 * v);
      return 0.22;
    },
    moan: (d, t, v, p) => {
      const o = ac.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(160 * p, t);
      o.frequency.linearRampToValueAtTime(210 * p, t + 0.35);
      o.frequency.linearRampToValueAtTime(130 * p, t + 0.9);
      const vib = ac.createOscillator();
      vib.frequency.value = 5;
      const vg = ac.createGain();
      vg.gain.value = 6;
      vib.connect(vg).connect(o.frequency);
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 600;
      bp.Q.value = 2;
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.07 * v, t + 0.25);
      g.gain.linearRampToValueAtTime(0.0001, t + 0.95);
      o.connect(bp).connect(g).connect(d);
      o.start(t);
      vib.start(t);
      o.stop(t + 1);
      vib.stop(t + 1);
      return 1;
    },
    buzz: (d, t, v, p) => {
      const o = ac.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(210 * p, t);
      o.frequency.linearRampToValueAtTime(240 * p, t + 0.3);
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1400;
      bp.Q.value = 3;
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.02 * v, t + 0.08);
      g.gain.linearRampToValueAtTime(0.0001, t + 0.4);
      o.connect(bp).connect(g).connect(d);
      o.start(t);
      o.stop(t + 0.42);
      return 0.45;
    },
    grunt: (d, t, v, p) => {
      tone(d, 'sawtooth', 150 * p, 105 * p, t, 0.16, 0.025 * v, 0.02);
      noise(d, 'bandpass', 500 * p, 350, t, 0.14, 0.05 * v, 3, 0.02);
      return 0.2;
    },
    roar: (d, t, v, p) => {
      const o = ac.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(70 * p, t);
      o.frequency.linearRampToValueAtTime(110 * p, t + 0.4);
      o.frequency.linearRampToValueAtTime(55 * p, t + 1.4);
      const lp = ac.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(400, t);
      lp.frequency.linearRampToValueAtTime(1400, t + 0.4);
      lp.frequency.linearRampToValueAtTime(300, t + 1.4);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.12 * v, t + 0.2);
      g.gain.linearRampToValueAtTime(0.0001, t + 1.5);
      o.connect(lp).connect(g).connect(d);
      o.start(t);
      o.stop(t + 1.55);
      noise(d, 'bandpass', 300, 900, t, 1.3, 0.12 * v, 1, 0.2, brown);
      return 1.55;
    },
  };

  /* ------------------------------ public ----------------------------- */

  return {
    tick(night, combat) {
      if (disposed || !ambienceOn || ac.state !== 'running') return;
      const now = ac.currentTime;
      if (nextWindowAt < now - 1) nextWindowAt = now + 0.1; // came back from a background tab
      while (nextWindowAt < now + 1.5) {
        const start = nextWindowAt;
        const plan = planAccents(scape, seed, windowIndex, WINDOW_SEC, night, combat);
        for (const e of plan.slice(0, MAX_ACCENTS_PER_WINDOW)) {
          try {
            accent(e.kind, start + e.at, e.vel, e.pitch, e.pan * 0.8);
          } catch {
            // A dropped accent is not worth tearing the bed down for.
          }
        }
        windowIndex += 1;
        nextWindowAt += WINDOW_SEC;
      }
    },
    footstep(surface, foot, speedMult) {
      if (disposed || !actionOn || ac.state !== 'running') return;
      if (!claim(0.15)) return;
      try {
        actionOut.gain.value = ACTION_LEVEL * sfxVolumeGain();
        const t = ac.currentTime + 0.005;
        const pitch = (foot === 0 ? 1 : 0.92) * (0.95 + Math.random() * 0.1);
        const v = Math.min(1.2, 0.65 + speedMult * 0.25);
        STEP[surface](panned(actionOut, foot === 0 ? -0.08 : 0.08), t, v, pitch);
      } catch {
        // Dropped step.
      }
    },
    enemyVoice(voice, gain, pan, pitch) {
      if (disposed || !actionOn || ac.state !== 'running' || gain < 0.03) return;
      if (!claim(voice === 'roar' ? 1.6 : voice === 'moan' ? 1 : 0.5)) return;
      try {
        actionOut.gain.value = ACTION_LEVEL * sfxVolumeGain();
        VOICE[voice](panned(actionOut, pan), ac.currentTime + 0.01, gain, pitch);
      } catch {
        // Dropped voice.
      }
    },
    heavyStep(gain, pan) {
      if (disposed || !actionOn || ac.state !== 'running' || gain < 0.05) return;
      if (!claim(0.35)) return;
      try {
        const d = panned(actionOut, pan);
        const t = ac.currentTime + 0.005;
        tone(d, 'sine', 70, 32, t, 0.3, 0.3 * gain);
        noise(d, 'lowpass', 400, 80, t, 0.25, 0.25 * gain, 0.7, 0.004, brown);
      } catch {
        // Dropped step.
      }
    },
    setMusicPlaying(playing) {
      if (playing === musicPlaying) return;
      musicPlaying = playing;
      applyBedLevel();
    },
    setAmbienceEnabled(enabled) {
      if (enabled === ambienceOn) return;
      ambienceOn = enabled;
      applyBedLevel();
    },
    setActionEnabled(enabled) {
      actionOn = enabled;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      try {
        const t = ac.currentTime;
        bedOut.gain.cancelScheduledValues(t);
        bedOut.gain.setTargetAtTime(0, t, 0.25);
        for (const s of sources) s.stop(t + 1.2);
      } catch {
        // Context already gone.
      }
      setTimeout(() => {
        try {
          bedOut.disconnect();
          bedIn.disconnect();
          actionOut.disconnect();
        } catch {
          // Already torn down.
        }
      }, 1500);
    },
  };
}

export { CHATTER_RADIUS };
