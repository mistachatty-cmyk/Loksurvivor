/**
 * Draws a character's actual in-game sprite rig, animated, on a transparent
 * canvas. Menus use this instead of the raw reference sheets so a portrait
 * always matches what the player controls during a run.
 */
import { useEffect, useRef } from 'react';

import { drawRig, portraitFrameIndex } from '@/game/render/sprite';
import { portraitFitScale } from '@/game/render/portraitFit';
import type { RenderAnimName, SpritePalette, SpriteRig } from '@/game/types';
import { prefersReducedMotion as prefersReducedMotionNow } from '@/anim/motion';
import { useNearViewport } from '@/lib/useNearViewport';
import { useSavingPower } from '@/lib/powerSaver';

export interface RigPortraitProps {
  rig: SpriteRig;
  palette: SpritePalette;
  anim?: RenderAnimName;
  /** Canvas height in CSS pixels; width is derived from it. */
  size?: number;
  className?: string;
  /** Disable frame animation for compact/static contexts; reduced-motion also disables it automatically. */
  animated?: boolean;
  /** Explicit still-frame inspection, independent of reduced motion. */
  poseMs?: number;
  /**
   * Fixed pixels per sprite pixel, overriding the fit-to-canvas scale. Multiples of 4
   * keep every sprite pixel the same size (the baked frames are 4x), which is what the
   * operator inspector uses for a crisp full-resolution view.
   */
  pixelScale?: number;
  /** Common feet position in CSS pixels, for all workshop action previews. */
  baseline?: number;
}

export function RigPortrait({
  rig,
  palette,
  anim = 'idle',
  size = 96,
  className = '',
  animated = true,
  poseMs,
  pixelScale,
  baseline,
}: RigPortraitProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const near = useNearViewport(canvasRef);
  const saving = useSavingPower();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!near) {
      // Off screen: give the canvas memory back until it scrolls into view again.
      canvas.width = 1;
      canvas.height = 1;
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = size;
    const cssH = size;
    canvas.width = cssW * dpr;
    canvas.height = cssH * dpr;

    const scale = pixelScale && pixelScale > 0 ? pixelScale : portraitFitScale(rig, anim, cssH);
    const footY = baseline ?? cssH * 0.92;
    const start = performance.now();
    let raf = 0;
    let previousFrame = -1;

    const reduceMotion = prefersReducedMotionNow();
    const shouldAnimate = poseMs === undefined && animated && !reduceMotion && !saving;
    const frame = (time: number) => {
      if (shouldAnimate) raf = requestAnimationFrame(frame);
      const elapsed = poseMs === undefined ? Math.max(0, time - start) : Math.max(0, poseMs);
      const index = portraitFrameIndex(rig, anim, elapsed);
      if (index === previousFrame) return;
      previousFrame = index;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      // Ground shadow so the figure is not floating in the card.
      ctx.save();
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.ellipse(cssW / 2, footY, rig.pixelHeight * scale * 0.3, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      drawRig(ctx, rig, palette, anim, elapsed, cssW / 2, footY, 1, scale, {
        outline: true,
      });
    };

    if (shouldAnimate) raf = requestAnimationFrame(frame);
    else frame(start);
    return () => cancelAnimationFrame(raf);
  }, [rig, palette, anim, size, animated, poseMs, pixelScale, baseline, near, saving]);

  return (
    <canvas
      ref={canvasRef}
      data-character-portrait
      style={{ width: size, height: size }}
      className={className}
      aria-hidden="true"
    />
  );
}

export default RigPortrait;
