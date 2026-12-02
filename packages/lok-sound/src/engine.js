// The live half of the Lok sound system: Web Audio only, browser only.
// Everything is synthesized (no files, no network) on the app's ONE shared
// AudioContext. Every node operation is guarded; a null or closed context
// gives a silent no-op engine, because sound is decoration, never a hard
// dependency.

import { BUDGET, FREQ, MIX, TIMING } from './tokens.js';
import { WORLD_STYLES } from './styles.js';
import { bedLevelFor, canBeatLock, planAccents, snapToGrid } from './plan.js';

/** Gain into the crusher (and its inverse after it). */
const CRUSH_DRIVE = 10;

const NOOP = Object.freeze({
  tick() {},
  setMusic() {},
  footstep() {},
  voice() {},
  heavyStep() {},
  accentNow() {},
  duck() {},
  setAmbienceEnabled() {},
  setActionEnabled() {},
  dispose() {},
});

/** Accents that land on the music grid when the clock is trustworthy. */
const BEAT_LOCKED = new Set(['glitch', 'spark', 'arc', 'gridPulse', 'drip', 'crackle']);
/** Accents that are already digital and never get crushed twice. */
const NATIVE_DIGITAL = new Set(['glitch', 'spark', 'arc', 'gridPulse', 'broadcast', 'drone']);
/** Living things: they carry the world's full digitize amount. */
const CREATURE_ACCENTS = new Set(['bird', 'birdFlyby', 'crow', 'gull', 'cricket', 'owl', 'rat']);

function brownNoise(context, seconds) {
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

function whiteNoise(context, seconds) {
  const length = Math.max(1, Math.floor(context.sampleRate * seconds));
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  return buffer;
}

/** A stepped transfer curve: bit-depth reduction, the "made of data" grit. */
function crushCurve(bits) {
  const n = 2048;
  const steps = 2 ** bits / 2;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.round(x * steps) / steps;
  }
  return curve;
}

/**
 * Creates the engine. `options`:
 * - `seed` reproducible accent plans
 * - `style` a WORLD_STYLES key; the soundscape's own `digitize` wins when set
 * - `ambienceGain()` / `actionGain()` the player's volume sliders, 0..1, read live
 */
