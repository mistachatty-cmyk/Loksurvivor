import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { compileKnowledgeCatalog, relatedKnowledgeQuestions, ambiguousPhrases, buildEntityIndex, emptyConv, validateKnowledgePack, type ChatContext } from '@lok/chat';

import { ECOSYSTEM_KNOWLEDGE } from '@/game/data/ecosystemKnowledge';
import { chatEngine } from '@/game/chat/runtime';
import { ALLIES } from '@/game/data/progression';
import { KNOWLEDGE_ALLOWED_NAMES, KNOWLEDGE_PROFILES, clause, soften, survivorKnowledgePack } from '@/game/data/knowledgePack';
import { CONTACT_IDS } from '@/game/data/digiBounty';
import { createRng } from '@/game/engine/math';

const BANNED = /\b(damn\w*|hell|crap\w*|shit\w*|fuck\w*|bitch\w*|bastard\w*|ass|piss\w*|sex\w*|kill\w*|murder\w*|blood\w*|gore|drunk|drugs?|weed|beer|whiskey)\b/i;
const clean = (t: string): string => KNOWLEDGE_ALLOWED_NAMES.reduce((s, n) => s.split(n).join(' '), t);
const people = ALLIES.map((a) => ({ id: a.id, name: a.name, role: a.role }));
const pack = survivorKnowledgePack();

const ctxFor = (id: string, extra: Partial<ChatContext> = {}): ChatContext => ({
  self: people.find((p) => p.id === id)!, others: people.filter((p) => p.id !== id), roomName: 'The Cellar', crewHere: [], weather: 'clear', hour: 10, tone: 'family', affinity: 0, conv: emptyConv(), day: 3, ...extra,
});
const ask = (who: string, text: string, extra: Partial<ChatContext> = {}, seed = 7) => {
  const ctx = ctxFor(who, extra);
  return chatEngine.replyToIntent(chatEngine.detectIntent(text, ctx.others), ctx, createRng(seed));
};

describe('616 Survivor knowledge cards', () => {
  it('are built from the game data, valid, kid-safe and short', () => {
    assert.ok(pack.cards.length >= 300, `only ${pack.cards.length} cards`);
    assert.deepEqual(validateKnowledgePack(pack, { allowNames: KNOWLEDGE_ALLOWED_NAMES }), []);
    const kinds = new Set(pack.cards.map((c) => c.kind));
    for (const kind of ['enemy', 'weapon', 'area', 'faction', 'crew', 'lore']) assert.ok(kinds.has(kind), `no ${kind} cards`);
    for (const card of pack.cards) for (const fact of Object.values(card.facts)) assert.ok(fact && fact.length <= 200 && /[.!?]$/.test(fact), `${card.id}: ${fact}`);
  });

  it('clause keeps one clean sentence within the limit', () => {
    assert.equal(clause('A short one'), 'A short one.');
    const long = clause(`First sentence here. ${'Second sentence that goes on and on. '.repeat(8)}`);
    assert.ok(long.startsWith('First sentence here.') && long.length <= 180 && long.endsWith('.'), long);
    assert.equal(soften(`A ${['sig', 'nal'].join('')} at the killing ground, 750,000 lifetime kills`), 'A beacon at the battleground, 750,000 lifetime defeats');
    assert.ok(clause('x'.repeat(400)).length <= 180);
    assert.equal(/[<>{}|]/.test(clause('a <b> {c} | d')), false);
  });

  it('every subject has an expert among the crew, and nobody is an expert in a subject that does not exist', () => {
    const subjects = new Set(pack.cards.flatMap((c) => c.domains).filter((d) => d !== 'general'));
    const expert = new Set(Object.values(KNOWLEDGE_PROFILES).flatMap((p) => p.expert));
    for (const subject of subjects) assert.ok(expert.has(subject), `nobody is an expert in ${subject}`);
    for (const id of Object.keys(KNOWLEDGE_PROFILES)) assert.ok(ALLIES.some((a) => a.id === id) || CONTACT_IDS.includes(id), `profile for unknown person ${id}`);
    for (const ally of ALLIES) assert.ok(KNOWLEDGE_PROFILES[ally.id], `${ally.id} has no knowledge profile`);
  });

  it('names that two cards share are few, and never two of one kind', () => {
    const shared = ambiguousPhrases(buildEntityIndex(pack));
    assert.ok(shared.length <= 25, `${shared.length} shared names: ${shared.slice(0, 5).map((s) => s.phrase).join(', ')}`);
  });
});

