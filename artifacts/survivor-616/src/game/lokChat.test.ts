import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

import { ALLIES } from '@/game/data/progression';
import { CREW_CONFIDES, CREW_RELATIONS, INTENT_TEMPLATES, PROACTIVE_LINES, RUN_LINES, type ChatIntent } from '@/game/data/lokChatData';
import {
  AFFINITY_THRESHOLDS,
  PROACTIVE_GAP_MS,
  WELCOME_BACK_MS,
  affinityGain,
  affinityTier,
  chooseProactive,
  composeReply,
  detectIntent,
  proactiveLine,
  quickReplies,
  replyToIntent,
  typingMs,
  type ChatContext,
  type ChatPerson,
} from '@/game/engine/lokChat';
import { createRng } from '@/game/engine/math';
import {
  CHANNEL_ENTRIES,
  MESSAGES_PER_THREAD,
  ME,
  addAffinity,
  appendMessage,
  clearLokChat,
  emptyState,
  getLokChat,
  logChannel,
  markRead,
  normalizeLokChat,
  resetLokChatForTests,
  threadOf,
  totalUnread,
} from '@/game/state/lokChatStore';
import { deliver, logCrewLine, sendToAlly, setOpenThread, startProactive } from '@/game/state/lokChatActions';

const BANNED = /\b(signal\w*|damn\w*|hell|crap\w*|shit\w*|fuck\w*|bitch\w*|bastard\w*|ass|piss\w*|sex\w*|kill\w*|murder\w*|blood\w*|gore|drunk|drugs?|weed|beer|whiskey)\b/i;
const WEATHERS = ['clear', 'rain', 'fog', 'snow', 'heat'] as const;
const people: ChatPerson[] = ALLIES.map((a) => ({ id: a.id, name: a.name, role: a.role }));

const ctxFor = (id: string, extra: Partial<ChatContext> = {}): ChatContext => {
  const self = people.find((p) => p.id === id)!;
  return {
    self,
    others: people.filter((p) => p.id !== id),
    roomName: 'The Cellar',
    crewHere: ['Vee', 'Nyx'],
    weather: 'rain',
    hour: 20,
    lastRun: { cleared: true, kills: 120, areaName: 'Monroe Strip' },
    petName: 'Biscuit',
    tone: 'family',
    affinity: 0,
    ...extra,
  };
};

describe('LOK Chat understanding', () => {
  it('maps typed messages to intents', () => {
    const cases: Array<[string, ChatIntent]> = [
      ['hey!', 'greet'], ['hello there', 'greet'], ['how are you?', 'howAreYou'], ["how's it going", 'howAreYou'],
      ['what do you do here', 'work'], ['who are you', 'work'], ['where are you', 'room'],
      ['how did my last run go', 'run'], ['tell me a joke', 'joke'], ['how is my pet', 'pet'],
      ['is it raining', 'weather'], ['any advice?', 'advice'], ['thanks!', 'thanks'], ['bye', 'bye'],
      ['tell me something real', 'confide'], ["what's up", 'story'], ['asdfgh', 'unknown'], ['', 'unknown'],
    ];
    for (const [text, intent] of cases) assert.equal(detectIntent(text, people).intent, intent, `"${text}"`);
  });

  it('notices another crew member by name, first name or id, and prefers strong intents', () => {
    assert.equal(detectIntent('what do you think of Vee?', people).subject?.id, 'vee');
    assert.equal(detectIntent('tell me about sister constance', people).intent, 'crew');
    assert.equal(detectIntent('what about patch mercer', people).subject?.id, 'patch-mercer');
    assert.equal(detectIntent('thanks vee', people).intent, 'thanks', 'a thank-you stays a thank-you');
    assert.equal(detectIntent('hey nyx', people).intent, 'crew');
  });

  it('caps absurdly long messages and never throws on odd input', () => {
    assert.doesNotThrow(() => detectIntent('a'.repeat(50_000), people));
    assert.doesNotThrow(() => detectIntent('<script>alert(1)</script> {{|}} \u0000', people));
  });
});

