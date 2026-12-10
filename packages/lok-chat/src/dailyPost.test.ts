import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dailyNote, calendarDayIndex, isMisdeliveryDay } from './dailyPost';
test('daily notes rotate by calendar day rather than visit count or clock hour', () => {
  const notes = [{title:'a',message:'a'},{title:'b',message:'b'}];
  const a = new Date(2026,11,9,1), b = new Date(2026,11,9,23), c = new Date(2026,11,10,0);
  assert.equal(dailyNote(notes,a),dailyNote(notes,b));
  assert.notEqual(dailyNote(notes,a),dailyNote(notes,c));
  assert.equal(calendarDayIndex(c)-calendarDayIndex(a),1);
  assert.equal(dailyNote([],a),undefined);
  assert.equal(dailyNote(notes,new Date(NaN)),undefined);
  assert.equal(isMisdeliveryDay(new Date(2026,11,12)),true);
  assert.equal(isMisdeliveryDay(a),false);
});
