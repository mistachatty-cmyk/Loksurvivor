import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SILENT_FRAME, type AudioFrame } from '../audio/beatBus';
import { QUIET_ROAD, roadLaneWave, roadRhythm } from './roadRhythm';
const frame: AudioFrame = {...SILENT_FRAME, source:'detected', bpm:120, confidence:.9, energy:.8, bands:{sub:.9,bass:.8,lowMid:.4,mid:.5,high:.7}};
const pulses = {beat:1,downbeat:1,onset:1};
test('road effects are quiet without music, reduced motion or a minimal budget',()=>{
  assert.equal(roadRhythm(SILENT_FRAME,pulses,false,false),QUIET_ROAD);
  assert.equal(roadRhythm(frame,pulses,true,false),QUIET_ROAD);
  assert.equal(roadRhythm(frame,pulses,false,true),QUIET_ROAD);
});
test('strong beat drives road lanes and a staggered spatial wave',()=>{
  const a=roadRhythm(frame,pulses,false,false);
  const b=roadRhythm({...frame,phase:.5},pulses,false,false);
  assert.ok(a.lane>b.lane);
  assert.ok(roadLaneWave(a,0,0)>roadLaneWave(a,4,0));
  assert.ok(a.phrase>0);
});
test('uncertain tempo falls back to frequency energy without pretending to know a beat',()=>{
  const a=roadRhythm({...frame,confidence:.1},pulses,false,false);
  assert.equal(a.trusted,false);
  assert.equal(a.phrase,0);
  assert.ok(a.lane>0);
  assert.equal(roadLaneWave(a,0,0),roadLaneWave(a,12,9));
});
test('malformed audio cannot produce unbounded effects',()=>{
  const a=roadRhythm({...frame,phase:NaN,energy:99,bands:{sub:Infinity,bass:20,lowMid:-5,mid:0,high:NaN}},pulses,false,false);
  for(const k of ['lane','bass','sparkle','ripple','phrase'] as const) assert.ok(a[k]>=0&&a[k]<=1);
});
test('visual intensity is independent and bounded',()=>{
  const full=roadRhythm(frame,pulses,false,false);
  const subtle=roadRhythm(frame,pulses,false,false,.4);
  assert.equal(subtle.lane,full.lane*.4);
  assert.equal(subtle.phrase,full.phrase*.4);
  assert.equal(roadRhythm(frame,pulses,false,false,0),QUIET_ROAD);
  assert.deepEqual(roadRhythm(frame,pulses,false,false,9),full);
});
