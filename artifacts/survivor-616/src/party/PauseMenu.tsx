/**
 * Pause overlay for offline Lok Party matches. The stage owns gameplay while this
 * overlay owns resume, control switching and an explicit leave confirmation.
 */
import { useEffect, useRef, useState } from 'react';

import { useT } from '@/lib/i18n';
import { MusicNowPlaying } from '@/ui/MusicNowPlaying';
import { lokPad } from '../../../../lib/lok-universe/src/gamepad';
import { CREAM, ESPRESSO } from './boardShared';
import { PartyButton } from './boardUi';
import { nextPartyControls, writePartyControls, type PartyControlMode } from './partyControls';

export function PauseMenu({ mode, onResume, onQuit }: { mode: PartyControlMode; onResume: () => void; onQuit: () => void }) {
  const t = useT();
  const [confirm, setConfirm] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  const callbacks = useRef({ onResume, onQuit });
  callbacks.current = { onResume, onQuit };
  useEffect(() => {
    dialog.current?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
    const back = () => { if (confirm) setConfirm(false); else callbacks.current.onResume(); };
    const key = (e: KeyboardEvent) => {
      if (!e.repeat && (e.key === 'Escape' || e.key === 'p' || e.key === 'P')) {
        e.preventDefault();
        back();
      }
    };
    window.addEventListener('keydown', key);
    const off = lokPad.subscribe((f) => {
      // Pause controls remain a way out even after switching gameplay to Touch.
      if (f.pressed.has('b') || f.pressed.has('menu')) back();
      else if (f.pressed.has('a')) {
        if (confirm) callbacks.current.onQuit();
        else callbacks.current.onResume();
      } else if (f.pressed.has('y')) setConfirm((value) => !value);
      else if (!confirm && f.pressed.has('x')) writePartyControls(nextPartyControls(mode));
    });
    return () => { window.removeEventListener('keydown', key); off(); };
  }, [mode, confirm]);
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label={t(confirm ? 'lokParty.leave.ask' : 'lokParty.pause.title')} data-testid="party-pause">
      <div ref={dialog} className="flex w-[min(92vw,340px)] flex-col gap-3 rounded-2xl border-[3px] p-4 text-center" style={{ background: CREAM, borderColor: ESPRESSO, color: ESPRESSO }}>
        {confirm ? (
          <>
            <div className="text-lg font-black uppercase tracking-widest">{t('lokParty.leave.ask')}</div>
            <PartyButton tone="gold" big onPress={() => setConfirm(false)}>{t('lokParty.leave.stay')}</PartyButton>
            <PartyButton tone="plain" onPress={onQuit}>{t('lokParty.pause.quit')}</PartyButton>
            <div className="text-[11px] font-bold opacity-60">{t('lokParty.pause.confirmHint')}</div>
          </>
        ) : (
          <>
            <div className="text-lg font-black uppercase tracking-widest">{t('lokParty.pause.title')}</div>
            <PartyButton tone="gold" big onPress={onResume}>{t('lokParty.pause.resume')}</PartyButton>
            <PartyButton tone="lane" onPress={() => writePartyControls(nextPartyControls(mode))}>
              {t('lokParty.controls.label')}: {t(`lokParty.controls.${mode}`)}
            </PartyButton>
            <div className="flex items-center justify-between gap-2 text-sm font-black"><span>{t('lokParty.music.label')}</span><MusicNowPlaying placement="inline" /></div>
            <PartyButton tone="plain" onPress={() => setConfirm(true)}>{t('lokParty.pause.quit')}</PartyButton>
            <div className="text-[11px] font-bold opacity-60">{t('lokParty.pause.hint')}</div>
          </>
        )}
      </div>
    </div>
  );
}
