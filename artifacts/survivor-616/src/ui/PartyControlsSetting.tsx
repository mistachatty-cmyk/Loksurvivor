import { useEffect, useState } from 'react';
import { useT } from '@/lib/i18n';
import { PARTY_CONTROLS_EVENT, PARTY_CONTROL_MODES, readPartyControls, writePartyControls, type PartyControlMode } from '../party/partyControls';

const ON = 'border-cyan-300/60 bg-cyan-400/15 text-cyan-100';
const OFF = 'border-border bg-background text-muted-foreground hover:border-cyan-300/60 hover:text-white';
const CHIP = 'min-h-11 border px-3 py-2 font-mono text-[11px] font-bold uppercase tracking-widest transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300';

/** Settings > Lok Party controls: how the board is driven (Auto, Gamepad, Touch). Same switch as the one in the match. */
export function PartyControlsSetting() {
  const t = useT();
  const [mode, setMode] = useState<PartyControlMode>(() => readPartyControls());
  useEffect(() => {
    const sync = () => setMode(readPartyControls());
    window.addEventListener(PARTY_CONTROLS_EVENT, sync);
    return () => window.removeEventListener(PARTY_CONTROLS_EVENT, sync);
  }, []);
  return (
    <section className="border border-border bg-card p-5 sm:p-6" data-testid="section-party-controls-settings">
      <h2 className="text-xl font-black uppercase text-white">{t('lokParty.controls.title')}</h2>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{t('lokParty.controls.intro')}</p>
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label={t('lokParty.controls.label')}>
        {PARTY_CONTROL_MODES.map((m) => (
          <button key={m} type="button" aria-pressed={mode === m} onClick={() => writePartyControls(m)} className={`${CHIP} ${mode === m ? ON : OFF}`} data-testid={`party-controls-${m}`}>
            {t(`lokParty.controls.${m}`)}
          </button>
        ))}
      </div>
    </section>
  );
}
