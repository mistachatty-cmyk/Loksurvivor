import * as Dialog from '@radix-ui/react-dialog';
import { useEffect, useRef, useState } from 'react';
import { advanceChestLatch, createChestLatch, isChestLatchAligned } from '@/game/engine/chestLatch';
import { useSfxPlayer } from '@/game/audio/useSfxPlayer';
import { getActiveSoundPackStyle } from '@/game/data/soundPacks';
import { useMeta } from '@/game/state/metaStore';
import { useT } from '@/lib/i18n';
import { useSavingPower } from '@/lib/powerSaver';
import { overlayContainer } from './ViewportOverlay';

export interface ChestReveal { title: string; message: string; success: boolean }

interface Props {
  window: number;
  onClose: () => void;
  onOpenChest: () => ChestReveal;
}

function Dial({ index, position, target, saving }: { index: number; position: number; target: number; saving: boolean }) {
  const aligned = position === target;
  return <svg aria-hidden="true" viewBox="0 0 92 92" className="h-[76px] w-[76px] shrink-0">
    <circle cx="46" cy="46" r="42" fill="#171310" stroke="#8d7150" strokeWidth="2"/>
    <circle cx="46" cy="46" r="35" fill="#302820" stroke="#6a5946" strokeWidth="3"/>
    {[0,1,2,3,4].map(i => <path key={i} transform={`rotate(${i*72} 46 46)`} d="M43 7h6v10h-6z" fill={i === target ? '#f5d38e' : '#6d6255'}/>)}
    <g style={{ transform: `rotate(${position*72}deg)`, transformOrigin: "46px 46px" }} className={saving ? undefined : "motion-safe:transition-transform motion-safe:duration-150"}>
      <path d="M46 18l10 15-6 3h-8l-6-3z" fill={aligned ? '#b7e395' : '#c99755'} stroke="#0d0c0a" strokeWidth="2"/>
      <circle cx="46" cy="46" r="15" fill="#a27c49" stroke="#e1b776" strokeWidth="2"/>
      <circle cx="46" cy="46" r="9" fill="#302820" stroke="#5a4330" strokeWidth="2"/>
    </g>
    <text x="46" y="51" fill="#fff1d0" fontSize="12" textAnchor="middle" fontWeight="bold">{index+1}</text>
  </svg>;
}