describe('LOK Chat replies', () => {
  it('is deterministic for a seed and varied across seeds', () => {
    const a = composeReply('how are you', ctxFor('vee'), createRng(5));
    const b = composeReply('how are you', ctxFor('vee'), createRng(5));
    assert.equal(a.text, b.text);
    const distinct = new Set(Array.from({ length: 120 }, (_, i) => composeReply('tell me something', ctxFor('vee'), createRng(i)).text));
    assert.ok(distinct.size > 60, `only ${distinct.size} distinct story replies`);
  });

  it('never echoes what the player typed', () => {
    const reply = composeReply('zebrafish quokka marmalade', ctxFor('vee'), createRng(2));
    assert.ok(!/zebrafish|quokka|marmalade/i.test(reply.text));
  });

  it('uses live context: the area, the pet, the crew in the room', () => {
    assert.match(replyToIntent({ intent: 'run' }, ctxFor('vee'), createRng(1)).text, /Monroe Strip/);
    assert.match(replyToIntent({ intent: 'pet' }, ctxFor('vee'), createRng(1)).text, /Biscuit/);
    assert.match(replyToIntent({ intent: 'pet' }, ctxFor('vee', { petName: undefined }), createRng(1)).text, /LokPet/);
    assert.match(replyToIntent({ intent: 'room' }, ctxFor('vee'), createRng(1)).text, /Cellar/);
    const fell = replyToIntent({ intent: 'run' }, ctxFor('vee', { lastRun: { cleared: false, kills: 5, areaName: 'Old Market' } }), createRng(1)).text;
    assert.match(fell, /Old Market/);
  });

  it('answers questions about other crew from authored opinions, with a role-based fallback', () => {
    const vee = people.find((p) => p.id === 'mamajo')!;
    assert.equal(replyToIntent({ intent: 'crew', subject: vee }, ctxFor('vee'), createRng(1)).text, CREW_RELATIONS.vee!.mamajo);
    const ruth = people.find((p) => p.id === 'ruth')!;
    const fallback = replyToIntent({ intent: 'crew', subject: ruth }, ctxFor('sarge'), createRng(1)).text;
    assert.match(fallback, /Ruth/);
    assert.match(fallback, /market stall keeper/i);
  });

  it('keeps confidences for people you know, and says so politely when you do not yet', () => {
    const stranger = replyToIntent({ intent: 'confide' }, ctxFor('vee', { affinity: 0 }), createRng(1)).text;
    assert.ok(!CREW_CONFIDES.vee!.includes(stranger));
    const friend = replyToIntent({ intent: 'confide' }, ctxFor('vee', { affinity: AFFINITY_THRESHOLDS.friend }), createRng(1)).text;
    assert.ok(CREW_CONFIDES.vee!.includes(friend));
  });

  it('avoids repeating recent lines', () => {
    const first = replyToIntent({ intent: 'story' }, ctxFor('deacon'), createRng(9));
    const second = replyToIntent({ intent: 'story' }, ctxFor('deacon'), createRng(9), [first.text]);
    assert.notEqual(second.text, first.text);
  });

  it('every ally and every intent renders clean, resolved, banned-word-free text in both tones', () => {
    const intents: ChatIntent[] = ['greet', 'howAreYou', 'work', 'room', 'crew', 'run', 'pet', 'weather', 'advice', 'joke', 'story', 'confide', 'thanks', 'bye', 'unknown'];
    for (const ally of ALLIES) {
      for (const tone of ['family', 'wry'] as const) {
        for (const intent of intents) {
          for (let seed = 0; seed < 25; seed += 1) {
            const subject = people[(seed + 3) % people.length]!;
            const ctx = ctxFor(ally.id, { tone, weather: WEATHERS[seed % 5]!, affinity: seed % 3 === 0 ? 60 : seed % 3 === 1 ? 15 : 0, lastRun: seed % 4 === 0 ? undefined : { cleared: seed % 2 === 0, kills: seed, areaName: 'Monroe Strip' }, petName: seed % 5 === 0 ? undefined : 'Biscuit' });
            const { text } = replyToIntent({ intent, subject }, ctx, createRng(seed * 977 + 13));
            assert.ok(text.length > 6, `${ally.id}/${intent}: "${text}"`);
            assert.ok(!/[<>{}|]/.test(text), `unresolved markup in ${ally.id}/${intent}: ${text}`);
            assert.ok(!BANNED.test(text), `banned word in ${ally.id}/${intent}/${tone}: ${text}`);
            assert.ok(text.length < 360, `too long (${text.length}) in ${ally.id}/${intent}`);
          }
        }
      }
    }
  });

  it('scans every authored source string for banned words too', () => {
    const strings: string[] = [];
    for (const t of Object.values(INTENT_TEMPLATES)) strings.push(...t.family, ...t.wry);
    for (const set of Object.values(RUN_LINES)) strings.push(...set.family, ...set.wry);
    for (const list of Object.values(PROACTIVE_LINES)) strings.push(...list);
    for (const list of Object.values(CREW_CONFIDES)) strings.push(...list);
    for (const map of Object.values(CREW_RELATIONS)) strings.push(...Object.values(map));
    for (const s of strings) assert.ok(!BANNED.test(s), `banned word in authored text: ${s}`);
  });

  it('has authored confidences for every ally, and relations only between real allies', () => {
    const ids = new Set(ALLIES.map((a) => a.id));
    for (const ally of ALLIES) assert.ok((CREW_CONFIDES[ally.id]?.length ?? 0) >= 2, `${ally.id} has no confidences`);
    for (const [speaker, map] of Object.entries(CREW_RELATIONS)) {
      assert.ok(ids.has(speaker), `${speaker} is not an ally`);
      for (const subject of Object.keys(map)) assert.ok(ids.has(subject), `${speaker} has an opinion about ${subject}, who is not an ally`);
    }
  });

  it('paces typing by reply length within bounds', () => {
    assert.equal(typingMs('ok'), 700);
    assert.ok(typingMs('x'.repeat(500)) <= 2600);
    assert.ok(typingMs('x'.repeat(60)) > typingMs('x'.repeat(10)));
  });
});

