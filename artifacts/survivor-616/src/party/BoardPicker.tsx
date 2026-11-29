/**
 * BoardPicker.tsx -- the board choice in the lobby (live thumbnails of every board) and the board intro card
 * shown at the start of a party ("how this board plays"), Mario Party style.
 */

import { useEffect, useRef } from 'react';
import { useT, type MessageKey } from '@/lib/i18n';
import { BOARDS } from './boards';
import { renderBoardThumb } from './boardScenes';
import { CREAM, ESPRESSO } from './boardShared';
import { press } from './press';

const thumbCache = new Map<string, HTMLCanvasElement>();

function thumb(boardIndex: number, w: number, night: boolean) {
  const key = `${boardIndex}:${w}:${night ? 1 : 0}`;
  let c = thumbCache.get(key);
  if (!c) {
    c = renderBoardThumb(BOARDS[boardIndex], w, night);
    thumbCache.set(key, c);
  }
  return c;
}

export function BoardThumb({ boardIndex, width = 320, night = false, className }: { boardIndex: number; width?: number; night?: boolean; className?: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    // Bake off the first paint so opening the lobby never stutters.
    const id = window.setTimeout(() => {
      const src = thumb(boardIndex, width, night);
      c.width = src.width;
      c.height = src.height;
      c.getContext('2d')?.drawImage(src, 0, 0);
    }, 30);
    return () => window.clearTimeout(id);
  }, [boardIndex, width, night]);
  return <canvas ref={ref} className={className} style={{ aspectRatio: '2000 / 1030', width: '100%', display: 'block' }} aria-hidden />;
}

/** A row of board cards; the selected one is ringed. */
export function BoardPicker({ value, onChange, disabled }: { value: number; onChange: (i: number) => void; disabled?: boolean }) {
  const t = useT();
  return (
    <div>
      <div className="mb-1 text-[11px] font-black uppercase tracking-widest opacity-70">{t('lokParty.lobby.board')}</div>
      <div className="grid grid-cols-3 gap-2">
        {BOARDS.map((b, i) => {
          const on = value === i;
          return (
            <button
              key={b.id}
              type="button"
              disabled={disabled}
              {...press(() => onChange(i))}
              className="relative overflow-hidden rounded-xl border-[3px] text-left transition-transform active:scale-95 disabled:opacity-60"
              style={{ borderColor: on ? '#ffcf3c' : ESPRESSO, boxShadow: on ? `0 0 0 3px ${ESPRESSO}, 0 4px 0 ${ESPRESSO}` : `0 3px 0 ${ESPRESSO}`, background: ESPRESSO }}
              aria-pressed={on}
              data-testid={`button-board-${b.id}`}
            >
              <BoardThumb boardIndex={i} width={300} />
              {i > 0 ? (
                <span className="absolute right-1 top-1 rounded-full px-2 py-[1px] text-[9px] font-black uppercase" style={{ background: '#ffcf3c', color: ESPRESSO }}>
                  {t('lokParty.lobby.boardNew')}
                </span>
              ) : null}
              <div className="px-2 py-1 text-[11px] font-black leading-tight" style={{ color: CREAM }}>
                {t(`lokParty.boardName.${b.id}` as MessageKey)}
              </div>
            </button>
          );
        })}
      </div>
      <div className="mt-1 text-[11px] font-bold opacity-80">{t(`lokParty.boardPitch.${BOARDS[value]?.id ?? 'monroe-loop'}` as MessageKey)}</div>
    </div>
  );
}

/** The card at the start of a party: board name, a picture of it, and the three rules that make it different. */
export function BoardIntro({ boardIndex, onClose }: { boardIndex: number; onClose: () => void }) {
  const t = useT();
  const b = BOARDS[boardIndex] ?? BOARDS[0];
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-4" {...press(onClose)} data-testid="board-intro">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border-[3px]" style={{ background: CREAM, borderColor: ESPRESSO, color: ESPRESSO, boxShadow: `0 6px 0 ${ESPRESSO}`, animation: 'lokIntroIn 380ms cubic-bezier(.2,1.4,.4,1) both' }}>
        <div style={{ background: ESPRESSO }}>
          <BoardThumb boardIndex={boardIndex} width={520} />
        </div>
        <div className="p-3">
          <div className="text-xl font-black leading-tight">{t(`lokParty.boardName.${b.id}` as MessageKey)}</div>
          <div className="mt-1 text-xs font-bold opacity-80">{t(`lokParty.boardPitch.${b.id}` as MessageKey)}</div>
          <div className="mt-2 text-[10px] font-black uppercase tracking-widest opacity-60">{t('lokParty.board.introRules')}</div>
          <ul className="mt-1 space-y-1">
            {[0, 1, 2].map((k) => (
              <li key={k} className="flex gap-2 text-[13px] font-bold leading-snug">
                <span className="mt-[5px] inline-block h-2 w-2 shrink-0 rotate-45" style={{ background: ['#ffcf3c', '#2fe0b0', '#b56cff'][k] }} />
                {t(`lokParty.boardRule.${b.id}.${k}` as MessageKey)}
              </li>
            ))}
          </ul>
          <div className="mt-3 text-center text-[11px] font-black uppercase tracking-widest opacity-60">{t('lokParty.board.introTap')}</div>
        </div>
      </div>
      <style>{'@keyframes lokIntroIn{from{transform:scale(.7) rotate(-3deg);opacity:0}to{transform:none;opacity:1}}'}</style>
    </div>
  );
}
