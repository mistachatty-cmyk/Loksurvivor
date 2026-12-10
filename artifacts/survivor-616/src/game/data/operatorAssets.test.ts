import assert from 'node:assert/strict';
import test from 'node:test';
import { buildOperatorRig, generateOperatorDesign, FORGE_CATEGORIES, BODY_BUILDS } from './operatorForge';
import { clearOperatorAssets, equipOperatorAsset, recolorOperatorAsset, operatorAssetSwatch, OPERATOR_ASSET_COUNT } from './operatorAssets';

test('asset catalog exposes each slot, and stacking changes only selected assets', () => {
  assert.equal(FORGE_CATEGORIES.length, 15);
  assert.ok(OPERATOR_ASSET_COUNT > 200);
  const original = generateOperatorDesign('asset-stack');
  const clean = clearOperatorAssets(original);
  const hat = equipOperatorAsset(clean, 'headwear', 'cap');
  const top = equipOperatorAsset(hat, 'top', 'argyle');
  const colored = recolorOperatorAsset(top, 'top', 'accentBright');
  assert.equal(colored.look.headwear, hat.look.headwear);
  assert.equal(colored.look.top, 'argyle');
  assert.equal(colored.look.topColor, 'accentBright');
  assert.strictEqual(colored.body, original.body);
  assert.strictEqual(colored.palette, original.palette);
  assert.equal(equipOperatorAsset(colored, 'top', 'not-an-asset'), colored);
  assert.notDeepEqual(buildOperatorRig(clean).parts, buildOperatorRig(colored).parts);
  assert.notEqual(original.look, clean.look);
});

test('all asset choices produce bounded isolated static swatches or a bare selection across body builds', () => {
  for (const { id: build } of BODY_BUILDS) {
    const design = generateOperatorDesign('swatch:' + build, { build });
    for (const category of FORGE_CATEGORIES) for (const asset of category.ids) {
      const swatch = operatorAssetSwatch(design, category.field, asset);
      if (!swatch) continue;
      assert.ok(swatch.parts.length);
      assert.ok(swatch.pixelHeight > 0);
      assert.ok(swatch.parts.every(part => part.y >= 0 && part.w >= 1 && part.h >= 1));
      assert.deepEqual(swatch.anims.idle.frames, [{}]);
    }
  }
});

test('additional equipment is bounded, independently positioned and round-trips without mutating source', async () => {
  const { addOperatorLayer, editOperatorLayer, removeOperatorLayer, MAX_EXTRA_LAYERS } = await import('./operatorAssets');
  const { normalizeDesign, generateForgedOperator, exportForgedOperator, importForgedOperator } = await import('./operatorForge');
  const original = equipOperatorAsset(clearOperatorAssets(generateOperatorDesign('multi-stack')), 'accessory', 'chain');
  let design = addOperatorLayer(original, 'accessory', 'earring');
  design = addOperatorLayer(design, 'accessory', 'watch');
  assert.equal(design.look.accessory, 'chain');
  assert.equal(design.extraLayers?.length, 2);
  const moved = editOperatorLayer(design, 0, { x: 2, y: 1, color: 'glow' });
  assert.equal(moved.extraLayers?.[0]?.x, 2);
  assert.equal(design.extraLayers?.[0]?.x, 0);
  assert.deepEqual(moved.extraLayers?.[1], design.extraLayers?.[1]);
  assert.notDeepEqual(buildOperatorRig(moved).parts, buildOperatorRig(design).parts);
  assert.equal(removeOperatorLayer(moved, 0).extraLayers?.length, 1);
  assert.equal(clearOperatorAssets(moved).extraLayers, undefined);
  for (let i = 0; i < 9; i++) design = addOperatorLayer(design, 'back', 'relaypack');
  assert.equal(design.extraLayers?.length, MAX_EXTRA_LAYERS);
  const op = generateForgedOperator('layer-code', 'shade', new Set(), 100);
  op.design = moved;
  const restored = importForgedOperator(exportForgedOperator(op), new Set(), 100);
  assert.deepEqual(restored?.design.extraLayers, moved.extraLayers);
  const corrupt = normalizeDesign({ ...moved, extraLayers: [{slot:'accessory', asset:'earring', x:999, y:-999, color:'bad'}, {slot:'top',asset:'argyle'}, {slot:'held',asset:'toString'}] });
  assert.deepEqual(corrupt.extraLayers, [{slot:'accessory', asset:'earring', x:3, y:-3, color:'accentBright'}]);
});
