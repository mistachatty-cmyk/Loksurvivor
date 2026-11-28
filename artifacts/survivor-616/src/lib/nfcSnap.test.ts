import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nfcSupported, sameAppLink } from './nfcSnap';

test('only links to this same app are accepted from a tag', () => {
  assert.equal(sameAppLink('https://survivor.gsix.online/?crew=ABC', 'https://survivor.gsix.online'), 'https://survivor.gsix.online/?crew=ABC');
  assert.equal(sameAppLink('https://evil.example/?crew=ABC', 'https://survivor.gsix.online'), null);
  assert.equal(sameAppLink('javascript:alert(1)', 'https://survivor.gsix.online'), null);
  assert.equal(sameAppLink('not a url', 'https://survivor.gsix.online'), null);
});

test('NFC reports unsupported where there is no window', () => {
  assert.equal(nfcSupported(), false);
});
