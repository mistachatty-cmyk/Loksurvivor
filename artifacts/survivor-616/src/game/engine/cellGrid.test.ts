import assert from 'node:assert/strict';
import test from 'node:test';

import { CellGrid } from '@/game/engine/cellGrid';

test('CellGrid groups items by key and survives growth', () => {
  const grid = new CellGrid<number>(2);
  for (let i = 0; i < 5000; i += 1) grid.add((i % 700) * 4096 + (i % 13), i);
  const seen = new Map<number, number[]>();
  for (let i = 0; i < 5000; i += 1) {
    const key = (i % 700) * 4096 + (i % 13);
    const list = seen.get(key) ?? [];
    list.push(i);
    seen.set(key, list);
  }
  assert.equal(grid.size, seen.size);
  for (const [key, expected] of seen) assert.deepEqual(grid.get(key), expected);
  assert.equal(grid.get(123456789), undefined);
});

test('CellGrid.clear empties the grid and recycles buckets', () => {
  const grid = new CellGrid<string>();
  grid.add(7, 'a');
  grid.add(7, 'b');
  const first = grid.get(7);
  grid.clear();
  assert.equal(grid.size, 0);
  assert.equal(grid.get(7), undefined);
  grid.add(9, 'c');
  assert.equal(grid.get(9), first, 'bucket arrays are reused after clear');
  assert.deepEqual(grid.get(9), ['c']);
  let cells = 0;
  grid.forEachCell(() => { cells += 1; });
  assert.equal(cells, 1);
});

test('signed keys including the old empty sentinel survive growth and recycling', () => {
  const grid = new CellGrid<number>(2);
  const keys = [-1, 0, -4096, 4096, -2147483648, 2147483647];
  for (const key of keys) grid.add(key, key);
  grid.add(-1, 99);
  assert.equal(grid.size, keys.length);
  assert.deepEqual(grid.get(-1), [-1, 99]);
  assert.deepEqual(keys.map((key) => grid.get(key)?.[0]), keys);
  assert.deepEqual(keys.map((_, i) => grid.cellKeyAt(i)), keys);
  grid.clear();
  assert.equal(grid.get(-1), undefined);
  grid.add(-1, 7);
  assert.deepEqual(grid.get(-1), [7]);
});

test('invalid numeric keys cannot corrupt the grid or trap a probe', () => {
  const grid = new CellGrid<number>(2);
  for (const key of [NaN, Infinity, -Infinity, 0.5, 2147483648, -2147483649]) {
    grid.add(key, 1);
    assert.equal(grid.get(key), undefined);
  }
  assert.equal(grid.size, 0);
  grid.add(0, 2);
  assert.deepEqual(grid.get(0), [2]);
});
