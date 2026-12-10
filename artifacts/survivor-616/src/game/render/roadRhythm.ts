import type { AudioFrame } from '../audio/beatBus';
/** Bounded, render-only envelopes. Never used for collision, speed or rewards. */
export interface RoadRhythm {
  lane: number; bass: number; sparkle: number; ripple: number; phrase: number;
  phase: number; beatIndex: number; trusted: boolean;
}
export const QUIET_ROAD: RoadRhythm = Object.freeze({lane:0,bass:0,sparkle:0,ripple:0,phrase:0,phase:0,beatIndex:0,trusted:false});
const unit = (v: number) => Number.isFinite(v) ? Math.min(1,Math.max(0,v)) : 0;
export function roadRhythm(audio: AudioFrame, pulses: {beat:number;downbeat:number;onset:number}, reducedMotion: boolean, minimal: boolean, strength = 1): RoadRhythm {
  strength = unit(strength);
  if (strength === 0 || audio.source === 'none' || reducedMotion || minimal || unit(audio.energy) < .025) return QUIET_ROAD;
  const energy = unit(audio.energy);
  const bass = unit(audio.bands.sub*.55 + audio.bands.bass*.35 + audio.bands.lowMid*.1);
  const trusted = audio.source === 'studio' || (Number.isFinite(audio.bpm) && audio.bpm > 0 && unit(audio.confidence) >= .35);
  const phase = unit(audio.phase);
  // Smooth cosine, not an abrupt strobe. Low-confidence music still follows band energy.
  const beat = trusted ? (.5+.5*Math.cos(phase*Math.PI*2)) * energy : 0;
  const down = trusted ? unit(pulses.downbeat) * energy : 0;
  const transient = unit(pulses.onset) * energy;
  return {
    lane: unit(bass*.48 + beat*.52)*strength, bass: bass*strength, sparkle: unit(audio.bands.high*.55 + transient*.45)*strength,
    ripple: unit(bass*.55+beat*.45)*strength, phrase: down*strength, phase, beatIndex: Number.isFinite(audio.beatIndex) ? Math.floor(audio.beatIndex) : 0, trusted,
  };
}
/** Neighboring lane sections light in sequence, anchored to world position and the actual musical grid. */
export function roadLaneWave(rhythm: RoadRhythm, cellX: number, cellY: number): number {
  if (!rhythm.trusted) return rhythm.lane*.55;
  const phase = (rhythm.beatIndex % 4 + rhythm.phase)/4 - (cellX+cellY)*.125;
  return rhythm.lane*(.28+.72*(.5+.5*Math.cos(phase*Math.PI*2)));
}
