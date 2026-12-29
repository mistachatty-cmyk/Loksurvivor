import { useSfxPlayer } from '@/game/audio/useSfxPlayer';
import { WalkAlongPanel } from '@/ui/WalkAlongPanel';
import { getActiveSoundPackStyle } from '@/game/data/soundPacks';
import { useT } from '@/lib/i18n';
import { ArrowLeft, Check, Circle, Cpu, Grid3X3, Monitor, PawPrint, Pencil, Sparkles } from 'lucide-react';
import { Fragment, useState } from 'react';

import { activeUiThemeSwatchId, lokPetTeamCapacity, useMeta } from '@/game/state/metaStore';
import { effectiveCatalogIds } from '@/game/data/devUnlockRegistry';
import { UI_THEMES } from '@/game/data/uiThemes';
import type { MetaState } from '@/game/types';
import { LokPetIcon } from '@/ui/LokPetVariantSheet';
import { hasBranchToChoose, petEvolvedLook } from '@/game/engine/petEvolution';
import { PetBondBadge, PetNamesPanel } from '@/ui/PetNamesPanel';
import { petNameplate } from '@/game/engine/petGrowth';
import { RigPortrait } from '@/ui/RigPortrait';
import { THEMED_PALETTES_BY_ID } from '@/game/data/themedPalettes';
import { detectRuntimePerformanceTier, RUNTIME_TIER_LABELS } from '@/game/performanceProfile';
import { customMapToArea } from '@/game/data/customMaps';
import { availableChallengeContracts } from '@/game/data/vendor';

type SetupStep = 'companion' | 'look';

export interface RunSetupScreenProps {
  /** Launch continues into a run; manage returns to the hideout after saving. */
  intent: 'launch' | 'manage';
  areaId?: string;
  challengeIds?: string[];
  onBack: () => void;
  onComplete: () => void;
}

const ART_STYLES: Array<{
  id: MetaState['lokPetArtStyle'];
  label: string;
  description: string;
}> = [
  { id: 'pixel-core', label: 'Pixel Core', description: 'The classic pixel rig.' },
  { id: 'neon-signal', label: 'Neon Flight', description: 'Glow-forward companion scan.' },
  { id: 'holo-card', label: 'Holo Card', description: 'A collectible-card finish.' },
];

const GRAPHICS: Array<{ id: MetaState['graphicsQuality']; label: string; description: string }> = [
  { id: 'performance', label: 'Compatibility', description: 'Older phones and long sessions.' },
  { id: 'balanced', label: 'Balanced', description: 'Stable detail for most phones.' },
  { id: 'high', label: 'High', description: 'iPhone 17 Pro-class and desktop.' },
];

const BORDERS: Array<{ id: MetaState['uiBorderStyle']; label: string; icon: typeof Grid3X3 }> = [
  { id: 'square', label: 'Square', icon: Grid3X3 },
  { id: 'soft', label: 'Soft', icon: Sparkles },
  { id: 'round', label: 'Round', icon: Circle },
];

function selectClass(selected: boolean) {
  return selected
    ? 'border-primary bg-primary/15 text-white shadow-[0_0_26px_rgba(34,211,238,.12)]'
    : 'border-white/15 bg-black/25 text-white/65 hover:border-white/45 hover:text-white';
}

