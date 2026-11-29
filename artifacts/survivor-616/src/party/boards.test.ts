/**
 * Boards and the Mario Party staples (Chance Time, the bank, warps, tolls, gates, the board cycle).
 * Every board in BOARDS must be a well-formed loop that bots can finish, and the staples must keep their rules.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOARDS, boardAt, boardIndex } from './boards';
import { FLOODWALL } from './boards/floodwall';
import { PAWNFORD } from './boards/pawnford';
import {
  BANK_FEE,
  boardAct,
  boardAdvance,
  boardIndexOf,
  boardMinigameResult,
  botAction,
  createBoardGame,
  decodeGoal,
  edgeKey,
  encodeGoal,
  hopDistance,
  moveOptions,
  nodeMap,
  withBoard,
  type BoardDef,
  type BoardState,
} from './lokBoard';

const ROSTER = ['zero-day', 'shade', 'quarry-kid', 'golden-hour'].map((characterId) => ({ characterId, bot: true }));

function play(board: BoardDef, seed: number, rounds = 10) {
  const s = createBoardGame(seed, board, ROSTER, rounds);
  const seen = new Set<string>();
  let guard = 0;
  while (s.phase !== 'over' && guard++ < 30000) {
    if (s.phase === 'minigame') {
      const order = [0, 1, 2, 3].sort(() => s.rng() - 0.5);
      boardMinigameResult(s, order.map((_, i) => order.indexOf(i) + 1));
    } else if (s.pending) boardAct(s, botAction(s)!);
    else boardAdvance(s);
    for (const e of s.events) seen.add(e.kind === 'hop' ? `hop:${e.via}` : e.kind === 'chance' ? `chance:${e.deal}` : e.kind);
  }
  return { s, seen };
}

/** Put player `who` on `node` with a fixed roll and walk the move out (no junction choices expected). */
function walk(s: BoardState, who: number, node: string, steps: number) {
  s.turnOf = who;
  const p = s.players[who];
  p.node = node;
  p.customValue = steps;
  p.items = [];
  s.spawns = [];
  s.phase = 'turn';
  s.pending = { type: 'roll', useSignature: false };
  boardAct(s, { type: 'roll', signature: false });
  const events = [...s.events];
  let guard = 0;
  while (s.turnOf === who && guard++ < 50) {
    if (s.pending?.type === 'crown') boardAct(s, { type: 'crown', buy: false });
    else if (s.pending) break;
    else boardAdvance(s);
    events.push(...s.events);
  }
  return events;
}

for (const board of BOARDS) {
  test(`${board.id}: every node links forward, everything is reachable, specials point at real nodes`, () => {
    const map = nodeMap(board);
    assert.ok(map[board.start], 'start exists');
    for (const n of board.nodes) {
      assert.ok(n.next.length > 0, `${n.id} is a dead end`);
      for (const t of n.next) assert.ok(map[t], `${n.id} -> missing ${t}`);
      assert.ok(Number.isFinite(hopDistance(board, board.start, n.id)), `${n.id} unreachable`);
      // A junction is a choice, never also a penalty.
      if (n.next.length > 1) assert.equal(n.kind, 'cred', `junction ${n.id} should be plain cred`);
    }
    for (const id of board.crownSpots) assert.ok(map[id], `crown spot ${id}`);
    for (const [from, to] of Object.entries(board.warps ?? {})) {
      assert.equal(map[from]?.kind, 'warp', `${from} is a warp space`);
      assert.ok(map[to], `warp target ${to}`);
    }
    if (board.bank) assert.equal(map[board.bank]?.kind, 'bank');
    for (const n of board.nodes) if (n.kind === 'bank') assert.equal(n.id, board.bank, 'one bank per board');
    for (const n of board.nodes) if (n.kind === 'warp') assert.ok(board.warps?.[n.id], `warp ${n.id} has a target`);
    const ids = new Set(board.nodes.map((n) => n.id));
    assert.equal(ids.size, board.nodes.length, 'node ids are unique');
    for (const d of board.districts ?? []) for (const id of d.nodes) assert.ok(map[id], `district ${d.id} -> ${id}`);
  });

  test(`${board.id}: gates and tolls sit on junction branches, so nobody can ever be stranded`, () => {
    const map = nodeMap(board);
    for (const key of [...Object.keys(board.gates ?? {}), ...Object.keys(board.tolls ?? {})]) {
      const [from, to] = key.split('>');
      assert.ok(map[from]?.next.includes(to), `${key} is a real edge`);
      const free = map[from].next.filter((t) => t !== to && board.gates?.[edgeKey(from, t)] === undefined && !board.tolls?.[edgeKey(from, t)]);
      assert.ok(free.length >= 1, `${key} has an always-open, free alternative`);
    }
  });

  test(`${board.id}: bots finish a 10-round game, deterministically`, () => {
    const a = play(board, 616);
    assert.equal(a.s.phase, 'over');
    assert.equal(a.s.bonus.length, 2);
    for (const k of ['roll', 'land', 'minigame', 'game-over']) assert.ok(a.seen.has(k), `missing ${k}`);
    const b = play(board, 616);
    assert.deepEqual(a.s.players.map((p) => [p.coins, p.crowns, p.node]), b.s.players.map((p) => [p.coins, p.crowns, p.node]));
    for (const p of a.s.players) {
      assert.ok(p.coins >= 0, 'coins never go negative');
      assert.ok(p.crowns >= 0, 'crowns never go negative');
    }
  });
}

