import type { RenderAnimName, SpriteRig } from '@/game/types';

import { movementClip } from '@/game/sprites/movementMotion';

interface Extents { horizontal: number; top: number; bottom: number }
const bounds = new WeakMap<SpriteRig, Map<RenderAnimName, Extents>>();

function clipBounds(rig: SpriteRig, anim: RenderAnimName): Extents {
  let clips = bounds.get(rig);
  if (!clips) { clips = new Map(); bounds.set(rig, clips); }
  let e = clips.get(anim);
  if (!e) {
    e = { horizontal: 1, top: 1, bottom: 0 };
    for (const frame of movementClip(rig, anim).frames) {
      for (const part of rig.parts) {
        const d = frame[part.key], x = part.x + (d?.dx ?? 0), y = part.y + (d?.dy ?? 0);
        const w = Math.max(1, part.w + (part.lockSize ? 0 : (d?.dw ?? 0))), h = Math.max(1, part.h + (part.lockSize ? 0 : (d?.dh ?? 0)));
        e.horizontal = Math.max(e.horizontal, Math.abs(x), Math.abs(x + w));
        e.top = Math.max(e.top, y + h);
        e.bottom = Math.max(e.bottom, -y);
      }
    }
    clips.set(anim, e);
  }
  return e;
}

/** Fit every frame of the selected clip at the standard portrait baseline. */
export function portraitFitScale(rig: SpriteRig, anim: RenderAnimName, size: number): number {
  const nominal = size * 0.82 / Math.max(1, rig.pixelHeight);
  if (rig.studioV3?.approvalState === 'approved') return nominal;
  const e = clipBounds(rig, anim);
  return Math.min(nominal, size * 0.46 / e.horizontal, size * 0.86 / e.top, e.bottom > 0 ? size * 0.065 / e.bottom : nominal);
}

/** The workshop can move its common baseline up instead of shrinking an
 * entire assembly to accommodate a cloak or weapon in a low collapse pose. */
export function workshopPortraitFit(rig: SpriteRig, anims: readonly RenderAnimName[], size: number): { scale: number; baseline: number } {
  const nominal = size * 0.82 / Math.max(1, rig.pixelHeight);
  if (rig.studioV3?.approvalState === 'approved') return { scale: nominal, baseline: size * 0.92 };
  let horizontal = 1, top = 1, bottom = 0;
  for (const anim of anims) {
    const e = clipBounds(rig, anim);
    horizontal = Math.max(horizontal, e.horizontal);
    top = Math.max(top, e.top);
    bottom = Math.max(bottom, e.bottom);
  }
  const scale = Math.min(nominal, size * 0.46 / horizontal, size * 0.86 / (top + bottom));
  return { scale, baseline: Math.min(size * 0.92, size * 0.96 - bottom * scale) };
}