export function createSoundscapeEngine(context, scape, options = {}) {
  if (!context || context.state === 'closed') return NOOP;
  const ac = context;
  const style = WORLD_STYLES[options.style ?? scape.style ?? 'neutral'] ?? WORLD_STYLES.neutral;
  const digitize = scape.digitize ?? style.digitize;
  const ambienceGain = options.ambienceGain ?? (() => 1);
  const actionGain = options.actionGain ?? (() => 1);
  const seed = options.seed ?? 1;

  let disposed = false;
  let ambienceOn = true;
  let actionOn = true;
  let music = { playing: false, energy: 0, bpm: 0, phase: 0, confidence: 0 };
  let musicReadAt = 0;
  let appliedBed = -1;
  let windowIndex = 0;
  let nextWindowAt = ac.currentTime + 0.5;
  let nextNoteAt = ac.currentTime + 2;
  let noteIndex = 0;
  const white = whiteNoise(ac, 2);
  const brown = brownNoise(ac, 4);
  const sources = [];
  const nodes = [];

  let duckNode, bedOut, bedIn, accentClean, accentDigital, actionOut, voiceClean, voiceDigital;
  try {
    // world -> duck -> destination. Bed, accents and creatures all dip together on a big moment.
    duckNode = ac.createGain();
    duckNode.connect(ac.destination);
    bedOut = ac.createGain();
    bedOut.gain.value = 0;
    bedOut.connect(duckNode);
    bedIn = ac.createGain();
    const bedEq = ac.createBiquadFilter();
    bedEq.type = 'highpass';
    bedEq.frequency.value = FREQ.bedHighpassHz;
    bedEq.Q.value = 0.6;
    // Two stages (24 dB/octave): brown-noise beds carry so much low end that
    // one stage still leaves an audible rumble in rooms.
    const bedEq2 = ac.createBiquadFilter();
    bedEq2.type = 'highpass';
    bedEq2.frequency.value = FREQ.bedHighpassHz;
    bedEq2.Q.value = 0.6;
    bedIn.connect(bedEq).connect(bedEq2).connect(bedOut);
    nodes.push(bedEq2);

    // Two paths for every living sound: clean, and through the crusher.
    const digitalChain = (dest, bits, amHz) => {
      // Drive into the crusher, then back down. Crushing a quiet sound directly
      // turns it into loud square steps (heard as thumps), so the crusher
      // always sees a hot signal and the level is restored after it.
      const input = ac.createGain();
      input.gain.value = CRUSH_DRIVE;
      const crush = ac.createWaveShaper();
      crush.curve = crushCurve(bits);
      crush.oversample = 'none';
      const am = ac.createGain();
      am.gain.value = 0.65 / CRUSH_DRIVE;
      const mod = ac.createOscillator();
      mod.type = 'square';
      mod.frequency.value = amHz;
      const modDepth = ac.createGain();
      modDepth.gain.value = 0.35 / CRUSH_DRIVE;
      mod.connect(modDepth).connect(am.gain);
      mod.start();
      sources.push(mod);
      input.connect(crush).connect(am).connect(dest);
      nodes.push(input, crush, am, modDepth);
      return input;
    };

    const accentBus = ac.createGain();
    accentBus.gain.value = MIX.accentOverBed;
    accentBus.connect(bedOut);
    accentClean = accentBus;
    accentDigital = digitalChain(accentBus, 6, 61);

    actionOut = ac.createGain();
    actionOut.gain.value = MIX.action * actionGain();
    actionOut.connect(duckNode);
    voiceClean = actionOut;
    voiceDigital = digitalChain(actionOut, 5, 47);
    nodes.push(duckNode, bedOut, bedIn, bedEq, accentBus, actionOut);
  } catch {
    return NOOP;
  }

  /** A per-sound splitter: `amount` of it goes through the crusher. */
  const route = (clean, digital, amount) => {
    const a = Math.max(0, Math.min(1, amount));
    if (a <= 0.01) return clean;
    if (a >= 0.99) return digital;
    const input = ac.createGain();
    const gc = ac.createGain();
    gc.gain.value = 1 - a;
    const gd = ac.createGain();
    gd.gain.value = a * 1.2;
    input.connect(gc).connect(clean);
    input.connect(gd).connect(digital);
    return input;
  };

  const accentDigitize = (kind) => {
    if (NATIVE_DIGITAL.has(kind)) return 0;
    if (CREATURE_ACCENTS.has(kind)) return digitize;
    return digitize * 0.3;
  };

  /* ----------------------------- the bed ----------------------------- */

  const loop = (buffer, type, freq, q, level) => {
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

  const lfo = (target, hz, depth) => {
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
      const wind = loop(brown, 'bandpass', FREQ.bedCenterHz, 1.3, 0.3 * b.wind);
      lfo(wind.g.gain, 0.07, 0.16 * b.wind);
      lfo(wind.f.frequency, 0.045, 220);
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
    if (b.room > 0) loop(brown, 'bandpass', 320, 1.1, 0.12 * b.room);
    if (b.hum > 0) {
      // Power grid still running for no one: 174 Hz and its octave.
      for (const [hz, type, lvl] of [[174, 'sine', 0.02], [348, 'triangle', 0.012]]) {
        const o = ac.createOscillator();
        o.type = type;
        o.frequency.value = hz;
        const g = ac.createGain();
        g.gain.value = lvl * b.hum;
        o.connect(g).connect(bedIn);
        o.start();
        sources.push(o);
      }
      const far = loop(brown, 'bandpass', 380, 0.9, 0.07 * b.hum);
      lfo(far.g.gain, 0.05, 0.03 * b.hum);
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
    if (b.data > 0) {
      // Data wind: the air itself ticking with packets, a dry stochastic hiss.
      const data = loop(white, 'bandpass', 5200, 2.5, 0.02 * b.data);
      lfo(data.g.gain, 7.3, 0.018 * b.data);
      lfo(data.f.frequency, 0.11, 1800);
    }
  } catch {
    // A partial bed is still better than none.
  }

  const applyBedLevel = (force = false) => {
    const target = ambienceOn ? bedLevelFor(music.playing, music.energy) * ambienceGain() : 0;
    if (!force && Math.abs(target - appliedBed) < 0.015) return;
    appliedBed = target;
    try {
      bedOut.gain.setTargetAtTime(target, ac.currentTime, TIMING.bedGlideSec);
    } catch {
      bedOut.gain.value = target;
    }
  };
  applyBedLevel(true);

  /* ---------------------------- primitives --------------------------- */

  const panned = (dest, pan) => {
    if (typeof ac.createStereoPanner !== 'function') return dest;
    const p = ac.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    p.connect(dest);
    return p;
  };

  const tone = (dest, type, f0, f1, t, dur, peak, attack = 0.006) => {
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

  const noise = (dest, type, f0, f1, t, dur, peak, q = 1, attack = 0.004, buffer = white) => {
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

  /** Voice slots on the audio clock (not timers), so a throttled tab can't leak them. */
  const voiceEnds = [];
  const claim = (seconds, at = ac.currentTime) => {
    const now = ac.currentTime;
    for (let i = voiceEnds.length - 1; i >= 0; i -= 1) if (voiceEnds[i] <= now) voiceEnds.splice(i, 1);
    if (voiceEnds.length >= BUDGET.maxVoices) return false;
    voiceEnds.push(at + seconds + 0.05);
    return true;
  };

  /** Where a beat-lockable sound should start right now. */
  const lockedStart = (t) => snapToGrid(t, musicReadAt || ac.currentTime, music, 2);

  /* ----------------------- accents, steps, voices -------------------- */

  const accent = (kind, t, vel, pitch, pan) => {
    const accDest = route(accentClean, accentDigital, accentDigitize(kind));
    let outNode = null;
    const out = () => (outNode ??= panned(accDest, pan));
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
          p.connect(accDest);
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
          p.connect(accDest);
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
      case 'drone': {
        // A patrol drone crossing overhead: rotor buzz with a doppler drop.
        if (typeof ac.createStereoPanner === 'function') {
          const p = ac.createStereoPanner();
          const from = pan < 0 ? -0.95 : 0.95;
          p.pan.setValueAtTime(from, t);
          p.pan.linearRampToValueAtTime(-from, t + 3.2);
          p.connect(accDest);
          const o = ac.createOscillator();
          o.type = 'sawtooth';
          const f = 150 + pitch * 60;
          o.frequency.setValueAtTime(f * 1.06, t);
          o.frequency.linearRampToValueAtTime(f * 0.94, t + 3.2);
          const am = ac.createOscillator();
          am.frequency.value = 38 + pitch * 14;
          const amg = ac.createGain();
          amg.gain.value = 0.5;
          const bp = ac.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = 900;
          bp.Q.value = 1.4;
          const g = ac.createGain();
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(0.03 * v, t + 1.5);
          g.gain.linearRampToValueAtTime(0.0001, t + 3.2);
          // Rotor chop scales the sound; it never adds to the envelope.
          const trem = ac.createGain();
          trem.gain.value = 0.5;
          am.connect(amg).connect(trem.gain);
          o.connect(bp).connect(trem).connect(g).connect(p);
          o.start(t);
          am.start(t);
          o.stop(t + 3.3);
          am.stop(t + 3.3);
        }
        return 3.3;
      }
      case 'broadcast': {
        // A distant public-address loop with nobody left to hear it:
        // a two-tone chime, then a wordless voice-shaped murmur through a tin horn.
        tone(out(), 'sine', 660, 660, t, 0.35, 0.03 * v, 0.01);
        tone(out(), 'sine', 523, 523, t + 0.38, 0.5, 0.03 * v, 0.01);
        const n = 4 + Math.floor(pitch * 4);
        for (let i = 0; i < n; i += 1) {
          const s = t + 1 + i * 0.22;
          noise(out(), 'bandpass', 700 + ((i * 137) % 5) * 180, 600, s, 0.18, 0.035 * v, 6, 0.03);
        }
        return 1 + n * 0.22 + 0.3;
      }
      case 'arc': {
        // A transformer arcing on a dead grid: a crackling buzz that snaps off.
        const o = ac.createOscillator();
        o.type = 'square';
        o.frequency.value = 120;
        const hp = ac.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 1800;
        const g = ac.createGain();
        const dur = 0.25 + pitch * 0.5;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.025 * v, t + 0.01);
        g.gain.setValueAtTime(0.025 * v, t + dur);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.02);
        o.connect(hp).connect(g).connect(out());
        o.start(t);
        o.stop(t + dur + 0.05);
        for (let i = 0; i < 4; i += 1) noise(out(), 'highpass', 5000, 4000, t + Math.random() * dur, 0.012, 0.06 * v, 0.7, 0.001);
        return dur + 0.1;
      }
      case 'gridPulse': {
        // The city breathing with the music: a soft filtered thump and a data tick.
        tone(out(), 'sine', 90, 45, t, 0.25, 0.1 * v);
        tone(out(), 'square', 1760 + pitch * 440, 1760, t + 0.01, 0.03, 0.012 * v, 0.001);
        return 0.3;
      }
      case 'bell': {
        const f = 196 + Math.floor(pitch * 3) * 49;
        tone(out(), 'sine', f, f, t, 5, 0.03 * v, 0.02);
        tone(out(), 'sine', f * 2.4, f * 2.4, t, 4, 0.008 * v, 0.02);
        return 5.1;
      }
      case 'crackle': {
        noise(out(), 'bandpass', 1500 + pitch * 2500, 1500 + pitch * 2500, t, 0.05 + pitch * 0.04, 0.05 * v, 1.2, 0.003);
        return 0.1;
      }
      default:
        return 0.1;
    }
  };

  /* -------------------------- action sounds -------------------------- */

  const STEP = {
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

  const VOICE = {
    growl: (d, t, v, p) => {
      const o = ac.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(95 * p, t);
      o.frequency.linearRampToValueAtTime(80 * p, t + 0.45);
      // Throat flutter: a tremolo that scales the sound (0..1), never adds to it.
      const trem = ac.createGain();
      trem.gain.value = 0.5;
      const am = ac.createOscillator();
      am.frequency.value = 28;
      const amg = ac.createGain();
      amg.gain.value = 0.5;
      am.connect(amg).connect(trem.gain);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.05 * v, t + 0.08);
      g.gain.linearRampToValueAtTime(0.0001, t + 0.5);
      const lp = ac.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 900;
      const hp = ac.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 70;
      o.connect(hp).connect(lp).connect(trem).connect(g).connect(d);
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
      if (nextWindowAt < now - 1) nextWindowAt = now + 0.1; // back from a background tab
      while (nextWindowAt < now + 1.5) {
        const start = nextWindowAt;
        for (const e of planAccents(scape, seed, windowIndex, BUDGET.windowSec, night, combat)) {
          try {
            let at = start + e.at;
            if (BEAT_LOCKED.has(e.kind) && canBeatLock(music) && music.playing) at = lockedStart(at);
            accent(e.kind, at, e.vel, e.pitch, e.pan * 0.8);
          } catch {
            // A dropped accent is not worth tearing the bed down for.
          }
        }
        windowIndex += 1;
        nextWindowAt += BUDGET.windowSec;
      }
      // The place humming to itself: a sparse music-box line on a random walk.
      // Only when no music plays -- it would fight the player's song for key.
      const m = scape.melody;
      if (m && m.notes.length > 0) {
        if (music.playing) {
          nextNoteAt = Math.max(nextNoteAt, now + m.everySec);
        } else {
          if (nextNoteAt < now - 1) nextNoteAt = now + 0.3;
          while (nextNoteAt < now + 1.5) {
            noteIndex = Math.max(0, Math.min(m.notes.length - 1, noteIndex + Math.floor(Math.random() * 3) - 1));
            try {
              const dest = route(accentClean, accentDigital, digitize * 0.5);
              tone(dest, m.wave ?? 'sine', m.notes[noteIndex], m.notes[noteIndex], nextNoteAt, 1.6, 0.03, 0.03);
            } catch {
              // Dropped note.
            }
            nextNoteAt += m.everySec * (0.6 + Math.random() * 1.2);
          }
        }
      }
    },
    setMusic(next) {
      music = { playing: !!next.playing, energy: next.energy ?? 0, bpm: next.bpm ?? 0, phase: next.phase ?? 0, confidence: next.confidence ?? 0 };
      musicReadAt = ac.currentTime;
      applyBedLevel();
    },
    footstep(surface, foot, speedMult = 1) {
      if (disposed || !actionOn || ac.state !== 'running') return;
      if (!claim(0.15)) return;
      try {
        actionOut.gain.value = MIX.action * actionGain();
        const t = ac.currentTime + 0.005;
        const pitch = (foot === 0 ? 1 : 0.92) * (0.95 + Math.random() * 0.1);
        const v = Math.min(1.2, 0.65 + speedMult * 0.25);
        const dest = route(voiceClean, voiceDigital, style.humanDigitize * 0.5);
        (STEP[surface] ?? STEP.concrete)(panned(dest, foot === 0 ? -0.08 : 0.08), t, v, pitch);
      } catch {
        // Dropped step.
      }
    },
    voice(kind, gain, pan, pitch = 1, digitizeAmount = style.creatureDigitize, beatLock = true) {
      if (disposed || !actionOn || ac.state !== 'running' || gain < 0.03) return;
      let t = ac.currentTime + 0.01;
      if (beatLock && music.playing && canBeatLock(music)) t = lockedStart(t);
      if (!claim(kind === 'roar' ? 1.6 : kind === 'moan' ? 1 : 0.5, t)) return;
      try {
        actionOut.gain.value = MIX.action * actionGain();
        (VOICE[kind] ?? VOICE.grunt)(panned(route(voiceClean, voiceDigital, digitizeAmount), pan), t, gain, pitch);
      } catch {
        // Dropped voice.
      }
    },
    heavyStep(gain, pan) {
      if (disposed || !actionOn || ac.state !== 'running' || gain < 0.05) return;
      if (!claim(0.35)) return;
      try {
        const d = panned(voiceClean, pan);
        const t = ac.currentTime + 0.005;
        tone(d, 'sine', 70, 32, t, 0.3, 0.3 * gain);
        noise(d, 'lowpass', 400, 80, t, 0.25, 0.25 * gain, 0.7, 0.004, brown);
      } catch {
        // Dropped step.
      }
    },
    accentNow(kind, vel = 0.8, pan = 0) {
      if (disposed || !ambienceOn || ac.state !== 'running') return;
      try {
        accent(kind, ac.currentTime + 0.01, vel, Math.random(), pan);
      } catch {
        // Dropped accent.
      }
    },
    duck(amount = MIX.duckDepth, seconds = 1.2) {
      if (disposed) return;
      try {
        const now = ac.currentTime;
        const g = duckNode.gain;
        g.cancelScheduledValues(now);
        g.setValueAtTime(g.value, now);
        g.setTargetAtTime(Math.max(0.05, 1 - amount), now, 0.03);
        g.setTargetAtTime(1, now + 0.12, seconds / 3);
      } catch {
        // Context gone.
      }
    },
    setAmbienceEnabled(enabled) {
      if (enabled === ambienceOn) return;
      ambienceOn = enabled;
      applyBedLevel(true);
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
        for (const n of nodes) {
          try {
            n.disconnect();
          } catch {
            // Already torn down.
          }
        }
      }, 1500);
    },
  };
}
