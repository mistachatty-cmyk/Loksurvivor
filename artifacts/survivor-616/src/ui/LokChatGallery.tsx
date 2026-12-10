import { useEffect, useRef, useState } from 'react';
import { collectionAlbums, dailyNote } from '@lok/chat';
import { DAILY_ENCOURAGEMENT } from '@/game/data/dailyEncouragement';
import { useT } from '@/lib/i18n';
import { CHAT_COLLECTIBLES } from '@/game/data/chatCollectibles';
import { useChatCollection } from '@/game/state/chatCollection';

export function LokChatGallery({ onChat, revealId, onRevealed }: { onChat: () => void; revealId?: string; onRevealed: () => void }) {
  const t = useT();
  const collection = useChatCollection();
  const [filter, setFilter] = useState('all');
  const [series, setSeries] = useState('all');
  const [game, setGame] = useState('all');
  const owned = new Map(collection.entries.map(e => [e.id, e]));
  const cards = CHAT_COLLECTIBLES.filter(card =>
    (filter === 'all' || (filter === 'owned' ? owned.has(card.id) : filter === 'missing' ? !owned.has(card.id) : card.kind === filter)) &&
    (series === 'all' || card.series === series) && (game === 'all' || card.game === game));
  const albums = collectionAlbums(CHAT_COLLECTIBLES, collection);
  const note = dailyNote(DAILY_ENCOURAGEMENT, new Date());
  const revealRef = useRef<HTMLElement | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  const [animated, setAnimated] = useState(false);
  useEffect(() => {
    if (!revealId) return;
    if (!revealRef.current) { setFilter('all'); setSeries('all'); setGame('all'); return; }
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    revealRef.current.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
    setAnimated(true);
    const timer = window.setTimeout(() => { setAnimated(false); onRevealed(); }, reduce ? 50 : 900);
    return () => window.clearTimeout(timer);
  }, [revealId, filter, series, game]);
  const count = CHAT_COLLECTIBLES.filter(c => owned.has(c.id)).length;
  return <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-5" data-testid="lok-chat-gallery">
    <style>{`@keyframes lokCardReveal { 0% {opacity:.25; transform:translateY(14px) scale(.96); filter:brightness(.6)} 48% {opacity:1; transform:translateY(-3px) scale(1.015); filter:brightness(1.2)} 100% {opacity:1; transform:none; filter:none} } @keyframes lokMysteryFade {0%,15% {opacity:1; transform:scale(1)} 80%,100% {opacity:0; transform:scale(1.08)} }`}</style>
    <div className="mb-4 border-b border-amber-200/25 pb-4">
      <p className="font-mono text-[10px] uppercase tracking-[.2em] text-amber-200">{t('lokChat.galleryEdition')}</p>
      <h3 className="mt-1 text-xl font-black">{t('lokChat.galleryTitle')}</h3>
      <p className="mt-2 text-xs leading-relaxed text-white/65">{t('lokChat.galleryDescription')}</p>
      <div className="mt-3 flex items-center gap-3"><div className="h-2 flex-1 overflow-hidden bg-white/10" role="progressbar" aria-label={t('lokChat.galleryTitle')} aria-valuenow={count} aria-valuemin={0} aria-valuemax={CHAT_COLLECTIBLES.length}><div className="h-full bg-amber-300" style={{width: `${count / CHAT_COLLECTIBLES.length * 100}%`}} /></div><span className="font-mono text-xs tabular-nums text-amber-100">{count} / {CHAT_COLLECTIBLES.length}</span></div>
      <button type="button" className="mt-3 min-h-11 border border-amber-300/50 bg-amber-400/10 px-3 text-sm font-bold text-amber-100 active:scale-[.98]" onClick={onChat}>{t('lokChat.galleryWrite')}</button>
    </div>
    {note && <section className="mb-4 border border-amber-200/30 bg-[#252219] p-4" data-testid="lok-chat-daily-note"><p className="font-mono text-[10px] uppercase tracking-widest text-amber-200">{t('lokChat.galleryDaily')}</p><h4 className="mt-1 font-black text-amber-100">{note.title}</h4><p className="mt-2 text-sm leading-relaxed text-white/85">{note.message}</p><p className="mt-3 text-[11px] text-white/50">{t('lokChat.galleryDailyHint')}</p></section>}
    <section data-pad-group="gallery-albums" className="mb-4" aria-label={t('lokChat.galleryAlbums')}>
      <div className="mb-2 flex items-center justify-between"><h4 className="font-black text-sm text-amber-100">{t('lokChat.galleryAlbums')}</h4><button type="button" className="min-h-11 px-2 text-xs text-white/70" onClick={() => {setGame('all');setSeries('all');setFilter('all');}}>{t('lokChat.galleryFilter.all')}</button></div>
      <div className="grid grid-cols-2 gap-2">
        {albums.map(album => <button type="button" key={album.name} aria-pressed={game === album.name} onClick={() => {setGame(album.name);setSeries('all');setFilter('all');}} className={`min-h-20 border p-2 text-left ${game === album.name ? 'border-amber-300 bg-amber-400/10' : 'border-white/15 bg-white/5'}`}>
          <span className="block text-xs font-black text-white">{album.name}</span>
          <span className="mt-2 block font-mono text-[10px] text-amber-100">{album.owned} / {album.total} {album.complete ? t('lokChat.galleryComplete') : ''}</span>
          <span className="mt-1 block h-1 bg-white/10"><span className="block h-full bg-amber-300" style={{width: `${album.owned / album.total * 100}%`}} /></span>
        </button>)}
      </div>
    </section>
    <div data-pad-group="gallery-filters" className="mb-3 flex flex-wrap gap-2" aria-label={t('lokChat.galleryFilter')}>
      {(['all','owned','missing','postcard','keepsake','sketch'] as const).map(value => <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)} className={`min-h-11 border px-3 text-xs font-bold ${filter === value ? 'border-amber-300 bg-amber-300/15 text-amber-100' : 'border-white/20 text-white/65'}`}>{t(`lokChat.galleryFilter.${value}` as never)}</button>)}
    </div>
    <p className="mb-2 hidden text-[10px] text-amber-100 [[data-pad-nav]_&]:block">Left / right changes dropdown values. Up / down moves focus.</p>
    <div data-pad-group="gallery-selects"><label className="mb-4 flex flex-wrap items-center gap-2 text-xs text-white/70">{t('lokChat.gallerySeries')}<select value={series} onChange={event => setSeries(event.target.value)} className="min-h-11 max-w-full border border-white/20 bg-slate-900 px-2 text-white"><option value="all">{t('lokChat.galleryFilter.all')}</option>{[...new Set(CHAT_COLLECTIBLES.map(c => c.series))].map(s => <option key={s}>{s}</option>)}</select></label>
    <label className="mb-4 flex flex-wrap items-center gap-2 text-xs text-white/70">{t('lokChat.galleryGame')}<select value={game} onChange={event => setGame(event.target.value)} className="min-h-11 max-w-full border border-white/20 bg-slate-900 px-2 text-white"><option value="all">{t('lokChat.galleryFilter.all')}</option>{[...new Set(CHAT_COLLECTIBLES.map(c => c.game))].map(g => <option key={g}>{g}</option>)}</select></label></div>
    <div data-pad-group="gallery-cards" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {cards.map(card => {
        const entry = owned.get(card.id);
        return <article tabIndex={0} data-pad-readonly aria-label={entry ? card.title : t('lokChat.galleryUnknown')} ref={card.id === revealId ? revealRef : undefined} key={card.id} data-testid={`chat-collectible-${card.id}`} className={`relative overflow-hidden border bg-[#191c20] ${card.id === revealId && animated ? "border-amber-300 motion-safe:animate-[lokCardReveal_800ms_ease-out_both]" : "border-white/15"}`}>
          <div className="relative aspect-[16/9] border-b-2 bg-[#22262d]" style={{borderColor: entry ? card.tint : '#454950', ...(entry && card.art ? {backgroundImage: `linear-gradient(0deg, #1118, transparent 65%), url("${card.art}")`, backgroundSize: 'cover', backgroundPosition: 'center'} : {})}}>
            <div className="absolute left-2 top-2 border px-2 py-1 font-mono text-[10px] font-black uppercase" style={{color: entry ? card.tint : '#a3a3a3', background: '#101318e8', borderColor: entry ? card.tint : '#555'}}>{entry ? card.series : t('lokChat.galleryUndiscovered')}</div>
            {entry && !card.art && <div className="absolute inset-0 flex items-center justify-center px-6 text-center font-mono text-lg font-black uppercase tracking-widest" style={{color: card.tint, background: 'repeating-linear-gradient(135deg, transparent 0 12px, #ffffff08 12px 13px)'}}>{card.game}</div>}
            {entry && card.id === revealId && animated && <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 hidden items-center justify-center bg-[#22262d] font-mono text-4xl text-white/50 motion-safe:flex motion-safe:animate-[lokMysteryFade_680ms_ease-in-out_both]">?</div>}
            {!entry && <div className="absolute inset-0 flex items-center justify-center font-mono text-4xl text-white/25" aria-hidden="true">?</div>}
          </div>
          <div className="p-3">
            <p className="font-mono text-[10px] uppercase tracking-widest text-white/50">{card.game} / {t(`lokChat.galleryFilter.${card.kind}` as never)}</p>
            <h4 className="mt-1 font-black" style={{color: entry ? card.tint : '#b4b8c1'}}>{entry ? card.title : t('lokChat.galleryUnknown')}</h4>
            <p className="mt-2 text-sm leading-relaxed text-white/75">{entry ? card.message : card.hint}</p>
            {entry && card.archiveNote && <><button type="button" className="mt-3 min-h-11 border border-amber-200/40 px-3 text-xs font-bold text-amber-100" aria-expanded={opened === card.id} onClick={() => setOpened(opened === card.id ? null : card.id)}>{t('lokChat.galleryArchive')}</button>{opened === card.id && <p className="mt-2 whitespace-pre-wrap text-sm text-white/80">{card.archiveNote}{card.attribution ? '\n'+card.attribution : ''}</p>}</>}
            {entry && <p className="mt-3 border-t border-dashed border-white/20 pt-2 font-mono text-[10px] text-white/50">{t('lokChat.galleryReceived')} {new Date(entry.discoveredAt).toLocaleDateString()}</p>}
          </div>
        </article>;
      })}
    </div>
    {!cards.length && <p className="py-8 text-center text-sm text-white/60">{t('lokChat.galleryEmpty')}</p>}
  </div>;
}
