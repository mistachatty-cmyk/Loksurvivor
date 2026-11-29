import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { LIGHTHOUSE_CAST, LIGHTHOUSE_PEOPLE } from '../examples/minimal-cast/cast';
import { analyze } from './talk';
import { applySynonyms, correctTypos, extractVocabulary, negatedBefore, withinOneEdit } from './understanding';
import { createChatEngine, type ChatContext } from './engine';
import type { FeatureFlags } from './features';

const rng = () => 0.37;
const ctx = (id = 'mara', extra: Partial<ChatContext> = {}): ChatContext => ({
  self: LIGHTHOUSE_PEOPLE.find((p) => p.id === id)!, others: LIGHTHOUSE_PEOPLE.filter((p) => p.id !== id),
  roomName: 'the lamp room', crewHere: [], weather: 'calm', hour: 9, tone: 'family', affinity: 0, ...extra,
});

describe('typo repair', () => {
  it('measures one edit: substitution, insertion, deletion and adjacent swap', () => {
    assert.ok(withinOneEdit('tierd', 'tired'));
    assert.ok(withinOneEdit('wether', 'weather'));
    assert.ok(withinOneEdit('wheather', 'weather'));
    assert.ok(withinOneEdit('scarred', 'scared'));
    assert.ok(!withinOneEdit('tired', 'tires!'));
    assert.ok(!withinOneEdit('tired', 'bored'));
    assert.ok(!withinOneEdit('abcde', 'abxye'));
  });

  it('repairs words toward the vocabulary, but never a real word into another one', () => {
    const vocab = extractVocabulary([/\b(tired|weather|scared|heat)\b/, /\bmusic\b/]);
    assert.equal(correctTypos('i am tierd of the wether', vocab), 'i am tired of the weather');
    assert.equal(correctTypos('my heart is full', vocab), 'my heart is full', 'heart is not heat');
    assert.equal(correctTypos('tired', vocab), 'tired');
    assert.equal(correctTypos('musci', vocab), 'music');
    assert.equal(correctTypos('zebrafish quokka', vocab), 'zebrafish quokka');
    assert.equal(correctTypos('a joek about foom', extractVocabulary([/\b(joke|food)\b/])), 'a joke about foom', 'four-letter words are only repaired when two letters are swapped');
    assert.equal(correctTypos('fodo', extractVocabulary([/\b(food|fold)\b/])), 'food', 'a swap with one candidate is repaired');
    assert.equal(correctTypos('hi', new Set()), 'hi');
  });

  it('pulls whole words out of patterns, ignoring escapes', () => {
    const vocab = extractVocabulary([/\b(how are you|weather)\b/, undefined]);
    assert.ok(vocab.has('weather'));
    assert.ok(!vocab.has('b') && !vocab.has('how'));
  });
});

describe('synonyms and negation', () => {
  it('folds alternatives into the canonical word', () => {
    assert.equal(applySynonyms('i am exhausted and worn through', { tired: ['exhausted', 'worn through'] }), 'i am tired and tired');
    assert.equal(applySynonyms('unchanged', undefined), 'unchanged');
    assert.equal(applySynonyms('a.b', { x: ['a.b'] }), 'x', 'phrases are matched literally');
  });

  it('knows when a word is negated within two words', () => {
    assert.ok(negatedBefore('i am not tired', 9));
    assert.ok(negatedBefore('i am not very tired', 14));
    assert.ok(!negatedBefore('i am not really so very tired', 25), 'too far from the negator');
    assert.ok(!negatedBefore('i am tired', 5));
  });

  it('a negated feeling is not that feeling, but a phrase that starts with a negator still is', () => {
    assert.equal(analyze('i am tired', false, { negation: true }).feeling, 'tired');
    assert.equal(analyze('i am not tired', false, { negation: true }).feeling, undefined);
    assert.equal(analyze('i am not tired', false).feeling, 'tired', 'without understanding it is read the old way');
    assert.equal(analyze('i have no sleep', false, { negation: true }).feeling, 'tired');
  });
});

describe('the engine with understanding', () => {
  const reply = (text: string, flags: FeatureFlags = {}) => {
    const engine = createChatEngine(LIGHTHOUSE_CAST, { features: () => flags });
    return engine.replyToIntent(engine.detectIntent(text, ctx().others), ctx(), rng);
  };

  it('answers a typo, a synonym and a negation sensibly', () => {
    assert.equal(reply('i am so tierd').intent, 'feeling');
    assert.equal(reply('i am worn through').intent, 'feeling');
    assert.notEqual(reply('i am not tired at all').intent, 'feeling');
    assert.equal(reply('ahoy there').intent, 'greet');
    assert.equal(reply('tell me about the oecan').intent, 'topic', 'a swapped-letter typo reaches the topic');
    assert.equal(reply('zebrafish quokka marmalade').intent, 'unknown', 'a word with no known neighbour is left alone');
  });

  it('with understanding off it matches exactly as before', () => {
    assert.notEqual(reply('i am so tierd', { understanding: false }).intent, 'feeling');
    assert.equal(reply('i am not tired at all', { understanding: false }).intent, 'feeling');
    assert.notEqual(reply('ahoy there', { understanding: false }).intent, 'greet');
  });

  it('answers two cheap things in one message, once each', () => {
    const engine = createChatEngine(LIGHTHOUSE_CAST);
    const detected = engine.detectIntent('thanks, how are you', ctx().others);
    assert.deepEqual([detected.intent, detected.also], ['thanks', 'howAreYou']);
    const both = engine.replyToIntent(detected, ctx(), rng).text;
    assert.match(both, /Any time\./);
    assert.match(both, /I am \w+ today/);
    const off = createChatEngine(LIGHTHOUSE_CAST, { features: () => ({ understanding: false }) });
    assert.equal(off.detectIntent('thanks, how are you', ctx().others).also, undefined);
  });

  it('never echoes a typo it repaired', () => {
    assert.ok(!/tierd/.test(reply('i am so tierd').text));
  });
});