test('new boards: every staple shows up across a handful of bot games', () => {
  for (const board of [PAWNFORD, FLOODWALL]) {
    const all = new Set<string>();
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) for (const k of play(board, seed, 15).seen) all.add(k);
    for (const k of ['chance', 'bank-deposit', 'bank-payout', 'warp', 'cycle', 'toll'].map((x) => x)) {
      const hit = [...all].some((s) => s === k || s.startsWith(`${k}:`));
      assert.ok(hit, `${board.id} never saw ${k}`);
    }
  }
});

test('chance time: moves coins or a crown between two different players and never makes or burns any', () => {
  for (let seed = 1; seed < 60; seed += 1) {
    const s = createBoardGame(seed, PAWNFORD, ROSTER, 10);
    s.players.forEach((p, i) => {
      p.coins = 5 + i * 9;
      p.crowns = i % 2;
    });
    const coins = s.players.reduce((n, p) => n + p.coins, 0);
    const crowns = s.players.reduce((n, p) => n + p.crowns, 0);
    s.hotDistrict = null;
    // T8 -> T9 is the rampart Chance space.
    const ev = walk(s, 0, 'T8', 1).find((e) => e.kind === 'chance');
    assert.ok(ev && ev.kind === 'chance', 'chance fired');
    assert.notEqual(ev.giver, ev.receiver);
    const after = s.players.reduce((n, p) => n + p.crowns, 0);
    assert.equal(after, crowns, 'crowns are moved, never made');
    assert.equal(s.players.reduce((n, p) => n + p.coins, 0), coins, `seed ${seed}: coins are moved, never made`);
  }
});

test('bank: passing pays the fee into the pot, landing takes the whole pot', () => {
  const s = createBoardGame(5, PAWNFORD, ROSTER, 10);
  s.hotDistrict = null;
  s.cycle = 0;
  const p = s.players[0];
  p.coins = 30;
  const pot0 = s.pot;
  // K1 -> K2 (bank) -> K3: passing.
  walk(s, 0, 'K1', 2);
  assert.equal(s.pot, pot0 + BANK_FEE);
  const q = s.players[1];
  q.coins = 0;
  const pot = s.pot;
  walk(s, 1, 'K1', 1);
  assert.equal(s.pot, 0, 'drained');
  assert.ok(q.coins >= pot, 'lander takes the pot');
});

test('warp: landing on a knight statue leaps forward to its target', () => {
  const s = createBoardGame(6, PAWNFORD, ROSTER, 10);
  s.hotDistrict = null;
  const ev = walk(s, 0, 'R1', 1);
  assert.ok(ev.some((e) => e.kind === 'warp' && e.to === 'B6'));
  assert.equal(s.players[0].node, 'B6');
});

test('gates follow the board cycle, tolls need the coins, and the cycle turns every two rounds', () => {
  const s = createBoardGame(7, FLOODWALL, ROSTER, 10);
  const p = s.players[0];
  p.node = 'B2';
  s.cycle = 0;
  assert.deepEqual(moveOptions(s, p).sort(), ['B3', 'W0'].sort(), 'low tide: riverwalk open');
  s.cycle = 1;
  assert.deepEqual(moveOptions(s, p), ['B3'], 'high tide: riverwalk flooded');
  p.node = 'T5';
  p.coins = 10;
  assert.deepEqual(moveOptions(s, p).sort(), ['T6', 'X0'].sort(), 'high tide: barge in');
  p.coins = 2;
  assert.deepEqual(moveOptions(s, p), ['T6'], 'cannot pay the fare');
  s.cycle = 0;
  p.coins = 50;
  assert.deepEqual(moveOptions(s, p), ['T6'], 'low tide: no barge');
  // Paying the fare puts it in the pot.
  s.cycle = 1;
  p.coins = 10;
  const pot = s.pot;
  s.turnOf = 0;
  s.phase = 'turn';
  p.customValue = 2;
  p.items = [];
  s.pending = { type: 'roll', useSignature: false };
  boardAct(s, { type: 'roll', signature: false });
  boardAdvance(s);
  boardAdvance(s);
  if (s.pending?.type === 'junction') boardAct(s, { type: 'junction', to: 'X0' });
  assert.equal(p.node, 'X0');
  assert.equal(s.pot, pot + 4);
  // The cycle itself: rounds 3, 5, 7 ... turn it.
  const g = createBoardGame(8, FLOODWALL, ROSTER, 10);
  const states: number[] = [];
  for (let r = 1; r <= 6; r += 1) {
    g.phase = 'minigame';
    boardMinigameResult(g, [1, 2, 3, 4]);
    states.push(g.cycle);
  }
  assert.deepEqual(states.slice(0, 4), [0, 1, 1, 0]);
});

test('board code: the board index rides in the rounds number without breaking goals', () => {
  for (const [code, idx] of [[10, 0], [15, 2], [103, 1], [205, 2]] as const) {
    const sent = withBoard(code, idx);
    assert.equal(boardIndexOf(sent), idx);
    assert.deepEqual(decodeGoal(sent), decodeGoal(code));
  }
  assert.equal(withBoard(encodeGoal({ kind: 'rounds' }, 10), 0), 10, 'Monroe codes are unchanged');
  assert.equal(boardAt(boardIndex('floodwall')).id, 'floodwall');
  assert.equal(boardAt(99).id, BOARDS[BOARDS.length - 1].id);
});