export function ChestLatchScene({ window, onClose, onOpenChest }: Props) {
  const t = useT();
  const { meta } = useMeta();
  const sfx = useSfxPlayer(getActiveSoundPackStyle(meta.activeSoundPackId), meta.sfxEnabled);
  const saving = useSavingPower();
  const [lock, setLock] = useState(() => createChestLatch(window));
  const lockRef = useRef(lock);
  const completed = useRef(false);
  const dials = useRef<Array<HTMLButtonElement | null>>([]);
  const releaseButton = useRef<HTMLButtonElement>(null);
  const pendingFocus = useRef<number | null>(null);
  const doneButton = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(document.activeElement as HTMLElement | null);
  const [reveal, setReveal] = useState<ChestReveal | null>(null);
  useEffect(() => { if (reveal) doneButton.current?.focus(); }, [reveal]);
  useEffect(() => {
    const index = pendingFocus.current;
    if (index === null) return;
    pendingFocus.current = null;
    const target = index < 0 ? releaseButton.current : dials.current[index];
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'nearest' });
  }, [lock]);
  const count = lock.positions.filter((p,i)=>p===lock.targets[i]).length;
  const aligned = isChestLatchAligned(lock);
  function turn(index: number) {
    if (completed.current) return;
    const next = advanceChestLatch(lockRef.current,index);
    if (next === lockRef.current) return;
    lockRef.current = next;
    if (next.positions[index] === next.targets[index] && document.documentElement.dataset.padNav === 'on' && document.activeElement === dials.current[index]) {
      const remaining = next.positions.map((p, i) => p !== next.targets[i] ? i : -1).filter(i => i >= 0);
      pendingFocus.current = remaining.find(i => i > index) ?? remaining[0] ?? -1;
    }
    setLock(next);
    sfx.play(next.positions[index] === next.targets[index] ? 'uiNav' : 'uiClick');
  }
  function finish() {
    if (completed.current) return;
    completed.current = true;
    const result = onOpenChest();
    setReveal(result);
    sfx.play(result.success ? 'cardPack' : 'purchaseFail');
  }
  return <Dialog.Root open onOpenChange={open => { if (!open) onClose(); }}>
    <Dialog.Portal container={overlayContainer()}>
      <Dialog.Overlay className="fixed inset-0 z-[180] bg-black/85"/>
      <Dialog.Content onOpenAutoFocus={event => { event.preventDefault(); dials.current[0]?.focus(); }} onCloseAutoFocus={event => {
        event.preventDefault();
        if (returnFocus.current?.isConnected) returnFocus.current.focus();
        else document.querySelector<HTMLElement>('[data-testid="hideout-preview-canvas"]')?.focus();
      }} aria-modal="true" data-testid="chest-latch-scene" className="fixed left-1/2 top-1/2 z-[181] max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-auto border border-[#9f7844] bg-[#171410] p-4 text-[#f6e8ce] shadow-[0_18px_60px_#000] sm:p-5">
        <div className="flex justify-between gap-3 border-b border-[#6a5135] pb-3">
          <div><p className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#d4ad73]">{t('chest.latch.kicker')}</p><Dialog.Title className="mt-1 text-2xl font-black uppercase tracking-tight">{t('hideout.prop.lucky-chest.label')}</Dialog.Title></div>
          <Dialog.Close asChild><button type="button" data-pad-back data-testid="button-close-chest-latch" className="min-h-11 shrink-0 self-start border border-[#786143] px-3 text-xs font-bold uppercase hover:bg-[#453322]">{t('chest.latch.close')}</button></Dialog.Close>
        </div>
        <Dialog.Description className="mt-3 text-sm leading-relaxed text-[#d0c1a8]">{reveal ? t('chest.latch.reveal') : t('chest.latch.instructions')}</Dialog.Description>
        {reveal ? <section role="status" className="mt-4 border border-[#9f7844] bg-[#282018] p-4" data-testid="chest-latch-result">
          <div aria-hidden="true" className="mx-auto mb-4 h-24 w-44">
            <svg viewBox="0 0 176 96" className="h-full w-full">
              <path d={reveal.success ? 'M20 44V14L38 7h100l18 7v30z' : 'M20 44V22l18-12h100l18 12v22z'} fill="#49331f" stroke="#bc9450" strokeWidth="3"/>
              <path d="M20 44h136v43H20z" fill="#715134" stroke="#bc9450" strokeWidth="3"/>
              <path d="M26 48h124v8H26zM32 63h112v6H32z" fill="#473020"/>
              <path d="M30 16h10v70H30zM136 16h10v70h-10z" fill="#bc9450"/>
              <path d="M77 46h22v22H77z" fill="#d2b16c" stroke="#402f20" strokeWidth="3"/>
              {reveal.success && <path d="M67 35h42l-21 13z" fill="#fff1a9"/>}
            </svg>
          </div>
          <p className="text-lg font-black">{reveal.title}</p><p className="mt-2 text-sm">{reveal.message}</p>
          <Dialog.Close asChild><button ref={doneButton} data-pad-primary className="mt-4 min-h-12 w-full bg-[#dbb46d] px-4 text-sm font-black uppercase text-[#20160c]" type="button">{t('chest.latch.done')}</button></Dialog.Close>
        </section> : <>
          <div className="mt-3 flex items-center justify-between text-xs font-bold text-[#e9cc91]"><span role="status">{t('chest.latch.progress', { count })}</span><div className="flex gap-1" aria-hidden="true">{[0,1,2].map(i => <div key={i} className={`h-2 w-7 border border-[#a3814e] ${i<count?'bg-[#b7e395]':'bg-[#2c251d]'}`}/>)}</div></div>
          <p className="mt-2 hidden text-xs text-[#e9cc91] [[data-pad-nav]_&]:block">A: turn the focused dial. Aligned dials advance automatically. B: cancel.</p>
          <div data-pad-group="chest-dials" className="mt-2 grid gap-2" aria-label={t('chest.latch.dials')}>
            {lock.positions.map((p,i) => <button key={i} ref={el => { dials.current[i] = el; }} type="button" data-testid={`chest-latch-dial-${i}`} data-target={lock.targets[i]} data-position={p} aria-label={t('chest.latch.dial', { number:i+1, position:p+1, target:lock.targets[i]!+1 })} aria-disabled={p===lock.targets[i]} onClick={()=>turn(i)} data-pad-primary={i===0?true:undefined} className={`flex min-h-[82px] w-full items-center gap-3 border p-1.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#fff1a9] ${p===lock.targets[i]?'border-[#83ac62] bg-[#25331d]':'border-[#705639] bg-[#241e18] hover:border-[#e3bc75]'} ${saving?'':'motion-safe:transition-colors active:bg-[#3a2c1d]'}`}>
              <Dial index={i} position={p} target={lock.targets[i]!} saving={saving}/>
              <div className="min-w-0 flex-1"><p className="text-sm font-black uppercase">{t('chest.latch.dialNumber',{number:i+1})}</p><p className="mt-1 font-mono text-xs text-[#e7c98c]">{t('chest.latch.position',{position:p+1,target:lock.targets[i]!+1})}</p><p className="mt-1 text-xs">{t(p===lock.targets[i]?'chest.latch.aligned':'chest.latch.turn')}</p></div>
            </button>)}
          </div>
          <button ref={releaseButton} type="button" disabled={!aligned} onClick={() => { if (isChestLatchAligned(lockRef.current)) finish(); }} data-testid="button-chest-release" className="mt-3 min-h-12 w-full bg-[#dbb46d] px-4 text-sm font-black uppercase text-[#20160c] disabled:bg-[#40372d] disabled:text-[#a79882]">{t('chest.latch.release')}</button>
          <button type="button" onClick={finish} data-testid="button-chest-skip" className="mt-2 min-h-11 w-full border border-[#6a5135] text-xs font-bold uppercase text-[#d0c1a8] hover:border-[#d4ad73]">{t('chest.latch.skip')}</button>
          <p className="mt-2 text-xs text-[#c0b198]">{t('chest.latch.noPenalty')}</p>
        </>}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
