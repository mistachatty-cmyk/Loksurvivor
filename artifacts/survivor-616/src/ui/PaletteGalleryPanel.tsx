import { SupporterBar } from './SupporterBar';
import { LokWalletStrip } from './LokWalletStrip';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, CloudRain, Gem, Flame, LayoutGrid, Lock, Palette, Radar, ScanLine, Sparkles, Star, Orbit, Zap, Fish, Sparkle, Flower2 } from 'lucide-react';

import { RUN_AURAS } from '@/game/data/runAuras';
import { HATS, getHatStyle } from '@/game/data/hats';
import { CELEBRATIONS, getCelebrationStyle } from '@/game/data/celebrations';
import { DROP_PACKS } from '@/game/data/dropPacks';
import { LOK_SHOP_UNLOCKS } from '@/game/data/lokShopUnlocks';
import { DropPackPreview } from './DropPackPreview';
import { effectiveCatalogIds, hasCatalogItem } from '@/game/data/devUnlockRegistry';
import { REACTIVE_PALETTE_IDS, REACTIVE_LABELS, isReactivePalette } from '@/game/data/reactivePalettes';
import { clarifySpritePalette } from '@/game/sprites/paletteValue';
import { GALLERY_COMMISSION_IDS } from '@/game/data/galleryCommissions';
import { useSavingPower } from '@/lib/powerSaver';
import { THEMED_PALETTES, THEMED_PALETTES_BY_ID } from '@/game/data/themedPalettes';
import { getCharacter } from '@/game/data/characters';
import { blendSpritePalettes, getCharacterSkin } from '@/game/data/characterSkins';
import { humanoidRig } from '@/game/sprites/rigs';
import { isPrimeFlickerVisit, isPrimeTakeoverActive, useMeta } from '@/game/state/metaStore';
import { getActiveSoundPackStyle } from '@/game/data/soundPacks';
import { useSfxPlayer } from '@/game/audio/useSfxPlayer';
import type { AnimName, CosmeticTier, PaletteEffectKind, RunAuraStyle, SpritePalette } from '@/game/types';
import { CosmeticPreview } from './CosmeticPreview';
import { ScreenLayout } from './ScreenLayout';
import { useLokEconomy } from '@/state/lokEconomyStore';
import { LOKTOKEN_ONLY_KINDS, LOKTOKEN_PRICE_BY_TIER, catalogSku } from '@/lib/lokStoreCatalog';
import { useT } from '@/lib/i18n';

/** The roster hero -- red/black, full stats/weapon/ultimate -- who occasionally takes over the shop as "Artisan Valor Prime". */
const PRIME = getCharacter('artisanvalor');

/**
 * The Paint Gallery's everyday shopkeeper: a simple NPC-only look, not part
 * of the playable roster. Kept a fixed brown palette (no skin resolution)
 * so it never changes regardless of what the player has equipped.
 */
const ARTISAN_VALOR_RIG = humanoidRig({ height: 20, width: 10, hood: true });
const ARTISAN_VALOR_PALETTE: SpritePalette = {
  ink: '#1a1410',
  body: '#3d2b1f',
  bodyDark: '#241a12',
  accent: '#d4a373',
  accentBright: '#f4c78a',
  skin: '#c9986b',
  glow: '#e8b04b',
};

const VENDOR_QUIPS = [
  'Mm. A worthy commission.', 'Every stroke of this is mine, you know.',
  'You have taste. Rare, on this block.', 'I mixed that shade myself. Twice.',
  'Wear it well. It deserves that much.', 'Another masterpiece leaves the gallery.',
  'The pigment alone took me a week.',
];

const AURA_ICONS = {
  'street-halo': Sparkles,
  'radar-sweep': Radar,
  'ember-orbit': Flame,
  'rain-signal': CloudRain,
  'glitch-echo': ScanLine,
  mothlight: Sparkles,
  'tile-bloom': LayoutGrid,
  'comet-trail': Star,
  'black-hole': Orbit,
  'prism-storm': Gem,
  'lightning-cage': Zap,
  'koi-pond': Fish,
  'firefly-meadow': Sparkle,
  'sakura-drift': Flower2,
} satisfies Record<RunAuraStyle, typeof Sparkles>;

const EFFECT_PREVIEW_CLASSES = {
  glow: 'palette-preview-glow',
  pulse: 'palette-preview-pulse',
  prism: 'palette-preview-prism',
  flicker: 'palette-preview-flicker',
  wave: 'palette-preview-wave',
  ember: 'palette-preview-ember',
  orbit: 'palette-preview-orbit',
  echo: 'palette-preview-echo',
  cycle: 'palette-preview-cycle',
  rain: 'palette-preview-rain',
  static: 'palette-preview-static',
  bloom: 'palette-preview-bloom',
  constellation: 'palette-preview-constellation',
  'dash-lattice': '', 'vital-thread': '', 'strike-foil': '',
} satisfies Record<PaletteEffectKind, string>;

const TIER_BADGE_CLASS = {
  standard: 'border-white/15 text-white/65',
  uncommon: 'border-emerald-500/40 text-emerald-400',
  rare: 'border-sky-500/40 text-sky-400',
  legendary: 'border-amber-400/50 text-amber-300',
} satisfies Record<CosmeticTier, string>;

type ShopCategory = 'palettes' | 'auras' | 'hats' | 'celebrations' | 'drops' | 'unlocks';

interface Props { onBack: () => void; onSignIn?: () => void }

function ShopTabs({ active, onChange }: { active: ShopCategory; onChange: (category: ShopCategory) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2" aria-label="Customization categories">
      {([
        ['palettes', 'World colors', Palette],
        ['auras', 'Run auras', Sparkles],
        ['hats', 'Floating hats', Sparkles],
        ['celebrations', 'Celebrations', Sparkles],
        ['drops', 'Drop packs', Gem],
        ['unlocks', 'Unlocks', Lock],
      ] as const).map(([id, label, Icon]) => (
        <button
          key={id}
          type="button"
          onClick={() => onChange(id)}
          aria-pressed={active === id}
          className={`flex items-center justify-center gap-2 border px-3 py-2 font-mono text-[10px] font-bold uppercase tracking-widest transition-colors ${active === id ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background text-muted-foreground hover:border-primary hover:text-white'}`}
          data-testid={`button-shop-${id}`}
        >
          <Icon className="h-4 w-4" />
          {label}
        </button>
      ))}
    </div>
  );
}

