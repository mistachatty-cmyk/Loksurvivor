import { useMemo, useState } from 'react';
import { BODY_BUILDS, HEIGHT_RANGE, WIDTH_RANGE, SKIN_TONES, minWidthFor, FORGE_CATEGORIES, FORGE_GROUPS, bodyFromBuild, buildOperatorRig, categoryOf, featureLabel, type FeatureField, type OperatorDesign } from '@/game/data/operatorForge';
import { addOperatorLayer, editOperatorLayer, removeOperatorLayer, MAX_EXTRA_LAYERS, clearOperatorAssets, equipOperatorAsset, OPERATOR_ASSET_COUNT, operatorAssetSwatch, recolorOperatorAsset } from '@/game/data/operatorAssets';
import { FORGE_MOTIONS, type ForgeMotion } from '@/game/sprites/operatorMotion';
import { EXTRA_LAYER_SLOTS, type ExtraLayerSlot } from '@/game/sprites/operatorDetail';
import type { RenderAnimName } from '@/game/types';
import { movementClip } from '@/game/sprites/movementMotion';
import { workshopPortraitFit } from '@/game/render/portraitFit';
import { RigPortrait } from './RigPortrait';

const BUTTON = 'min-h-11 min-w-0 border border-border bg-background px-3 py-2 text-xs font-bold text-slate-100 hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-40';
const ACTIVE = 'border-primary bg-primary/15 text-primary';
const FIELD = 'min-h-11 w-full border border-border bg-background px-3 text-sm text-slate-100';
const ACTIONS: RenderAnimName[] = ['idle', 'walk', 'attack', 'dash', 'crouch', 'hurt', 'death'];
const PAGE_SIZE = 12;

interface Props {
  design: OperatorDesign;
  name: string;
  onChange: (design: OperatorDesign) => void;
  onSave: () => void;
  onStudio: () => void;
  studioBusy: boolean;
  canSave: boolean;
}