describe('LOK Chat relationships and suggestions', () => {
  it('moves through tiers, rewards new topics over repeats and nothing for nonsense', () => {
    assert.equal(affinityTier(0), 'new');
    assert.equal(affinityTier(AFFINITY_THRESHOLDS.friend), 'friend');
    assert.equal(affinityTier(AFFINITY_THRESHOLDS.close), 'close');
    assert.ok(affinityGain('story', 0) > affinityGain('story', 1));
    assert.equal(affinityGain('story', 9), 0);
    assert.equal(affinityGain('unknown', 0), 0);
  });

  it('suggests things you have not asked yet, only offers real ones, and unlocks confidences with friendship', () => {
    const fresh = quickReplies(ctxFor('vee'), {});
    assert.ok(fresh.length <= 5 && fresh.length > 0);
    assert.ok(!fresh.some((q) => q.intent === 'confide'), 'not before you are friends');
    const asked = quickReplies(ctxFor('vee'), { howAreYou: 3, story: 3 });
    assert.ok(!asked.slice(0, 2).some((q) => q.intent === 'howAreYou' || q.intent === 'story'), 'asked-before topics sink');
    assert.ok(quickReplies(ctxFor('vee', { affinity: 50 }), {}, 10).some((q) => q.intent === 'confide'));
    assert.ok(!quickReplies(ctxFor('vee', { lastRun: undefined, petName: undefined }), {}, 10).some((q) => q.intent === 'run' || q.intent === 'pet'));
  });
});

describe('LOK Chat proactive messages', () => {
  const NOW = 10 * 24 * 3600 * 1000;
  const cand = (id: string, extra = {}) => ({ id, affinity: 0, lastProactiveAt: 0, lastActivityAt: 0, ...extra });

  it('reacts to a fresh run once, from the closest people first, and respects the gap', () => {
    const picks = chooseProactive({ now: NOW, hour: 14, freshRun: { cleared: true }, candidates: [cand('a', { affinity: 5 }), cand('b', { affinity: 30 }), cand('c', { affinity: 9 })] });
    assert.deepEqual(picks.map((p) => p.id), ['b', 'c']);
    assert.ok(picks.every((p) => p.kind === 'afterRunCleared'));
    const spent = chooseProactive({ now: NOW, hour: 14, freshRun: { cleared: false }, candidates: [cand('a', { lastProactiveAt: NOW - PROACTIVE_GAP_MS + 1000 })] });
    assert.equal(spent.length, 0);
  });

  it('welcomes you back after a long absence, and says good morning only to friends', () => {
    const away = chooseProactive({ now: NOW, hour: 14, candidates: [cand('a', { lastActivityAt: NOW - WELCOME_BACK_MS - 1 })] });
    assert.deepEqual(away, [{ id: 'a', kind: 'welcomeBack' }]);
    assert.equal(chooseProactive({ now: NOW, hour: 8, candidates: [cand('a', { affinity: 0 })] }).length, 0);
    assert.deepEqual(chooseProactive({ now: NOW, hour: 8, candidates: [cand('a', { affinity: 20 })] }), [{ id: 'a', kind: 'morning' }]);
    assert.equal(chooseProactive({ now: NOW, hour: 14, candidates: [cand('a', { affinity: 20 })] }).length, 0, 'nothing to say at two in the afternoon');
  });

  it('every kind renders clean text', () => {
    for (const kind of Object.keys(PROACTIVE_LINES) as Array<keyof typeof PROACTIVE_LINES>) {
      for (const ally of ALLIES) for (let seed = 0; seed < 10; seed += 1) {
        const text = proactiveLine(kind, ctxFor(ally.id), createRng(seed));
        assert.ok(text.length > 5 && !/[<>{}|]/.test(text) && !BANNED.test(text), `${kind}/${ally.id}: ${text}`);
      }
    }
  });
});

