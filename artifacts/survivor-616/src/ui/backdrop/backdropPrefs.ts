/**
 * Music backdrop settings, device-local and live (every screen follows a change at once).
 * On by default, like the owner asked: the pages behind the menus should breathe with the music.
 */
import { createPref } from '@/lib/devicePref';
import { BACKDROP_SCENES, type BackdropSceneId } from './backdropEngine';

export type BackdropReact = 'full' | 'gentle' | 'still';
export const BACKDROP_REACT_LEVELS: readonly BackdropReact[] = ['full', 'gentle', 'still'];
export const REACTIVITY: Record<BackdropReact, number> = { full: 1, gentle: 0.5, still: 0 };

export const backdropOnPref = createPref<boolean>('survivor616.backdrop.on.v1', true);
export const backdropScenePref = createPref<BackdropSceneId>('survivor616.backdrop.scene.v1', 'skyline', (raw): raw is BackdropSceneId =>
  (BACKDROP_SCENES as readonly string[]).includes(raw),
);
export const backdropReactPref = createPref<BackdropReact>('survivor616.backdrop.react.v1', 'full', (raw): raw is BackdropReact =>
  (BACKDROP_REACT_LEVELS as readonly string[]).includes(raw),
);

/** Screens that draw their own full-screen world: the backdrop sleeps behind them. */
export const BACKDROP_HIDDEN_SCREENS: readonly string[] = [
  'run',
  'arena',
  'crew-run',
  'weapon-training-arena',
  'lok-party',
  'jukebox',
  'photosensitivity-notice',
];

export function backdropVisibleOn(screenName: string): boolean {
  return !BACKDROP_HIDDEN_SCREENS.includes(screenName);
}
