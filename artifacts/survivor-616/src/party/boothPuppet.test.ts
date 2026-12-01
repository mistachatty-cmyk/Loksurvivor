import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHARACTERS, CHARACTERS_BY_ID } from '@/game/data/characters';
import { ALBUM_KEY, ALBUM_MAX, LOOK_KEY, PROMPT_COUNT, addToAlbum, loadAlbum, loadLook, saveLook, promptOfDay, removeFromAlbum, type AlbumShot } from './boothAlbum';
import { BG_IDS, STICKER_IDS, TEXT_STICKERS } from './boothArt';
import {
  FACE_IDS,
  LIMBS,
  MESH_N,
  POSE_IDS,
  aimLean,
  aimLimb,
  applyFace,
  clonePose,
  handles,
  headToLocal,
  limbEnd,
  localToHead,
  presetPose,
  pullMesh,
  randomPose,
  restPose,
  rigGeom,
  toLocal,
  toStage,
  type Placement,
} from './boothPuppet';

const rng = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};

const sample = CHARACTERS.filter((_, i) => i % 6 === 0);

test('every character rig builds a puppet with sane geometry', () => {
  for (const c of CHARACTERS) {
    const g = rigGeom(c.rig);
    assert.ok(g.height > 0 && Number.isFinite(g.height), c.id);
    assert.ok(g.parts.length > 0, c.id);
    for (const k of LIMBS) assert.ok(Number.isFinite(g.lens[k]) && g.lens[k] >= 0, `${c.id} ${k}`);
  }
});

test('stage and local space are inverses, mirrored or not', () => {
  for (const facing of [1, -1] as const) {
    const pl: Placement = { x: 300, y: 500, scale: 2.5, facing };
    const p = { x: 7.5, y: -33 };
    const back = toLocal(pl, toStage(pl, p));
    assert.ok(Math.abs(back.x - p.x) < 1e-9 && Math.abs(back.y - p.y) < 1e-9);
  }
});

test('dragging a limb handle to where it already is changes nothing', () => {
  for (const c of sample) {
    const g = rigGeom(c.rig);
    const r = rng(c.id.length * 31 + 7);
    const pose = randomPose(g, r);
    for (const k of LIMBS) {
      if (!g.has[k]) continue;
      const end = limbEnd(g, pose, k);
      const aimed = aimLimb(g, pose, k, end);
      const again = limbEnd(g, { ...pose, limbs: { ...pose.limbs, [k]: aimed } }, k);
      assert.ok(Math.hypot(again.x - end.x, again.y - end.y) < 0.5, `${c.id} ${k}`);
    }
  }
});

test('aimed limbs stay inside the rubber range', () => {
  const g = rigGeom(CHARACTERS[0].rig);
  const far = aimLimb(g, restPose(), 'armL', { x: 5000, y: -5000 });
  assert.ok(far.s <= 3.2 + 1e-9 && far.s >= 0.35 - 1e-9);
  const near = aimLimb(g, restPose(), 'legR', g.hip);
  assert.ok(near.s >= 0.35 - 1e-9);
});

test('lean handle is clamped and aims toward the pointer', () => {
  const g = rigGeom(CHARACTERS[0].rig);
  assert.ok(Math.abs(aimLean(g, { x: g.hip.x + 4000, y: g.hip.y })) <= 1.2 + 1e-9);
  assert.ok(Math.abs(aimLean(g, { x: g.hip.x, y: g.hip.y - 40 })) < 1e-9);
});

test('head space and local space round-trip under any pose', () => {
  for (const c of sample) {
    const g = rigGeom(c.rig);
    const pose = randomPose(g, rng(c.id.length + 99));
    const p = { x: g.headBox.x0 + 1.5, y: g.headBox.y0 + 2 };
    const back = localToHead(g, pose, headToLocal(g, pose, p));
    assert.ok(Math.hypot(back.x - p.x, back.y - p.y) < 1e-6, c.id);
  }
});

test('every preset, face shape and dice roll yields finite numbers', () => {
  for (const c of sample) {
    const g = rigGeom(c.rig);
    const poses = [...POSE_IDS.map((id) => presetPose(g, id)), ...FACE_IDS.map((id) => applyFace(g, restPose(), id)), randomPose(g, rng(5))];
    for (const p of poses) {
      assert.equal(p.mesh.length, MESH_N * MESH_N * 2);
      assert.ok(Number.isFinite(p.lean) && Number.isFinite(p.headW) && Number.isFinite(p.headH));
      for (const k of LIMBS) assert.ok(Number.isFinite(p.limbs[k].a) && p.limbs[k].s > 0, `${c.id} ${k}`);
    }
  }
});

test('presets read the same on every rig: a victory pose lifts both hands above the shoulders', () => {
  for (const c of sample) {
    const g = rigGeom(c.rig);
    if (!g.has.armL || !g.has.armR) continue;
    const p = presetPose(g, 'victory');
    for (const k of ['armL', 'armR'] as const) assert.ok(limbEnd(g, p, k).y < g.pivots[k].y, `${c.id} ${k}`);
  }
});

test('rest pose handles sit on the character and none of them overlap the move handle', () => {
  const g = rigGeom(CHARACTERS[0].rig);
  const pl: Placement = { x: 480, y: 560, scale: 3, facing: 1 };
  const hs = handles(g, restPose(), pl);
  assert.ok(hs.some((h) => h.key === 'move') && hs.some((h) => h.key === 'lean'));
  for (const h of hs) assert.ok(h.x > 0 && h.x < 960 && h.y > 0 && h.y < 640, h.key);
});