export function PaletteGalleryPanel({ onBack, onSignIn }: Props) {
  const t = useT();
  const { meta, buyPalette, grantPalette, equipPalette, buyRunAura, equipRunAura, buyHat, equipHat, buyCelebration, equipCelebration, grantDropPack, equipDropPack, grantLokPetFieldGuide, grantLokPetCollectorAccess, grantLokPackVisualizer, grantFactionRacesUnlock, grantTrainingWeaponRack, setPaletteAnimations, setWorldPaletteBlend } = useMeta();
  const sfx = useSfxPlayer(getActiveSoundPackStyle(meta.activeSoundPackId), meta.sfxEnabled);
  const { signedIn, balance: lokBalance, ownedSkus, priceOf, spend } = useLokEconomy();
  // LokToken-only applies per palette, and only once the live catalog actually lists it. Until then
  // (no client, offline, catalog not seeded) the original loot-token purchase keeps working.
  const isLokOnly = (palette: (typeof THEMED_PALETTES)[number]) =>
    LOKTOKEN_ONLY_KINDS.has('palette') && priceOf(catalogSku('palette', palette.id)) !== undefined;
  const lokPriceOf = (palette: (typeof THEMED_PALETTES)[number]) =>
    priceOf(catalogSku('palette', palette.id)) ?? LOKTOKEN_PRICE_BY_TIER[palette.tier ?? 'standard'] ?? LOKTOKEN_PRICE_BY_TIER.standard!;
  const [category, setCategory] = useState<ShopCategory>('palettes');
  const [previewPaletteId, setPreviewPaletteId] = useState(meta.activePaletteId);
  const [previewAuraId, setPreviewAuraId] = useState(meta.activeRunAuraId);
  const [previewHatId, setPreviewHatId] = useState(meta.activeHatId);
  const [previewCelebrationId, setPreviewCelebrationId] = useState(meta.activeCelebrationId);
  const [celebrationKey, setCelebrationKey] = useState(0);
  const [visibleCount, setVisibleCount] = useState(8);
  const [paletteFamily, setPaletteFamily] = useState('all');
  const [paletteVariant, setPaletteVariant] = useState('all');
  const [paletteTierFilter, setPaletteTierFilter] = useState('all');
  const [paletteSearch, setPaletteSearch] = useState('');
  const [paletteOwnedOnly, setPaletteOwnedOnly] = useState(false);
  const [newCollection, setNewCollection] = useState(false);
  const [reactiveCollection, setReactiveCollection] = useState(false);
  const [reactionPreview, setReactionPreview] = useState(false);
  const saving = useSavingPower();
  const paletteOwnedIds = useMemo(() => new Set(effectiveCatalogIds(meta, 'palettes', meta.ownedPaletteIds)), [meta.devModeAllUnlocks, meta.activeSupporterTier, meta.ownedPaletteIds]);
  const offeredPalettes = useMemo(() => THEMED_PALETTES.filter(p => !p.availability || paletteOwnedIds.has(p.id)), [paletteOwnedIds]);
  const filteredPalettes = useMemo(
    () => offeredPalettes.filter((palette) => (
      (!newCollection || GALLERY_COMMISSION_IDS.has(palette.id))
      && (!reactiveCollection || REACTIVE_PALETTE_IDS.has(palette.id))
      && (paletteFamily === 'all' || (paletteFamily === 'original' ? !palette.family : palette.family === paletteFamily))
      && (paletteVariant === 'all' || (palette.variant ?? 'base') === paletteVariant)
      && (paletteTierFilter === 'all' || (palette.tier ?? 'standard') === paletteTierFilter)
      && (!paletteOwnedOnly || paletteOwnedIds.has(palette.id))
      && (!paletteSearch.trim() || [palette.name, palette.description, palette.id, palette.effect?.label ?? '', palette.effect?.kind ?? ''].join(' ').toLowerCase().includes(paletteSearch.trim().toLowerCase()))
    )),
    [offeredPalettes, paletteOwnedIds, newCollection, reactiveCollection, paletteFamily, paletteVariant, paletteTierFilter, paletteSearch, paletteOwnedOnly],
  );
  const [reactAnim, setReactAnim] = useState<AnimName>('idle');
  const [line, setLine] = useState(VENDOR_QUIPS[0]);
  const [notice, setNotice] = useState('Choose a commission. Everything here is cosmetic except the Unlocks tab.');
  const resetTimer = useRef<number | undefined>(undefined);

  const takeoverActive = isPrimeTakeoverActive(meta, Date.now());
  const [flickerActive, setFlickerActive] = useState(() => !takeoverActive && isPrimeFlickerVisit(meta));
  const flickerTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!flickerActive) return;
    flickerTimer.current = window.setTimeout(() => setFlickerActive(false), 1500);
    return () => window.clearTimeout(flickerTimer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => () => window.clearTimeout(resetTimer.current), []);

  // A palette bought on another device (or another install) follows the account.
  useEffect(() => {
    for (const palette of THEMED_PALETTES) {
      if (ownedSkus.has(catalogSku('palette', palette.id)) && !meta.ownedPaletteIds.includes(palette.id)) grantPalette(palette.id);
    }
  }, [ownedSkus, meta.ownedPaletteIds, grantPalette]);

  // A drop pack bought on another device follows the account too.
  useEffect(() => {
    for (const pack of DROP_PACKS) {
      if (ownedSkus.has(catalogSku('dropPack', pack.id)) && !meta.ownedDropPackIds.includes(pack.id)) grantDropPack(pack.id);
    }
  }, [ownedSkus, meta.ownedDropPackIds, grantDropPack]);

  // A feature unlock bought on another device follows the account too.
  useEffect(() => {
    if (ownedSkus.has(catalogSku('fieldGuideUnlock', 'field-guide')) && !meta.lokPetFieldGuideUnlocked) grantLokPetFieldGuide();
    if (ownedSkus.has(catalogSku('collectorAccess', 'collector-access')) && !meta.lokPetCollectorAccessUnlocked) grantLokPetCollectorAccess();
    if (ownedSkus.has(catalogSku('factionRacesUnlock', 'faction-races')) && !meta.factionRacesUnlocked) grantFactionRacesUnlock();
    if (ownedSkus.has(catalogSku('packVisualizerUnlock', 'lokpack-visualizer')) && !meta.lokPackVisualizerUnlocked) grantLokPackVisualizer();
    if (ownedSkus.has(catalogSku('weaponRackUnlock', 'weapon-rack')) && !meta.trainingWeaponRackOwned) grantTrainingWeaponRack();
  }, [ownedSkus, meta.lokPetFieldGuideUnlocked, meta.lokPetCollectorAccessUnlocked, meta.factionRacesUnlocked, meta.lokPackVisualizerUnlocked, meta.trainingWeaponRackOwned, grantLokPetFieldGuide, grantLokPetCollectorAccess, grantFactionRacesUnlock, grantLokPackVisualizer, grantTrainingWeaponRack]);

  const primeShowing = takeoverActive || flickerActive;
  const vendorRig = primeShowing ? PRIME.rig : ARTISAN_VALOR_RIG;
  const vendorName = primeShowing ? PRIME.name : 'Artisan Valor';

  const triggerReaction = (message: string) => {
    const clip = vendorRig.anims.attack;
    setReactAnim('attack');
    setLine(VENDOR_QUIPS[Math.floor(Math.random() * VENDOR_QUIPS.length)]!);
    setNotice(message);
    window.clearTimeout(resetTimer.current);
    resetTimer.current = window.setTimeout(() => setReactAnim('idle'), clip.frames.length * clip.frameMs);
  };

  const handleBuyPalette = (paletteId: string) => {
    const palette = THEMED_PALETTES.find((entry) => entry.id === paletteId);
    if (!palette || hasCatalogItem(meta, 'palettes', palette.id, meta.ownedPaletteIds)) return;
    if (isLokOnly(palette)) {
      if (!signedIn) {
        setNotice('Palettes are sold for LokTokens. Sign in from the Account room to earn and spend them.');
        return;
      }
      const price = lokPriceOf(palette);
      void spend(catalogSku('palette', palette.id)).then((result) => {
        if (result.ok || result.error === 'already_owned') {
          grantPalette(palette.id);
          sfx.play('purchase');
          setPreviewPaletteId(palette.id);
          triggerReaction(`${palette.name} purchased for ${result.price ?? price} LokTokens.`);
        } else if (result.error === 'insufficient') {
          setNotice(`Not enough LokTokens -- ${result.need ?? price} more needed.`);
        } else if (result.error === 'rank_locked') {
          setNotice(`${palette.name} needs the ${result.requires} rank.`);
        } else if (result.error === 'unknown_item') {
          setNotice(`${palette.name} is not on sale yet.`);
        } else {
          setNotice("Couldn't complete the purchase. You were not charged.");
        }
      });
      return;
    }
    if (meta.lootTokens < palette.cost) return;
    buyPalette(palette.id);
    sfx.play('purchase');
    setPreviewPaletteId(palette.id);
    triggerReaction(`${palette.name} purchased for ${palette.cost} loot token${palette.cost === 1 ? '' : 's'}.`);
  };

  const handleBuyDropPack = (packId: string) => {
    const pack = DROP_PACKS.find((entry) => entry.id === packId);
    if (!pack || meta.ownedDropPackIds.includes(pack.id)) return;
    if (!signedIn) {
      setNotice('Drop packs are sold for LokTokens. Sign in from the Account room to earn and spend them.');
      return;
    }
    const price = dropPackPrice(pack);
    void spend(catalogSku('dropPack', pack.id)).then((result) => {
      if (result.ok || result.error === 'already_owned') {
        grantDropPack(pack.id);
        sfx.play('purchase');
        triggerReaction(`${pack.name} purchased for ${result.price ?? price} LokTokens.`);
      } else if (result.error === 'insufficient') {
        setNotice(`Not enough LokTokens -- ${result.need ?? price} more needed.`);
      } else if (result.error === 'rank_locked') {
        setNotice(`${pack.name} needs the ${result.requires} rank.`);
      } else if (result.error === 'unknown_item') {
        setNotice(`${pack.name} is not on sale yet.`);
      } else {
        setNotice("Couldn't complete the purchase. You were not charged.");
      }
    });
  };
  const dropPackPrice = (pack: (typeof DROP_PACKS)[number]) =>
    priceOf(catalogSku('dropPack', pack.id)) ?? LOKTOKEN_PRICE_BY_TIER[pack.tier] ?? LOKTOKEN_PRICE_BY_TIER.standard!;

  const UNLOCK_OWNED_BY_ID: Record<string, boolean> = {
    'field-guide': meta.lokPetFieldGuideUnlocked,
    'collector-access': meta.lokPetCollectorAccessUnlocked,
    'faction-races': meta.factionRacesUnlocked,
    'lokpack-visualizer': meta.lokPackVisualizerUnlocked,
    'weapon-rack': meta.trainingWeaponRackOwned,
  };
  const UNLOCK_GRANT_BY_ID: Record<string, () => void> = {
    'field-guide': grantLokPetFieldGuide,
    'collector-access': grantLokPetCollectorAccess,
    'faction-races': grantFactionRacesUnlock,
    'lokpack-visualizer': grantLokPackVisualizer,
    'weapon-rack': grantTrainingWeaponRack,
  };
  const unlockOwned = (unlock: (typeof LOK_SHOP_UNLOCKS)[number]) => UNLOCK_OWNED_BY_ID[unlock.id] ?? false;
  const unlockPrice = (unlock: (typeof LOK_SHOP_UNLOCKS)[number]) =>
    priceOf(catalogSku(unlock.kind, unlock.id)) ?? LOKTOKEN_PRICE_BY_TIER[unlock.tier]!;
  const grantUnlock = (unlockId: string) => UNLOCK_GRANT_BY_ID[unlockId]?.();

  const handleBuyUnlock = (unlockId: string) => {
    const unlock = LOK_SHOP_UNLOCKS.find((entry) => entry.id === unlockId);
    if (!unlock || unlockOwned(unlock)) return;
    if (!signedIn) {
      setNotice('Unlocks are sold for LokTokens. Sign in from the Account room to earn and spend them.');
      return;
    }
    const price = unlockPrice(unlock);
    void spend(catalogSku(unlock.kind, unlock.id)).then((result) => {
      if (result.ok || result.error === 'already_owned') {
        grantUnlock(unlock.id);
        sfx.play('purchase');
        triggerReaction(`${unlock.name} unlocked for ${result.price ?? price} LokTokens.`);
      } else if (result.error === 'insufficient') {
        setNotice(`Not enough LokTokens -- ${result.need ?? price} more needed.`);
      } else if (result.error === 'rank_locked') {
        setNotice(`${unlock.name} needs the ${result.requires} rank.`);
      } else if (result.error === 'unknown_item') {
        setNotice(`${unlock.name} is not on sale yet.`);
      } else {
        setNotice("Couldn't complete the purchase. You were not charged.");
      }
    });
  };

  const handleBuyAura = (auraId: string) => {
    const aura = RUN_AURAS.find((entry) => entry.id === auraId);
    if (!aura || meta.ownedRunAuraIds.includes(aura.id) || meta.lootTokens < aura.cost) return;
    buyRunAura(aura.id);
    sfx.play('purchase');
    setPreviewAuraId(aura.id);
    triggerReaction(`${aura.name} purchased for ${aura.cost} loot token${aura.cost === 1 ? '' : 's'}.`);
  };
  const buyCosmetic = (id: string, kind: 'hat' | 'celebration') => {
    sfx.play('purchase');
    if (kind === 'hat') {
      const hat = HATS.find((entry) => entry.id === id);
      buyHat(id);
      setPreviewHatId(id);
      if (hat) triggerReaction(`${hat.name} purchased for ${hat.cost} loot token${hat.cost === 1 ? '' : 's'}.`);
    } else {
      const celebration = CELEBRATIONS.find((entry) => entry.id === id);
      buyCelebration(id);
      setPreviewCelebrationId(id);
      setCelebrationKey((key) => key + 1);
      if (celebration) triggerReaction(`${celebration.name} purchased for ${celebration.cost} loot token${celebration.cost === 1 ? '' : 's'}.`);
    }
  };

  const previewEntry = THEMED_PALETTES_BY_ID[previewPaletteId];
  const previewWorldPalette = previewPaletteId === 'default' ? undefined : previewEntry?.palette;
  useEffect(() => setReactionPreview(false), [previewPaletteId]);
  const previewPaletteEffect = meta.paletteAnimationsEnabled && !saving ? previewEntry?.effect?.kind : undefined;
  // Memoized so RigPortrait's animation loop (keyed on palette identity)
  // doesn't restart on every unrelated re-render (a quip firing, a purchase
  // completing) -- only when the colors it actually resolves to change.
  const skinId = meta.characterSkinByCharacterId[PRIME.id];
  const previewPalette = useMemo(() => {
    const personal = primeShowing ? getCharacterSkin(PRIME, skinId).palette : ARTISAN_VALOR_PALETTE;
    // A shop preview must visibly demonstrate the selected commission for
    // both Valor forms even if the player's in-run blending preference is off.
    return previewWorldPalette ? clarifySpritePalette(blendSpritePalettes(personal, previewWorldPalette, 0.72)) : personal;
  }, [primeShowing, skinId, previewWorldPalette]);
  const previewAura = RUN_AURAS.find((aura) => aura.id === previewAuraId)?.style ?? 'street-halo';
  const previewHat = getHatStyle(previewHatId);
  const previewCelebration = getCelebrationStyle(previewCelebrationId);
  const categoryLength = category === 'palettes' ? filteredPalettes.length : category === 'auras' ? RUN_AURAS.length : category === 'hats' ? HATS.length : category === 'drops' ? DROP_PACKS.length : category === 'unlocks' ? LOK_SHOP_UNLOCKS.length : CELEBRATIONS.length;

  return (
    <ScreenLayout title="Customization Shop" subtitle={`${vendorName} — Paint Gallery`} onBack={onBack}>
      <SupporterBar variant="inline" />
      <LokWalletStrip onSignIn={onSignIn} />
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <aside className="flex shrink-0 flex-col items-center gap-3 border border-border bg-card px-6 py-5 lg:sticky lg:top-4 lg:w-72">
          <div className={flickerActive && !saving ? 'palette-preview-flicker' : ''}>
            <CosmeticPreview rig={vendorRig} palette={previewPalette} aura={previewAura} hat={previewHat} celebration={previewCelebration} celebrationKey={celebrationKey} anim={reactAnim} paletteEffect={previewPaletteEffect} effectPalette={previewWorldPalette} effectIntensity={previewEntry?.effect?.intensity} reactionPreview={reactionPreview} />
          </div>
          <p className="text-sm font-black uppercase tracking-wide text-white">{vendorName}</p>
          <p role="status" className="text-center text-xs font-bold text-primary" data-testid="palette-preview-name">{category === 'palettes' && previewEntry ? previewEntry.name : null}</p>
          {category === 'palettes' && isReactivePalette(previewEntry?.effect?.kind) ? <div className="w-full space-y-2 border border-primary/30 bg-black/20 p-2">
            <p className="text-xs leading-relaxed text-muted-foreground">{REACTIVE_LABELS[previewEntry.effect.kind]}</p>
            <button type="button" disabled={!previewPaletteEffect} aria-pressed={reactionPreview} data-pad-group="palette-preview" data-testid="button-preview-reaction" onClick={() => { setReactionPreview(value => !value); sfx.play('uiNav'); }} className="min-h-11 w-full border border-primary/50 px-2 text-xs font-bold uppercase text-primary disabled:opacity-40">{reactionPreview ? 'Show resting look' : previewEntry.effect.kind === 'vital-thread' ? 'Preview low health' : previewEntry.effect.kind === 'dash-lattice' ? 'Preview dodge' : 'Preview attack'}</button>
          </div> : null}

          <p className="-mt-2 text-center font-mono text-[8px] uppercase tracking-widest text-primary">Use Preview to see cosmetics on {primeShowing ? 'Prime' : 'Valor'}</p>
          <p className="min-h-[2.5rem] text-center text-xs italic leading-relaxed text-muted-foreground">&ldquo;{line}&rdquo;</p>
          <div className="w-full border border-primary/30 bg-primary/5 px-3 py-2 text-center">
            <p className="font-mono text-[9px] font-bold uppercase tracking-widest text-muted-foreground">Wallet</p>
            <p className="mt-1 text-lg font-black text-primary" data-testid="text-shop-token-balance">{meta.lootTokens} loot token{meta.lootTokens === 1 ? '' : 's'}</p>
          </div>
          <div className="w-full"><ShopTabs active={category} onChange={(nextCategory) => { setCategory(nextCategory); setVisibleCount(8); }} /></div>
          <div className="grid w-full grid-cols-2 gap-1">
            <button type="button" onClick={() => setWorldPaletteBlend(!meta.worldPaletteBlendEnabled)} aria-pressed={meta.worldPaletteBlendEnabled} className="border border-border px-2 py-2 font-mono text-[8px] uppercase text-white/70">Blend {meta.worldPaletteBlendEnabled ? 'on' : 'off'}</button>
            <button type="button" onClick={() => setPaletteAnimations(!meta.paletteAnimationsEnabled)} aria-pressed={meta.paletteAnimationsEnabled} className="border border-border px-2 py-2 font-mono text-[8px] uppercase text-white/70">Motion {meta.paletteAnimationsEnabled ? 'on' : 'off'}</button>
          </div>
          <p className="min-h-10 text-center text-[11px] leading-relaxed text-muted-foreground" aria-live="polite">{notice}</p>
        </aside>

        <section className="flex-1 border border-border bg-card p-5 sm:p-6" data-testid="section-customization-shop">
          <div className="flex items-start gap-4">
            <div className="grid h-11 w-11 shrink-0 place-items-center border border-primary/40 bg-primary/10 text-primary">
              {category === 'palettes' ? <Palette className="h-5 w-5" /> : category === 'unlocks' ? <Lock className="h-5 w-5" /> : <Sparkles className="h-5 w-5" />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold uppercase tracking-[0.25em] text-primary">{category === 'palettes' ? 'World & character colors' : category === 'auras' ? 'Procedural run effects' : category === 'hats' ? 'Floating headwear' : category === 'drops' ? 'Gems, coins, chests & materials' : category === 'unlocks' ? 'Account-wide feature unlocks' : 'Reward reveal effects'}</p>
              <h2 className="mt-1 text-xl font-black uppercase text-white">{category === 'palettes' ? 'Palette commissions' : category === 'auras' ? 'Run auras' : category === 'hats' ? 'Hover hats' : category === 'drops' ? 'Drop packs' : category === 'unlocks' ? 'Unlocks' : 'Celebrations'}</h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
                {category === 'palettes'
                  ? 'Recolor your fighter, weapon effects, and world accents. Palettes are sold for LokTokens where the store is open (earned by playing, shared across every LOK game). Nothing here changes combat power.'
                  : category === 'auras' ? 'Add a lightweight Canvas2D effect around your fighter. Auras use your active palette and never alter hitboxes or stats.' : category === 'hats' ? 'Equip a hovering cosmetic above your fighter. It stays visual-only and never blocks the arena.' : category === 'drops' ? 'Change how every drop looks in a run. Potato Pack is the original look and is free; the rest are sold for LokTokens. Display only: drops, rewards and the magnet never change. Performance graphics always uses Potato.' : category === 'unlocks' ? 'Permanent, account-wide unlocks sold for LokTokens. Unlike everything else in this shop, these are not cosmetic.' : 'Choose the burst that plays when you open a reward. Tap a card to play it on Valor before equipping it.'}
              </p>

              {category === 'palettes' ? (
                <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="Filter themes" data-pad-group="palette-filters" data-testid="palette-filters">
                  <button type="button" data-testid="button-palette-new-collection" aria-pressed={newCollection} onClick={() => {
                    setNewCollection(value => !value); setReactiveCollection(false); setPaletteSearch(''); setPaletteOwnedOnly(false);
                    setPaletteFamily('all'); setPaletteVariant('all'); setPaletteTierFilter('all'); setVisibleCount(8); sfx.play('uiNav');
                  }} className={`flex min-h-12 w-full items-center justify-between gap-2 border px-3 text-left ${newCollection ? 'border-primary bg-primary/15 text-primary' : 'border-primary/40 bg-primary/5 text-white'}`}>
                    <span><span className="block text-xs font-black uppercase tracking-wide">The pigment atelier</span><span className="block text-xs text-muted-foreground">20 new commissions</span></span>
                    <span className="shrink-0 text-xs font-bold">{newCollection ? 'Show all' : 'Browse new'}</span>
                  </button>
                  <button type="button" data-testid="button-palette-reactive-collection" aria-pressed={reactiveCollection} onClick={() => {
                    setReactiveCollection(value => !value); setNewCollection(false); setPaletteSearch(''); setPaletteOwnedOnly(false); setPaletteFamily('all'); setPaletteVariant('all'); setPaletteTierFilter('all'); setVisibleCount(8); sfx.play('uiNav');
                  }} className={`flex min-h-12 w-full items-center justify-between gap-2 border px-3 text-left ${reactiveCollection ? 'border-primary bg-primary/15 text-primary' : 'border-primary/40 bg-primary/5 text-white'}`}>
                    <span><span className="block text-xs font-black uppercase tracking-wide">Living Pigments</span><span className="block text-xs text-muted-foreground">9 reactive commissions</span></span>
                    <span className="shrink-0 text-xs font-bold">{reactiveCollection ? 'Show all' : 'Browse reactive'}</span>
                  </button>
                  <div className="flex w-full flex-wrap items-center gap-2">
                    <input type="search" value={paletteSearch} onChange={event => { setPaletteSearch(event.target.value); setVisibleCount(8); }} placeholder="Find a palette or effect" aria-label="Search palettes" className="min-h-11 min-w-0 flex-1 border border-border bg-background px-3 text-sm text-white placeholder:text-muted-foreground focus-visible:border-primary" data-testid="input-palette-search" />
                    <button type="button" onClick={() => { setPaletteOwnedOnly(value => !value); setVisibleCount(8); }} aria-pressed={paletteOwnedOnly} className={`min-h-11 border px-3 font-mono text-[10px] font-bold uppercase ${paletteOwnedOnly ? 'border-primary bg-primary/15 text-primary' : 'border-border text-white/80'}`} data-testid="button-palette-owned">Owned</button>
                  </div>
                  {([
                    ['Theme family', paletteFamily, setPaletteFamily, [['all', 'All families'], ['original', 'Original 616'], ['gr', 'Grand Rapids (616)'], ['mi', 'Michigan'], ['mw', 'Midwest'], ['us', 'Americana'], ['pool', 'Reserve pool']]],
                    ['Remix', paletteVariant, setPaletteVariant, [['all', 'All remixes'], ['base', 'Base'], ['midnight', 'Midnight'], ['retro16', 'Retro16']]],
                    ['Tier', paletteTierFilter, setPaletteTierFilter, [['all', 'All tiers'], ['standard', 'Standard'], ['uncommon', 'Uncommon'], ['rare', 'Rare'], ['legendary', 'Legendary']]],
                  ] as const).map(([label, value, setValue, options]) => (
                    <select
                      key={label}
                      aria-label={label}
                      value={value}
                      onChange={(event) => { setValue(event.target.value); setVisibleCount(8); }}
                      className="min-h-11 border border-border bg-background px-2 py-1.5 font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground transition-colors hover:border-primary/60 hover:text-white focus-visible:border-primary focus-visible:outline-none"
                    >
                      {options.map(([optionValue, optionLabel]) => <option key={optionValue} value={optionValue}>{optionLabel}</option>)}
                    </select>
                  ))}
                  <span className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground" aria-live="polite">{filteredPalettes.length} of {offeredPalettes.length}</span>
                  {(newCollection || reactiveCollection || paletteSearch || paletteOwnedOnly || paletteFamily !== 'all' || paletteVariant !== 'all' || paletteTierFilter !== 'all') && <button type="button" className="min-h-9 px-2 text-[10px] font-bold uppercase text-primary" onClick={() => { setNewCollection(false); setReactiveCollection(false); setPaletteSearch(''); setPaletteOwnedOnly(false); setPaletteFamily('all'); setPaletteVariant('all'); setPaletteTierFilter('all'); setVisibleCount(8); }} data-testid="button-palette-clear">Clear filters</button>}
                </div>
              ) : null}

              {category === 'palettes' ? (
                <div className="mt-5 grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-3" data-pad-group="palette-results" data-testid="shop-palette-grid">
                  {filteredPalettes.length === 0 && <p className="col-span-full border border-dashed border-border p-4 text-sm text-muted-foreground" role="status">No palettes match these filters. Clear filters to browse the full collection.</p>}
                  {filteredPalettes.slice(0, visibleCount).map((palette) => {
                    const owned = paletteOwnedIds.has(palette.id);
                    const equipped = meta.activePaletteId === palette.id;
                    const lokPrice = lokPriceOf(palette);
                    const lokOnly = isLokOnly(palette);
                    const affordable = lokOnly ? signedIn && (lokBalance ?? 0) >= lokPrice : meta.lootTokens >= palette.cost;
                    return (
                      <article key={palette.id} className={`border p-2.5 sm:p-4 ${equipped ? 'border-primary bg-primary/5' : 'border-border bg-background'}`} data-testid={`card-palette-${palette.id}`}>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-black uppercase tracking-wide text-white">{palette.name}</h3>
                          {equipped ? <Check className="h-4 w-4 shrink-0 text-primary" aria-label="Equipped" /> : null}
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          <span className={`border px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase tracking-widest ${TIER_BADGE_CLASS[palette.tier ?? 'standard']}`}>{palette.tier ?? 'standard'}</span>
                          {palette.effect ? <span className="border border-primary/30 bg-primary/10 px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase tracking-widest text-primary">Animated · {palette.effect.label}</span> : null}
                        </div>
                        <div className="mt-2 flex gap-1" role="img" aria-label={`${palette.name} color preview`}>
                          {[palette.palette.ink, palette.palette.bodyDark, palette.palette.body, palette.palette.accent, palette.palette.accentBright, palette.palette.glow].map((color, colorIndex) => <span key={colorIndex} className={`h-7 flex-1 border border-white/10 ${previewPaletteId === palette.id && palette.effect && meta.paletteAnimationsEnabled && !saving ? EFFECT_PREVIEW_CLASSES[palette.effect.kind] : ''}`} style={{ backgroundColor: color, animationDelay: `${colorIndex * 90}ms` }} />)}
                        </div>
                        <p className="mt-2 min-h-12 text-xs leading-relaxed text-muted-foreground">{palette.description}</p>
                        <button type="button" onClick={() => { setPreviewPaletteId(palette.id); sfx.play('uiNav'); }} aria-pressed={previewPaletteId === palette.id} className={`mt-3 min-h-11 w-full border px-2 py-1.5 font-mono text-[9px] font-bold uppercase tracking-widest ${previewPaletteId === palette.id ? 'border-white/50 bg-white/10 text-white' : 'border-white/15 text-white/70 hover:border-white/40'}`} data-testid={`button-preview-palette-${palette.id}`}>{previewPaletteId === palette.id ? 'Previewing on Valor' : 'Preview on Valor'}</button>
                        {owned ? (
                          <button type="button" onClick={() => { equipPalette(palette.id); setPreviewPaletteId(palette.id); setNotice(`${palette.name} equipped.`); }} disabled={equipped} className={`mt-3 min-h-11 w-full border px-2 py-2 font-mono text-[10px] font-bold uppercase tracking-widest transition-colors ${equipped ? 'cursor-default border-primary/40 text-primary/70' : 'border-primary text-primary hover:bg-primary hover:text-primary-foreground'}`} data-testid={`button-equip-palette-${palette.id}`}>{equipped ? 'Equipped' : 'Equip'}</button>
                        ) : (
                          <button type="button" onClick={() => handleBuyPalette(palette.id)} disabled={lokOnly ? signedIn && !affordable : !affordable} className={`mt-3 flex min-h-11 w-full items-center justify-center gap-2 border px-2 py-2 font-mono text-[10px] font-bold uppercase tracking-widest transition-colors ${affordable || (lokOnly && !signedIn) ? 'border-primary text-primary hover:bg-primary hover:text-primary-foreground' : 'cursor-not-allowed border-border text-muted-foreground/50'}`} data-testid={`button-buy-palette-${palette.id}`}>
                            {!affordable ? <Lock className="h-3 w-3" /> : null}
                            {lokOnly
                              ? !signedIn ? `${lokPrice} LokTokens · sign in` : affordable ? `Buy · ${lokPrice} LokTokens` : `Need ${lokPrice} LokTokens`
                              : affordable ? `Buy · ${palette.cost} token${palette.cost === 1 ? '' : 's'}` : `Need ${palette.cost} tokens`}
                          </button>
                        )}
                      </article>
                    );
                  })}
                </div>
              ) : category === 'auras' ? (
                <div className="mt-5 grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-3" data-testid="shop-aura-grid">
                  {RUN_AURAS.slice(0, visibleCount).map((aura) => {
                    const owned = hasCatalogItem(meta, 'runAuras', aura.id, meta.ownedRunAuraIds);
                    const equipped = meta.activeRunAuraId === aura.id;
                    const affordable = meta.lootTokens >= aura.cost;
                    const Icon = AURA_ICONS[aura.style];
                    return (
                      <article key={aura.id} className={`border p-4 ${equipped ? 'border-primary bg-primary/5' : 'border-border bg-background'}`} data-testid={`card-aura-${aura.id}`}>
                        <div className="flex items-start justify-between gap-3">
                          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-primary/50 bg-primary/10 text-primary shadow-[0_0_18px_hsl(var(--primary)/0.18)]" aria-hidden="true"><Icon className="h-5 w-5" /></div>
                          {equipped ? <Check className="h-4 w-4 shrink-0 text-primary" aria-label="Equipped" /> : null}
                        </div>
                        <h3 className="mt-3 text-sm font-black uppercase tracking-wide text-white">{aura.name}</h3>
                        <span className="mt-2 inline-block border border-primary/30 bg-primary/10 px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase tracking-widest text-primary">{aura.tier}</span>
                        <p className="mt-2 min-h-12 text-xs leading-relaxed text-muted-foreground">{aura.description}</p>
                        <button type="button" onClick={() => setPreviewAuraId(aura.id)} className="mt-3 w-full border border-white/20 px-3 py-1.5 font-mono text-[8px] uppercase tracking-widest text-white/80">Preview on Valor</button>
                        {owned ? (
                          <button type="button" onClick={() => { equipRunAura(aura.id); setPreviewAuraId(aura.id); setNotice(`${aura.name} equipped for your next run.`); }} disabled={equipped} className={`mt-3 min-h-11 w-full border px-2 py-2 font-mono text-[10px] font-bold uppercase tracking-widest transition-colors ${equipped ? 'cursor-default border-primary/40 text-primary/70' : 'border-primary text-primary hover:bg-primary hover:text-primary-foreground'}`} data-testid={`button-equip-aura-${aura.id}`}>{equipped ? 'Equipped' : 'Equip'}</button>
                        ) : (
                          <button type="button" onClick={() => handleBuyAura(aura.id)} disabled={!affordable} className={`mt-3 flex min-h-11 w-full items-center justify-center gap-2 border px-2 py-2 font-mono text-[10px] font-bold uppercase tracking-widest transition-colors ${affordable ? 'border-primary text-primary hover:bg-primary hover:text-primary-foreground' : 'cursor-not-allowed border-border text-muted-foreground/50'}`} data-testid={`button-buy-aura-${aura.id}`}>
                            {!affordable ? <Lock className="h-3 w-3" /> : null}{affordable ? `Buy · ${aura.cost} token${aura.cost === 1 ? '' : 's'}` : `Need ${aura.cost} tokens`}
                          </button>
                        )}
                      </article>
                    );
                  })}
                </div>
              ) : category === 'drops' ? (
                <div className="mt-5 grid grid-cols-1 gap-2 sm:gap-3 xl:grid-cols-2" data-testid="shop-drops-grid">
                  {DROP_PACKS.map((pack) => {
                    const owned = hasCatalogItem(meta, 'dropPacks', pack.id, meta.ownedDropPackIds);
                    const equipped = meta.activeDropPackId === pack.id;
                    const price = dropPackPrice(pack);
                    const affordable = signedIn && (lokBalance ?? 0) >= price;
                    return (
                      <article key={pack.id} className={`border p-4 ${equipped ? 'border-primary bg-primary/5' : 'border-border bg-background'}`} data-testid={`card-drop-pack-${pack.id}`}>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-black uppercase tracking-wide text-white">{pack.name}</h3>
                          {equipped ? <Check className="h-4 w-4 shrink-0 text-primary" aria-label="Equipped" /> : null}
                        </div>
                        <span className={`mt-2 inline-block border px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase tracking-widest ${pack.id === 'potato' ? 'border-white/15 text-white/65' : TIER_BADGE_CLASS[pack.tier]}`}>{pack.id === 'potato' ? 'free' : pack.tier}</span>
                        <div className="mt-3"><DropPackPreview style={pack.style} label={`${pack.name} sample drops`} /></div>
                        <p className="mt-2 min-h-12 text-xs leading-relaxed text-muted-foreground">{pack.description}</p>
                        {owned ? (
                          <button type="button" onClick={() => { equipDropPack(pack.id); setNotice(`${pack.name} equipped for your next run.`); }} disabled={equipped} className={`mt-3 min-h-11 w-full border px-2 py-2 font-mono text-[10px] font-bold uppercase tracking-widest transition-colors ${equipped ? 'cursor-default border-primary/40 text-primary/70' : 'border-primary text-primary hover:bg-primary hover:text-primary-foreground'}`} data-testid={`button-equip-drop-pack-${pack.id}`}>{equipped ? 'Equipped' : 'Equip'}</button>
                        ) : (
                          <button type="button" onClick={() => handleBuyDropPack(pack.id)} disabled={signedIn && !affordable} className={`mt-3 flex min-h-11 w-full items-center justify-center gap-2 border px-2 py-2 font-mono text-[10px] font-bold uppercase tracking-widest transition-colors ${affordable || !signedIn ? 'border-primary text-primary hover:bg-primary hover:text-primary-foreground' : 'cursor-not-allowed border-border text-muted-foreground/50'}`} data-testid={`button-buy-drop-pack-${pack.id}`}>
                            {signedIn && !affordable ? <Lock className="h-3 w-3" /> : null}
                            {!signedIn ? `${price} LokTokens · sign in` : affordable ? `Buy · ${price} LokTokens` : `Need ${price} LokTokens`}
                          </button>
                        )}
                      </article>
                    );
                  })}
                </div>
              ) : category === 'unlocks' ? (
                <div className="mt-5 grid grid-cols-1 gap-2 sm:gap-3 xl:grid-cols-2" data-testid="shop-unlocks-grid">
                  {LOK_SHOP_UNLOCKS.map((unlock) => {
                    const owned = unlockOwned(unlock);
                    const price = unlockPrice(unlock);
                    const affordable = signedIn && (lokBalance ?? 0) >= price;
                    return (
                      <article key={unlock.id} className={`border p-4 ${owned ? 'border-primary bg-primary/5' : 'border-border bg-background'}`} data-testid={`card-lok-shop-unlock-${unlock.id}`}>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-black uppercase tracking-wide text-white">{unlock.id === 'weapon-rack' ? t('training.shop.name') : unlock.name}</h3>
                          {owned ? <Check className="h-4 w-4 shrink-0 text-primary" aria-label="Unlocked" /> : null}
                        </div>
                        <span className={`mt-2 inline-block border px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase tracking-widest ${TIER_BADGE_CLASS[unlock.tier]}`}>{unlock.tier}</span>
                        <p className="mt-2 min-h-16 text-xs leading-relaxed text-muted-foreground">{unlock.id === 'weapon-rack' ? t('training.shop.description') : unlock.description}</p>
                        {owned ? (
                          <div className="mt-3 w-full border border-primary/40 px-3 py-2 text-center font-mono text-[10px] font-bold uppercase tracking-widest text-primary/70" data-testid={`status-lok-shop-unlock-${unlock.id}`}>Unlocked</div>
                        ) : (
                          <button type="button" onClick={() => handleBuyUnlock(unlock.id)} disabled={signedIn && !affordable} className={`mt-3 flex min-h-11 w-full items-center justify-center gap-2 border px-2 py-2 font-mono text-[10px] font-bold uppercase tracking-widest transition-colors ${affordable || !signedIn ? 'border-primary text-primary hover:bg-primary hover:text-primary-foreground' : 'cursor-not-allowed border-border text-muted-foreground/50'}`} data-testid={`button-buy-lok-shop-unlock-${unlock.id}`}>
                            {signedIn && !affordable ? <Lock className="h-3 w-3" /> : null}
                            {!signedIn ? `${price} LokTokens · sign in` : affordable ? `Unlock · ${price} LokTokens` : `Need ${price} LokTokens`}
                          </button>
                        )}
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="mt-5 grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-3" data-testid={`shop-${category}-grid`}>
                  {(category === 'hats' ? HATS : CELEBRATIONS).slice(0, visibleCount).map((item) => {
                    const isHat = category === 'hats';
                    const owned = isHat
                      ? hasCatalogItem(meta, 'hats', item.id, meta.ownedHatIds)
                      : hasCatalogItem(meta, 'celebrations', item.id, meta.ownedCelebrationIds);
                    const equipped = isHat ? meta.activeHatId === item.id : meta.activeCelebrationId === item.id;
                    const preview = () => {
                      if (isHat) setPreviewHatId(item.id);
                      else { setPreviewCelebrationId(item.id); setCelebrationKey((key) => key + 1); }
                    };
                    const equip = () => {
                      if (isHat) { equipHat(item.id); setPreviewHatId(item.id); }
                      else { equipCelebration(item.id); setPreviewCelebrationId(item.id); setCelebrationKey((key) => key + 1); }
                      setNotice(`${item.name} equipped.`);
                    };
                    return (
                      <article key={item.id} className={`border p-4 ${equipped ? 'border-primary bg-primary/5' : 'border-border bg-background'}`}>
                        <h3 className="text-sm font-black uppercase tracking-wide text-white">{item.name}</h3>
                        <span className="mt-2 inline-block border border-primary/30 bg-primary/10 px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase tracking-widest text-primary">{item.tier}</span>
                        <p className="mt-2 min-h-12 text-xs leading-relaxed text-muted-foreground">{item.description}</p>
                        <button type="button" onClick={preview} className="mt-3 w-full border border-white/20 px-3 py-1.5 font-mono text-[8px] uppercase tracking-widest text-white/80">{isHat ? 'Preview on Valor' : 'Play celebration'}</button>
                        {owned ? <button type="button" onClick={equip} disabled={equipped} className="mt-3 w-full border border-primary px-3 py-2 font-mono text-[10px] font-bold uppercase tracking-widest text-primary disabled:opacity-50">{equipped ? 'Equipped' : 'Equip'}</button> : <button type="button" onClick={() => buyCosmetic(item.id, isHat ? 'hat' : 'celebration')} disabled={meta.lootTokens < item.cost} className="mt-3 w-full border border-primary px-3 py-2 font-mono text-[10px] font-bold uppercase tracking-widest text-primary disabled:opacity-40">Buy · {item.cost} tokens</button>}
                      </article>
                    );
                  })}
                </div>
              )}
              {category !== 'drops' && visibleCount < categoryLength ? <button type="button" onClick={() => setVisibleCount((count) => Math.min(categoryLength, count + (category === 'palettes' ? 24 : 8)))} className="mt-4 w-full border border-primary/40 bg-primary/5 px-4 py-3 font-mono text-[10px] font-bold uppercase tracking-widest text-primary">Show {Math.min(categoryLength - visibleCount, category === 'palettes' ? 24 : 8)} more · {categoryLength - visibleCount} remaining</button> : null}
            </div>
          </div>
        </section>
      </div>
    </ScreenLayout>
  );
}

export default PaletteGalleryPanel;
