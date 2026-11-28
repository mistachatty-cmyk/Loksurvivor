import { useEffect, useState } from 'react';
import { useT, type MessageKey } from '@/lib/i18n';
import {
  haptic,
  hapticSupport,
  readHapticPrefs,
  writeHapticPrefs,
  HAPTIC_CATEGORIES,
  HAPTIC_PREFS_EVENT,
  HAPTIC_STRENGTHS,
  type HapticCategory,
  type HapticCue,
  type HapticPrefs,
  type HapticStrength,
  type HapticSupport,
} from '../../../../lib/lok-universe/src/haptics';

const ON = 'border-cyan-300/60 bg-cyan-400/15 text-cyan-100';
const OFF = 'border-border bg-background text-muted-foreground hover:border-cyan-300/60 hover:text-white';
const CHIP =
  'min-h-11 border px-3 py-2 font-mono text-[11px] font-bold uppercase tracking-widest transition-colors active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 disabled:opacity-40';

/** The cue each category's Try button plays, so the player feels exactly what the switch controls. */
const SAMPLE: Record<HapticCategory, HapticCue> = { ui: 'tap', combat: 'crit', damage: 'hurt', rewards: 'levelUp', moments: 'bigKill' };

const CAT_LABEL: Record<HapticCategory, MessageKey> = {
  ui: 'haptics.cat.ui',
  combat: 'haptics.cat.combat',
  damage: 'haptics.cat.damage',
  rewards: 'haptics.cat.rewards',
  moments: 'haptics.cat.moments',
};
const CAT_HELP: Record<HapticCategory, MessageKey> = {
  ui: 'haptics.cat.ui.help',
  combat: 'haptics.cat.combat.help',
  damage: 'haptics.cat.damage.help',
  rewards: 'haptics.cat.rewards.help',
  moments: 'haptics.cat.moments.help',
};
const STRENGTH_LABEL: Record<HapticStrength, MessageKey> = {
  off: 'haptics.strength.off',
  light: 'haptics.strength.light',
  normal: 'haptics.strength.normal',
  strong: 'haptics.strength.strong',
};

/**
 * Settings > Haptics. The shared Lok SDK (haptics.ts) does the buzzing; this is where the player picks the
 * strength, which devices react (phone, controller, impulse triggers) and which moments they feel, with a Try
 * button on each. Shared by every Lok app on the same site.
 */