export function RunSetupScreen({ intent, areaId, challengeIds = [], onBack, onComplete }: RunSetupScreenProps) {
  const t = useT();
  const {
    meta,
    unlockedAreas,
    selectedCharacter,
    setLokPetLoadout,
    setLokPetArtStyle,
    setUiBorderStyle,
    setLokPetBorderStyle,
    setCharacterBorderStyle,
    setGraphicsQuality,
    setUiPanelLayout,
    setMinimapVisible,
    equipPalette,
    equipUiTheme,
    selectUiThemeSwatch,
  } = useMeta();
  const sfx = useSfxPlayer(getActiveSoundPackStyle(meta.activeSoundPackId), meta.sfxEnabled);
  const [step, setStep] = useState<SetupStep>('companion');
  const [direction, setDirection] = useState<'right' | 'left'>('right');
  const [selectedPetIds, setSelectedPetIds] = useState<string[]>(() => meta.selectedLokPetIds.filter(id => meta.savedLokPets.some(p => p.id === id && p.stamina > 0)).slice(0, lokPetTeamCapacity(selectedCharacter)));
  const [namesOpenId, setNamesOpenId] = useState<string | null>(null);
  const [artStyle, setArtStyle] = useState(meta.lokPetArtStyle);
  const [graphicsQuality, setGraphicsQualityChoice] = useState(meta.graphicsQuality);
  const [borderStyle, setBorderStyle] = useState(meta.uiBorderStyle);
  const [lokPetBorderStyle, setLokPetBorderStyleChoice] = useState(meta.lokPetBorderStyle);
  const [characterBorderStyle, setCharacterBorderStyleChoice] = useState(meta.characterBorderStyle);
  const [panelLayout, setPanelLayout] = useState(meta.uiPanelLayout);
  const [minimapVisible, setMinimapVisibleChoice] = useState(meta.minimapVisible);
  const readyPets = meta.savedLokPets.filter((pet) => pet.stamina > 0);
  const regularReadyPets = readyPets.filter((pet) => !pet.roll.legendary);
  const legendaryReadyPets = readyPets.filter((pet) => pet.roll.legendary);
  const capacity = lokPetTeamCapacity(selectedCharacter);
  const isLaunch = intent === 'launch';
  const ownedPalettes = effectiveCatalogIds(meta, 'palettes', meta.ownedPaletteIds).map((id) => THEMED_PALETTES_BY_ID[id]).filter(Boolean);
  const ownedUiThemeIds = effectiveCatalogIds(meta, 'uiThemes', meta.ownedUiThemeIds);
  const ownedUiThemes = UI_THEMES.filter((theme) => ownedUiThemeIds.includes(theme.id));
  const activeSwatchId = activeUiThemeSwatchId(meta);
  const paletteIndex = Math.max(0, ownedPalettes.findIndex((palette) => palette.id === meta.activePaletteId));
  // The slider walks the interface themes you own (what the list below shows); a lone palette gave it nothing to slide through.
  const themeIndex = Math.max(0, ownedUiThemes.findIndex((theme) => theme.id === meta.uiTheme));
  const runtimeTier = detectRuntimePerformanceTier();
  const customMap = areaId ? meta.customMaps.find((map) => map.id === areaId) : undefined;
  const briefingArea = areaId ? unlockedAreas.find((area) => area.id === areaId) ?? (customMap ? customMapToArea(customMap) : undefined) : undefined;
  const briefingPets = meta.savedLokPets.filter((pet) => selectedPetIds.includes(pet.id) && pet.stamina > 0);
  const briefingContracts = availableChallengeContracts(meta).filter((contract) => challengeIds.includes(contract.id));
  const briefingModifiers = Object.entries(meta.runModifiers)
    .filter(([, enabled]) => enabled)
    .map(([key]) => key.replace(/Enabled$/, '').replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`).trim());

  // One slot behaves like a radio button, as before; Collector characters can take a full team.
  const togglePet = (id: string) => {
    sfx.play('uiClick');
    setSelectedPetIds((current) => {
      if (capacity <= 1) return [id];
      if (current.includes(id)) return current.filter((x) => x !== id);
      return current.length >= capacity ? current : [...current, id];
    });
  };

  const goToStep = (next: SetupStep) => {
    if (next === step) return;
    sfx.play('uiNav');
    setDirection(next === 'look' ? 'right' : 'left');
    setStep(next);
  };

  const continueWithCompanion = () => {
    setLokPetLoadout(selectedPetIds);
    goToStep('look');
  };

  const saveLookAndFinish = () => {
    setLokPetLoadout(selectedPetIds);
    setLokPetArtStyle(artStyle);
    setGraphicsQuality(graphicsQuality);
    setUiBorderStyle(borderStyle);
    setLokPetBorderStyle(lokPetBorderStyle);
    setCharacterBorderStyle(characterBorderStyle);
    setUiPanelLayout(panelLayout);
    setMinimapVisible(minimapVisible);
    onComplete();
  };

  return (
    <main className="safe-edges min-h-[100dvh] bg-[#05060b] px-3 py-4 text-white sm:px-6 sm:py-7" data-testid="screen-run-setup">
      <div className="mx-auto w-full max-w-5xl">
        {isLaunch && briefingArea ? (
          <section className="mb-4 border border-cyan-200/25 bg-cyan-950/15 p-4 sm:p-5" data-testid="run-briefing-card">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <p className="font-mono text-[10px] font-black uppercase tracking-[.22em] text-cyan-200">Run briefing · ready when you are</p>
                <h2 className="mt-1 text-lg font-black uppercase text-white">{briefingArea.name}</h2>
                <p className="mt-1 max-w-3xl text-xs leading-relaxed text-white/70">{briefingArea.description}</p>
              </div>
              <div className="grid min-w-44 gap-2 text-right sm:text-left">
                <p className="font-mono text-[10px] uppercase text-white/55">Operator <span className="ml-1 font-bold text-white">{selectedCharacter.name}</span></p>
                <p className="font-mono text-[10px] uppercase text-white/55">LokPets <span className="ml-1 font-bold text-white">{briefingPets.length ? briefingPets.map((pet) => pet.name ?? pet.roll.name).join(', ') : 'None selected'}</span></p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 border-t border-white/10 pt-3 font-mono text-[9px] uppercase tracking-wider text-white/55">
              <span>Move: WASD / arrows, touch or left stick</span>
              <span>Dash: Shift, touch or B (default)</span>
              <span>Modifiers: {briefingModifiers.length ? briefingModifiers.join(', ') : 'Standard rules'}</span>
              {briefingContracts.length ? <span className="text-amber-200">Contracts: {briefingContracts.map((contract) => contract.name).join(', ')}</span> : <span>No optional contracts</span>}
            </div>
          </section>
        ) : null}
        <header className="flex items-start justify-between gap-4 border-b border-white/15 pb-4">
          <div>
            <button
              type="button"
              onClick={onBack}
              className="mb-3 inline-flex min-h-10 items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[.17em] text-white/55 hover:text-white"
              data-testid="button-run-setup-back"
            >
              <ArrowLeft className="h-4 w-4" /> Hideout
            </button>
            <p className="font-mono text-[10px] font-black uppercase tracking-[.28em] text-cyan-200">Before the block</p>
            <h1 className="mt-1 text-3xl font-black uppercase tracking-tight sm:text-5xl">{isLaunch ? 'Run setup' : 'LokPet & Look Lab'}</h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/60">
              {isLaunch ? `Choose ${selectedCharacter.name}'s companion, then make the screen yours.` : 'Change your companion and look anytime. Nothing here changes stats or rewards.'}
            </p>
          </div>
        </header>

        <div className="relative mt-4"><WalkAlongPanel areaId={areaId} /></div>

        <div role="tablist" aria-label="Setup step" className="relative mt-5 flex border border-white/15 bg-black/25" data-testid="run-setup-tabs">
          <button
            type="button"
            role="tab"
            aria-selected={step === 'companion'}
            onClick={() => goToStep('companion')}
            className={`relative flex-1 px-4 py-3 font-mono text-[11px] font-bold uppercase tracking-widest transition-colors ${step === 'companion' ? 'text-white' : 'text-white/55 hover:text-white'}`}
            data-testid="tab-run-setup-companion"
          >
            1 · LokPet
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={step === 'look'}
            onClick={() => goToStep('look')}
            className={`relative flex-1 px-4 py-3 font-mono text-[11px] font-bold uppercase tracking-widest transition-colors ${step === 'look' ? 'text-white' : 'text-white/55 hover:text-white'}`}
            data-testid="tab-run-setup-look"
          >
            2 · Your look
          </button>
          <span
            aria-hidden
            className="absolute bottom-0 h-0.5 w-1/2 bg-gradient-to-r from-cyan-300 via-pink-300 to-cyan-300 transition-transform duration-300 ease-out"
            style={{ transform: step === 'companion' ? 'translateX(0)' : 'translateX(100%)' }}
          />
        </div>

        <div className="overflow-x-clip">
        <div key={step} className={direction === 'right' ? 'settings-slide-from-right' : 'settings-slide-from-left'} role="tabpanel">
        {step === 'companion' ? (
          <section className="mt-5">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] font-black uppercase tracking-[.22em] text-pink-200">1 · Pick a LokPet</p>
                <h2 className="mt-1 text-xl font-black uppercase">Your run companion</h2>
              </div>
              <p className="text-xs text-white/50" data-testid="run-setup-slot-hint">
                {capacity > 1 ? `Pick up to ${capacity} · ${selectedPetIds.length}/${capacity} chosen` : 'Pick one now · more slots unlock with Collector characters'}
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <button
                type="button"
                onClick={() => { sfx.play('uiClick'); setSelectedPetIds([]); }}
                className={`min-h-36 border p-4 text-left transition ${selectedPetIds.length === 0 ? selectClass(true) : selectClass(false)}`}
                aria-pressed={selectedPetIds.length === 0}
                data-testid="button-run-setup-no-pet"
              >
                <span className="grid h-14 w-14 place-items-center border border-white/20 bg-black/40 text-white/55"><PawPrint className="h-7 w-7" /></span>
                <p className="mt-3 text-sm font-black uppercase">Go solo</p>
                <p className="mt-1 text-xs leading-relaxed text-white/50">No companion this run.</p>
              </button>
              {[...regularReadyPets, ...legendaryReadyPets].map((pet) => {
                const selected = selectedPetIds.includes(pet.id);
                return (
                  <Fragment key={pet.id}>
                  {pet.roll.legendary && pet.id === legendaryReadyPets[0]?.id ? <div className="col-span-full mt-2 border-t border-amber-300/30 pt-3 font-mono text-[10px] font-black uppercase tracking-[.24em] text-amber-200">Legendary companions</div> : null}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => togglePet(pet.id)}
                    onKeyDown={(event) => {
                      if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
                        event.preventDefault();
                        togglePet(pet.id);
                      }
                    }}
                    className={`relative min-h-36 cursor-pointer border p-4 text-left transition ${selected ? selectClass(true) : selectClass(false)}`}
                    aria-pressed={selected}
                    data-testid={`button-run-setup-pet-${pet.id}`}
                  >
                    {selected ? <Check className="absolute right-3 top-3 h-4 w-4 text-pink-100" /> : null}
                    <div className="flex items-center gap-3">
                      <LokPetIcon silhouette={pet.roll.silhouette} palette={petEvolvedLook(pet).palette} overlays={petEvolvedLook(pet).overlays} size={72} className="bg-black/60" />
                      <div className="min-w-0">
                        <p className="flex min-w-0 items-center gap-1.5 truncate text-base font-black uppercase">
                          <span className="truncate" data-testid={`run-setup-pet-name-${pet.id}`}>{petNameplate(pet)}</span>
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              setNamesOpenId((open) => (open === pet.id ? null : pet.id));
                            }}
                            className="shrink-0 text-white/40 hover:text-white"
                            aria-label={`Names for ${petNameplate(pet)}`}
                            aria-expanded={namesOpenId === pet.id}
                            data-testid={`button-rename-pet-${pet.id}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        </p>
                        <p className="mt-1 font-mono text-[9px] uppercase tracking-widest text-pink-200">{pet.roll.rarityLabel} · Lv {pet.level ?? 1} · {pet.stamina}/3 charge</p>
                        <PetBondBadge pet={pet} className="mt-1" />
                        {hasBranchToChoose(pet) ? (
                          <p className="mt-1 font-mono text-[9px] font-bold uppercase tracking-widest text-cyan-200" data-testid={`run-setup-path-ready-${pet.id}`}>Evolution path ready · Kennel</p>
                        ) : null}
                        <p className="mt-2 text-xs text-white/55">{pet.roll.traitLabel}</p>
                      </div>
                    </div>
                    {namesOpenId === pet.id ? <PetNamesPanel pet={pet} /> : null}
                  </div>
                  </Fragment>
                );
              })}
            </div>

            {readyPets.length === 0 ? (
              <p className="mt-4 border border-amber-200/25 bg-amber-300/5 p-3 text-sm text-amber-100/75">
                No ready LokPets yet. You can go solo, then find a companion in LokPacks.
              </p>
            ) : null}

            <div className="mt-5 flex flex-wrap gap-3">
            <button type="button" data-pad-primary onClick={() => { setLokPetLoadout(selectedPetIds); onComplete(); }} className="min-h-14 bg-primary px-6 py-3 text-sm font-black uppercase text-primary-foreground hover:bg-white active:scale-[.98] transition" data-testid="button-run-setup-save-companion">{t(isLaunch ? 'journey.setup.play' : 'journey.setup.save')}</button>
            <button
              type="button"
              onClick={continueWithCompanion}
              className="flex min-h-14 w-full items-center justify-center gap-2 border border-cyan-100/60 bg-cyan-100 px-6 py-4 text-sm font-black uppercase tracking-[.18em] text-slate-950 transition hover:bg-white sm:w-auto"
              data-testid="button-run-setup-next"
            >
              Next · Set your look <ArrowLeft className="h-4 w-4 rotate-180" />
            </button>
            </div>
          </section>
        ) : (
          <section className="mt-5" data-lokpet-art-style={artStyle} data-ui-border-style={borderStyle} data-lokpet-border-style={lokPetBorderStyle} data-character-border-style={characterBorderStyle}>
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] font-black uppercase tracking-[.22em] text-cyan-200">2 · Optional · Look Lab</p>
                <h2 className="mt-1 text-xl font-black uppercase">Make it yours</h2>
              </div>
              <button type="button" onClick={() => { setLokPetLoadout(selectedPetIds); onComplete(); }} className="min-h-10 px-3 font-mono text-[10px] font-bold uppercase tracking-widest text-white/55 hover:text-white" data-testid="button-run-setup-skip-look">
                Skip look · use saved
              </button>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <section className="border border-white/15 bg-white/[.03] p-4 lg:col-span-2" data-testid="looks-palette-slider">
                <div className="flex items-center justify-between gap-3">
                  <div><h3 className="text-sm font-black uppercase">Theme palette slider</h3><p className="mt-1 text-xs text-white/55">Slide through every theme you own. The interface updates immediately.</p></div>
                  <span className="font-mono text-[10px] font-bold uppercase text-cyan-100">{ownedUiThemes.length > 1 ? ownedUiThemes[themeIndex]?.name : ownedPalettes[paletteIndex]?.name ?? 'Default'}</span>
                </div>
                <input type="range" min={0} max={Math.max(0, (ownedUiThemes.length > 1 ? ownedUiThemes.length : ownedPalettes.length) - 1)} value={ownedUiThemes.length > 1 ? themeIndex : paletteIndex} onChange={(event) => { const index = Number(event.target.value); if (ownedUiThemes.length > 1) { const theme = ownedUiThemes[index]; if (theme) equipUiTheme(theme.id); } else { const palette = ownedPalettes[index]; if (palette) equipPalette(palette.id); } }} className="mt-4 w-full accent-cyan-300" aria-label="Theme palette" />
              </section>
              <section className="border border-white/15 bg-white/[.03] p-4 lg:col-span-2" data-testid="looks-game-theme">
                <h3 className="text-sm font-black uppercase">Game interface theme</h3>
                <p className="mt-1 text-xs text-white/55">Choose an owned theme and its color. Menus update immediately.</p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {ownedUiThemes.map((theme) => {
                    const equipped = meta.uiTheme === theme.id;
                    return <div key={theme.id} className={`min-w-0 border p-3 ${equipped ? 'border-primary bg-primary/10' : 'border-white/15 bg-black/25'}`}>
                      <button type="button" onClick={() => equipUiTheme(theme.id)} aria-pressed={equipped} className="w-full text-left" data-testid={`button-looks-ui-theme-${theme.id}`}>
                        <span className="flex items-center justify-between gap-2 text-xs font-black uppercase"><span>{theme.name}</span>{equipped ? <Check className="h-4 w-4 text-primary" /> : null}</span>
                        <span className="mt-2 flex h-2 overflow-hidden border border-white/20" aria-hidden="true">{theme.swatches?.map((swatch) => <span key={swatch.id} className="flex-1" style={{ backgroundColor: `hsl(${swatch.primaryHsl})` }} />)}</span>
                      </button>
                      {equipped && theme.swatches ? <div className="mt-3 flex flex-wrap gap-2">{theme.swatches.map((swatch) => <button key={swatch.id} type="button" onClick={() => selectUiThemeSwatch(theme.id, swatch.id)} aria-pressed={activeSwatchId === swatch.id} className={`min-h-9 border px-2 py-1 text-[10px] font-bold ${activeSwatchId === swatch.id ? 'border-white text-white' : 'border-white/20 text-white/60 hover:border-white/60'}`} data-testid={`button-looks-ui-swatch-${theme.id}-${swatch.id}`}><span className="mr-1 inline-block h-3 w-3 border border-white/30 align-middle" style={{ backgroundColor: `hsl(${swatch.primaryHsl})` }} />{swatch.name}</button>)}</div> : null}
                    </div>;
                  })}
                </div>
              </section>
              <section className="border border-white/15 bg-white/[.03] p-4">
                <h3 className="flex items-center gap-2 text-sm font-black uppercase"><PawPrint className="h-4 w-4 text-pink-200" /> LokPet art style</h3>
                <p className="mt-1 text-xs text-white/55">A visual-only finish for portraits and cards.</p>
                <div className="mt-3 grid gap-2 sm:grid-cols-3">
                  {ART_STYLES.map((option) => (
                    <button key={option.id} type="button" onClick={() => setArtStyle(option.id)} className={`border p-3 text-left transition ${artStyle === option.id ? selectClass(true) : selectClass(false)}`} aria-pressed={artStyle === option.id} data-testid={`button-lokpet-art-${option.id}`}>
                      <div data-lokpet-art-style={option.id} className="mb-3"><LokPetIcon silhouette="jelly" palette={{ body: '#87529a', bodyDark: '#33214c', accent: '#f0abfc', glow: '#c084fc', eye: '#fef3c7' }} size={64} className="bg-black/60" /></div>
                      <p className="text-xs font-black uppercase">{option.label}</p>
                      <p className="mt-1 text-[11px] leading-snug text-white/50">{option.description}</p>
                    </button>
                  ))}
                </div>
              </section>

              <section className="border border-white/15 bg-white/[.03] p-4">
                <h3 className="flex items-center gap-2 text-sm font-black uppercase"><Cpu className="h-4 w-4 text-cyan-200" /> Device mode</h3>
                <p className="mt-1 text-xs text-white/55">Detected: <span className="font-bold text-cyan-100">{RUNTIME_TIER_LABELS[runtimeTier]}</span>. Difficulty and rewards stay identical.</p>
                <p className="mt-1 text-[11px] leading-relaxed text-white/45">Million Horde adapts its fully simulated nearby crowd to this device while the larger population stays aggregated.</p>
                <div className="mt-3 grid gap-2 sm:grid-cols-3">
                  {GRAPHICS.map((option) => (
                    <button key={option.id} type="button" onClick={() => setGraphicsQualityChoice(option.id)} className={`border p-3 text-left transition ${graphicsQuality === option.id ? selectClass(true) : selectClass(false)}`} aria-pressed={graphicsQuality === option.id} data-testid={`button-run-graphics-${option.id}`}>
                      <p className="text-xs font-black uppercase">{option.label}</p>
                      <p className="mt-1 text-[10px] leading-snug text-white/50">{option.description}</p>
                    </button>
                  ))}
                </div>
              </section>

              <section className="border border-white/15 bg-white/[.03] p-4">
                <h3 className="flex items-center gap-2 text-sm font-black uppercase"><Grid3X3 className="h-4 w-4 text-violet-200" /> Interface border</h3>
                <p className="mt-1 text-xs text-white/55">Menu cards and controls only.</p>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {BORDERS.map((option) => {
                    const Icon = option.icon;
                    return <button key={option.id} type="button" onClick={() => setBorderStyle(option.id)} className={`border p-3 text-center transition ${borderStyle === option.id ? selectClass(true) : selectClass(false)}`} aria-pressed={borderStyle === option.id} data-testid={`button-ui-border-${option.id}`}><Icon className="mx-auto h-5 w-5" /><p className="mt-2 text-[11px] font-black uppercase">{option.label}</p></button>;
                  })}
                </div>
              </section>

              <section className="border border-white/15 bg-white/[.03] p-4 lg:col-span-2" data-testid="portrait-border-controls">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="flex items-center gap-2 text-sm font-black uppercase"><Sparkles className="h-4 w-4 text-pink-200" /> Portrait borders</h3>
                    <p className="mt-1 text-xs text-white/55">LokPets and characters each keep their own frame choice. More frames can be added without changing this setup.</p>
                  </div>
                  <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-white/50">
                    <span>Independent</span><span className="h-1 w-1 rounded-full bg-pink-200" /><span>Visual only</span>
                  </div>
                </div>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <div>
                    <div className="flex items-center gap-3">
                      <LokPetIcon silhouette="jelly" palette={{ body: '#87529a', bodyDark: '#33214c', accent: '#f0abfc', glow: '#c084fc', eye: '#fef3c7' }} size={54} className="bg-black/60" />
                      <div><p className="text-xs font-black uppercase">LokPet frame</p><p className="text-[11px] text-white/50">For companion portraits and cards.</p></div>
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-2">
                      {BORDERS.map((option) => {
                        const Icon = option.icon;
                        return <button key={option.id} type="button" onClick={() => setLokPetBorderStyleChoice(option.id)} className={`border p-2 text-center transition ${lokPetBorderStyle === option.id ? selectClass(true) : selectClass(false)}`} aria-pressed={lokPetBorderStyle === option.id} data-testid={`button-lokpet-border-${option.id}`}><Icon className="mx-auto h-4 w-4" /><p className="mt-1 text-[10px] font-black uppercase">{option.label}</p></button>;
                      })}
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center gap-3">
                      <span className="grid h-[54px] w-[54px] place-items-center overflow-hidden border border-white/25 bg-black/60"><RigPortrait rig={selectedCharacter.rig} palette={selectedCharacter.palette} anim="idle" size={48} /></span>
                      <div><p className="text-xs font-black uppercase">Character frame</p><p className="text-[11px] text-white/50">For playable character portraits and cards.</p></div>
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-2">
                      {BORDERS.map((option) => {
                        const Icon = option.icon;
                        return <button key={option.id} type="button" onClick={() => setCharacterBorderStyleChoice(option.id)} className={`border p-2 text-center transition ${characterBorderStyle === option.id ? selectClass(true) : selectClass(false)}`} aria-pressed={characterBorderStyle === option.id} data-testid={`button-character-border-${option.id}`}><Icon className="mx-auto h-4 w-4" /><p className="mt-1 text-[10px] font-black uppercase">{option.label}</p></button>;
                      })}
                    </div>
                  </div>
                </div>
              </section>

              <section className="border border-white/15 bg-white/[.03] p-4">
                <h3 className="flex items-center gap-2 text-sm font-black uppercase"><Monitor className="h-4 w-4 text-amber-200" /> HUD basics</h3>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {(['slideout', 'rail'] as const).map((layout) => <button key={layout} type="button" onClick={() => setPanelLayout(layout)} className={`border p-3 text-left transition ${panelLayout === layout ? selectClass(true) : selectClass(false)}`} aria-pressed={panelLayout === layout}><p className="text-xs font-black uppercase">{layout === 'slideout' ? 'Compact' : 'Original'}</p><p className="mt-1 text-[10px] text-white/50">{layout === 'slideout' ? 'Tighter panels' : 'Full roster rail'}</p></button>)}
                </div>
                <button type="button" onClick={() => setMinimapVisibleChoice((visible) => !visible)} className={`mt-2 flex w-full items-center justify-between border p-3 text-left transition ${minimapVisible ? selectClass(true) : selectClass(false)}`} aria-pressed={minimapVisible}><span className="text-xs font-black uppercase">Minimap</span><span className="font-mono text-[10px] uppercase">{minimapVisible ? 'On' : 'Off'}</span></button>
              </section>
            </div>

            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
              <button type="button" onClick={() => goToStep('companion')} className="min-h-11 px-3 font-mono text-[10px] font-bold uppercase tracking-widest text-white/55 hover:text-white">Back · LokPet</button>
              <button type="button" onClick={saveLookAndFinish} className="flex min-h-14 items-center justify-center gap-2 bg-cyan-100 px-7 py-4 text-sm font-black uppercase tracking-[.18em] text-slate-950 hover:bg-white" data-testid="button-run-setup-finish">
                {isLaunch ? 'Start the run' : 'Save my look'} <ArrowLeft className="h-4 w-4 rotate-180" />
              </button>
            </div>
            <p className="mt-3 text-center font-mono text-[10px] uppercase tracking-wider text-white/40">Change this anytime from Looks & LokPets in the Hideout dock.</p>
          </section>
        )}
        </div>
        </div>
      </div>
    </main>
  );
}

export default RunSetupScreen;