describe('LOK Chat store', () => {
  beforeEach(() => resetLokChatForTests());

  it('appends, trims, counts unread and marks read', () => {
    let s = emptyState();
    for (let i = 0; i < MESSAGES_PER_THREAD + 20; i += 1) s = appendMessage(s, 'vee', { id: String(i), from: i % 2 ? ME : 'vee', text: `m${i}`, at: i }, { unread: true });
    assert.equal(threadOf(s, 'vee').messages.length, MESSAGES_PER_THREAD);
    assert.ok(totalUnread(s) > 0);
    assert.equal(totalUnread(markRead(s, 'vee')), 0);
    assert.ok(threadOf(s, 'vee').recent.length <= 12, 'only their last lines are remembered');
  });

  it('reports the tier you just reached, once', () => {
    let s = emptyState();
    const a = addAffinity(s, 'vee', AFFINITY_THRESHOLDS.friend - 1);
    assert.equal(a.tierUp, undefined);
    const b = addAffinity(a.state, 'vee', 1);
    assert.equal(b.tierUp, 'friend');
    assert.equal(addAffinity(b.state, 'vee', 1).tierUp, undefined);
    s = b.state;
    assert.equal(threadOf(s, 'vee').affinity, AFFINITY_THRESHOLDS.friend);
  });

  it('keeps the channel short and drops immediate duplicates', () => {
    let s = emptyState();
    for (let i = 0; i < CHANNEL_ENTRIES + 10; i += 1) s = logChannel(s, { id: String(i), from: 'vee', text: `line ${i}`, at: i });
    assert.equal(s.channel.length, CHANNEL_ENTRIES);
    const again = logChannel(s, { id: 'x', from: 'vee', text: s.channel[s.channel.length - 1]!.text, at: 1 });
    assert.equal(again, s);
  });

  it('clearing forgets every thread, relationship and channel line', () => {
    resetLokChatForTests(logChannel(addAffinity(appendMessage(emptyState(), 'vee', { id: '1', from: ME, text: 'hi', at: 1 }), 'vee', 20).state, { id: 'c', from: 'vee', text: 'yo', at: 2 }));
    assert.ok(Object.keys(getLokChat().threads).length > 0);
    clearLokChat();
    assert.deepEqual(getLokChat(), emptyState());
  });

  it('survives garbage in storage without throwing, keeping only what it can trust', () => {
    for (const junk of [null, 5, 'x', [], { threads: 5 }, { threads: { vee: { messages: 'no' } } }, { channel: [{ text: 5 }] }]) assert.doesNotThrow(() => normalizeLokChat(junk));
    const ok = normalizeLokChat({ threads: { vee: { messages: [{ from: 'me', text: 'hi', at: 1 }, { from: 5, text: 'bad' }], affinity: 9999, unread: 99 } }, channel: [{ from: 'vee', text: 'yo', at: 2 }] });
    const t = threadOf(ok, 'vee');
    assert.equal(t.messages.length, 1);
    assert.equal(t.affinity, 100, 'clamped');
    assert.equal(t.unread, 1, 'cannot exceed the messages that exist');
    assert.equal(ok.channel.length, 1);
  });
});

describe('LOK Chat actions', () => {
  beforeEach(() => resetLokChatForTests());
  const build = (id: string, affinity: number) => ctxFor(id, { affinity });

  it('sends a message, scores it, and delivers the reply as unread when that chat is closed', async () => {
    setOpenThread(null);
    const sent = sendToAlly({ allyId: 'vee', text: 'how are you?', buildContext: build, now: 1000, rng: createRng(4), instant: true });
    assert.equal(sent.reply.intent, 'howAreYou');
    let t = threadOf(getLokChat(), 'vee');
    assert.equal(t.messages.length, 1);
    assert.equal(t.messages[0]!.from, ME);
    assert.ok(t.affinity > 0, 'a new topic earns affinity');
    await new Promise((resolve) => setTimeout(resolve, 400));
    t = threadOf(getLokChat(), 'vee');
    assert.equal(t.messages.length, 2);
    assert.equal(t.messages[1]!.from, 'vee');
    assert.equal(t.unread, 1);
    assert.ok(t.recent.includes(t.messages[1]!.text));
  });

  it('does not mark replies unread when you are looking at that chat', async () => {
    setOpenThread('deacon');
    sendToAlly({ allyId: 'deacon', text: 'hello', buildContext: build, now: 5, rng: createRng(1), instant: true });
    await new Promise((resolve) => setTimeout(resolve, 400));
    assert.equal(threadOf(getLokChat(), 'deacon').unread, 0);
    setOpenThread(null);
  });

  it('crew react to a run once, and the channel logs what they say', () => {
    const RUN_NOW = 400 * 3600 * 1000;
    const run = { key: 'monroe|120|90', cleared: true };
    const first = startProactive({ allyIds: ['vee', 'deacon', 'nyx'], buildContext: build, now: RUN_NOW, hour: 15, rng: createRng(2), run });
    assert.ok(first > 0 && first <= 2);
    const second = startProactive({ allyIds: ['vee', 'deacon', 'nyx'], buildContext: build, now: RUN_NOW + 1, hour: 15, rng: createRng(3), run });
    assert.equal(second, 0, 'they have already reacted');
    deliver('vee', 'A direct line.', 60_000);
    logCrewLine('nyx', 'Mind the wet paint.', 'The Roof', 61_000);
    assert.equal(getLokChat().channel.at(-1)?.roomName, 'The Roof');
  });
});

/* ------------------------------------------------------------------ */
/* Conversation depth                                                  */
/* ------------------------------------------------------------------ */

import { ALLY_TOPICS, FEELING_LINES, HOOKS, QUESTIONS, SHARED_TOPICS, SMALLTALK_LINES, TOPIC_DEFLECTIONS } from '@/game/data/lokChatTopics';
import { emptyConv, splitReply, type ConvState } from '@/game/engine/lokChat';

/** One player message in a running conversation: the reply, and the thread's conversation after it. */
function talk(allyId: string, message: string, conv: ConvState, extra: Partial<ChatContext> = {}, seed = 5) {
  const ctx = ctxFor(allyId, { ...extra, conv });
  const detected = detectIntent(message, ctx.others);
  const reply = replyToIntent(detected, ctx, createRng(seed));
  return reply;
}

