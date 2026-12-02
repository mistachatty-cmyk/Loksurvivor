import { useCallback, useMemo } from 'react';
import type { LokChatOffers } from '@lok/chat/react';

import { AREAS } from '@/game/data/areas';
import { canHunt } from '@/game/data/bounties';
import { bountyText } from '@/game/data/bountyLines';
import { MAYHEM_DAILY_PLAYS, isMayhemOfferId, mayhemOfferId } from '@/game/data/coinMayhem';
import { mayhemPlaysToday, todayKey } from '@/game/data/bounties';
import { CONTACTS, chiefAvailable } from '@/game/data/digiBounty';
import { ENEMIES_BY_ID } from '@/game/data/enemies';
import { deliver } from '@/game/state/lokChatActions';
import { lokChatFeatureOn } from '@/lib/lokChatSetting';
import { useT } from '@/lib/i18n';
import { getHideoutScene } from '@/game/data/hideout';
import { HUB_ROOMS_BY_ID } from '@/game/data/progression';
import { travelLeadPet } from '@/game/data/travelEncounters';
import { petCallName } from '@/game/engine/petGrowth';
import type { ChatContext } from '@/game/engine/lokChat';
import { getCrewTalkTone } from '@/game/state/crewTalkSetting';
import { useMeta } from '@/game/state/metaStore';
import { closeLokChat, useLokChatOpen } from '@/lib/lokChatOpen';
import { LokChatOverlay } from './LokChat';

/** What a crew member knows when you message them. Shared by the hideout (proactive lines) and the chat window. */
/** Rescued crew plus contacts who are not part of the crew (the Digi Bounty Chief appears once you have finished a run). */
export function useChatPeople() {
  const { rescuedAllies, meta } = useMeta();
  return useMemo(() => [...rescuedAllies, ...(chiefAvailable(meta.totalRuns) ? CONTACTS : [])], [rescuedAllies, meta.totalRuns]);
}

export function useChatContextBuilder(): (allyId: string, affinity: number) => ChatContext {
  const { rescuedAllies, lastRun, meta } = useMeta();
  const people = useChatPeople();
  const t = useT();
  return useCallback(
    (allyId, affinity) => {
      const ally = people.find((candidate) => candidate.id === allyId) ?? rescuedAllies[0]!;
      const run = lastRun ? { cleared: lastRun.cleared, kills: lastRun.kills, areaName: AREAS.find((area) => area.id === lastRun.areaId)?.name ?? lastRun.areaId } : undefined;
      const companion = travelLeadPet(meta);
      return {
        self: { id: ally.id, name: ally.name, role: ally.role },
        others: people.filter((other) => other.id !== ally.id).map((other) => ({ id: other.id, name: other.name, role: other.role })),
        roomName: HUB_ROOMS_BY_ID[ally.room]?.name ?? ally.room,
        crewHere: rescuedAllies.filter((other) => other.room === ally.room && other.id !== ally.id).map((other) => other.name),
        weather: getHideoutScene(ally.room).weather,
        hour: new Date().getHours(),
        lastRun: run,
        petName: companion ? petCallName(companion) : undefined,
        tone: getCrewTalkTone(),
        affinity,
        // Right after a failed run, one-tap questions about what beat you (answered from the knowledge cards).
        extra: lokChatFeatureOn('offers') && lastRun && !lastRun.cleared && lastRun.killedByEnemyId && ENEMIES_BY_ID[lastRun.killedByEnemyId]
          ? [
              { id: 'why', label: t('lokChat.autopsy.why'), text: `how do i beat ${ENEMIES_BY_ID[lastRun.killedByEnemyId]!.name}` },
              { id: 'where', label: t('lokChat.autopsy.where', { name: ENEMIES_BY_ID[lastRun.killedByEnemyId]!.name }), text: `where do i find ${ENEMIES_BY_ID[lastRun.killedByEnemyId]!.name}` },
            ]
          : undefined,
      };
    },
    [people, rescuedAllies, lastRun, meta, t],
  );
}

/**
 * The one LOK Chat window, mounted above every screen so the nav dock can open it from any page.
 * Open it with `openLokChat()` from `@/lib/lokChatOpen`.
 */
export function LokChatHost({ onStartHunt, onStartMayhem }: { onStartHunt?: (bountyId: string) => void; onStartMayhem?: () => void } = {}) {
  const { open, view } = useLokChatOpen();
  const { meta, respondBounty } = useMeta();
  const people = useChatPeople();
  const t = useT();
  const buildContext = useChatContextBuilder();
  const offers: LokChatOffers = {
    describe: (offerId) => {
      if (isMayhemOfferId(offerId)) {
        return onStartMayhem && offerId === mayhemOfferId(todayKey(Date.now())) && mayhemPlaysToday(meta.bountyState, Date.now()) < MAYHEM_DAILY_PLAYS
          ? { choices: [{ id: 'mayhem', label: t('lokChat.offer.mayhem') }] }
          : null;
      }
      const b = meta.bountyState.list.find((x) => x.id === offerId);
      if (!b || Date.now() > b.expiresAt) return null;
      if (b.status === 'offered') return { choices: [{ id: 'accept', label: t('lokChat.offer.accept') }, { id: 'decline', label: t('lokChat.offer.decline') }] };
      return onStartHunt && canHunt(b, Date.now()) ? { choices: [{ id: 'hunt', label: t('lokChat.offer.hunt') }] } : null;
    },
    choose: (offerId, choiceId) => {
      if (isMayhemOfferId(offerId)) { if (choiceId === 'mayhem' && onStartMayhem) { closeLokChat(); onStartMayhem(); } return; }
      const b = meta.bountyState.list.find((x) => x.id === offerId);
      if (b && choiceId === 'hunt' && onStartHunt && canHunt(b, Date.now())) { closeLokChat(); onStartHunt(b.id); return; }
      if (!b || b.status !== 'offered') return;
      const accept = choiceId === 'accept';
      respondBounty(offerId, accept);
      setTimeout(() => deliver(b.offeredBy, bountyText(b, accept ? 'accept' : 'decline'), Date.now()), 900);
    },
  };
  if (!open) return null;
  return (
    <LokChatOverlay
      offers={offers}
      allies={people}
      buildContext={buildContext}
      roomNameOf={(ally) => HUB_ROOMS_BY_ID[ally.room]?.name ?? ally.room}
      initialView={view}
      onClose={closeLokChat}
    />
  );
}

export default LokChatHost;