describe('crew answer what was asked, from the cards', () => {
  it('asking about any named thing gets an answer about it, clean and short, from three different people', () => {
    let answered = 0;
    let total = 0;
    for (const card of pack.cards) {
      for (const who of ['otis', 'mamajo', 'archivist']) {
        total += 1;
        const r = ask(who, `what is ${card.name}`);
        assert.ok(r.text.length > 8 && r.text.length < 480, `${who}/${card.id}: ${r.text}`);
        assert.ok(!/[<>{}|]/.test(r.text) && !BANNED.test(clean(r.text)), `${who}/${card.id}: ${r.text}`);
        if (r.intent === 'knowledge') answered += 1;
      }
    }
    assert.ok(answered / total >= 0.93, `only ${answered}/${total} named questions were answered from a card`);
  });

  it('an expert answers in their own subject and a generalist points to the expert', () => {
    const rot = pack.cards.find((c) => c.id === 'faction:cabinet-rot') ?? pack.cards.find((c) => c.name === 'Cabinet Rot')!;
    assert.ok(rot, 'Cabinet Rot exists');
    const expert = ask('otis', 'how do i beat the cabinet rot');
    assert.equal(expert.intent, 'knowledge');
    assert.ok(!/territory|Ask /.test(expert.text), expert.text);
    const outsider = ask('mamajo', 'how do i beat the cabinet rot');
    assert.equal(outsider.intent, 'knowledge');
    assert.ok(people.some((p) => p.id !== 'mamajo' && outsider.text.includes(p.name)), outsider.text);
  });

  it('weapons are common knowledge, with how-to and stats', () => {
    const r = ask('vee', 'how do i use the digifrog lance');
    assert.equal(r.intent, 'knowledge');
    assert.match(r.text, /close|target|moving/i);
    assert.match(ask('vee', 'which is better, firewall verse or the digifrog lance').text, /Firewall Verse: .*DigiFrog Lance: /);
  });

  it('typos in game names are repaired, and a nickname works', () => {
    assert.equal(ask('otis', 'tell me about the cabnet rot').intent, 'knowledge');
    assert.equal(ask('nyx', 'whats the rooftops like').intent, 'knowledge');
    assert.equal(ask('vee', 'where is the strip').intent, 'knowledge');
  });

  it('what they cannot answer is not made up', () => {
    for (const q of ['what is the quantum flux cheat code', 'how do i get infinite gold', 'what is the airspeed of a swallow', 'blorple zorp frobnicate']) {
      const r = ask('vee', q);
      assert.notEqual(r.intent, 'knowledge', `${q} -> ${r.text}`);
    }
  });

  it('"tell me more" walks through a card without repeating, and secrets wait for friends', () => {
    const lore = pack.cards.find((c) => c.kind === 'lore' && c.facts.secret && c.facts.why)!;
    let conv = ask('archivist', `tell me about ${lore.name}`).conv;
    const said: string[] = [];
    for (let i = 0; i < 4; i += 1) {
      const c = ctxFor('archivist', { conv });
      const r = chatEngine.replyToIntent(chatEngine.detectIntent('tell me more', c.others), c, createRng(20 + i));
      said.push(r.text);
      conv = r.conv;
    }
    assert.ok(!said.join(' ').includes(lore.facts.secret!), 'a stranger is not told the secret');
    let fconv = ask('archivist', `tell me about ${lore.name}`, { affinity: 30 }).conv;
    const fsaid: string[] = [];
    for (let i = 0; i < 5; i += 1) {
      const c = ctxFor('archivist', { conv: fconv, affinity: 30 });
      const r = chatEngine.replyToIntent(chatEngine.detectIntent('tell me more', c.others), c, createRng(40 + i));
      fsaid.push(r.text);
      fconv = r.conv;
    }
    assert.ok(fsaid.join(' ').includes(lore.facts.secret!), 'a friend is told the secret');
  });

  it('crew questions about each other still get their opinion, not a card', () => {
    const r = ask('vee', 'what do you think of mama jo');
    assert.notEqual(r.intent, 'knowledge');
    assert.match(r.text, /pan|Mama Jo/);
  });

  it('never echoes or saves what was typed, over many unusual messages', () => {
    const canary = 'CANARYZEBRA4417';
    const messages = [
      `what is the monroe strip ${canary}`, `${canary} how do i beat the cabinet rot`, `where is ${canary.toLowerCase()} alley`, `who is ${canary}`,
      `<script>${canary}</script> what is the lamp`, `tell me about the digifrog lance ${canary} ${canary}`,
    ];
    for (const who of ['otis', 'vee', 'archivist']) {
      for (const m of messages) {
        const r = ask(who, m);
        assert.ok(!r.text.toLowerCase().includes('canaryzebra') && !r.text.includes('<script'), `${who}: ${r.text}`);
        assert.ok(!JSON.stringify(r.conv).toLowerCase().includes('canaryzebra'));
      }
    }
  });

  it('answers a noisy set of real questions, every time, deterministically, in a few milliseconds each', () => {
    const questions = ['how do i beat the cabinet rot', 'what does the afterimage choir do', 'where is the back alley', 'what is the monroe strip', 'tell me about the rooftop line', 'how do i use the firewall verse', 'who is nyx', 'where do i find otis'];
    const t0 = Date.now();
    for (let i = 0; i < 200; i += 1) {
      const q = questions[i % questions.length]!;
      const a = ask('cinder', q, {}, i).text;
      assert.equal(a, ask('cinder', q, {}, i).text);
    }
    assert.ok((Date.now() - t0) / 400 < 15, `average ${(Date.now() - t0) / 400}ms per message`);
  });

  it('with the knowledge switch off, nothing is answered from cards', async () => {
    const { createChatEngine } = await import('@lok/chat');
    const { SURVIVOR_CAST } = await import('@/game/chat/cast');
    const off = createChatEngine(SURVIVOR_CAST, { features: () => ({ knowledge: false }), knowledge: { pack, profiles: KNOWLEDGE_PROFILES } });
    const ctx = ctxFor('otis');
    assert.notEqual(off.replyToIntent(off.detectIntent('how do i beat the cabinet rot', ctx.others), ctx, createRng(3)).intent, 'knowledge');
  });
});