describe('LOK Chat conversations', () => {
  it('does not give up on things it has no keyword for: feelings, small talk and statements all get an answer', () => {
    for (const message of ['i am so tired', 'lol', 'hmm', 'ok', 'my day was weird', 'ugh i am furious', 'i feel lonely', 'what is the meaning of it all?']) {
      const reply = talk('vee', message, emptyConv());
      assert.ok(reply.text.length > 6, message);
      assert.ok(!/not sure what you mean|i have no idea what that was|you lost me/i.test(reply.text), `${message}: ${reply.text}`);
    }
    const tired = talk('vee', 'i am so tired', emptyConv());
    assert.equal(tired.intent, 'feeling');
    assert.ok(FEELING_LINES.tired.some((line) => tired.text.startsWith(line.slice(0, 20))), tired.text);
  });

  it('follows a topic down its layers as you keep going, and holds back what closeness has not unlocked', () => {
    let conv = emptyConv();
    const first = talk('nyx', 'tell me about your paint', conv, { affinity: 0 });
    assert.equal(first.intent, 'topic');
    conv = first.conv;
    assert.equal(conv.topic?.key, 'walls');
    assert.equal(conv.depths.walls, 1);
    // A stranger is told the surface; the next layer is for friends.
    const second = talk('nyx', 'why', conv, { affinity: 0 });
    assert.equal(second.intent, 'followUp');
    assert.ok(TOPIC_DEFLECTIONS.some((line) => second.text.startsWith(line.slice(0, 18))), second.text);
    assert.equal(second.conv.depths.walls, 1, 'a held-back layer is not spent');
    // As a friend the same words go deeper.
    const friend = talk('nyx', 'why', conv, { affinity: AFFINITY_THRESHOLDS.friend });
    assert.equal(friend.conv.depths.walls, 2);
    assert.ok(ALLY_TOPICS.nyx![0]!.layers[1]!.some((line) => friend.text.includes(line.slice(0, 25))), friend.text);
  });

  it('keeps a pending question and understands a yes, a no and a shrug', () => {
    for (const [message, expected] of [['yes', 'yes'], ['nope', 'no'], ['maybe', 'unsure']] as const) {
      let conv: ConvState = { ...emptyConv(), pending: 'q:ate' };
      const q = QUESTIONS.find((x) => x.id === 'ate')!;
      const reply = talk('mamajo', message, conv);
      assert.equal(reply.intent, 'followUp');
      assert.equal(reply.conv.pending === 'q:ate', false, 'the question is answered once');
      assert.ok(q[expected].some((line) => reply.text.includes(line.slice(0, 18))), `${message}: ${reply.text}`);
      conv = reply.conv;
    }
  });

  it('keeps going when you say yes to "want me to go on?"', () => {
    const start = talk('denny', 'tell me about the river', emptyConv(), { affinity: 50 }, 1);
    let conv = start.conv;
    if (conv.pending !== 'more') conv = { ...conv, pending: 'more' };
    const next = talk('denny', 'yes', conv, { affinity: 50 });
    assert.equal(next.conv.depths.river, 2);
    assert.equal(next.conv.pending === 'more', false, 'the offer was taken up');
  });

  it('remembers who you were talking about for "what about her?"', () => {
    const asked = talk('vee', 'what do you think of mama jo', emptyConv());
    assert.equal(asked.conv.lastSubjectId, 'mamajo');
    const again = talk('vee', 'and what about her', asked.conv);
    assert.equal(again.subjectId, 'mamajo');
  });

  it('offers a topic when it is unsure, and takes it up on a yes', () => {
    let offered: ConvState | undefined;
    for (let seed = 1; seed < 40 && !offered; seed += 1) {
      const r = talk('cinder', 'my day was weird', emptyConv(), {}, seed);
      if (r.conv.pending.startsWith('offer:')) offered = r.conv;
    }
    assert.ok(offered, 'a fallback offers something to talk about');
    const taken = talk('cinder', 'sure', offered!);
    assert.equal(taken.intent === 'topic' || taken.intent === 'followUp', true);
    assert.ok(Object.keys(taken.conv.depths).length > 0);
  });

  it('is never fooled into echoing what the player typed', () => {
    for (const message of ['zebrafish quokka marmalade', 'i am so tired zebrafish', 'why marmalade', 'tell me about the quokka paint']) {
      for (const ally of ['vee', 'nyx', 'archivist']) {
        assert.ok(!/zebrafish|quokka|marmalade/i.test(talk(ally, message, emptyConv()).text), message);
      }
    }
  });

  it('scripted chats never fall back to "I do not follow" and never repeat a line', () => {
    for (const ally of ALLIES) {
      for (const tone of ['family', 'wry'] as const) {
        let conv = emptyConv();
        const seen = new Set<string>();
        const recent: string[] = [];
        let seed = 100;
        for (const message of ['hi', 'tell me about the city', 'why', 'lol', 'i am tired', 'yes', 'what about food', 'tell me more', 'hmm', 'ok', 'tell me about friends', 'bye']) {
          const ctx = ctxFor(ally.id, { tone, conv, affinity: 60 });
          const reply = replyToIntent(detectIntent(message, ctx.others), ctx, createRng(seed += 7), recent);
          assert.ok(!/not sure what you mean|have no idea what that was|you lost me|come again\?/i.test(reply.text), `${ally.id}/${tone}/${message}: ${reply.text}`);
          assert.ok(!seen.has(reply.text), `${ally.id}/${tone} repeated: ${reply.text}`);
          seen.add(reply.text);
          recent.push(reply.text);
          conv = reply.conv;
        }
      }
    }
  });

  it('every ally has something deeper to talk about, and the authored text is clean', () => {
    const strings: string[] = [];
    for (const topic of [...SHARED_TOPICS, ...Object.values(ALLY_TOPICS).flat()]) for (const layer of topic.layers) strings.push(...layer);
    for (const list of Object.values(FEELING_LINES)) strings.push(...list);
    for (const list of Object.values(SMALLTALK_LINES)) strings.push(...list);
    for (const q of QUESTIONS) strings.push(q.ask, ...q.yes, ...q.no, ...q.unsure, ...q.other);
    strings.push(...HOOKS, ...TOPIC_DEFLECTIONS);
    for (const s of strings) assert.ok(!BANNED.test(s), `banned word in authored text: ${s}`);
    for (const ally of ALLIES) {
      const ctx = ctxFor(ally.id, { affinity: 60 });
      const reply = replyToIntent(detectIntent('tell me about your life before all this', ctx.others), ctx, createRng(3));
      assert.equal(reply.intent, 'topic');
      assert.ok(!/[<>{}|]/.test(reply.text), reply.text);
    }
  });

  it('rendered chat replies stay clean over many seeds and conversation states', () => {
    for (const ally of ALLIES) {
      for (let seed = 0; seed < 40; seed += 1) {
        const pendings = ['', 'more', 'offer:city', 'q:scariest', 'q:ate'];
        const conv: ConvState = { ...emptyConv(), pending: pendings[seed % pendings.length]!, topic: { key: 'city', depth: seed % 3 }, depths: { city: seed % 3 }, lastTopicLabel: 'the city', lastSubjectId: 'vee' };
        for (const message of ['hello there', 'i am scared', 'yes', 'no', 'tell me more', 'why', 'what do you think about vee', 'zzz', 'how do i get better at gear']) {
          const ctx = ctxFor(ally.id, { conv, tone: seed % 2 ? 'wry' : 'family', affinity: [0, 15, 60][seed % 3]! });
          const text = replyToIntent(detectIntent(message, ctx.others), ctx, createRng(seed * 31 + 7)).text;
          assert.ok(text.length > 2 && text.length < 480, `${ally.id}/${message}: ${text}`);
          assert.ok(!/[<>{}|]/.test(text) && !BANNED.test(text), `${ally.id}/${message}: ${text}`);
        }
      }
    }
  });

  it('sometimes splits a long reply into two bubbles, and keeps short ones whole', () => {
    const long = 'That is a good question and it deserves a proper answer, so I will give you one. I think about it more than I let on, honestly, and more than I should.';
    const pieces = new Set<number>();
    for (let seed = 0; seed < 20; seed += 1) pieces.add(splitReply(long, createRng(seed)).length);
    assert.deepEqual([...pieces].sort(), [1, 2]);
    for (const part of splitReply(long, () => 0.9)) assert.ok(part.length > 20);
    assert.deepEqual(splitReply('Short one.', createRng(1)), ['Short one.']);
  });
});

