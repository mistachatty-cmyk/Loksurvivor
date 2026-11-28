import { useT } from '@/lib/i18n';
import { BASS_SHAKE_STEPS, bassShakeAmountPref, bassShakeThresholdPref } from '@/anim/bassShake';

/**
 * Settings: Bass shake. Two sliders (Amount, Threshold) for how the run camera kicks with the
 * music's low end. Reduced motion and Screen shake Off turn it off too.
 */
export function BassShakeSetting() {
  const t = useT();
  const amount = bassShakeAmountPref.use();
  const threshold = bassShakeThresholdPref.use();
  const row = (
    id: string,
    label: string,
    help: string,
    value: string,
    set: (v: (typeof BASS_SHAKE_STEPS)[number]) => void,
  ) => (
    <label className="mt-3 block" htmlFor={id}>
      <span className="flex items-baseline justify-between gap-3">
        <span className="text-xs font-black uppercase tracking-widest text-white">{label}</span>
        <span className="font-mono text-xs text-fuchsia-100">{value}%</span>
      </span>
      <input
        id={id}
        type="range"
        min={0}
        max={100}
        step={10}
        value={Number(value)}
        onChange={(e) => set(String(e.target.value) as (typeof BASS_SHAKE_STEPS)[number])}
        className="mt-2 w-full accent-fuchsia-400"
        data-testid={id}
      />
      <span className="mt-1 block text-xs text-muted-foreground">{help}</span>
    </label>
  );
  return (
    <div className="mt-3 border border-border/70 bg-background/50 p-4" data-testid="section-bass-shake">
      <h3 className="text-sm font-black uppercase tracking-wide text-white">{t('bassShake.title')}</h3>
      <p className="mt-1 max-w-xl text-sm leading-relaxed text-muted-foreground">{t('bassShake.description')}</p>
      {row('input-bass-shake-amount', t('bassShake.amount'), t('bassShake.amountHelp'), amount, (v) => bassShakeAmountPref.set(v))}
      {row('input-bass-shake-threshold', t('bassShake.threshold'), t('bassShake.thresholdHelp'), threshold, (v) => bassShakeThresholdPref.set(v))}
    </div>
  );
}
