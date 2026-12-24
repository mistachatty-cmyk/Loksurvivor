import { blobRig, humanoidRig } from '@/game/sprites/rigs';
import type { AmbientKindDef, SpriteRig } from '@/game/types';

/**
 * Background life that reacts to the player without being part of combat --
 * civilians scatter, cats sit until disturbed. Enemies can hurt and
 * kill them (except in a Safe Haven); they never block anything.
 */
/** Squat frog: raised eyes, pale belly and throat, folded hind legs, webbed front feet. */
const frogRig: SpriteRig = {
  ...blobRig({ height: 9, width: 11 }),
  pixelHeight: 10,
  parts: [
    { key: 'legL', x: -8, y: 0, w: 5, h: 4, color: 'bodyDark', z: 1 },
    { key: 'legR', x: 3, y: 0, w: 5, h: 4, color: 'bodyDark', z: 1 },
    { key: 'legL', x: -9, y: 0, w: 4, h: 1, color: 'accent', z: 2 },
    { key: 'legR', x: 5, y: 0, w: 4, h: 1, color: 'accent', z: 2 },
    { key: 'torso', x: -5, y: 1, w: 10, h: 5, color: 'body', z: 3 },
    { key: 'torso', x: -3, y: 1, w: 6, h: 3, color: 'accentBright', z: 4 },
    { key: 'torso', x: -4, y: 5, w: 2, h: 1, color: 'accent', z: 5 },
    { key: 'armL', x: -4, y: 0, w: 2, h: 3, color: 'body', z: 6 },
    { key: 'armR', x: 2, y: 0, w: 2, h: 3, color: 'body', z: 6 },
    { key: 'head', x: -5, y: 6, w: 10, h: 2, color: 'body', z: 5 },
    { key: 'face', x: -4, y: 6, w: 8, h: 1, color: 'ink', z: 6 },
    { key: 'eyes', x: -5, y: 8, w: 3, h: 3, color: 'body', z: 6 },
    { key: 'eyes', x: 2, y: 8, w: 3, h: 3, color: 'body', z: 6 },
    { key: 'eyes', x: -4, y: 9, w: 2, h: 2, color: 'glow', z: 7 },
    { key: 'eyes', x: 3, y: 9, w: 2, h: 2, color: 'glow', z: 7 },
    { key: 'eyes', x: -3, y: 9, w: 1, h: 1, color: 'ink', z: 8 },
    { key: 'eyes', x: 3, y: 9, w: 1, h: 1, color: 'ink', z: 8 },
  ],
};

/** Side-on cat: ears, slit eyes, striped back, raised tail. */
const catRig: SpriteRig = {
  ...blobRig({ height: 9, width: 10 }),
  pixelHeight: 15,
  parts: [
    { key: 'legL', x: -4, y: 0, w: 2, h: 3, color: 'bodyDark', z: 1 },
    { key: 'legR', x: 2, y: 0, w: 2, h: 3, color: 'bodyDark', z: 1 },
    { key: 'legL', x: -2, y: 0, w: 2, h: 3, color: 'body', z: 4 },
    { key: 'legR', x: 0, y: 0, w: 2, h: 3, color: 'body', z: 4 },
    { key: 'crest', x: -8, y: 3, w: 2, h: 5, color: 'body', z: 1 },
    { key: 'crest', x: -8, y: 8, w: 3, h: 2, color: 'accentBright', z: 2 },
    { key: 'torso', x: -6, y: 2, w: 10, h: 5, color: 'body', z: 2 },
    { key: 'torso', x: -4, y: 6, w: 2, h: 1, color: 'accent', z: 3 },
    { key: 'torso', x: -1, y: 6, w: 2, h: 1, color: 'accent', z: 3 },
    { key: 'torso', x: -1, y: 2, w: 4, h: 2, color: 'accentBright', z: 3 },
    { key: 'head', x: 0, y: 6, w: 8, h: 6, color: 'body', z: 5 },
    { key: 'head', x: 0, y: 12, w: 2, h: 3, color: 'body', z: 5 },
    { key: 'head', x: 6, y: 12, w: 2, h: 3, color: 'body', z: 5 },
    { key: 'head', x: 1, y: 12, w: 1, h: 1, color: 'skin', z: 6 },
    { key: 'head', x: 6, y: 12, w: 1, h: 1, color: 'skin', z: 6 },
    { key: 'face', x: 2, y: 6, w: 5, h: 2, color: 'accentBright', z: 6 },
    { key: 'face', x: 4, y: 7, w: 1, h: 1, color: 'ink', z: 7 },
    { key: 'eyes', x: 1, y: 9, w: 2, h: 2, color: 'glow', z: 7 },
    { key: 'eyes', x: 5, y: 9, w: 2, h: 2, color: 'glow', z: 7 },
    { key: 'eyes', x: 2, y: 9, w: 1, h: 2, color: 'ink', z: 8 },
    { key: 'eyes', x: 5, y: 9, w: 1, h: 2, color: 'ink', z: 8 },
  ],
};

