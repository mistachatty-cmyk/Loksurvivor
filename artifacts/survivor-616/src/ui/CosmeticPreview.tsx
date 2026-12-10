import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { isReactivePalette, type ReactivePaletteKind } from '@/game/data/reactivePalettes';
import { drawReactivePalette } from '@/game/render/reactivePalette';
import { GameIcon } from './GameIcon';

import type { AnimName, CelebrationStyle, HatStyle, PaletteEffectKind, RunAuraStyle, SpritePalette, SpriteRig } from '@/game/types';
import { workshopPortraitFit } from '@/game/render/portraitFit';
import { useSavingPower } from '@/lib/powerSaver';
import { RigPortrait } from './RigPortrait';

const HAT_MARK: Record<HatStyle, string> = {
  none: '', 'top-hat': 'hatTop', halo: 'halo', crown: 'crown', satellite: 'satellite', 'rain-cloud': 'rainCloud', cone: 'cone', 'orbital-eye': 'orbitalEye', 'moth-cap': 'mothCap', antenna: 'antenna', 'vinyl-disc': 'vinyl', 'paper-visor': 'visor', 'steam-kettle': 'vial', 'paper-lantern': 'light',
};
const CELEBRATION_MARKS: Record<CelebrationStyle, string[]> = {
  'paper-stars': ['spark', 'sparkHollow', 'star', 'spark', 'sparkHollow'],
  'coin-burst': ['dot', 'dotCore', 'dot', 'spark', 'dotCore'],
  'signal-hearts': ['heart', 'heartHollow', 'heart', 'sparkHollow', 'heartHollow'],
  'confetti-rain': ['bar', 'diamond', 'rankUpSmall', 'dot', 'spark'],
  'moth-swarm': ['diamondHollow', 'diamondCore', 'sparkHollow', 'diamondHollow', 'diamondCore'],
  'spark-shower': ['slashA', 'slashB', 'spark', 'slashA', 'slashB'],
  'firefly-drift': ['dotCore', 'dot', 'sparkHollow', 'dotCore', 'dot'],
};

function ReactivePreview({ kind, palette, active, compact, intensity }: { kind: ReactivePaletteKind; palette: SpritePalette; active: boolean; compact: boolean; intensity: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const scale = compact ? .65 : 1;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height - (compact ? 16 : 22));
    ctx.scale(scale, scale);
    drawReactivePalette(ctx, kind, 20, kind === 'vital-thread' ? (active ? .375 : 1) : active ? 1 : 0, intensity, palette.accentBright, palette.glow, compact);
    ctx.restore();
  }, [kind, palette, active, compact, intensity]);
  return <canvas ref={ref} width={compact ? 80 : 192} height={compact ? 96 : 224} className="pointer-events-none absolute inset-0 z-[5] h-full w-full" aria-hidden="true" data-testid="reactive-palette-preview" data-reaction={active ? 'active' : 'idle'} />;
}

export function CosmeticPreview({ rig, palette, aura, hat, celebration, celebrationKey = 0, anim = 'idle', paletteEffect, effectPalette, effectIntensity = .82, reactionPreview = false, compact = false }: {
  rig: SpriteRig; palette: SpritePalette; aura: RunAuraStyle; hat: HatStyle; celebration: CelebrationStyle; celebrationKey?: number; anim?: AnimName; paletteEffect?: PaletteEffectKind; effectPalette?: SpritePalette; effectIntensity?: number; reactionPreview?: boolean; compact?: boolean;
}) {
  const [showCelebration, setShowCelebration] = useState(false);
  const saving = useSavingPower();
  const size = compact ? 72 : 158;
  // Use one footprint for the original poses rather than resizing the whole
  // character every time the vendor plays a reaction.
  const extraPose = anim === 'idle' || anim === 'attack' ? undefined : anim;
  const fit = useMemo(() => workshopPortraitFit(rig, ['idle', 'attack', ...(extraPose ? [extraPose] : [])], size), [rig, size, extraPose]);
  useEffect(() => {
    if (!celebrationKey) return;
    setShowCelebration(true);
    const timer = window.setTimeout(() => setShowCelebration(false), 1250);
    return () => window.clearTimeout(timer);
  }, [celebrationKey]);
  const auraClass = `cosmetic-aura cosmetic-aura-${aura}`;
  return (
    <div className={`relative grid place-items-center overflow-hidden border border-primary/25 bg-black/25 ${compact ? 'h-24 w-20' : 'h-56 w-48'}`} aria-label="Live cosmetic preview" data-cosmetic-preview data-saving={saving ? "true" : undefined}>
      <div className={`${auraClass} absolute inset-4 ${paletteEffect && !saving && !isReactivePalette(paletteEffect) ? `palette-preview-${paletteEffect}` : ""}`} style={{ '--aura': (effectPalette ?? palette).glow, '--accent': (effectPalette ?? palette).accentBright } as CSSProperties} />
      <RigPortrait rig={rig} palette={palette} anim={anim} size={size} pixelScale={fit.scale} baseline={fit.baseline} className="absolute bottom-1 z-10" />
      {isReactivePalette(paletteEffect) && !saving ? <ReactivePreview kind={paletteEffect} palette={effectPalette ?? palette} active={reactionPreview} compact={compact} intensity={effectIntensity} /> : null}
      {HAT_MARK[hat] ? <span className={`pointer-events-none absolute z-20 text-primary drop-shadow-[0_0_10px_currentColor] ${compact ? 'text-xl' : 'text-4xl'} cosmetic-hat-${hat}`} aria-hidden="true"><GameIcon name={HAT_MARK[hat]} /></span> : null}
      {showCelebration ? CELEBRATION_MARKS[celebration].map((mark, index) => (
        <span key={`${celebrationKey}-${index}`} className="pointer-events-none absolute z-30 font-black text-2xl cosmetic-celebration" style={{ left: `${18 + index * 15}%`, color: index % 2 ? palette.accentBright : palette.glow, animationDelay: `${index * 70}ms` }} aria-hidden="true"><GameIcon name={mark} /></span>
      )) : null}
    </div>
  );
}
