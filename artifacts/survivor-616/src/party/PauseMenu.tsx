/**
 * Pause overlay for offline Lok Party matches (online matches cannot pause: everyone shares one clock).
 * Resume, switch controls (Auto, Gamepad, Touch) and leave. Works with a controller: A or B resumes, X switches.
 */
import { useEffect } from 'react';

import { useT } from '@/lib/i18n';
import { MusicNowPlaying } from '@/ui/MusicNowPlaying';
import { lokPad } from '../../../../lib/lok-universe/src/gamepad';
import { CREAM, ESPRESSO } from './boardShared';
import { PartyButton } from './boardUi';
import { nextPartyControls, writePartyControls, type PartyControlMode } from './partyControls';

export function PauseMenu({ mode, onResume, onQuit }: { mode: PartyControlMode; onResume: () => void; onQuit: () => void }) {
  const t = useT();
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') onResume(); };
    window.addEventListener('keydown', key);
    const off = lokPad.subscribe((f) => {
      if (f.pressed.has('a') || f.pressed.has('b') || f.pressed.has('menu')) onResume();
      else if (f.pressed.has('x')) writePartyControls(nextPartyControls(mode));
    });
    return () => { window.removeEventListener('keydown', key); off(); };
  }, [mode, onResume]);
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label={t('lokParty.pause.title')} data-testid="party-pause">
      <div className="flex w-[min(92vw,340px)] flex-col gap-3 rounded-2xl border-[3px] p-4 text-center" style={{ background: CREAM, borderColor: ESPRESSO, color: ESPRESSO }}>
        <div className="text-lg font-black uppercase tracking-widest">{t('lokParty.pause.title')}</div>
        <PartyButton tone="gold" big onPress={onResume}>{t('lokParty.pause.resume')}</PartyButton>
        <PartyButton tone="lane" onPress={() => writePartyControls(nextPartyControls(mode))}>
          {t('lokParty.controls.label')}: {t(`lokParty.controls.${mode}`)}
        </PartyButton>
        <div className="flex items-center justify-between gap-2 text-sm font-black"><span>{t('lokParty.music.label')}</span><MusicNowPlaying placement="inline" /></div>
        <PartyButton tone="plain" onPress={onQuit}>{t('lokParty.pause.quit')}</PartyButton>
        <div className="text-[11px] font-bold opacity-60">{t('lokParty.pause.hint')}</div>
      </div>
    </div>
  );
}
