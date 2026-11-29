/**
 * What people say when they offer, accept, decline and celebrate a bounty (LOK Chat). Authored text, kid-safe (we
 * "defeat" things here), never the banned naming word. Slots are filled by `bountyText()` from the bounty and the game's
 * own names: <enemy>, <area>, <n>, <cred>, <tokens>. Nothing a player typed is ever used.
 */
import { AREAS } from '@/game/data/areas';
import { ENEMIES_BY_ID } from '@/game/data/enemies';
import { DIGI_BOUNTY_CHIEF_ID } from '@/game/data/digiBounty';
import { unitHash, type Bounty } from '@/game/data/bounties';

type Kind = 'offer' | 'accept' | 'decline' | 'done';
type Who = 'crew' | 'chief';

const LINES: Record<Bounty['kind'], Record<Kind, Record<Who, string[]>>> = {
  revenge: {
    offer: {
      crew: [
        '<enemy> got you out there. Defeat <n> of them in your runs and I will pay <cred> cred<tokens>. Want it?',
        'I saw what <enemy> did to you. Want to settle it? Defeat <n> of them for <cred> cred<tokens>.',
        'You and <enemy> have unfinished business. Defeat <n> of them and there is <cred> cred<tokens> in it for you.',
      ],
      chief: [
        'Board update: a bounty on <enemy>. Defeat <n> of them and collect <cred> cred<tokens>. The guild remembers who finishes the job.',
        'Ping. <enemy> took you down, so the board has a contract with your name on it. Defeat <n> for <cred> cred<tokens>.',
      ],
    },
    accept: {
      crew: ['Good. Come back and tell me how it went.', 'That is the spirit. You have a few days.'],
      chief: ['Contract logged. Hunt well.', 'Accepted. The board will track it for you.'],
    },
    decline: {
      crew: ['No problem. It will keep for a little while.', 'Fair enough. Ask me if you change your mind.'],
      chief: ['Board stays open if you change your mind.', 'Understood. The contract expires on its own.'],
    },
    done: {
      crew: ['You did it! <cred> cred<tokens> is yours. I knew you had it in you.', 'Bounty paid: <cred> cred<tokens>. <enemy> will think twice now.'],
      chief: ['Contract complete. <cred> cred<tokens> paid. The guild remembers.', 'That is <n> of <enemy> off the board. <cred> cred<tokens> is yours.'],
    },
  },
  rerun: {
    offer: {
      crew: [
        '<area> got the better of you this time. Clear it and I will pay <cred> cred<tokens>. Fancy a rerun?',
        'Do not let <area> win. Clear it next and there is <cred> cred<tokens> waiting.',
      ],
      chief: [
        'Unfinished business in <area>. Clear it and the board pays <cred> cred<tokens>.',
        'Ping. A rerun contract on <area>: clear it for <cred> cred<tokens>.',
      ],
    },
    accept: {
      crew: ['That is the way. Go show <area> what you learned.', 'Good. I will have something warm ready when you are back.'],
      chief: ['Rerun logged. Clear <area> and the board pays.', 'Contract open. Hunt well.'],
    },
    decline: {
      crew: ['No rush. It will be there later.', 'Fair enough. The offer will not last forever, though.'],
      chief: ['Noted. The contract expires on its own.', 'Board stays open if you change your mind.'],
    },
    done: {
      crew: ['<area> is clear! <cred> cred<tokens> is yours. I am proud of you.', 'Rerun paid: <cred> cred<tokens>. That is how it is done.'],
      chief: ['<area> is clear. <cred> cred<tokens> paid. The guild remembers.', 'Contract complete on <area>. <cred> cred<tokens> is yours.'],
    },
  },
};

export const bountyOfferer = (b: Bounty): Who => (b.offeredBy === DIGI_BOUNTY_CHIEF_ID ? 'chief' : 'crew');

/** The text for one step of a bounty, from the bounty and the game's own names. */
export function bountyText(b: Bounty, kind: Kind): string {
  const list = LINES[b.kind][kind][bountyOfferer(b)];
  const template = list[Math.min(list.length - 1, Math.floor(unitHash(b.id, kind.length + 11) * list.length))]!;
  const enemy = b.targetEnemyId ? (ENEMIES_BY_ID[b.targetEnemyId]?.name ?? 'that enemy') : 'that enemy';
  const area = b.areaId ? (AREAS.find((a) => a.id === b.areaId)?.name ?? 'that district') : 'that district';
  return template
    .replace(/<enemy>/g, enemy).replace(/<area>/g, area).replace(/<n>/g, String(b.need))
    .replace(/<cred>/g, String(b.rewardCred)).replace(/<tokens>/g, b.rewardTokens > 0 ? ` and ${b.rewardTokens === 1 ? 'a loot token' : `${b.rewardTokens} loot tokens`}` : '');
}

export const BOUNTY_LINE_STRINGS: string[] = Object.values(LINES).flatMap((k) => Object.values(k).flatMap((w) => Object.values(w).flat()));
