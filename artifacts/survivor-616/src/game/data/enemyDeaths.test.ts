import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEATH_STYLES, pickDeathStyle, weaponDeathStyles } from './enemyDeaths';
import { WEAPONS } from './weapons';

test('every weapon maps to real styles', () => {
  for (const weapon of WEAPONS) {
    const pool = weaponDeathStyles(weapon.id);
    assert.ok(pool.length > 0 && pool.every((s) => s in DEATH_STYLES), weapon.id);
  }
});

test('enough bee hits swarm the enemy, apart from the rare encore', () => {
  const seen = new Set(Array.from({ length: 2000 }, (_, i) => pickDeathStyle('bee-line', 5, i)));
  assert.deepEqual([...seen].sort(), ['bees', 'encore']);
});

test('the same enemy always dies the same way', () => {
  assert.equal(pickDeathStyle('tesla-coil', 0, 77), pickDeathStyle('tesla-coil', 0, 77));
});

test('evolved weapons keep their family and words match whole', () => {
  assert.deepEqual(weaponDeathStyles('firewall-last-bar'), weaponDeathStyles('firewall-verse'));
  assert.ok(!weaponDeathStyles('dom-tree-slicer').includes('shatter'));
  assert.ok(!weaponDeathStyles('rift-lattice').includes('shatter'));
});