describe('LOK Chat conversation state', () => {
  it('saves and restores the conversation, and shrugs off junk', () => {
    const conv: ConvState = { topic: { key: 'walls', depth: 2 }, pending: 'more', depths: { walls: 2 }, asked: ['ate'], lastSubjectId: 'vee', lastTopicLabel: 'the walls', card: null };
    const saved = appendMessage(emptyState(), 'nyx', { id: '1', from: 'me', text: 'hi', at: 1 });
    const withConv = { ...saved, threads: { nyx: { ...threadOf(saved, 'nyx'), conv } } };
    assert.deepEqual(threadOf(normalizeLokChat(JSON.parse(JSON.stringify(withConv))), 'nyx').conv, conv);
    assert.deepEqual(threadOf(normalizeLokChat({ threads: { nyx: { messages: [], conv: 'nope' } } }), 'nyx').conv, emptyConv());
    const odd = threadOf(normalizeLokChat({ threads: { nyx: { messages: [], conv: { topic: { key: 5 }, depths: { a: 'x', b: 99 }, asked: [1, 'ok'] } } } }), 'nyx').conv;
    assert.equal(odd.topic, null);
    assert.equal(odd.depths.b, 5);
    assert.deepEqual(odd.asked, ['ok']);
  });

  it('saves the conversation after a send, so the next message can follow on', async () => {
    resetLokChatForTests();
    const rng = createRng(11);
    sendToAlly({ allyId: 'nyx', text: 'tell me about your paint', buildContext: (id, affinity) => ctxFor(id, { affinity }), now: 1000, rng, instant: true });
    assert.equal(threadOf(getLokChat(), 'nyx').conv.topic?.key, 'walls');
    await new Promise((r) => setTimeout(r, 900));
  });
});

