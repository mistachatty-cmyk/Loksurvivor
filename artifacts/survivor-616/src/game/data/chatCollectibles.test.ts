import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { CHAT_COLLECTIBLES } from './chatCollectibles';
test('collectible catalog uses unique portable IDs and approved bundled scene art', () => {
  assert.equal(new Set(CHAT_COLLECTIBLES.map(c => c.id)).size, CHAT_COLLECTIBLES.length);
  for (const c of CHAT_COLLECTIBLES) {
    assert.match(c.id, /^[a-z0-9-]+:[a-z0-9-]+$/);
    assert.ok(c.title && c.message && c.hint && c.game);
    if (c.art) {
      assert.match(c.art, /^\/art\/(?:(street|rooftops|alley|cellar|bar)\.jpeg|chat-archive\/[a-z0-9-]+\/[a-z0-9-]+\.(webp|png|jpeg))$/);
      assert.ok(existsSync(new URL('../../../public' + c.art, import.meta.url)), c.art);
    }
  }
});

import { sketchCollectibles } from './publishedChatSketches';
test('published sketches require an approved local path, stable ID, attribution and creator note', () => {
  const sketch = {id:'survivor616:sketch-test',game:'Survivor 616',title:'Test',art:'/art/chat-archive/survivor616/test.webp',message:'An illustration',archiveNote:'Public note',attribution:'Creator'};
  assert.equal(sketchCollectibles([sketch,sketch]).length,1);
  assert.equal(sketchCollectibles([{...sketch,art:'https://external.test/a.png'}]).length,0);
  assert.equal(sketchCollectibles([{...sketch,archiveNote:''}]).length,0);
});
