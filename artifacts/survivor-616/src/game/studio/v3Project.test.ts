import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CLIPS, DIRECTIONS, REQUIRED_FRAMES, approvalCount, approveStudioClip, approveStudioFrame, copyStudioClipToDirections, copyStudioFrameToClip, editStudioAppearance, editStudioFrame, emptyStudioFrameCount, generateBlankStudioProject, generateStudioProject, isStudioComplete, paintStudioBrush, paintStudioLine, projectFromForgedOperator, seedEmptyStudioFrames, studioErrors } from './v3Project';
import { exportForgedOperator, generateForgedOperator, importForgedOperator } from '@/game/data/operatorForge';

const options = { id: 'fixture-v3', kind: 'operator' as const, sourceId: 'starter', seed: 'fixture-seed', prompt: 'creepy winged' };

test('v3 generation is deterministic and has all eight directions and 192 frames', () => {
  const first = generateStudioProject(options);
  const second = generateStudioProject(options);
  assert.equal(first.rigFamily, 'winged');
  assert.equal(first.styleFamily, 'creepy');
  assert.deepEqual(first.views, second.views);
  assert.equal(DIRECTIONS.reduce((count, direction) => count + Object.keys(CLIPS).reduce((n, clip) => n + first.views[direction][clip as keyof typeof CLIPS].length, 0), 0), REQUIRED_FRAMES);
  assert.deepEqual(studioErrors(first), []);
  assert.equal(isStudioComplete(first), false);
});

test('each frame needs explicit review and editing revokes that review', () => {
  let project = generateStudioProject(options);
  for (const direction of DIRECTIONS) for (const clip of Object.keys(CLIPS) as (keyof typeof CLIPS)[]) {
    for (let i = 0; i < CLIPS[clip]; i++) project = approveStudioFrame(project, direction, clip, i);
  }
  assert.equal(approvalCount(project), 192);
  assert.equal(isStudioComplete(project), true);
  project = editStudioFrame(project, 'S', 'idle', 0, (frame) => { frame.layers['layer-0']!.push([0, 0, 3]); });
  assert.equal(approvalCount(project), 191);
  assert.equal(isStudioComplete(project), false);
});

test('v3 frame data remains separate from v2 Forge save shape', () => {
  const project = generateStudioProject(options);
  assert.equal(project.version, 3);
  assert.equal(project.approvalState, 'draft');
  assert.ok(project.views.S.idle[0]?.layers['layer-0']);
});

test('pixel brush paints exact XY pixels, replaces colors, erases, and clips at the map edge', () => {
  const frame = generateStudioProject(options).views.S.idle[0]!;
  frame.layers['layer-0'] = [];
  paintStudioBrush(frame, 'layer-0', 12, 9, 4);
  assert.deepEqual(frame.layers['layer-0'], [[12, 9, 4]]);
  paintStudioBrush(frame, 'layer-0', 12, 9, 6);
  assert.deepEqual(frame.layers['layer-0'], [[12, 9, 6]]);
  paintStudioBrush(frame, 'layer-0', 46, 46, 3, 8);
  assert.equal(frame.layers['layer-0']!.length, 5);
  assert.deepEqual(frame.layers['layer-0']!.slice(1), [[46, 46, 3], [47, 46, 3], [46, 47, 3], [47, 47, 3]]);
  paintStudioBrush(frame, 'layer-0', 46, 46, 0, 8, true);
  assert.deepEqual(frame.layers['layer-0'], [[12, 9, 6]]);
});

test('blank projects begin empty and need visible art before submission', () => {
  const blank = generateBlankStudioProject(options);
  for (const direction of DIRECTIONS) for (const clip of Object.keys(CLIPS) as (keyof typeof CLIPS)[]) {
    for (const frame of blank.views[direction][clip]) assert.deepEqual(frame.layers['layer-0'], []);
  }
  assert.ok(studioErrors(blank).includes('Add visible art before submitting'));
  const drawn = editStudioFrame(blank, 'S', 'idle', 0, (frame) => paintStudioBrush(frame, 'layer-0', 3, 4, 2));
  assert.ok(!studioErrors(drawn).includes('Add visible art before submitting'));
  const hidden = editStudioAppearance(drawn, (draft) => { draft.layers[0]!.visible = false; });
  assert.ok(studioErrors(hidden).includes('Add visible art before submitting'));
});