export function HapticsSetting() {
  const t = useT();
  const [prefs, setPrefs] = useState<HapticPrefs>(() => readHapticPrefs());
  const [support, setSupport] = useState<HapticSupport>(() => hapticSupport());

  useEffect(() => {
    const sync = () => {
      setPrefs(readHapticPrefs());
      setSupport(hapticSupport());
    };
    window.addEventListener(HAPTIC_PREFS_EVENT, sync);
    window.addEventListener('storage', sync);
    window.addEventListener('gamepadconnected', sync);
    window.addEventListener('gamepaddisconnected', sync);
    // Some browsers (the Xbox console's Edge included) only report a pad after a button press,
    // so keep looking while this page is open.
    const poll = window.setInterval(() => setSupport(hapticSupport()), 1500);
    return () => {
      window.removeEventListener(HAPTIC_PREFS_EVENT, sync);
      window.removeEventListener('storage', sync);
      window.removeEventListener('gamepadconnected', sync);
      window.removeEventListener('gamepaddisconnected', sync);
      window.clearInterval(poll);
    };
  }, []);

  const set = (next: Partial<HapticPrefs>) => setPrefs(writeHapticPrefs(next));
  const off = prefs.strength === 'off';
  const phoneStatus =
    support.phoneKind === 'vibrate' ? t('haptics.status.vibrate') : support.phoneKind === 'taptic' ? t('haptics.status.taptic') : t('haptics.status.noPhone');
  const padStatus = support.controller
    ? t(support.triggers ? 'haptics.status.padTriggers' : 'haptics.status.pad', { name: support.padName ?? 'controller' })
    : t('haptics.status.noPad');

  return (
    <section className="border border-border bg-card p-5 sm:p-6" data-testid="section-haptics-settings">
      <h2 className="text-xl font-black uppercase text-white">{t('haptics.title')}</h2>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{t('haptics.intro2')}</p>
      <div className="mt-3 space-y-1 text-xs text-muted-foreground" role="status" aria-live="polite">
        <p data-testid="haptics-phone-status">{phoneStatus}</p>
        <p data-testid="haptics-pad-status">{padStatus}</p>
      </div>

      <h3 className="mt-5 text-sm font-black uppercase tracking-wide text-white">{t('haptics.strength')}</h3>
      <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={t('haptics.strength')}>
        {HAPTIC_STRENGTHS.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={prefs.strength === s}
            onClick={() => {
              set({ strength: s });
              window.setTimeout(() => haptic('crown', { preview: true }), 30);
            }}
            className={`${CHIP} ${prefs.strength === s ? ON : OFF}`}
            data-testid={`haptics-strength-${s}`}
          >
            {t(STRENGTH_LABEL[s])}
          </button>
        ))}
      </div>

      <h3 className="mt-5 text-sm font-black uppercase tracking-wide text-white">{t('haptics.devices')}</h3>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" disabled={off} aria-pressed={prefs.phone} onClick={() => set({ phone: !prefs.phone })} className={`${CHIP} ${prefs.phone ? ON : OFF}`} data-testid="haptics-phone">
          {t('haptics.phone')}: {prefs.phone ? t('overlay.value.on') : t('overlay.value.off')}
        </button>
        <button type="button" disabled={off} aria-pressed={prefs.controller} onClick={() => set({ controller: !prefs.controller })} className={`${CHIP} ${prefs.controller ? ON : OFF}`} data-testid="haptics-controller">
          {t('haptics.controller')}: {prefs.controller ? t('overlay.value.on') : t('overlay.value.off')}
        </button>
        <button
          type="button"
          disabled={off || !prefs.controller}
          aria-pressed={prefs.triggers}
          onClick={() => {
            set({ triggers: !prefs.triggers });
            window.setTimeout(() => haptic('ultimate', { preview: true }), 30);
          }}
          className={`${CHIP} ${prefs.triggers ? ON : OFF}`}
          data-testid="haptics-triggers"
        >
          {t('haptics.triggers')}: {prefs.triggers ? t('overlay.value.on') : t('overlay.value.off')}
        </button>
      </div>
      <p className="mt-2 max-w-2xl text-xs text-muted-foreground">{t('haptics.triggersHelp')}</p>

      <h3 className="mt-5 text-sm font-black uppercase tracking-wide text-white">{t('haptics.moments')}</h3>
      <ul className="mt-2 divide-y divide-border/60 border border-border/70" data-testid="haptics-categories">
        {HAPTIC_CATEGORIES.map((c) => {
          const enabled = prefs.categories[c];
          return (
            <li key={c} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-sm font-black uppercase tracking-wide text-white">{t(CAT_LABEL[c])}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{t(CAT_HELP[c])}</p>
              </div>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  disabled={off}
                  aria-pressed={enabled}
                  aria-label={`${t(CAT_LABEL[c])}: ${enabled ? t('overlay.value.on') : t('overlay.value.off')}`}
                  onClick={() => set({ categories: { ...prefs.categories, [c]: !enabled } })}
                  className={`${CHIP} ${enabled ? ON : OFF}`}
                  data-testid={`haptics-cat-${c}`}
                >
                  {enabled ? t('overlay.value.on') : t('overlay.value.off')}
                </button>
                <button
                  type="button"
                  disabled={off}
                  onClick={() => haptic(SAMPLE[c], { preview: true })}
                  aria-label={`${t('haptics.try')}: ${t(CAT_LABEL[c])}`}
                  className={`${CHIP} border-primary/60 text-primary hover:bg-primary/10`}
                  data-testid={`haptics-try-${c}`}
                >
                  {t('haptics.try')}
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="mt-5">
        <button
          type="button"
          disabled={off}
          onClick={() => haptic('win', { preview: true })}
          className="min-h-11 border border-primary px-4 text-xs font-bold uppercase text-primary hover:bg-primary/10 active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-40"
          data-testid="haptics-try"
        >
          {t('haptics.tryNow')}
        </button>
      </div>
    </section>
  );
}