/** Bubble duck: bill, folded wing, tail tuft and two trailing bubbles. */
const duckRig: SpriteRig = {
  ...blobRig({ height: 9, width: 11 }),
  pixelHeight: 15,
  parts: [
    { key: 'legL', x: -3, y: 0, w: 3, h: 2, color: 'accent', z: 1 },
    { key: 'legR', x: 1, y: 0, w: 3, h: 2, color: 'accent', z: 1 },
    { key: 'torso', x: -6, y: 2, w: 11, h: 6, color: 'body', z: 2 },
    { key: 'torso', x: -4, y: 2, w: 8, h: 2, color: 'accentBright', z: 3 },
    { key: 'crest', x: -8, y: 6, w: 3, h: 3, color: 'body', z: 2 },
    { key: 'armL', x: -4, y: 4, w: 6, h: 3, color: 'bodyDark', z: 4 },
    { key: 'armL', x: -5, y: 5, w: 2, h: 2, color: 'glow', z: 5 },
    { key: 'head', x: 0, y: 8, w: 6, h: 6, color: 'body', z: 4 },
    { key: 'head', x: 1, y: 14, w: 3, h: 1, color: 'glow', z: 5 },
    { key: 'face', x: 5, y: 9, w: 4, h: 2, color: 'accent', z: 6 },
    { key: 'face', x: 5, y: 9, w: 4, h: 1, color: 'ink', z: 5 },
    { key: 'eyes', x: 3, y: 11, w: 2, h: 2, color: 'ink', z: 6 },
    { key: 'eyes', x: 3, y: 12, w: 1, h: 1, color: 'accentBright', z: 7 },
    { key: 'aura', x: -5, y: 9, w: 1, h: 1, color: 'glow', z: 3 },
    { key: 'aura', x: -7, y: 11, w: 2, h: 2, color: 'glow', z: 3 },
  ],
};

export const AMBIENT_KINDS: AmbientKindDef[] = [
  {
    id: 'frog',
    name: 'Frog',
    palette: {
      ink: '#08160c', body: '#4ade80', bodyDark: '#15803d', accent: '#166534',
      accentBright: '#ecfccb', skin: '#4ade80', glow: '#fde047',
    },
    rig: frogRig,
    speed: 14,
    fleeSpeedMult: 3.6,
    fleeRadius: 55,
  },
  {
    id: 'civilian',
    name: 'Civilian',
    palette: {
      ink: '#0d0d10', body: '#6b7280', bodyDark: '#374151', accent: '#9ca3af',
      accentBright: '#e5e7eb', skin: '#a8785a', glow: '#9ca3af',
    },
    rig: humanoidRig({ height: 17, width: 8 }),
    speed: 18,
    fleeSpeedMult: 3.2,
    fleeRadius: 90,
  },
  {
    id: 'cat',
    name: 'Cat',
    palette: {
      ink: '#0d0d10', body: '#d97706', bodyDark: '#92400e', accent: '#7c2d12',
      accentBright: '#fef3c7', skin: '#fb7185', glow: '#bef264',
    },
    rig: catRig,
    speed: 12,
    fleeSpeedMult: 4.5,
    fleeRadius: 60,
  },
  {
    id: 'bubble-duck',
    name: 'Bubble Duck',
    palette: {
      ink: '#0a1a26', body: '#7dd3fc', bodyDark: '#0369a1', accent: '#fde68a',
      accentBright: '#fffbeb', skin: '#38bdf8', glow: '#bae6fd',
    },
    rig: duckRig,
    speed: 22,
    fleeSpeedMult: 3.0,
    fleeRadius: 70,
  },
  {
    id: 'drifting-bubble',
    name: 'Drifting Bubble',
    palette: {
      ink: '#0c1c2a', body: '#a5d8ff', bodyDark: '#5eb1ef', accent: '#e0f7ff',
      accentBright: '#ffffff', skin: '#a5d8ff', glow: '#cdefff',
    },
    rig: blobRig({ height: 9, width: 9 }),
    speed: 10,
    fleeSpeedMult: 1.4,
    fleeRadius: 40,
  },
];

export const AMBIENT_KINDS_BY_ID: Record<string, AmbientKindDef> = Object.fromEntries(
  AMBIENT_KINDS.map((k) => [k.id, k]),
);

export function getAmbientKind(id: string): AmbientKindDef {
  const found = AMBIENT_KINDS_BY_ID[id];
  if (!found) {
    throw new Error(`Unknown ambient kind: ${id}`);
  }
  return found;
}