export function OperatorAssetsPanel({ design, name, onChange, onSave, onStudio, studioBusy, canSave }: Props) {
  const [slot, setSlot] = useState<FeatureField>('headwear');
  const [addLayer, setAddLayer] = useState(false);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [anim, setAnim] = useState<RenderAnimName>('idle');
  const [pose, setPose] = useState<number | undefined>(undefined);
  const [replay, setReplay] = useState(0);
  const cat = categoryOf(slot);
  const canStack = EXTRA_LAYER_SLOTS.includes(slot as ExtraLayerSlot);
  const layers = design.extraLayers ?? [];
  const rig = useMemo(() => buildOperatorRig(design), [design]);
  const frames = movementClip(rig, anim);
  const fit = useMemo(() => workshopPortraitFit(rig, ACTIONS, 208), [rig]);
  const filtered = useMemo(() => cat.ids.filter(id => featureLabel(id).toLowerCase().includes(query.trim().toLowerCase())), [cat, query]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const previews = useMemo(() => filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE).map(id => ({
    id, rig: operatorAssetSwatch(design, slot, id),
  })), [filtered, currentPage, design, slot]);
  const selectSlot = (next: FeatureField) => { setSlot(next); setAddLayer(false); setPage(0); setQuery(''); };
  const chooseAnim = (next: RenderAnimName) => { setAnim(next); setPose(undefined); setReplay(i => i + 1); };
  const changeMotion = (motion: string) => {
    const next = { ...design, motion: motion ? motion as ForgeMotion : undefined };
    setPose(undefined); setReplay(i => i + 1); onChange(next);
  };
  const equipped = design.style !== 'classic';
  return <section className="mt-5 space-y-4" data-testid="operator-assets-panel">
    <div className="border border-primary/40 bg-card p-4">
      <p className="font-mono text-[10px] font-bold uppercase tracking-[.22em] text-primary">Modular workshop / assets</p>
      <h2 className="mt-1 text-xl font-black uppercase">Build from the body up</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Combine independent parts, recolor each slot, and preview the same assembly in motion. All pieces use the body's animation anchors, so you can swap clothing or gear without redrawing a hero.</p>
      <p className="mt-3 text-xs font-bold text-primary">{OPERATOR_ASSET_COUNT} part choices · {FORGE_CATEGORIES.length} equipment slots · {FORGE_MOTIONS.length} motion sets</p>
    </div>
    <div className="grid gap-4 lg:grid-cols-[minmax(0,290px)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-4 lg:sticky lg:top-3 lg:self-start">
        <section className="border border-border bg-card p-3" aria-label="Assembly preview">
          <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-black uppercase">Live assembly</h3><span className="text-xs text-muted-foreground">{equipped ? 'Layered' : 'Classic body'}</span></div>
          <div className="mt-3 grid place-items-center overflow-hidden border border-primary/20 bg-[radial-gradient(ellipse_at_center,#374353_0%,#18232e_50%,#101722_100%)] py-2">
            <RigPortrait key={replay + ':' + anim} rig={rig} palette={design.palette} anim={anim} size={208} pixelScale={fit.scale} baseline={fit.baseline} animated={pose === undefined} poseMs={pose === undefined ? undefined : Math.min(pose, frames.frames.length - 1) * frames.frameMs} />
          </div>
          <p className="mt-2 truncate text-sm font-bold">{name || 'New operator'}</p>
          <div className="mt-2 grid grid-cols-3 gap-1" aria-label="Preview action">{ACTIONS.map(action => <button key={action} className={BUTTON + (anim === action ? ' ' + ACTIVE : '')} type="button" aria-pressed={anim === action} onClick={() => chooseAnim(action)}>{featureLabel(action)}</button>)}</div>
          <div className="mt-2 flex flex-wrap gap-1" aria-label="Inspect pose">{frames.frames.map((_, i) => <button key={i} type="button" className={BUTTON + (pose === i ? ' ' + ACTIVE : '')} aria-label={'Inspect frame ' + (i + 1)} aria-pressed={pose === i} onClick={() => setPose(i)}>{i + 1}</button>)}</div>
          <p className="mt-2 text-xs tabular-nums text-muted-foreground">{frames.frames.length} poses / {frames.frameMs * frames.frames.length} ms {frames.loop === false ? 'one-shot' : 'loop'}</p>
          <button className={BUTTON + ' mt-2 w-full'} type="button" onClick={() => { setPose(undefined); setReplay(i => i + 1); }}>Replay {anim}</button>
          <label className="mt-3 block text-xs font-bold">Motion set<select aria-label="Motion set" value={design.motion ?? ''} className={FIELD + ' mt-1'} onChange={e => changeMotion(e.target.value)}><option value="">Original Forge motion</option>{FORGE_MOTIONS.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
          <p className="mt-2 text-xs text-muted-foreground">{FORGE_MOTIONS.find(m => m.id === design.motion)?.note ?? 'Keep the motion of your existing Forge design.'}</p>
          <div className="mt-3 grid gap-2"><button className={BUTTON + ' ' + ACTIVE} type="button" disabled={!canSave} onClick={onSave}>Save operator</button><button className={BUTTON} type="button" disabled={!canSave || studioBusy} onClick={onStudio}>{studioBusy ? 'Preparing layered draft…' : 'Open layered Studio draft'}</button></div>
          <p className="mt-2 text-[11px] text-muted-foreground">Studio creates a separate 8-view draft of the five standard clips. Dash uses the existing dodge action in runs; crouch is a pose preview only.</p>
        </section>
        <section className="border border-border bg-card p-3"><h3 className="text-sm font-black uppercase">Base body</h3><label className="mt-2 block text-xs">Body build<select className={FIELD + ' mt-1'} aria-label="Asset body build" value={design.body.build} onChange={e => onChange({ ...design, body: bodyFromBuild(e.target.value) })}>{BODY_BUILDS.map(b => <option value={b.id} key={b.id}>{b.label}</option>)}</select></label><div className="mt-3 grid grid-cols-2 gap-2"><label className="text-xs">Height <input aria-label="Asset body height" type="number" min={HEIGHT_RANGE.min} max={HEIGHT_RANGE.max} value={design.body.height} className={FIELD + ' mt-1'} onChange={e => onChange({ ...design, body: { ...design.body, height: Math.max(HEIGHT_RANGE.min, Math.min(HEIGHT_RANGE.max, Math.round(Number(e.target.value)))) } })} /></label><label className="text-xs">Width <input aria-label="Asset body width" type="number" min={minWidthFor(design.body.build)} max={WIDTH_RANGE.max} value={design.body.width} className={FIELD + ' mt-1'} onChange={e => onChange({ ...design, body: { ...design.body, width: Math.max(minWidthFor(design.body.build), Math.min(WIDTH_RANGE.max, Math.round(Number(e.target.value)))) } })} /></label></div>
          <label className="mt-3 block text-xs">Skin tone<select aria-label="Asset skin tone" className={FIELD + ' mt-1'} value={SKIN_TONES.find(t => t.hex === design.palette.skin)?.hex ?? ''} onChange={e => { const skin = e.target.value; if (skin) onChange({ ...design, palette: { ...design.palette, skin }, paletteSpec: { ...design.paletteSpec, skin } }); }}><option value="">Custom</option>{SKIN_TONES.map(t => <option key={t.id} value={t.hex}>{t.label}</option>)}</select></label>
          <button type="button" className={BUTTON + ' mt-2 w-full'} onClick={() => onChange(clearOperatorAssets(design))}>Start with bare body</button><p className="mt-1 text-xs text-muted-foreground">Clears equipment only. Undo restores your previous stack.</p></section>
      </div>
      <div className="min-w-0 flex flex-col gap-4">
        <section className="order-2 border border-primary/30 bg-card p-3" aria-label="Extra equipment layers">
          <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-black uppercase">Extra equipment layers</h3><span className="font-mono text-xs text-primary">{layers.length}/{MAX_EXTRA_LAYERS}</span></div>
          <p className="mt-1 text-xs text-muted-foreground">Stack accessories, back items and held gear. Adjust each piece in sprite pixels; positive Y moves upward. All pieces retain their body anchor.</p>
          {layers.length === 0 && <p className="mt-3 border border-dashed border-border p-3 text-xs text-muted-foreground">Select an Extras slot in the library and use Add extra layer.</p>}
          <div className="mt-3 space-y-2">{layers.map((layer, index) => <div key={index} data-testid={'extra-layer-' + index} className="border border-border bg-background/60 p-2">
            <div className="flex items-center justify-between gap-2"><div className="shrink-0 border border-border bg-[#263240] lg:hidden" aria-label="Assembled preview"><RigPortrait rig={rig} palette={design.palette} size={76} animated={false} /></div><div className="min-w-0 flex-1"><p className="break-words text-sm font-bold">{featureLabel(layer.asset)}</p><p className="text-[10px] uppercase text-muted-foreground">{categoryOf(layer.slot).label} / Layer {index + 1}</p></div><button className={BUTTON} type="button" aria-label={'Remove layer ' + (index + 1)} onClick={() => onChange(removeOperatorLayer(design, index))}>Remove</button></div>
            <label className="mt-2 block text-xs">Color<select className={FIELD + ' mt-1'} aria-label={'Layer ' + (index + 1) + ' color'} value={layer.color} onChange={e => onChange(editOperatorLayer(design, index, { color: e.target.value as keyof OperatorDesign['palette'] }))}>{Object.keys(design.palette).map(color => <option key={color} value={color}>{featureLabel(color)}</option>)}</select></label>
            {layer.slot === 'held' && <label className="mt-2 block text-xs">Grip hand<select className={FIELD + ' mt-1'} aria-label={'Layer ' + (index + 1) + ' grip hand'} value={layer.hand ?? 'right'} onChange={e => onChange(editOperatorLayer(design, index, { hand: e.target.value === 'left' ? 'left' : undefined }))}><option value="right">Right hand</option><option value="left">Left hand</option></select></label>}
            <div className="mt-2 grid grid-cols-2 gap-2">{(['x', 'y'] as const).map(axis => <div key={axis}><p className="text-xs font-bold">{axis.toUpperCase()} offset: {layer[axis]}</p><div className="mt-1 grid grid-cols-2 gap-1"><button className={BUTTON} type="button" aria-label={'Layer ' + (index + 1) + ' ' + axis + ' decrease'} disabled={layer[axis] <= -3} onClick={() => onChange(editOperatorLayer(design, index, { [axis]: layer[axis] - 1 }))}>-1</button><button className={BUTTON} type="button" aria-label={'Layer ' + (index + 1) + ' ' + axis + ' increase'} disabled={layer[axis] >= 3} onClick={() => onChange(editOperatorLayer(design, index, { [axis]: layer[axis] + 1 }))}>+1</button></div></div>)}</div>
          </div>)}</div>
        </section>
        <section className="order-3 border border-border bg-card p-3"><h3 className="text-sm font-black uppercase">Equipment stack</h3><p className="mt-1 text-xs text-muted-foreground">Select a slot to browse its compatible pieces. Each slot is independent.</p>
          <div className="mt-3 space-y-3">{FORGE_GROUPS.map(group => <div key={group}><p className="mb-1 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{group}</p><div className="grid grid-cols-2 gap-1 sm:grid-cols-3">{FORGE_CATEGORIES.filter(c => c.group === group).map(c => <button type="button" key={c.field} data-testid={'asset-slot-' + c.field} aria-pressed={slot === c.field} onClick={() => selectSlot(c.field)} className={BUTTON + ' text-left ' + (slot === c.field ? ACTIVE : '')}><span className="block">{c.label}</span><span className="mt-1 block truncate text-[10px] font-normal text-muted-foreground">{equipped ? featureLabel(design.look[c.field]) : 'Not equipped'}</span></button>)}</div></div>)}</div>
        </section>
        <section className="order-1 border border-primary/25 bg-card p-3" aria-label="Asset library">
          <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="text-lg font-black uppercase">{cat.label}</h3><span className="text-xs text-muted-foreground">{filtered.length} choices</span></div>
          <label className="mt-3 block text-xs font-bold">Equipment slot<select aria-label="Equipment slot" className={FIELD + ' mt-1'} value={slot} onChange={e => selectSlot(e.target.value as FeatureField)}>{FORGE_GROUPS.map(group => <optgroup key={group} label={group}>{FORGE_CATEGORIES.filter(c => c.group === group).map(c => <option key={c.field} value={c.field}>{c.label}</option>)}</optgroup>)}</select></label>
          <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_145px]"><input aria-label="Search parts" className={FIELD} value={query} placeholder={'Search ' + cat.label.toLowerCase()} onChange={e => { setQuery(e.target.value); setPage(0); }} /><label className="text-xs"><span className="sr-only">Selected part color</span><select aria-label="Selected part color" className={FIELD} value={design.look[cat.colorField]} onChange={e => onChange(recolorOperatorAsset(design, slot, e.target.value as keyof OperatorDesign['palette']))}>{Object.keys(design.palette).map(color => <option value={color} key={color}>{featureLabel(color)}</option>)}</select></label></div>
          {slot === 'held' && !addLayer && <label className="mt-3 block text-xs font-bold">Primary grip hand<select aria-label="Primary grip hand" className={FIELD + ' mt-1'} value={design.heldHand ?? 'right'} onChange={e => { onChange({ ...design, heldHand: e.target.value === 'left' ? 'left' : undefined }); setReplay(i => i + 1); }}><option value="right">Right hand</option><option value="left">Left hand (mirrored attack)</option></select><p className="mt-1 text-xs font-normal text-muted-foreground">Choose the striking hand. Extra held pieces can use the other hand.</p></label>}
          {canStack && <div className="mt-3 grid grid-cols-2 gap-1" aria-label="Part placement mode"><button className={BUTTON + (!addLayer ? ' ' + ACTIVE : '')} aria-pressed={!addLayer} type="button" onClick={() => setAddLayer(false)}>Replace slot</button><button className={BUTTON + (addLayer ? ' ' + ACTIVE : '')} aria-pressed={addLayer} type="button" onClick={() => setAddLayer(true)}>Add extra layer</button><p className="col-span-2 text-xs text-muted-foreground">{addLayer ? 'Choose a piece below to add it without replacing the equipped item.' : 'Choose a piece to replace the primary slot.'} {layers.length}/{MAX_EXTRA_LAYERS} extra pieces.</p></div>}
          <div className="mt-3 flex items-center gap-3 border border-border bg-background/60 p-2 lg:hidden" aria-label="Current assembly"><RigPortrait rig={rig} palette={design.palette} size={88} animated={false} /><div className="min-w-0"><p className="text-xs font-bold">Current assembly</p><p className="text-xs text-muted-foreground">{equipped ? featureLabel(design.look[slot]) : 'Bare body'}</p></div></div>
          <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4" data-testid="asset-grid">{previews.map(item => {
            const selected = !addLayer && equipped && design.look[slot] === item.id;
            return <button type="button" key={item.id} data-testid={'asset-part-' + item.id} aria-pressed={selected} aria-label={(addLayer ? 'Add ' : 'Equip ') + featureLabel(item.id)} disabled={addLayer && (layers.length >= MAX_EXTRA_LAYERS || item.id === cat.none)} onClick={() => { onChange(addLayer ? addOperatorLayer(design, slot as ExtraLayerSlot, item.id) : equipOperatorAsset(design, slot, item.id)); setReplay(i => i + 1); }} className={'min-w-0 border p-1 text-center disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ' + (selected ? ACTIVE : 'border-border bg-background hover:border-primary')}><div className="grid place-items-center bg-[#263240]">{item.rig ? <RigPortrait rig={item.rig} palette={design.palette} size={80} animated={false} /> : <span className="grid h-20 place-items-center text-xs text-muted-foreground">Bare</span>}</div><span className="block break-words py-1 text-[11px] font-bold">{featureLabel(item.id)}</span><span className="block text-[10px] text-muted-foreground">{selected ? 'Equipped' : addLayer ? 'Add layer' : 'Equip'}</span></button>;
          })}</div>
          {!previews.length && <p className="mt-4 py-4 text-sm text-muted-foreground">No matching parts. Try another search.</p>}
          <div className="mt-3 flex items-center justify-between gap-2"><button className={BUTTON} type="button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous</button><span className="text-xs">{currentPage + 1} / {pageCount}</span><button className={BUTTON} type="button" disabled={currentPage + 1 >= pageCount} onClick={() => setPage(currentPage + 1)}>Next</button></div>
        </section>
      </div>
    </div>
  </section>;
}
