import { t } from '@/lib/i18n';

/** The shared intro player takes its words from the game's own translations. */
export function studioIntroLabels(): Record<string, string> {
  return {
    title: t('launch.title'),
    name: t('launch.name'),
    skip: t('launch.skip'),
    sound: t('launch.sound'),
    loading: t('launch.loading'),
    event: t('launch.event'),
    eventNote: t('launch.eventNote'),
    keep: t('launch.keep'),
    kept: t('launch.kept'),
    locked: t('launch.locked'),
    length: t('launch.length'),
    auto: t('launch.auto'),
    full: t('launch.full'),
    short: t('launch.short'),
    off: t('launch.off'),
    preview: t('launch.preview'),
    gestures: t('launch.gestures'),
    effects: t('launch.effects'),
    water: t('launch.water'),
    quake: t('launch.quake'),
    prism: t('launch.prism'),
    data: t('launch.data'),
  };
}