describe('LOK Chat cast and toggles in 616 Survivor', () => {
  it('the 616 cast passes the shared validator', async () => {
    const { validateCast } = await import('@lok/chat');
    const { SURVIVOR_CAST } = await import('@/game/chat/cast');
    assert.deepEqual(validateCast(SURVIVOR_CAST, { minTopicsPerPerson: 8 }), []);
  });

  it('every ally has at least two personal topics of three layers each', async () => {
    const { SURVIVOR_CAST } = await import('@/game/chat/cast');
    for (const ally of ALLIES) {
      const own = SURVIVOR_CAST.topicsByPerson[ally.id] ?? [];
      assert.ok(own.length >= 2, `${ally.id} has ${own.length} personal topics`);
      for (const topic of own) assert.equal(topic.layers.length, 3, `${ally.id}/${topic.key}`);
      assert.equal(new Set(own.map((t) => t.key)).size, own.length, `${ally.id} has duplicate topic keys`);
    }
  });
});

describe('LOK Chat quality gates (transcript harness)', () => {
  it('every ally, in both tones and at every closeness, holds a conversation without giving up or repeating', async () => {
    const { runTranscript } = await import('@lok/chat');
    const { chatEngine } = await import('@/game/chat/runtime');
    let fallbackTotal = 0;
    let runs = 0;
    for (const person of people) {
      const others = people.filter((p) => p.id !== person.id);
      for (const tone of ['family', 'wry'] as const) {
        for (const affinity of [0, 15, 60]) {
          for (const seed of [1, 2, 3]) {
            const stats = runTranscript(chatEngine, person, others, { tone, affinity, seed });
            fallbackTotal += stats.fallbackRate;
            runs += 1;
            assert.ok(stats.fallbackRate <= 0.2, `${person.id}/${tone}/${affinity}/${seed}: fallback ${stats.fallbackRate.toFixed(2)}\n${stats.lines.join('\n')}`);
            assert.ok(stats.repeatRate <= 0.07, `${person.id}/${tone}/${affinity}/${seed}: repeats ${stats.repeats}`);
            assert.ok(stats.longest < 480, `${person.id}: a reply was ${stats.longest} characters`);
            assert.ok(stats.lines.every((line) => !BANNED.test(line) && !/[<>{}|]/.test(line.split('\n')[1] ?? '')), `${person.id}: unclean line`);
          }
        }
      }
    }
    assert.ok(fallbackTotal / runs < 0.08, `average fallback rate ${(fallbackTotal / runs).toFixed(3)}`);
  });

  it('closer friends actually hear more: the deeper layers are reachable and add up across the cast', async () => {
    const { runTranscript } = await import('@lok/chat');
    const { chatEngine } = await import('@/game/chat/runtime');
    const script = Array.from({ length: 6 }, () => ['tell me about the city', 'why', 'tell me more']).flat();
    for (const person of people) {
      const others = people.filter((p) => p.id !== person.id);
      const stranger = runTranscript(chatEngine, person, others, { tone: 'family', affinity: 0, seed: 7, script });
      const close = runTranscript(chatEngine, person, others, { tone: 'family', affinity: 60, seed: 7, script });
      assert.equal(stranger.depths.city, 1, `${person.id} gave a stranger more than the first layer`);
      assert.equal(close.depths.city, 3, `${person.id} did not open up to a close friend`);
    }
  });
});

describe('LOK Chat crew scenes, moods and memory in 616 Survivor', () => {
  it('every scene renders clean, for every pair, weather and time, across many days', async () => {
    const { pickScenes } = await import('@lok/chat');
    const { SURVIVOR_CAST } = await import('@/game/chat/cast');
    const crew = people.map((p) => ({ ...p, room: 'The Cellar' }));
    const seen = new Set<string>();
    for (let day = 0; day < 60; day += 1) {
      for (const weather of WEATHERS) {
        const scenes = pickScenes(SURVIVOR_CAST, { day, people: crew, weather, hour: (day * 5) % 24, tone: day % 2 ? 'wry' : 'family', lastRun: day % 3 === 0 ? undefined : { cleared: day % 2 === 0, areaName: 'Monroe Strip' }, used: [], count: 3 });
        assert.ok(scenes.length >= 1, `no scene on day ${day} in ${weather}`);
        for (const scene of scenes) {
          seen.add(scene.id);
          assert.ok(scene.lines.length >= 2);
          for (const line of scene.lines) {
            assert.ok(line.text.length > 3 && !/[<>{}|]/.test(line.text) && !BANNED.test(line.text), `${scene.id}: ${line.text}`);
            assert.ok(people.some((p) => p.id === line.from), `${scene.id}: unknown speaker ${line.from}`);
          }
        }
      }
    }
    assert.ok(seen.size >= 30, `only ${seen.size} different scenes ever played`);
  });

  it('a pair scene only plays when both are rescued, and the speaker order is kept', async () => {
    const { pickScenes } = await import('@lok/chat');
    const { SURVIVOR_CAST } = await import('@/game/chat/cast');
    const only = ['vee', 'nyx', 'cinder'].map((id) => ({ ...people.find((p) => p.id === id)!, room: 'x' }));
    for (let day = 0; day < 40; day += 1) {
      for (const scene of pickScenes(SURVIVOR_CAST, { day, people: only, weather: 'clear', hour: 9, tone: 'family', used: [], count: 4 })) {
        assert.ok(!scene.id.startsWith('pair:good-pan'), 'Mama Jo is not here');
        for (const line of scene.lines) assert.ok(['vee', 'nyx', 'cinder'].includes(line.from), `${scene.id}: ${line.from}`);
        if (scene.id === 'pair:ladder') assert.equal(scene.lines[0]!.from, 'nyx');
      }
    }
  });
});

