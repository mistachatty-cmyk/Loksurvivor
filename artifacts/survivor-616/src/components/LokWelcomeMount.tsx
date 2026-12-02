import { useEffect, useRef } from 'react';

import { fetchAccountSummary, markWelcomed, shouldWelcome, showWelcomeCard } from '../../../../lib/lok-universe/src/welcome';
import { lokClient } from '@/lib/lokClient';
import { useAuth } from '@/state/authStore';

/**
 * The shared Lok account card after a real sign-in (Lok-EcoSystsem docs/LOK_PLATFORMS.md "Welcome card"). Reads only the player's own rows,
 * shows once per visit and at most every six hours per person on a device, only from the main menu (never over a run, a shop or a sheet).
 * Renders nothing itself: the dialog is built by the shared SDK module.
 */
export function LokWelcomeMount({ screenName, onOpenAccount }: { screenName: string; onOpenAccount: () => void }) {
  const { user } = useAuth();
  const done = useRef(false), onHub = useRef(false);
  onHub.current = screenName === 'hub';
  const userId = user && !user.is_anonymous ? user.id : null;
  useEffect(() => {
    if (done.current || !userId || !lokClient || screenName !== 'hub') return;
    let store: Storage | null = null; try { store = localStorage; } catch { /* private mode: treated as never greeted */ }
    if (!shouldWelcome(store, userId, Date.now(), false)) { done.current = true; return; }
    let cancelled = false;
    void fetchAccountSummary(lokClient as never, userId).then((summary) => {
      if (cancelled || done.current || !onHub.current) return;   // the player moved on while it loaded: the next visit to the menu tries again
      done.current = true; markWelcomed(store, userId, Date.now());
      showWelcomeCard(summary, { gameName: '616 Survivor', onOpenAccount, accountLabel: 'My account' });
    }).catch(() => { /* offline or refused: no card this time */ });
    return () => { cancelled = true; };
  }, [userId, screenName, onOpenAccount]);
  return null;
}
