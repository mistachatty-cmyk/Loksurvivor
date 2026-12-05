import { useEffect, useRef, useState } from 'react';
import { Check, Lock } from 'lucide-react';

import { TOPPERS, type FloatTopperStyle, type TopperDef, NO_TOPPER_ID } from '@/game/data/toppers';
import { hasCatalogItem } from '@/game/data/devUnlockRegistry';
import { drawFloatTopper } from '@/game/render/topper';
import type { CosmeticTier, MetaState, SpritePalette } from '@/game/types';

const TIER_BADGE_CLASS = {
  standard: 'border-white/15 text-white/65',
  uncommon: 'border-emerald-500/40 text-emerald-400',
  rare: 'border-sky-500/40 text-sky-400',
  epic: 'border-fuchsia-500/45 text-fuchsia-300',
  legendary: 'border-amber-400/50 text-amber-300',
  mythic: 'border-rose-400/60 text-rose-200',
} satisfies Record<CosmeticTier, string>;

/** A small canvas that plays a floating topper. Pauses while the tab is hidden and holds one frame for reduced motion. */
export function FloatTopperCanvas({ style, palette, motion, width = 96, height = 56 }: { style: FloatTopperStyle; palette: SpritePalette; motion: boolean; width?: number; height?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current; const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    let raf = 0; const start = performance.now();
    const paint = (now: number) => {
      ctx.clearRect(0, 0, width, height);
      ctx.save(); ctx.translate(width / 2, height * 0.58); ctx.scale(2, 2);
      drawFloatTopper(ctx, style, (now - start) / 1000, palette, motion);
      ctx.restore();
      if (motion && !document.hidden) raf = requestAnimationFrame(paint);
      else if (motion) raf = window.setTimeout(() => { raf = requestAnimationFrame(paint); }, 500) as unknown as number;
    };
    raf = requestAnimationFrame(paint);
    return () => { cancelAnimationFrame(raf); window.clearTimeout(raf); };
  }, [style, palette, motion, width, height]);
  return <canvas ref={ref} width={width} height={height} className="pointer-events-none" aria-hidden="true" />;
}

interface Props {
  meta: MetaState;
  palette: SpritePalette;
  motion: boolean;
  signedIn: boolean;
  lokBalance: number | null;
  priceFor: (entry: TopperDef) => number;
  previewId: string;
  onPreview: (id: string) => void;
  onBuy: (entry: TopperDef) => void;
  onEquip: (entry: TopperDef) => void;
}

export function TopperShop({ meta, palette, motion, signedIn, lokBalance, priceFor, previewId, onPreview, onBuy, onEquip }: Props) {
  const [mode, setMode] = useState<'all' | 'float' | 'attached'>('all');
  const entries = TOPPERS.filter((entry) => entry.id === NO_TOPPER_ID || mode === 'all' || entry.mode === mode);
  return (
    <section className="flex-1 border border-border bg-card p-5 sm:p-6" data-testid="section-topper-shop">
      <p className="text-xs font-bold uppercase tracking-[0.25em] text-primary">LOK shop exclusive</p>
      <h2 className="mt-1 text-xl font-black uppercase text-white">Head toppers</h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">Accessories that flow above the head or sit on top of it. They are sold only for LokTokens, stack with your hat, and fit every fighter. Cosmetic only: no stats, no hitbox changes.</p>
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Topper kind">
        {([['all', 'All'], ['float', 'Floating'], ['attached', 'Attached']] as const).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={mode === id} onClick={() => setMode(id)} className={`border px-3 py-2 font-mono text-[10px] font-bold uppercase tracking-widest transition-colors ${mode === id ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background text-muted-foreground hover:border-primary hover:text-white'}`}>{label}</button>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-3" data-testid="shop-toppers-grid">
        {entries.map((entry) => {
          const owned = hasCatalogItem(meta, 'toppers', entry.id, meta.ownedTopperIds);
          const equipped = meta.activeTopperId === entry.id;
          const price = priceFor(entry);
          const affordable = signedIn && (lokBalance ?? 0) >= price;
          const stock = entry.id === NO_TOPPER_ID;
          return (
            <article key={entry.id} className={`border p-4 ${equipped ? 'border-primary bg-primary/5' : previewId === entry.id ? 'border-white/40 bg-background' : 'border-border bg-background'}`} data-testid={`card-topper-${entry.id}`}>
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-black uppercase tracking-wide text-white">{entry.name}</h3>
                {equipped ? <Check className="h-4 w-4 shrink-0 text-primary" aria-label="Equipped" /> : null}
              </div>
              <div className="mt-2 flex gap-1">
                <span className={`border px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase tracking-widest ${TIER_BADGE_CLASS[entry.tier]}`}>{stock ? 'free' : entry.tier}</span>
                {!stock ? <span className="border border-white/15 px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-widest text-white/60">{entry.mode === 'float' ? 'floating' : 'attached'}</span> : null}
              </div>
              {entry.mode === 'float' && entry.style !== 'none' ? (
                <div className="mt-2 grid place-items-center"><FloatTopperCanvas style={entry.style as FloatTopperStyle} palette={palette} motion={motion} width={96} height={40} /></div>
              ) : null}
              <p className="mt-2 min-h-14 text-xs leading-relaxed text-muted-foreground">{entry.description}</p>
              <button type="button" onClick={() => onPreview(entry.id)} className="mt-3 w-full border border-white/20 px-3 py-1.5 font-mono text-[8px] uppercase tracking-widest text-white/80 transition-colors hover:border-primary hover:text-white" data-testid={`button-preview-topper-${entry.id}`}>Preview</button>
              {owned ? (
                <button type="button" onClick={() => onEquip(entry)} disabled={equipped} className="mt-2 w-full border border-primary px-3 py-2 font-mono text-[10px] font-bold uppercase tracking-widest text-primary transition-colors hover:bg-primary hover:text-primary-foreground disabled:cursor-default disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-primary" data-testid={`button-equip-topper-${entry.id}`}>{equipped ? 'Equipped' : 'Equip'}</button>
              ) : (
                <button type="button" onClick={() => onBuy(entry)} disabled={signedIn && !affordable} className={`mt-2 flex w-full items-center justify-center gap-2 border px-3 py-2 font-mono text-[10px] font-bold uppercase tracking-widest transition-colors ${affordable || !signedIn ? 'border-primary text-primary hover:bg-primary hover:text-primary-foreground' : 'cursor-not-allowed border-border text-muted-foreground/50'}`} data-testid={`button-buy-topper-${entry.id}`}>
                  {signedIn && !affordable ? <Lock className="h-3 w-3" /> : null}
                  {!signedIn ? `${price} LokTokens · sign in` : affordable ? `Buy · ${price} LokTokens` : `Need ${price} LokTokens`}
                </button>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
