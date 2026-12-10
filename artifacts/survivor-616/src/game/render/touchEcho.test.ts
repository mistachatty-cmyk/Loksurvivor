import {test} from 'node:test';
import assert from 'node:assert/strict';
import {TouchEchoPool,TOUCH_ECHO_MS,drawTouchEchoes} from './touchEcho';
test('contact is immediate and repeated touches stay bounded',()=>{
  const p=new TouchEchoPool(); p.add(10,20,0);
  assert.deepEqual(p.items[0],{x:10,y:20,at:0,strength:1});
  for(let i=1;i<30;i++) p.add(i,i,i);
  assert.equal(p.items.length,12); p.prune(29+TOUCH_ECHO_MS); assert.equal(p.items.length,0);
});
test('drag trails need elapsed time and distance; invalid inputs ignored',()=>{
  const p=new TouchEchoPool(); p.add(0,0,0); p.add(100,100,50,true); p.add(1,1,100,true); p.add(NaN,2,110);
  assert.equal(p.items.length,1); p.add(100,100,110,true); assert.equal(p.items.length,2); assert.equal(p.items[1]?.strength,.45);
});
test('first frame is visible; minimal and reduced-motion paths keep a simple marker',()=>{
  const p=new TouchEchoPool(); p.add(10,20,100);
  let strokes=0, fills=0;
  const ctx={save(){},restore(){},beginPath(){},ellipse(){},stroke(){strokes++},fillRect(){fills++}} as unknown as CanvasRenderingContext2D;
  const draw=(reduced:boolean,minimal:boolean,now=100)=>{strokes=0;fills=0;drawTouchEchoes(ctx,p.items,now,'#abcd12',reduced,minimal,.8,1);return [strokes,fills]};
  assert.deepEqual(draw(false,false),[2,5]);
  assert.deepEqual(draw(false,true),[1,1]);
  assert.deepEqual(draw(true,false),[1,1]);
  assert.deepEqual(draw(true,false,300),[0,0]);
  assert.deepEqual(draw(false,false,580),[0,0]);
});
test('touch feedback can be visually disabled without mutating contact history',()=>{
  const pool=new TouchEchoPool(); pool.add(1,2,100);
  let renders=0;
  const ctx={save(){renders++}} as unknown as CanvasRenderingContext2D;
  drawTouchEchoes(ctx,pool.items,100,'#fff',false,false,1,1,0);
  assert.equal(renders,0); assert.equal(pool.items.length,1);
});