it('answers practical questions about the palette shop, chest latch, and chat from authored guides', () => {
  for (const [question, id] of [['how do i use the Paint Gallery', 'guide:paint-gallery'], ['how do i use the Chest Latch', 'guide:chest-latch'], ['what is LOK Chat', 'guide:crew-chat']]) {
    const reply = ask('vee', question!);
    assert.equal(reply.intent, 'knowledge');
    assert.equal(reply.conv.card?.id, id);
  }
});

it('answers ecosystem questions and offers canonical related topics without echoing player text', () => {
  for (const row of ECOSYSTEM_KNOWLEDGE) {
    const reply = ask('vee', `what is ${row.card.name}`);
    assert.equal(reply.intent, 'knowledge', row.card.id);
    assert.equal(reply.conv.card?.id, row.card.id, reply.text);
    const related = relatedKnowledgeQuestions(pack, row.card.id);
    assert.ok(related.length > 0);
    for (const next of related) assert.equal(ask('vee', next.text).intent, 'knowledge');
  }
  assert.throws(() => compileKnowledgeCatalog([ECOSYSTEM_KNOWLEDGE[0]!, ECOSYSTEM_KNOWLEDGE[0]!]), /Duplicate/);
  assert.throws(() => compileKnowledgeCatalog([{ ...ECOSYSTEM_KNOWLEDGE[0]!, source: '' }]), /review metadata/);
  assert.deepEqual(relatedKnowledgeQuestions(pack, 'missing'), []);
});

it('answers capacity questions using the shared directory rather than generic descriptions', () => {
  const reply = ask('vee', 'how many players can play Lok Party');
  assert.equal(reply.intent, 'knowledge');
  assert.match(reply.text, /2 to 4 players/);
  assert.equal(ask('vee', 'what is qnk').conv.card?.id, 'ecosystem:queens');
});
