import { AREAS } from '@/game/data/areas';
import { isHuntAreaId } from '@/game/data/bounties';

/** Levels that have neutrals and can be cleared, so each can be kept. Indoor and endless levels cannot. */
export const KEEPER_AREAS = AREAS.filter((a) => a.sky !== 'roofed' && !a.endless && !isHuntAreaId(a.id) && a.id !== 'mayhem-coin');
