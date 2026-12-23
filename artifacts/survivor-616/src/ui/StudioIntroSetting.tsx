import { useEffect, useRef, useState } from 'react';
import { loadStudioIntro } from '@/lib/studioIntro';
import { studioIntroLabels } from '@/lib/studioIntroLabels';
import { useLocale, useT } from '@/lib/i18n';

/** Settings block for the shared studio intros: which film, how long, and a preview. */
export function StudioIntroSetting() {
  const t = useT();
  const locale = useLocale(); // drawn outside React, so redraw when the language lands
  const host = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    void loadStudioIntro().then((intro) => {
      if (!live || !host.current) return;
      if (intro) intro.settings(host.current, { labels: studioIntroLabels() });
      else setFailed(true);
    });
    return () => { live = false; };
  }, [t, locale]);
  return (
    <div className="mt-3 border border-border/70 bg-background/50 p-4 text-sm text-white" data-testid="studio-intro-setting">
      <div ref={host} />
      {failed ? <p className="text-muted-foreground">{t('launch.unavailable')}</p> : null}
    </div>
  );
}
