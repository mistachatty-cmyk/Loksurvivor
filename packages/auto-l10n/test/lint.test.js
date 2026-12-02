import assert from 'node:assert/strict';
import { test } from 'node:test';

import { lintLocale } from '../src/lint.js';

const en = { a: 'Hello {{name}}', b: 'Start Lok Party now', c: 'Back', d: 'Open the full music panel please' };
const codes = (target, options, locale = 'fr') => lintLocale({ source: en, target, locale, options }).map((i) => `${i.key}:${i.code}`);

test('good translations raise nothing', () => {
  assert.deepEqual(codes({ a: 'Bonjour {{name}}', b: 'Lancer Lok Party maintenant' }, { glossary: ['Lok Party'] }), []);
});

test('lost variables, leaked tokens and empty text are errors', () => {
  assert.deepEqual(codes({ a: 'Bonjour' }), ['a:placeholders']);
  assert.deepEqual(codes({ a: 'Bonjour {{name}} ZQ3ZQ' }), ['a:leftover-token']);
  assert.deepEqual(codes({ a: '  ' }), ['a:empty']);
});

test('glossary names must survive and banned words are caught per language', () => {
  assert.deepEqual(codes({ b: 'Lancer la fete Lok maintenant' }, { glossary: ['Lok Party'] }), ['b:glossary']);
  assert.deepEqual(codes({ c: 'Retour interdit' }, { banned: { fr: ['interdit'] } }), ['c:banned']);
  assert.deepEqual(codes({ c: 'Retour interdit' }, { banned: { de: ['interdit'] } }), []);
  assert.deepEqual(codes({ c: 'Retour interdit' }, { banned: ['INTERDIT'] }), ['c:banned']);
});

test('overlong and untranslated text are warnings; dense languages skip the length check', () => {
  const long = 'x'.repeat(80);
  assert.deepEqual(codes({ d: long }), ['d:too-long']);
  assert.deepEqual(codes({ d: long }, {}, 'ja'), []);
  assert.deepEqual(codes({ d: en.d }), ['d:untranslated']);
  assert.deepEqual(codes({ b: en.b }, { glossary: ['Start Lok Party now'] }), []);
  assert.deepEqual(codes({ c: 'Back' }, {}).filter((c) => c.includes('too-long')), []);
});

test('a symbol the translator invented is an error, but one already in English is fine', () => {
  assert.deepEqual(lintLocale({ source: { a: 'Hit * now' }, target: { a: '♪ Hit now' }, locale: 'id' }).map((i) => i.code), ['invented-symbol']);
  assert.deepEqual(lintLocale({ source: { a: 'Go → now' }, target: { a: 'Ir → ahora' }, locale: 'es' }).map((i) => i.code), []);
});
