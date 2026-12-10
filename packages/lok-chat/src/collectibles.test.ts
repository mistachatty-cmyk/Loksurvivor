import { test } from 'node:test';
import assert from 'node:assert/strict';
import { discoverCollectible, emptyCollection, normalizeCollection, type CollectibleDef } from './collectibles';
const card: CollectibleDef = { id: 'game:night', game: 'Game', title: 'Night', kind: 'postcard', message: 'Hello', tint: '#fff', series: 'Hours', hint: 'Late', trigger: 'visit', hours: [23, 2] };
test('night window wraps and does not duplicate', () => {
  const at = (h: number) => new Date(2026, 11, 9, h);
  assert.equal(discoverCollectible(emptyCollection(), [card], 'visit', at(12)).found, undefined);
  const first = discoverCollectible(emptyCollection(), [card], 'visit', at(1));
  assert.equal(first.found?.id, card.id);
  assert.equal(discoverCollectible(first.collection, [card], 'visit', at(23)).found, undefined);
  assert.equal(discoverCollectible(emptyCollection(), [card], 'visit', at(2)).found, undefined);
});
test('normalization preserves namespaced IDs, rejects junk and duplicates', () => {
  const entry = { id: 'other:card', discoveredAt: 5 };
  assert.deepEqual(normalizeCollection({version: 1, entries: [entry, entry, {id: 'constructor', discoveredAt: 0}, {id: 'game:bad', discoveredAt: -1}]}).entries, [entry]);
  assert.deepEqual(normalizeCollection({version: 2, entries: [entry]}), emptyCollection());
});
test('discovery is event and count gated', () => {
  const knock = {...card, trigger: 'knock' as const, hours: undefined, count: 3};
  assert.equal(discoverCollectible(emptyCollection(), [knock], 'conversation', new Date(), 3).found, undefined);
  assert.equal(discoverCollectible(emptyCollection(), [knock], 'knock', new Date(), 2).found, undefined);
  assert.equal(discoverCollectible(emptyCollection(), [knock], 'knock', new Date(), 3).found?.id, card.id);
});

test('postcard delivery advances only on a new local calendar day', () => {
  const a = {...card, id: 'one:card', trigger: 'postcard' as const, hours: undefined};
  const b = {...a, id: 'two:card'};
  const first = discoverCollectible(emptyCollection(), [a,b], 'postcard', new Date(2026,11,9,9));
  assert.equal(first.found?.id, a.id);
  assert.equal(discoverCollectible(first.collection, [a,b], 'postcard', new Date(2026,11,9,23)).found, undefined);
  assert.equal(discoverCollectible(first.collection, [a,b], 'postcard', new Date(2026,11,10,0)).found?.id, b.id);
});
test('misdelivery only arrives on Saturday and only once that day', () => {
  const a = {...card, id:'game:letter', trigger:'misdelivery' as const, hours:undefined};
  const b = {...a, id:'game:letter-two'};
  const catalog = [a,b];
  const friday = new Date(2026,11,11,12);
  const saturday = new Date(2026,11,12,12);
  assert.equal(discoverCollectible(emptyCollection(),catalog,'misdelivery',friday).found,undefined);
  const first = discoverCollectible(emptyCollection(),catalog,'misdelivery',saturday);
  assert.equal(first.found?.id,a.id);
  assert.equal(discoverCollectible(first.collection,catalog,'misdelivery',saturday).found,undefined);
  assert.equal(discoverCollectible(first.collection,catalog,'misdelivery',new Date(2026,11,19,12)).found?.id,b.id);
});
test('weekly encouragement editions are only collected on Sundays', () => {
  const a = {...card, id:'game:kindness', trigger:'encouragement' as const, hours:undefined};
  const b = {...a, id:'game:rest'};
  const sat = new Date(2026,11,12,12), sun = new Date(2026,11,13,12);
  assert.equal(discoverCollectible(emptyCollection(),[a,b],'encouragement',sat).found,undefined);
  const first = discoverCollectible(emptyCollection(),[a,b],'encouragement',sun);
  assert.equal(first.found?.id,a.id);
  assert.equal(discoverCollectible(first.collection,[a,b],'encouragement',sun).found,undefined);
  assert.equal(discoverCollectible(first.collection,[a,b],'encouragement',new Date(2026,11,20,12)).found?.id,b.id);
});

test('album summaries count only published catalog entries and separate games', async () => {
  const { collectionAlbums } = await import('./collectibles');
  const a = {...card, id:'game:one', game:'First'};
  const b = {...card, id:'game:two', game:'First'};
  const c = {...card, id:'other:one', game:'Second'};
  const state = {version:1 as const, entries:[{id:a.id,discoveredAt:1},{id:'unknown:one',discoveredAt:2}]};
  assert.deepEqual(collectionAlbums([a,b,c],state),[
    {name:'First',owned:1,total:2,complete:false},
    {name:'Second',owned:0,total:1,complete:false},
  ]);
});
