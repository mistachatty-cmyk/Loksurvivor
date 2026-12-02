import { useEffect, useRef } from 'react';
import { useT, type MessageKey } from '@/lib/i18n';
import { BACKDROP_SCENES, createMusicBackdrop, type BackdropSceneId } from './backdropEngine';
import { themeAccent } from './MusicBackdrop';
import { BACKDROP_REACT_LEVELS, backdropOnPref, backdropReactPref, backdropScenePref, type BackdropReact } from './backdropPrefs';

const ON = 'border-fuchsia-300/60 bg-fuchsia-400/15 text-fuchsia-100';
const OFF = 'border-border bg-background text-muted-foreground hover:border-fuchsia-300/60 hover:text-white';
const CHIP =
  'min-h-11 border px-3 py-2 font-mono text-[11px] font-bold uppercase tracking-widest transition-colors active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-fuchsia-300 disabled:opacity-40';

const SCENE_NAME: Record<BackdropSceneId, MessageKey> = {
  skyline: 'backdrop.scene.skyline',
  grid: 'backdrop.scene.grid',
  aurora: 'backdrop.scene.aurora',
  swarm: 'backdrop.scene.swarm',
};
const SCENE_HELP: Record<BackdropSceneId, MessageKey> = {
  skyline: 'backdrop.scene.skyline.help',
  grid: 'backdrop.scene.grid.help',
  aurora: 'backdrop.scene.aurora.help',
  swarm: 'backdrop.scene.swarm.help',
};
const REACT_NAME: Record<BackdropReact, MessageKey> = {
  full: 'backdrop.react.full',
  gentle: 'backdrop.react.gentle',
  still: 'backdrop.react.still',
};

/** A small live preview of one scene, idling on its own breath (no music needed). */
function ScenePreview({ scene }: { scene: BackdropSceneId }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const reduce = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const h = createMusicBackdrop(ref.current, { scene, reactivity: 0, reducedMotion: reduce, powerSave: true, accent: themeAccent() });
    return () => h.destroy();
  }, [scene]);
  return <canvas ref={ref} aria-hidden="true" className="block aspect-video w-full" />;
}

/** Settings > Audio and atmosphere > Music backdrop. */
export function BackdropSetting() {
  const t = useT();
  const on = backdropOnPref.use();
  const scene = backdropScenePref.use();
  const react = backdropReactPref.use();

  return (
    <div className="mt-3 border border-border/70 bg-background/50 p-4" data-testid="section-backdrop-settings">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="text-sm font-black uppercase tracking-wide text-white">{t('backdrop.title')}</h3>
          <p className="mt-1 max-w-xl text-sm leading-relaxed text-muted-foreground">{t('backdrop.description')}</p>
        </div>
        <button type="button" onClick={() => backdropOnPref.set(!on)} aria-pressed={on} className={`shrink-0 ${CHIP} ${on ? ON : OFF}`} data-testid="button-toggle-backdrop">
          {on ? t('settings.worldSound.on') : t('settings.worldSound.off')}
        </button>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2" role="radiogroup" aria-label={t('backdrop.pick')}>
        {BACKDROP_SCENES.map((id) => {
          const picked = scene === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={picked}
              disabled={!on}
              onClick={() => backdropScenePref.set(id)}
              className={`group overflow-hidden border text-left transition-all active:scale-[0.99] focus-visible:outline focus-visible:outline-2 focus-visible:outline-fuchsia-300 disabled:opacity-40 ${
                picked ? 'border-fuchsia-300 shadow-[0_0_24px_-6px_rgba(232,121,249,0.6)]' : 'border-border hover:border-fuchsia-300/60'
              }`}
              data-testid={`backdrop-scene-${id}`}
            >
              <ScenePreview scene={id} />
              <span className="block p-3">
                <span className={`block text-sm font-black uppercase tracking-wide ${picked ? 'text-fuchsia-100' : 'text-white'}`}>{t(SCENE_NAME[id])}</span>
                <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{t(SCENE_HELP[id])}</span>
              </span>
            </button>
          );
        })}
      </div>

      <h4 className="mt-4 text-xs font-black uppercase tracking-widest text-white">{t('backdrop.react')}</h4>
      <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={t('backdrop.react')}>
        {BACKDROP_REACT_LEVELS.map((level) => (
          <button key={level} type="button" disabled={!on} aria-pressed={react === level} onClick={() => backdropReactPref.set(level)} className={`${CHIP} ${react === level ? ON : OFF}`} data-testid={`backdrop-react-${level}`}>
            {t(REACT_NAME[level])}
          </button>
        ))}
      </div>
    </div>
  );
}