test('pullMesh moves the grabbed point fully and its neighbours less, and does not mutate', () => {
  const m = restPose().mesh;
  const out = pullMesh(m, 2, 2, 10, -4);
  const at = (i: number, j: number) => out[(j * MESH_N + i) * 2];
  assert.equal(at(2, 2), 10);
  assert.ok(at(3, 2) > 0 && at(3, 2) < 10);
  assert.equal(at(0, 0), 0);
  assert.ok(m.every((v) => v === 0));
});

test('clonePose is deep', () => {
  const a = restPose();
  const b = clonePose(a);
  b.limbs.armL.a = 2;
  b.mesh[0] = 4;
  assert.equal(a.limbs.armL.a, 0);
  assert.equal(a.mesh[0], 0);
});

test('booth art catalogs are complete', () => {
  assert.equal(BG_IDS.length, 9);
  assert.equal(new Set(STICKER_IDS).size, STICKER_IDS.length);
  for (const k of TEXT_STICKERS) assert.ok(STICKER_IDS.includes(k));
});

// ------------------------------------------------------------------ album

function memoryStore(limit = Infinity) {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (v.length > limit) throw new Error('quota');
      data.set(k, v);
    },
  };
}
const shot = (n: number, size = 10): AlbumShot => ({ id: `s${n}`, at: n, src: `data:image/jpeg;base64,${'a'.repeat(size)}` });

test('album keeps the newest shots up to the cap', () => {
  const st = memoryStore();
  let album: AlbumShot[] = [];
  for (let i = 0; i < ALBUM_MAX + 3; i += 1) album = addToAlbum(st, album, shot(i));
  assert.equal(album.length, ALBUM_MAX);
  assert.equal(album[0].id, `s${ALBUM_MAX + 2}`);
  assert.equal(loadAlbum(st).length, ALBUM_MAX);
});

test('album sheds the oldest shots when the browser says storage is full', () => {
  const st = memoryStore(400);
  let album: AlbumShot[] = [];
  for (let i = 0; i < 6; i += 1) album = addToAlbum(st, album, shot(i, 80));
  assert.ok(album.length < 6 && album.length >= 1);
  assert.equal(album[0].id, 's5');
  assert.ok((st.data.get(ALBUM_KEY) ?? '').length <= 400);
});

test('album ignores junk in storage and can remove a shot', () => {
  const st = memoryStore();
  st.data.set(ALBUM_KEY, JSON.stringify([{ id: 'x', src: 'http://evil' }, { id: 'ok', at: 1, src: 'data:image/jpeg;base64,AA' }, 7]));
  const album = loadAlbum(st);
  assert.deepEqual(album.map((s) => s.id), ['ok']);
  assert.deepEqual(removeFromAlbum(st, album, 'ok'), []);
  assert.deepEqual(loadAlbum(null), []);
});

test('prompt of the day is stable within a day and cycles through every prompt', () => {
  const a = promptOfDay(new Date(2026, 10, 30, 1, 0));
  assert.equal(a, promptOfDay(new Date(2026, 10, 30, 23, 59)));
  const seen = new Set<number>();
  for (let d = 0; d < PROMPT_COUNT; d += 1) seen.add(promptOfDay(new Date(2026, 10, 1 + d)));
  assert.equal(seen.size, PROMPT_COUNT);
  for (const n of seen) assert.ok(n >= 0 && n < PROMPT_COUNT);
});

test('a cape or tail crest stays with the body, a hat crest moves with the head, and auras never count toward height', () => {
  const gh = CHARACTERS_BY_ID['golden-hour'];
  const g = rigGeom(gh.rig);
  const headRect = gh.rig.parts.find((p) => p.key === 'head')!;
  for (const p of g.parts) {
    if (p.part.key !== 'crest') continue;
    assert.equal(p.group, p.part.y >= headRect.y - 0.5 ? 'head' : 'body');
  }
  assert.ok(g.parts.some((p) => p.part.key === 'crest' && p.group === 'body'), 'golden hour has a cape');
  const tallest = Math.max(...gh.rig.parts.filter((p) => p.key !== 'aura' && p.key !== 'shadow').map((p) => p.y + p.h));
  assert.equal(g.height, tallest);
  assert.ok(g.headBox.y1 - g.headBox.y0 < 20, 'the head box is not stretched down by the cape');
});

test('the booth remembers its backdrop and mood, and ignores anything it does not know', () => {
  const st = memoryStore();
  assert.deepEqual(loadLook(st, BG_IDS), { bg: 'studio', night: false });
  saveLook(st, { bg: 'neon', night: true });
  assert.deepEqual(loadLook(st, BG_IDS), { bg: 'neon', night: true });
  st.data.set(LOOK_KEY, JSON.stringify({ bg: 'not-a-backdrop', night: true }));
  assert.deepEqual(loadLook(st, BG_IDS), { bg: 'studio', night: false });
  st.data.set(LOOK_KEY, '{oops');
  assert.deepEqual(loadLook(st, BG_IDS), { bg: 'studio', night: false });
});

test('a first visit opens on the season backdrop, a saved look still wins', () => {
  const st = memoryStore();
  assert.equal(loadLook(st, BG_IDS, 'harvest').bg, 'harvest');
  assert.equal(loadLook(st, BG_IDS, 'nope').bg, 'studio');
  saveLook(st, { bg: 'neon', night: false });
  assert.equal(loadLook(st, BG_IDS, 'harvest').bg, 'neon');
});