test('first-pose seeding fills only empty frames and keeps existing art, timing, and reviews', () => {
  const blank = generateBlankStudioProject(options);
  assert.equal(emptyStudioFrameCount(blank), REQUIRED_FRAMES);
  assert.equal(seedEmptyStudioFrames(blank, 'S', 'idle', 0), blank);
  let project = editStudioFrame(blank, 'S', 'idle', 0, (frame) => { frame.layers['layer-0'] = [[5, 6, 3]]; frame.offsets['layer-0'] = [1, 2]; });
  project = editStudioFrame(project, 'E', 'walk', 0, (frame) => { frame.layers['layer-0'] = [[9, 10, 4]]; frame.ms = 250; });
  project = approveStudioFrame(project, 'E', 'walk', 0);
  const filled = seedEmptyStudioFrames(project, 'S', 'idle', 0);
  assert.equal(emptyStudioFrameCount(filled), 0);
  assert.equal(filled.revision, project.revision + 1);
  assert.deepEqual(filled.views.E.walk[0], project.views.E.walk[0]);
  assert.equal(approvalCount(filled), 1);
  assert.deepEqual(filled.views.N.death[7]!.layers['layer-0'], [[5, 6, 3]]);
  assert.deepEqual(filled.views.N.death[7]!.offsets['layer-0'], [1, 2]);
  filled.views.N.death[7]!.layers['layer-0']!.push([8, 8, 2]);
  assert.deepEqual(filled.views.S.idle[0]!.layers['layer-0'], [[5, 6, 3]]);
  assert.equal(seedEmptyStudioFrames(filled, 'S', 'idle', 0), filled);
});

