import { useMeta } from '@/game/state/metaStore';
import { AMBIENT_KINDS_BY_ID } from '@/game/data/ambient';
import { walkAlongFor, WALK_ALONGS } from '@/game/data/walkAlongs';
import { AREAS } from '@/game/data/areas';
import { useT } from '@/lib/i18n';

/** Pick who walks with you, and see your Safe Havens. */
export function WalkAlongPanel({ areaId }: { areaId?: string }) {
  const { meta, setWalkAlong, toggleSafeHaven } = useMeta();
  const t = useT();
  const walk = meta.walk;
  const open = WALK_ALONGS.filter((w) => meta.devModeAllUnlocks || walk.unlockedKindIds.includes(w.kindId));
  if (!open.length) return null;
  const picked = walkAlongFor(walk.equippedKindId);
  const havens = AREAS.filter((a) => walk.safeHavenAreaIds.includes(a.id));
  const button = (active: boolean) =>
    `min-h-11 border px-3 py-2 text-sm font-bold uppercase ${active ? 'border-primary bg-primary/20 text-white' : 'border-border text-muted-foreground'}`;
  return (
    <section className="flex flex-col gap-2 border border-border bg-card p-4 text-white" data-testid="panel-walk-along">
      <h2 className="text-sm font-bold uppercase tracking-widest">{t('walk.title')}</h2>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button(!picked)} aria-pressed={!picked} onClick={() => setWalkAlong(null)}>{t('walk.none')}</button>
        {open.map((w) => (
          <button key={w.kindId} type="button" className={button(picked?.kindId === w.kindId)} aria-pressed={picked?.kindId === w.kindId} onClick={() => setWalkAlong(w.kindId)}>
            {walk.firstKindId === w.kindId ? w.firstName : AMBIENT_KINDS_BY_ID[w.kindId]?.name}
          </button>
        ))}
      </div>
      {picked && <p className="text-xs text-muted-foreground"><strong className="text-white">{picked.buffName}.</strong> {picked.buffText}</p>}
      {picked && walk.empowerReady && <p className="text-xs text-amber-300">{t('walk.empowered')}</p>}
      {areaId && walk.safeHavenAreaIds.includes(areaId) && !walk.havenOffAreaIds.includes(areaId) && <p className="text-xs text-emerald-300">{t('walk.haven')}</p>}
      {havens.length > 0 && (
        <details className="text-xs text-muted-foreground">
          <summary className="min-h-11 cursor-pointer py-3 font-bold uppercase">{t('walk.havens')} ({havens.length})</summary>
          <ul className="flex max-h-60 flex-col gap-2 overflow-y-auto">
            {havens.map((a) => {
              const on = !walk.havenOffAreaIds.includes(a.id);
              const friend = walk.havenKindByArea[a.id];
              return (
                <li key={a.id} className="flex items-center justify-between gap-2">
                  <span className="min-w-0">
                    <span className="block truncate text-white">{a.name}</span>
                    {friend && <span className="block">{walk.firstKindId === friend ? walkAlongFor(friend)?.firstName : AMBIENT_KINDS_BY_ID[friend]?.name}{walk.guardedAreaIds.includes(a.id) ? `, ${t('walk.kept')}` : ''}</span>}
                  </span>
                  <button type="button" role="switch" aria-checked={on} aria-label={a.name} className={button(on)} onClick={() => toggleSafeHaven(a.id)}>
                    {t(on ? 'walk.on' : 'walk.off')}
                  </button>
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </section>
  );
}

/** The first one you save asks to come along, once. */
export function FirstWalkAlongPrompt() {
  const { meta, setWalkAlong } = useMeta();
  const t = useT();
  const walk = meta.walk;
  const def = walkAlongFor(walk.firstKindId);
  if (!def || walk.firstAnswered) return null;
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-4" role="dialog" aria-modal="true" aria-labelledby="first-walk-title">
      <div className="flex w-full max-w-sm flex-col gap-3 border border-primary bg-card p-5 text-white">
        <h2 id="first-walk-title" className="text-lg font-bold uppercase">{def.firstName} ({AMBIENT_KINDS_BY_ID[def.kindId]?.name})</h2>
        <p className="text-sm">{t('walk.ask')}</p>
        <p className="text-xs text-muted-foreground"><strong className="text-white">{def.buffName}.</strong> {def.buffText}</p>
        <div className="flex gap-2">
          <button type="button" autoFocus className="min-h-11 flex-1 bg-primary px-3 font-bold uppercase text-primary-foreground" onClick={() => setWalkAlong(def.kindId)}>{t('walk.yes')}</button>
          <button type="button" className="min-h-11 flex-1 border border-border px-3 font-bold uppercase" onClick={() => setWalkAlong(null)}>{t('walk.no')}</button>
        </div>
      </div>
    </div>
  );
}
