/**
 * Pawnford Castle Circuit -- the second Lok Party board (a Loks Queens N Kings crossover).
 *
 * A castle on a chessboard courtyard, ringed by a moat. Clockwise like the Monroe Loop:
 * - North Rampart: the curtain-wall walk (z 2), stairs up at the west tower and down at the east tower.
 * - Royal Gardens down the east side, the Market Gate road along the bottom, the Stables up the west.
 * - The Keep in the middle: a raised dais with the Royal Treasury (the bank) and a Chance throne.
 *
 * Mario Party staples on this board:
 * - Drawbridge (board cycle, every 2 rounds): while it is down the Market Gate opens straight into the
 *   keep (a 5-coin toll that goes into the Treasury). While it is up, the west moat drains and stepping
 *   stones lead from the Stables into the keep instead.
 * - Knight Leaps (warp spaces): land on a knight statue and it carries you in an L across the board.
 * - Royal Treasury (bank): passing it drops 5 coins in the pot, landing on it takes the whole pot.
 * - Royal Decree (event): the leader pays the crown's tax and the drawbridge moves at once.
 * Board units match the Monroe Loop (x 0..1800, y 0..1100; z is elevation) so the camera fits as is.
 */

import { edgeKey, type BoardDef, type BoardNode, type SpaceKind, type Traversal } from '../lokBoard';

const K: Record<string, SpaceKind> = { c: 'cred', g: 'glitch', e: 'event', s: 'supply', h: 'hack', a: 'archon', S: 'start', x: 'chance', b: 'bank', w: 'warp' };

function line(prefix: string, pts: [number, number, number][], kinds: string, street = false): BoardNode[] {
  return pts.map(([x, y, z], i) => ({ id: `${prefix}${i}`, x, y, z, kind: K[kinds[i] ?? 'c'], next: [], street }));
}

// North Rampart, left to right, on top of the curtain wall.
const T = line(
  'T',
  Array.from({ length: 11 }, (_, i) => [250 + i * 130, 190, 2] as [number, number, number]),
  'ccecgcsccxc',
);
// Royal Gardens, top to bottom.
const R = line(
  'R',
  [
    [1660, 320, 0],
    [1690, 440, 0],
    [1700, 560, 0],
    [1690, 680, 0],
    [1670, 800, 0],
    [1640, 910, 0],
  ],
  'ccwcag',
);
// Market Gate road, right to left.
const B = line(
  'B',
  Array.from({ length: 11 }, (_, i) => [1550 - i * 130, 1010, 0] as [number, number, number]),
  'cgcxccsegcS',
  true,
);
// The Stables, bottom to top.
const L = line(
  'L',
  [
    [140, 890, 0],
    [120, 760, 0],
    [115, 630, 0],
    [125, 500, 0],
    [150, 370, 0],
  ],
  'cwces',
  true,
);
// The Keep: gatehouse, over the drawbridge, up the dais past the Treasury, out the back tower.
const KP = line(
  'K',
  [
    [900, 905, 0],
    [905, 745, 1],
    [910, 620, 1],
    [905, 495, 1],
    [900, 375, 2],
  ],
  'cxbhc',
);
// Stepping stones across the drained west moat (only while the drawbridge is up).
const U = line(
  'U',
  [
    [360, 640, 0],
    [590, 628, 0],
    [712, 618, 1],
  ],
  'ceg',
);

const nodes: BoardNode[] = [...T, ...R, ...B, ...L, ...KP, ...U];
const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));

function link(from: string, to: string, via: Traversal = 'walk') {
  const n = byId[from];
  n.next.push(to);
  if (via !== 'walk') n.via = { ...(n.via ?? {}), [to]: via };
}

for (let i = 0; i < T.length - 1; i += 1) link(`T${i}`, `T${i + 1}`);
link('T10', 'R0', 'stairs');
for (let i = 0; i < R.length - 1; i += 1) link(`R${i}`, `R${i + 1}`);
link('R5', 'B0');
for (let i = 0; i < B.length - 1; i += 1) link(`B${i}`, `B${i + 1}`);
link('B10', 'L0');
for (let i = 0; i < L.length - 1; i += 1) link(`L${i}`, `L${i + 1}`);
link('L4', 'T0', 'stairs');
// The keep shortcut: Market Gate -> gatehouse -> drawbridge -> dais -> back tower -> rampart.
link('B5', 'K0');
link('K0', 'K1', 'bridge-over');
link('K1', 'K2');
link('K2', 'K3');
link('K3', 'K4', 'stairs');
link('K4', 'T5', 'bridge-over');
// Stepping stones from the Stables into the keep (drawbridge up).
link('L2', 'U0');
link('U0', 'U1', 'jump-pad');
link('U1', 'U2', 'ladder');
link('U2', 'K2');

// Junction nodes stay plain cred so a choice is never also a penalty.
byId.B5.kind = 'cred';
byId.L2.kind = 'cred';

export const PAWNFORD: BoardDef = {
  id: 'pawnford',
  nodes,
  start: 'B10',
  crownSpots: ['T7', 'R3', 'B2', 'L3', 'K3', 'T2', 'B8'],
  districts: [
    { id: 'north-rampart', nodes: T.map((n) => n.id) },
    { id: 'royal-gardens', nodes: R.map((n) => n.id) },
    { id: 'market-gate', nodes: B.map((n) => n.id) },
    { id: 'the-stables', nodes: L.map((n) => n.id) },
    { id: 'the-keep', nodes: [...KP, ...U].map((n) => n.id) },
  ],
  // Knight Leaps: an L across the courtyard, always forward round the loop.
  warps: { R2: 'B6', L1: 'T3' },
  bank: 'K2',
  potStart: 10,
  tolls: { [edgeKey('B5', 'K0')]: 5 },
  // Cycle 0: drawbridge down (gate open). Cycle 1: drawbridge up (stepping stones out).
  gates: { [edgeKey('B5', 'K0')]: 0, [edgeKey('L2', 'U0')]: 1 },
  cycle: { every: 2, states: 2 },
  events: ['royal-decree', 'night-market', 'blackout', 'lucky-wind'],
};