test('interpolated strokes leave no gaps and palette changes revoke all approvals', () => {
  const frame = generateBlankStudioProject(options).views.S.idle[0]!;
  paintStudioLine(frame, 'layer-0', 2, 2, 8, 2, 3);
  assert.deepEqual(frame.layers['layer-0']!.map(([x, y]) => [x, y]), [[2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [7, 2], [8, 2]]);
  paintStudioLine(frame, 'layer-0', 2, 2, 8, 2, 3, 1, true);
  assert.deepEqual(frame.layers['layer-0'], []);
  const approved = approveStudioClip(generateStudioProject(options), 'S', 'idle');
  assert.equal(approvalCount(approved), CLIPS.idle);
  const recolored = editStudioAppearance(approved, (draft) => { draft.palette[3] = '#123456'; });
  assert.equal(recolored.palette[3], '#123456');
  assert.equal(approvalCount(recolored), 0);
  assert.equal(approvalCount(approved), CLIPS.idle);
});

test('copying a clip replaces seven directions, clears copied reviews, and keeps frames independent', () => {
  let project = generateStudioProject(options);
  project = editStudioFrame(project, 'S', 'idle', 0, (frame) => { frame.layers['layer-0'] = [[4, 5, 7]]; });
  project = approveStudioFrame(project, 'S', 'idle', 0);
  project = approveStudioFrame(project, 'E', 'idle', 1);
  const source = structuredClone(project.views.S.idle);
  const revision = project.revision;

  const copied = copyStudioClipToDirections(project, 'S', 'idle');

  assert.equal(copied.revision, revision + 1);
  assert.equal(copied.approvalState, 'draft');
  assert.deepEqual(copied.views.S.idle, source);
  for (const direction of DIRECTIONS.filter((value) => value !== 'S')) {
    assert.deepEqual(copied.views[direction].idle.map(({ ms, layers, offsets, rotations }) => ({ ms, layers, offsets, rotations })), source.map(({ ms, layers, offsets, rotations }) => ({ ms, layers, offsets, rotations })));
    assert.ok(copied.views[direction].idle.every((frame) => !frame.approved));
  }
  copied.views.E.idle[0]!.layers['layer-0']!.push([6, 7, 8]);
  assert.equal(copied.views.S.idle[0]!.layers['layer-0']!.some(([x, y]) => x === 6 && y === 7), false);
  assert.equal(project.views.E.idle[1]!.approved, true);
});

test('copying a frame pose updates the other clip frames and preserves their timing', () => {
  let project = generateStudioProject(options);
  project = editStudioFrame(project, 'S', 'walk', 2, (frame) => {
    frame.layers['layer-0'] = [[8, 9, 4]];
    frame.offsets['layer-0'] = [2, -1];
    frame.rotations = { 'layer-0': 15 };
  });
  project = approveStudioFrame(project, 'S', 'walk', 0);
  project = editStudioFrame(project, 'S', 'walk', 4, (frame) => { frame.ms = 210; });
  const sourceBefore = structuredClone(project.views.S.walk[2]);
  const revision = project.revision;

  const copied = copyStudioFrameToClip(project, 'S', 'walk', 2);

  assert.equal(copied.revision, revision + 1);
  assert.equal(copied.approvalState, 'draft');
  assert.deepEqual(copied.views.S.walk[2], sourceBefore);
  for (const [index, frame] of copied.views.S.walk.entries()) {
    if (index === 2) continue;
    assert.equal(frame.ms, index === 4 ? 210 : 130);
    assert.equal(frame.approved, false);
    assert.deepEqual(frame.layers, sourceBefore.layers);
    assert.deepEqual(frame.offsets, sourceBefore.offsets);
    assert.deepEqual(frame.rotations, sourceBefore.rotations);
  }
  copied.views.S.walk[0]!.layers['layer-0']!.push([10, 11, 3]);
  assert.equal(copied.views.S.walk[2]!.layers['layer-0']!.some(([x, y]) => x === 10 && y === 11), false);
  assert.equal(project.views.S.walk[0]!.approved, true);
});

test('FORGE1 import remains valid and copying to v3 preserves the legacy record', () => {
  const legacy = generateForgedOperator('v2-fixture', 'shade', new Set(), 100);
  const shared = exportForgedOperator(legacy);
  const imported = importForgedOperator(shared, new Set(), 101);
  assert.ok(imported);
  const before = structuredClone(imported);
  const project = projectFromForgedOperator(imported, 'new-v3-id');
  assert.equal(project.sourceId, 'shade');
  assert.equal(project.name, imported.name);
  assert.equal(project.palette[3], imported.design.palette.body);
  assert.equal(project.approvalState, 'draft');
  assert.deepEqual(imported, before);
});

test('new Studio poses distinguish left, right, front, diagonal and rear directions', () => {
  const p = generateStudioProject({ ...options, rigFamily: 'humanoid' });
  const head = (direction: typeof DIRECTIONS[number]) => p.views[direction].idle[0]!.layers['layer-1'];
  assert.notDeepEqual(head('W'), head('E'));
  assert.notDeepEqual(head('SE'), head('E'));
  assert.notDeepEqual(head('S'), head('N'));
  assert.notDeepEqual(head('NW'), head('NE'));
  assert.deepEqual(studioErrors(p), []);
});

test('Forge imports preserve actual V1/V2 shapes, every source color and leave drafts unapproved', () => {
  const detailed = generateForgedOperator('import-shapes', 'shade', new Set(), 100);
  detailed.design.style = 'detailed';
  detailed.design.look.top = 'argyle';
  const classic = structuredClone(detailed);
  classic.design.style = 'classic';
  const a = projectFromForgedOperator(classic, 'classic-draft');
  const b = projectFromForgedOperator(detailed, 'detailed-draft');
  assert.equal(b.rigFamily, 'humanoid');
  assert.notDeepEqual(a.views.S.idle[0]!.layers['layer-0'], b.views.S.idle[0]!.layers['layer-0']);
  assert.equal(b.palette[6], detailed.design.palette.accentBright);
  assert.equal(b.layers[0]!.name, 'Imported rig');
  assert.equal(approvalCount(b), 0);
  assert.deepEqual(studioErrors(b), []);
});

test('layered assets retain the same visible original rig, independent depth bands and motion timing', async () => {
  const { projectFromOperatorStack } = await import('./v3Project');
  const op = generateForgedOperator('studio-stack', 'shade', new Set(), 100);
  op.design.motion = 'caster';
  op.design.look.top = 'argyle';
  const before = structuredClone(op);
  const flat = projectFromForgedOperator(op, 'flat');
  const layered = projectFromOperatorStack(op.design, { id: 'layered', name: op.name, sourceId: op.kitId, seed: op.id });
  assert.ok(layered.layers.length > 5 && layered.layers.length <= 16);
  assert.ok(layered.layers.some(layer => layer.name === 'Torso & clothing'));
  assert.equal(layered.views.E.attack.reduce((total, frame) => total + frame.ms, 0), 280);
  const compose = (project: typeof layered, frame: typeof layered.views.S.idle[number]) => {
    const out = new Map<number, number>();
    for (const layer of project.layers) for (const [x, y, c] of frame.layers[layer.id] ?? []) out.set(y * 48 + x, c);
    return [...out].sort(([a], [b]) => a - b);
  };
  for (const direction of DIRECTIONS) for (const clip of Object.keys(CLIPS) as (keyof typeof CLIPS)[]) {
    for (let i = 0; i < CLIPS[clip]; i++) {
      assert.deepEqual(compose(layered, layered.views[direction][clip][i]!), compose(flat, flat.views[direction][clip][i]!));
    }
  }
  assert.equal(approvalCount(layered), 0);
  assert.deepEqual(studioErrors(layered), []);
  assert.deepEqual(op, before);
});

test('extra equipment exports into named editable layers without exceeding the Studio budget or changing visible pixels', async () => {
  const { generateForgedOperator } = await import('@/game/data/operatorForge');
  const { addOperatorLayer, clearOperatorAssets, equipOperatorAsset } = await import('@/game/data/operatorAssets');
  const { projectFromOperatorStack, projectFromForgedOperator, studioErrors } = await import('./v3Project');
  const op = generateForgedOperator('extra-layers', 'shade', new Set(), 100);
  op.design = clearOperatorAssets(op.design);
  op.design = equipOperatorAsset(op.design, 'accessory', 'chain');
  op.design = addOperatorLayer(op.design, 'accessory', 'earring');
  op.design = addOperatorLayer(op.design, 'accessory', 'watch');
  op.design = addOperatorLayer(op.design, 'back', 'relaypack');
  op.design = addOperatorLayer(op.design, 'held', 'tuningfork');
  op.design.motion = 'staff';
  op.design.heldHand = 'left';
  op.design = equipOperatorAsset(op.design, 'held', 'wardstaff');
  op.design = equipOperatorAsset(op.design, 'back', 'cape');
  const project = projectFromOperatorStack(op.design, { id:'stacked', sourceId:op.kitId, name:op.name, seed:op.id });
  const flat = projectFromForgedOperator(op, 'flat-stack');
  assert.ok(project.layers.length <= 16);
  assert.ok(project.layers.some(layer => layer.name.includes('earring')));
  assert.deepEqual(studioErrors(project), []);
  for (const dir of DIRECTIONS) for (const clip of Object.keys(CLIPS) as (keyof typeof CLIPS)[]) {
    for (let i = 0; i < CLIPS[clip]; i++) {
      const pixels = new Map<number, number>();
      for (const layer of project.layers) for (const [x, y, color] of project.views[dir][clip][i]!.layers[layer.id] ?? []) pixels.set(y * 48 + x, color);
      assert.deepEqual(pixels, new Map(flat.views[dir][clip][i]!.layers['layer-0']!.map(([x, y, color]) => [y * 48 + x, color])));
    }
  }
});
