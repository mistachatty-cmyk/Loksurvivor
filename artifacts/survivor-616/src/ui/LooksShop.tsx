import { useState } from 'react';
import { Check, Lock } from 'lucide-react';

import { hasCatalogItem } from '@/game/data/devUnlockRegistry';
import { DEFAULT_LOOK_BY_KIND, LOOKS_BY_KIND, type LookDef, type LookKind } from '@/game/data/looks';
import type { CosmeticTier, MetaState } from '@/game/types';

const TIER_BADGE_CLASS = {
  standard: 'border-white/15 text-white/65',
  uncommon: 'border-emerald-500/40 text-emerald-400',
  rare: 'border-sky-500/40 text-sky-400',
  epic: 'border-fuchsia-500/45 text-fuchsia-300',
  legendary: 'border-amber-400/50 text-amber-300',
  mythic: 'border-rose-400/60 text-rose-200',
} satisfies Record<CosmeticTier, string>;

const TIERS: CosmeticTier[] = ['standard', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'];
const KIND_LABEL: Record<LookKind, string> = { pattern: 'Patterns', form: 'Body forms', trim: 'Trim' };
const KIND_BLURB: Record<LookKind, string> = {
  pattern: 'Cloth, scales and glowing lines painted across the torso, arms and legs. Computed from each model’s own body, so it fits every fighter.',
  form: 'Reshape the body: wider, taller, stockier, or add horns, wings, a tail and more. Each form stretches the proportions of whatever model wears it.',
  trim: 'Stripes, hems, collars, borders and sashes that follow the edges of every body part, however a model is built.',
};

interface Props {
  meta: MetaState;
  previewIds: Record<LookKind, string>;
  onPreview: (id: string, kind: LookKind) => void;
  onBuy: (look: LookDef) => void;
  onEquip: (look: LookDef) => void;
}

const activeIdOf = (meta: MetaState, kind: LookKind) => (kind === 'pattern' ? meta.activePatternId : kind === 'form' ? meta.activeFormId : meta.activeTrimId);

export function LooksShop({ meta, previewIds, onPreview, onBuy, onEquip }: Props) {
  const [kind, setKind] = useState<LookKind>('pattern');
  const [tier, setTier] = useState<'all' | CosmeticTier>('all');
  const entries = LOOKS_BY_KIND[kind].filter((entry) => tier === 'all' || entry.tier === tier);
  const ownedCount = LOOKS_BY_KIND[kind].filter((entry) => hasCatalogItem(meta, 'looks', entry.id, meta.ownedLookIds)).length;

  return (
    <section className="flex-1 border border-border bg-card p-5 sm:p-6" data-testid="section-looks-shop">
      <p className="text-xs font-bold uppercase tracking-[0.25em] text-primary">Body looks</p>
      <h2 className="mt-1 text-xl font-black uppercase text-white">Patterns, forms and trim</h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">{KIND_BLURB[kind]} Looks are cosmetic: they never change stats, hitboxes or animation.</p>

      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Look kind">
        {(Object.keys(LOOKS_BY_KIND) as LookKind[]).map((id) => (
          <button key={id} type="button" aria-pressed={kind === id} onClick={() => setKind(id)} className={`border px-3 py-2 font-mono text-[10px] font-bold uppercase tracking-widest transition-colors ${kind === id ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background text-muted-foreground hover:border-primary hover:text-white'}`} data-testid={`button-looks-${id}`}>
            {KIND_LABEL[id]}
          </button>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1" role="group" aria-label="Filter by tier">
        {(['all', ...TIERS] as const).map((id) => (
          <button key={id} type="button" aria-pressed={tier === id} onClick={() => setTier(id)} className={`border px-2 py-1 font-mono text-[9px] font-bold uppercase tracking-widest transition-colors ${tier === id ? 'border-primary bg-primary/15 text-primary' : 'border-border text-muted-foreground hover:border-primary hover:text-white'}`}>
            {id}
          </button>
        ))}
        <span className="ml-auto font-mono text-[9px] uppercase tracking-widest text-muted-foreground">{ownedCount}/{LOOKS_BY_KIND[kind].length} owned</span>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-3" data-testid={`shop-looks-${kind}-grid`}>
        {entries.map((entry) => {
          const owned = hasCatalogItem(meta, 'looks', entry.id, meta.ownedLookIds);
          const equipped = activeIdOf(meta, kind) === entry.id;
          const previewing = previewIds[kind] === entry.id;
          const stock = entry.id === DEFAULT_LOOK_BY_KIND[kind];
          return (
            <article key={entry.id} className={`border p-4 ${equipped ? 'border-primary bg-primary/5' : previewing ? 'border-white/40 bg-background' : 'border-border bg-background'}`} data-testid={`card-look-${entry.id}`}>
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-black uppercase tracking-wide text-white">{entry.name}</h3>
                {equipped ? <Check className="h-4 w-4 shrink-0 text-primary" aria-label="Equipped" /> : null}
              </div>
              <span className={`mt-2 inline-block border px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase tracking-widest ${TIER_BADGE_CLASS[entry.tier]}`}>{stock ? 'free' : entry.tier}</span>
              <p className="mt-2 min-h-16 text-xs leading-relaxed text-muted-foreground">{entry.description}</p>
              <button type="button" onClick={() => onPreview(entry.id, kind)} className="mt-3 w-full border border-white/20 px-3 py-1.5 font-mono text-[8px] uppercase tracking-widest text-white/80 transition-colors hover:border-primary hover:text-white" data-testid={`button-preview-look-${entry.id}`}>Preview</button>
              {owned ? (
                <button type="button" onClick={() => onEquip(entry)} disabled={equipped} className="mt-2 w-full border border-primary px-3 py-2 font-mono text-[10px] font-bold uppercase tracking-widest text-primary transition-colors hover:bg-primary hover:text-primary-foreground disabled:cursor-default disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-primary" data-testid={`button-equip-look-${entry.id}`}>{equipped ? 'Equipped' : 'Equip'}</button>
              ) : (
                <button type="button" onClick={() => onBuy(entry)} disabled={meta.lootTokens < entry.cost} className="mt-2 flex w-full items-center justify-center gap-2 border border-primary px-3 py-2 font-mono text-[10px] font-bold uppercase tracking-widest text-primary transition-colors hover:bg-primary hover:text-primary-foreground disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-primary" data-testid={`button-buy-look-${entry.id}`}>
                  {meta.lootTokens < entry.cost ? <Lock className="h-3 w-3" /> : null}
                  Buy · {entry.cost} token{entry.cost === 1 ? '' : 's'}
                </button>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
