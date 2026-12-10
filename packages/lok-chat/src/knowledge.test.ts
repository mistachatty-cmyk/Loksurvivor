import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { LIGHTHOUSE_CAST, LIGHTHOUSE_PEOPLE } from '../examples/minimal-cast/cast';
import { LIGHTHOUSE_KNOWLEDGE, LIGHTHOUSE_PACK } from '../examples/minimal-cast/knowledge';
import { createChatEngine, type ChatContext } from './engine';
import type { FeatureFlags } from './features';
import { CardSearch, ambiguousPhrases, buildEntityIndex, detectQuestionType, findEntities, validateKnowledgePack } from './knowledge';
import { emptyConv, type ConvState } from './talk';

const rngOf = (seed: number) => { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
const ctx = (id: string, extra: Partial<ChatContext> = {}): ChatContext => ({
  self: LIGHTHOUSE_PEOPLE.find((p) => p.id === id)!, others: LIGHTHOUSE_PEOPLE.filter((p) => p.id !== id),
  roomName: 'the lamp room', crewHere: [], weather: 'calm', hour: 9, tone: 'family', affinity: 0, ...extra,
});
const ask = (who: string, text: string, extra: Partial<ChatContext> = {}, flags: FeatureFlags = {}, seed = 3) => {
  const engine = createChatEngine(LIGHTHOUSE_CAST, { features: () => flags, knowledge: LIGHTHOUSE_KNOWLEDGE });
  const c = ctx(who, extra);
  return engine.replyToIntent(engine.detectIntent(text, c.others), c, rngOf(seed));
};

describe('finding what was asked about', () => {
  const index = buildEntityIndex(LIGHTHOUSE_PACK);
  it('finds names and aliases, longest first', () => {
    assert.deepEqual(findEntities(index, 'how do i wind the lamp room').map((m) => m.cards[0]!.id), ['place:lamp-room']);
    assert.deepEqual(findEntities(index, 'is the foghorn louder than the tides').map((m) => m.cards[0]!.id), ['thing:fog-horn', 'thing:tide-tables']);
    assert.deepEqual(findEntities(index, 'nothing named here'), []);
  });

  it('knows what kind of question it is', () => {
    assert.equal(detectQuestionType('how do i fix the salt rot', 1), 'how_use');
    assert.equal(detectQuestionType('how do i beat the salt rot', 1), 'how_beat');
    assert.equal(detectQuestionType('where is the fog horn', 1), 'where');
    assert.equal(detectQuestionType('how many players can join the party', 1), 'stats');
    assert.equal(detectQuestionType('why was the lamp lit', 1), 'why');
    assert.equal(detectQuestionType('who is mara', 1), 'who');
    assert.equal(detectQuestionType('tell me about the stairs', 1), 'what');
    assert.equal(detectQuestionType('foghorn or the lamp', 2), 'compare');
  });

  it('searches by meaning only when something is really there', () => {
    const search = new CardSearch(LIGHTHOUSE_PACK.cards);
    assert.equal(search.search('what warns ships in the fog')[0]?.card.id, 'thing:fog-horn');
    assert.deepEqual(search.search('zebrafish quokka marmalade'), []);
    assert.deepEqual(search.search('ok lol'), []);
  });

  it('validates a pack and flags a shared name', () => {
    assert.deepEqual(validateKnowledgePack(LIGHTHOUSE_PACK), []);
    const bad = { cards: [...LIGHTHOUSE_PACK.cards, { ...LIGHTHOUSE_PACK.cards[1]!, id: 'thing:fog-horn-2' }, { id: 'x', kind: 'k', name: 'Bad', aliases: [], domains: [], facts: { what: 'what the hell' }, related: ['nope'] }] };
    const problems = validateKnowledgePack(bad).join('\n');
    assert.match(problems, /names both thing:fog-horn and thing:fog-horn-2/);
    assert.match(problems, /banned word/);
    assert.match(problems, /related card nope does not exist/);
    assert.ok(ambiguousPhrases(buildEntityIndex(bad)).length > 0);
  });
});

describe('answering from the cards', () => {
  it('an expert answers the question that was asked, in their frame', () => {
    const r = ask('mara', 'how do I look after the lamp room');
    assert.equal(r.intent, 'knowledge');
    assert.match(r.text, /Wind the lamp every eleven seconds/);
    assert.equal(ask('mara', 'where is the lamp room').text.includes('two hundred and four steps'), true);
  });

  it('answers about a named thing even when a broad intent would have stolen it, and repairs a typo in the name', () => {
    assert.equal(ask('mara', 'any advice for the foghorn').intent, 'knowledge', 'advice would otherwise win');
    assert.match(ask('mara', 'tell me about the foghron').text, /warns ships/, 'a repaired typo still finds the card');
  });

  it('someone who is only familiar gives the basics and points to the expert for the how', () => {
    const r = ask('tobias', 'how do i look after the lamp room', {}, {}, 5);
    assert.equal(r.intent, 'knowledge');
    assert.match(r.text, /glass room at the top/);
    assert.match(r.text, /Mara/);
  });

  it('someone outside the subject sends you to the person who knows, by name from the cast, never the player', () => {
    const r = ask('wren', 'what is salt rot');
    assert.match(r.text, /Tobias|Mara/);
    assert.ok(!/Salt Rot is the green crust/.test(r.text) || /Rumor|rumor|quote/.test(r.text));
  });

  it('with nobody else who knows, an outsider shares it as a rumour instead of staying silent', () => {
    const engine = createChatEngine(LIGHTHOUSE_CAST, { knowledge: LIGHTHOUSE_KNOWLEDGE });
    const alone = { ...ctx('wren'), others: [] as ChatContext['others'] };
    const r = engine.replyToIntent(engine.detectIntent('what is salt rot', []), alone, rngOf(3));
    assert.match(r.text, /green crust/);
    assert.match(r.text, /quote|rumor|salt|Rumor/i);
  });

  it('"tell me more" steps through the card, the secret waits for friends, and nothing repeats', () => {
    const first = ask('mara', 'what is the lamp room');
    let conv: ConvState = first.conv;
    assert.equal(conv.card?.id, 'place:lamp-room');
    const said = [first.text];
    for (let i = 0; i < 5; i += 1) {
      const engine = createChatEngine(LIGHTHOUSE_CAST, { knowledge: LIGHTHOUSE_KNOWLEDGE });
      const c = ctx('mara', { conv, affinity: 0 });
      const r = engine.replyToIntent(engine.detectIntent('tell me more', c.others), c, rngOf(10 + i));
      assert.equal(r.intent, 'knowledge');
      said.push(r.text);
      conv = r.conv;
    }
    const all = said.join(' ');
    assert.ok(!all.includes('second, smaller lamp'), 'a stranger is not told the secret');
    const friend = ask('mara', 'what is the lamp room', { affinity: 20 });
    let fconv = friend.conv;
    const fsaid: string[] = [friend.text];
    for (let i = 0; i < 6; i += 1) {
      const engine = createChatEngine(LIGHTHOUSE_CAST, { knowledge: LIGHTHOUSE_KNOWLEDGE });
      const c = ctx('mara', { conv: fconv, affinity: 20 });
      const r = engine.replyToIntent(engine.detectIntent('tell me more', c.others), c, rngOf(30 + i));
      fsaid.push(r.text);
      fconv = r.conv;
    }
    assert.ok(fsaid.join(' ').includes('second, smaller lamp'), 'a friend gets the secret');
  });

  it('a new question breaks out of a pending question', () => {
    const pending: ConvState = { ...emptyConv(), pending: 'q:ate' };
    const r = ask('mara', 'what is the fog horn', { conv: pending });
    assert.equal(r.intent, 'knowledge');
    assert.equal(r.conv.pending === 'q:ate', false);
  });

  it('compares two things with one fact each', () => {
    const r = ask('mara', 'foghorn or the lamp room');
    assert.equal(r.intent, 'knowledge');
    assert.match(r.text, /Fog Horn/);
    assert.match(r.text, /Lamp Room/);
  });

  it('a name that is not in the cards, and chatter, are not answered from them', () => {
    assert.notEqual(ask('mara', 'what is the quantum fluxulator').intent, 'knowledge');
    assert.notEqual(ask('mara', 'ok lol').intent, 'knowledge');
    assert.notEqual(ask('mara', 'thanks').intent, 'knowledge');
  });

  it('a crew opinion question still goes to what they think of that person', () => {
    const pack = { cards: [...LIGHTHOUSE_PACK.cards, { id: 'crew:tobias', kind: 'crew', name: 'Tobias', aliases: [], domains: ['stairs'], facts: { what: 'Tobias is the caretaker who sweeps the stairs.' } }] };
    const engine = createChatEngine(LIGHTHOUSE_CAST, { knowledge: { ...LIGHTHOUSE_KNOWLEDGE, pack } });
    const c = ctx('mara');
    const r = engine.replyToIntent(engine.detectIntent('what do you think of tobias', c.others), c, rngOf(3));
    assert.match(r.text, /Tobias keeps the stairs/);
  });

  it('never echoes what the player typed, and saves only ids', () => {
    const canary = 'CANARYQUOKKA982173';
    const r = ask('mara', `what is the lamp room ${canary} and the ${canary.toLowerCase()} foghorn`);
    assert.ok(!r.text.toLowerCase().includes('canaryquokka'));
    assert.ok(!JSON.stringify(r.conv).toLowerCase().includes('canaryquokka'));
  });

  it('with the knowledge switch off nothing is looked up', () => {
    assert.notEqual(ask('mara', 'how do i look after the lamp room', {}, { knowledge: false }).intent, 'knowledge');
  });

  it('is deterministic and keeps replies short', () => {
    for (let seed = 1; seed < 40; seed += 1) {
      const a = ask('tobias', 'what is the fog horn', {}, {}, seed);
      assert.equal(a.text, ask('tobias', 'what is the fog horn', {}, {}, seed).text);
      assert.ok(a.text.length < 400, a.text);
      assert.ok(!/[<>{}|]/.test(a.text), a.text);
    }
  });
});
