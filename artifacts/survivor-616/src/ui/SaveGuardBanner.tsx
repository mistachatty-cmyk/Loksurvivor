import { useState } from 'react';
import { parseMetaFile, useMeta } from '@/game/state/metaStore';
import { useT } from '@/lib/i18n';
import { saveGuard, useSaveBehind } from '@/lib/saveGuard';

/** Appears when the game is open in two tabs and the other one saved: pick which progress to keep. */
export function SaveGuardBanner() {
  const t = useT();
  const behind = useSaveBehind();
  const { meta, importMeta } = useMeta();
  const [loadFailed, setLoadFailed] = useState(false);
  if (!behind) return null;
  return (
    <div
      role="alert"
      data-testid="save-guard-banner"
      className="fixed inset-x-3 top-[calc(0.75rem+var(--lok-top,env(safe-area-inset-top,0px)))] z-[310] mx-auto max-w-sm border border-amber-300/70 bg-[#2a1c05]/95 px-4 py-3 text-amber-100 shadow-[0_0_24px_rgba(251,191,36,0.25)]"
    >
      <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-amber-300">{t('saveGuard.title')}</p>
      <p className="mt-1.5 text-sm leading-snug">{t('saveGuard.body')}</p>
      {loadFailed && <p role="status" className="mt-2 text-xs text-amber-200" data-testid="save-guard-load-error">{t('saveGuard.loadFailed')}</p>}
      <div className="mt-2 flex flex-wrap gap-4 font-mono text-[10px] font-bold uppercase tracking-widest">
        <button
          type="button"
          className="text-amber-300 hover:text-white"
          data-testid="button-save-guard-load"
          onClick={() => {
            // Do not unlock writes until a usable copy has been read.
            try {
              const latest = window.localStorage.getItem('survivor616.meta.v1');
              const parsed = latest ? parseMetaFile(latest) : null;
              if (!parsed) { setLoadFailed(true); return; }
              setLoadFailed(false);
              saveGuard.resolve();
              importMeta(parsed);
            } catch {
              setLoadFailed(true);
            }
          }}
        >
          {t('saveGuard.load')}
        </button>
        <button
          type="button"
          className="text-amber-300 hover:text-white"
          data-testid="button-save-guard-keep"
          onClick={() => {
            setLoadFailed(false);
            saveGuard.resolve();
            importMeta({ ...meta });
          }}
        >
          {t('saveGuard.keep')}
        </button>
      </div>
    </div>
  );
}

export default SaveGuardBanner;
