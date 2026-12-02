/**
 * The Thaw Floodwall -- the third Lok Party board, back in 616.
 *
 * The Grand River runs across the middle of the board, thick with digital ice that is starting to thaw.
 * North of it is the Embankment road; south of it a low Riverwalk at the water's edge and, closer to the
 * camera, the top of the Floodwall. The Blue Bridge crosses on the east, the Pump Station lock on the west.
 *
 * Mario Party staples on this board:
 * - Tide (board cycle, every 2 rounds). Low tide opens the Riverwalk, a richer path along the water.
 *   High tide floods it and floats the Barge in: a shortcut straight across the river, 4 coins fare.
 * - Phase Booths (warp spaces): old relay booths that still work, and throw you across the river.
 * - The Sump (bank) in the Pump Station: passing it drops 5 coins in, landing on it drains it to you.
 * - Tide Surge (event): the river takes coins from everyone down on the street and the tide turns now.
 * Board units match the Monroe Loop (x 0..1800, y 0..1100; z is elevation) so the camera fits as is.
 */

import { edgeKey, type BoardDef, type BoardNode, type SpaceKind, type Traversal } from '../lokBoard';

const K: Record<string, SpaceKind> = { c: 'cred', g: 'glitch', e: 'event', s: 'supply', h: 'hack', a: 'archon', S: 'start', x: 'chance', b: 'bank', w: 'warp' };

function line(prefix: string, pts: [number, number, number][], kinds: string, street = false): BoardNode[] {
  return pts.map(([x, y, z], i) => ({ id: `${prefix}${i}`, x, y, z, kind: K[kinds[i] ?? 'c'], next: [], street }));
}

export const WALL_Z = 1.5;

// The Embankment road on the north bank, left to right.
const T = line(
  'T',
  Array.from({ length: 11 }, (_, i) => [250 + i * 130, 220, 0] as [number, number, number]),
  'ccecgcsweca',
  true,
);
// The Blue Bridge, north to south.
const R = line(
  'R',
  [
    [1660, 340, 0],
    [1680, 460, 1],
    [1690, 585, 1],
    [1685, 710, 1],
    [1665, 850, WALL_Z],
  ],
  'cgxch',
);
// The top of the Floodwall, right to left.
const B = line(
  'B',
  Array.from({ length: 11 }, (_, i) => [1550 - i * 130, 960, WALL_Z] as [number, number, number]),
  'cwcegcsgccS',
);
// The Pump Station lock on the west, south to north: down the wall, over the lock gates, past the Sump.
const L = line(
  'L',
  [
    [150, 860, 1],
    [130, 740, 1],
    [120, 600, 1],
    [125, 480, 1],
    [150, 350, 0],
  ],
  'cecbs',
);
// The Riverwalk at the water's edge (low tide only), right to left.
const W = line(
  'W',
  Array.from({ length: 6 }, (_, i) => [1300 - i * 150, 758, 0] as [number, number, number]),
  'ccxcsc',
  true,
);
// The Barge line across the river (high tide only).
const X = line(
  'X',
  [
    [905, 395, 0],
    [910, 560, 0],
    [925, 745, 0],
  ],
  'cec',
);

const nodes: BoardNode[] = [...T, ...R, ...B, ...L, ...W, ...X];
const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));

function link(from: string, to: string, via: Traversal = 'walk') {
  const n = byId[from];
  n.next.push(to);
  if (via !== 'walk') n.via = { ...(n.via ?? {}), [to]: via };
}

for (let i = 0; i < T.length - 1; i += 1) link(`T${i}`, `T${i + 1}`);
link('T10', 'R0');
link('R0', 'R1', 'stairs');
for (let i = 1; i < R.length - 1; i += 1) link(`R${i}`, `R${i + 1}`);
link('R4', 'B0');
for (let i = 0; i < B.length - 1; i += 1) link(`B${i}`, `B${i + 1}`);
link('B10', 'L0', 'stairs');
for (let i = 0; i < L.length - 2; i += 1) link(`L${i}`, `L${i + 1}`);
link('L3', 'L4', 'stairs');
link('L4', 'T0');
// Riverwalk: down the wall stairs at B2, along the water, back up at B8.
link('B2', 'W0', 'stairs');
for (let i = 0; i < W.length - 1; i += 1) link(`W${i}`, `W${i + 1}`);
link('W5', 'B8', 'ladder');
// Barge: from the middle of the Embankment, across on the barge, up the wall stairs.
link('T5', 'X0');
link('X0', 'X1', 'bridge-over');
link('X1', 'X2', 'bridge-over');
link('X2', 'B5', 'ladder');

// Junction nodes stay plain cred so a choice is never also a penalty.
byId.B2.kind = 'cred';
byId.T5.kind = 'cred';

export const FLOODWALL: BoardDef = {
  id: 'floodwall',
  nodes,
  start: 'B10',
  crownSpots: ['T9', 'R3', 'B4', 'L2', 'T2', 'B8', 'T6'],
  districts: [
    { id: 'embankment', nodes: T.map((n) => n.id) },
    { id: 'blue-bridge', nodes: R.map((n) => n.id) },
    { id: 'floodwall-top', nodes: B.map((n) => n.id) },
    { id: 'pump-station', nodes: L.map((n) => n.id) },
    { id: 'riverwalk', nodes: [...W, ...X].map((n) => n.id) },
  ],
  // Phase Booths: across the river, always forward round the loop.
  warps: { T7: 'B1', B1: 'L1' },
  bank: 'L3',
  potStart: 10,
  tolls: { [edgeKey('T5', 'X0')]: 4 },
  // Cycle 0: low tide (Riverwalk open). Cycle 1: high tide (Barge in).
  gates: { [edgeKey('B2', 'W0')]: 0, [edgeKey('T5', 'X0')]: 1 },
  cycle: { every: 2, states: 2 },
  events: ['tide-surge', 'night-market', 'blackout', 'lucky-wind'],
};