describe('Crew chatter on the hideout strip', () => {
  it('sometimes talks about the weather and the hour, cleanly, and not at all without an hour', async () => {
    const { crewSpeak } = await import('@/game/engine/crewSpeak');
    const { STRIP_BY_TIME, STRIP_BY_WEATHER } = await import('@/game/data/crewStripLines');
    for (const s of [...Object.values(STRIP_BY_WEATHER).flat(), ...Object.values(STRIP_BY_TIME).flat()]) assert.ok(!BANNED.test(s), s);
    const known = new Set([...Object.values(STRIP_BY_WEATHER).flat(), ...Object.values(STRIP_BY_TIME).flat()].map((s) => s.replace(/<\w+>/g, '')));
    let ambient = 0;
    for (let seed = 1; seed <= 200; seed += 1) {
      const line = crewSpeak({ allyId: 'vee', roomName: 'The Cellar', weather: 'rain', crewNames: ['Nyx'], tone: 'family', rng: createRng(seed), hour: 9 });
      assert.ok(line.length > 5 && !/[<>{}|]/.test(line) && !BANNED.test(line), line);
      if ([...known].some((k) => k.length > 12 && line.includes(k.slice(0, 12)))) ambient += 1;
    }
    assert.ok(ambient > 20 && ambient < 140, `ambient lines ${ambient}/200`);
    for (let seed = 1; seed <= 30; seed += 1) {
      const line = crewSpeak({ allyId: 'vee', roomName: 'The Cellar', weather: 'rain', crewNames: [], tone: 'family', rng: createRng(seed) });
      assert.ok(line.length > 5);
    }
  });
});

describe('LOK Chat forgiving understanding in 616 Survivor', () => {
  it('reads typos, other wordings and negations the way a person would', async () => {
    const { chatEngine } = await import('@/game/chat/runtime');
    const intentOf = (text: string) => chatEngine.detectIntent(text, people.filter((p) => p.id !== 'vee')).intent;
    const ctx = ctxFor('vee', { affinity: 20 });
    const kind = (text: string) => chatEngine.replyToIntent(chatEngine.detectIntent(text, ctx.others), ctx, createRng(5)).intent;
    assert.equal(intentOf('whats the wether like'), 'weather');
    assert.equal(intentOf('thnaks'), 'thanks', 'a swap in a four-plus letter keyword');
    assert.equal(kind('i am so tierd'), 'feeling');
    assert.equal(kind('im completely exhausted'), 'feeling', 'a synonym');
    assert.equal(kind('im wiped out'), 'feeling');
    assert.notEqual(kind('im not tired at all'), 'feeling');
    assert.equal(kind('do you like musci'), 'topic');
    assert.equal(kind('wanna hear a joek'), 'joke');
    assert.equal(kind('tell me about the citty'.replace('citty', 'metropolis')), 'topic');
    const two = chatEngine.detectIntent('thanks, how are you', ctx.others);
    assert.deepEqual([two.intent, two.also], ['thanks', 'howAreYou']);
    assert.equal(chatEngine.detectIntent('hey, tell me about the sea', ctx.others).also, undefined, 'only cheap intents are answered twice');
  });

  it('a noisy conversation still holds together for every ally', async () => {
    const { runTranscript, NOISY_SCRIPT } = await import('@lok/chat');
    const { chatEngine } = await import('@/game/chat/runtime');
    let total = 0;
    let runs = 0;
    for (const person of people) {
      const others = people.filter((p) => p.id !== person.id);
      for (const tone of ['family', 'wry'] as const) {
        const stats = runTranscript(chatEngine, person, others, { tone, affinity: 20, seed: 4, script: NOISY_SCRIPT });
        total += stats.fallbackRate;
        runs += 1;
        assert.ok(stats.fallbackRate <= 0.25, `${person.id}/${tone}: ${stats.fallbackRate}\n${stats.lines.join('\n')}`);
        assert.ok(stats.lines.every((line) => !/tierd|wether|exhuasted|lonley|joek|fodo|musci|byee|thnaks/.test(line.split('\n')[1] ?? '')), `${person.id} echoed a typo`);
      }
    }
    assert.ok(total / runs < 0.12, `average fallback on noisy input ${(total / runs).toFixed(3)}`);
  });

  it('the same noisy messages fail without understanding, so the switch means something', async () => {
    const { createChatEngine } = await import('@lok/chat');
    const { SURVIVOR_CAST } = await import('@/game/chat/cast');
    const off = createChatEngine(SURVIVOR_CAST, { features: () => ({ understanding: false }) });
    const ctx = ctxFor('vee', { affinity: 20 });
    assert.notEqual(off.replyToIntent(off.detectIntent('i am so tierd', ctx.others), ctx, createRng(5)).intent, 'feeling');
  });
});
