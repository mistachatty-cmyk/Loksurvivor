/**
 * LeaveGuard -- an always-visible way out of matches that have no pause of their own (the Lok Drop and Ring Run
 * Rush). Tap Leave (or Escape, or Start on a controller) and a small card asks once; B or Escape keeps playing,
 * Start again leaves. The match keeps running behind the card, which is fine for solo practice and the Lok Drop.
 */
import { useEffect, useRef, useState } from 'react';

import { useT } from '@/lib/i18n';
import { lokPad } from '../../../../lib/lok-universe/src/gamepad';
import { CREAM, ESPRESSO } from './boardShared';
import { PartyButton } from './boardUi';

export function LeaveGuard({ onLeave }: { onLeave: () => void }) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  const askingRef = useRef(asking);
  askingRef.current = asking;
  const leaveRef = useRef(onLeave);
  leaveRef.current = onLeave;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.repeat) setAsking((v) => !v);
    };
    window.addEventListener('keydown', key);
    const off = lokPad.subscribe((f) => {
      if (f.pressed.has('menu')) {
        if (askingRef.current) leaveRef.current();
        else setAsking(true);
      }
      else if (f.pressed.has('b')) setAsking(false);
    });
    return () => { window.removeEventListener('keydown', key); off(); };
  }, []);
  return (
    <>
      {!asking ? (
        <button type="button" onClick={() => setAsking(true)} className="absolute left-3 top-3 z-40 rounded-full border-[3px] px-3 py-1 text-[11px] font-black uppercase" style={{ background: CREAM, borderColor: ESPRESSO, color: ESPRESSO }} data-testid="button-party-leave">
          {t('lokParty.leave.button')}
        </button>
      ) : (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label={t('lokParty.leave.ask')}>
          <div className="flex w-[min(92vw,320px)] flex-col gap-3 rounded-2xl border-[3px] p-4 text-center" style={{ background: CREAM, borderColor: ESPRESSO, color: ESPRESSO }}>
            <div className="text-lg font-black">{t('lokParty.leave.ask')}</div>
            <PartyButton tone="gold" big onPress={() => setAsking(false)}>{t('lokParty.leave.stay')}</PartyButton>
            <PartyButton tone="plain" onPress={onLeave}>{t('lokParty.pause.quit')}</PartyButton>
            <div className="text-[11px] font-bold opacity-60">{t('lokParty.leave.hint')}</div>
          </div>
        </div>
      )}
    </>
  );
}
