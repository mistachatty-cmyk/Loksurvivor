import { useEffect, useRef } from 'react';
import { beatBus } from '@/game/audio/beatBus';
import { useSavingPower } from '@/lib/powerSaver';
import { createMusicBackdrop, type BackdropHandle } from './backdropEngine';
import { REACTIVITY, backdropOnPref, backdropReactPref, backdropScenePref } from './backdropPrefs';

/** Reads the theme's `--primary` (an "h s% l%" triple) as RGB, so every UI theme recolours the backdrop. */
export function themeAccent(): [number, number, number] | undefined {
  try {
    const raw = getComputedStyle(document.querySelector('[data-ui-theme]') ?? document.documentElement).getPropertyValue('--primary').trim();
    const m = raw.match(/([\d.]+)\s+([\d.]+)%\s+([\d.]+)%/);
    if (!m) return undefined;
    const h = Number(m[1]) / 360;
    const s = Number(m[2]) / 100;
    const l = Number(m[3]) / 100;
    const f = (n: number) => {
      const k = (n + h * 12) % 12;
      return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
    };
    return [f(0), f(8), f(4)];
  } catch {
    return undefined;
  }
}

function reducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/**
 * The living page behind 616's menus: a music-reactive scene (see `musicBackdrop.ts`) on a fixed canvas
 * beneath every screen. Sleeps behind full-screen game modes, follows Settings live, and marks the
 * document so opaque screen backgrounds turn translucent and let it through.
 */
export function MusicBackdrop({ visible }: { visible: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const handleRef = useRef<BackdropHandle | null>(null);
  const on = backdropOnPref.use();
  const scene = backdropScenePref.use();
  const react = backdropReactPref.use();
  const saving = useSavingPower();
  const show = on && visible;

  useEffect(() => {
    document.documentElement.toggleAttribute('data-lok-backdrop', show);
    return () => document.documentElement.removeAttribute('data-lok-backdrop');
  }, [show]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!on || !canvas) return;
    const handle = createMusicBackdrop(canvas, {
      scene,
      reactivity: REACTIVITY[react],
      reducedMotion: reducedMotion(),
      powerSave: saving,
      accent: themeAccent(),
      readAudio: () => beatBus.read(),
    });
    handleRef.current = handle;
    // Themes can change while the backdrop is up; re-read the accent now and then (cheap).
    const id = window.setInterval(() => handle.update({ accent: themeAccent() }), 2000);
    return () => {
      window.clearInterval(id);
      handle.destroy();
      handleRef.current = null;
    };
    // Recreated only when switched on/off; everything else updates in place.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on]);

  useEffect(() => {
    handleRef.current?.update({ scene, reactivity: REACTIVITY[react], powerSave: saving });
  }, [scene, react, saving]);

  useEffect(() => {
    handleRef.current?.setActive(show);
  }, [show]);

  if (!on) return null;
  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="lok-music-backdrop pointer-events-none fixed inset-0 h-[100dvh] w-full"
      style={{ zIndex: -1, opacity: show ? 1 : 0, transition: 'opacity 600ms ease' }}
      data-testid="music-backdrop"
    />
  );
}
