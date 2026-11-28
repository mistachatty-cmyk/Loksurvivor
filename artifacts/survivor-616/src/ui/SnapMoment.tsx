/**
 * The Snap moment: when you join a crew (or someone joins yours) the screen edges glow and a line of text
 * flows across, "Lok server connected". It lasts about three seconds, never blocks a tap, and holds still
 * (no glow sweep, no scroll) when the player prefers reduced motion. Haptics use the shared Lok cue.
 */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { useT } from '@/lib/i18n';
import { useSocial } from '@/state/socialStore';
import { haptic } from '../../../../lib/lok-universe/src/haptics';

const SHOW_MS = 3000;

export function SnapMoment() {
  const t = useT();
  const s = useSocial();
  const [on, setOn] = useState(false);
  const count = s.crew.members.length;
  const prev = useRef<number | null>(null);
  const seenLink = useRef(false);

  const fire = () => {
    haptic('crown');
    setOn(true);
  };
  // I joined by a link or a Snap.
  useEffect(() => {
    if (s.linkResult === 'joined' && !seenLink.current) { seenLink.current = true; fire(); }
    if (s.linkResult !== 'joined') seenLink.current = false;
  }, [s.linkResult]);
  // Someone joined my crew (the count grows after the first reading).
  useEffect(() => {
    if (prev.current != null && prev.current >= 1 && count > prev.current) fire();
    prev.current = count;
  }, [count]);
  useEffect(() => {
    if (!on) return;
    const id = window.setTimeout(() => setOn(false), SHOW_MS);
    return () => window.clearTimeout(id);
  }, [on]);

  if (!on || typeof document === 'undefined') return null;
  const still = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-[130]" role="status" aria-live="polite" data-testid="snap-moment">
      <style>{`
        @keyframes snap-glow { 0% { opacity: 0; } 25% { opacity: 1; } 100% { opacity: 0; } }
        @keyframes snap-flow { 0% { transform: translateX(60vw); } 100% { transform: translateX(-60vw); } }
      `}</style>
      <div className="absolute inset-0" style={{ boxShadow: 'inset 0 0 70px 14px rgba(110,255,200,.75), inset 0 0 160px 30px rgba(190,120,255,.45)', animation: still ? undefined : `snap-glow ${SHOW_MS}ms ease-out forwards`, opacity: still ? 0.8 : undefined }} />
      <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 overflow-hidden text-center">
        <div className="inline-block whitespace-nowrap font-mono text-2xl font-black uppercase tracking-[.3em] text-emerald-100" style={{ textShadow: '0 0 18px rgba(110,255,200,.9)', animation: still ? undefined : `snap-flow ${SHOW_MS}ms linear forwards` }}>
          {t('crew.snap.connected')}
        </div>
      </div>
    </div>,
    document.body,
  );
}
