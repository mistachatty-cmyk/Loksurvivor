/** The host save owns the receipt. Party never marks a grant delivered on dispatch. */
import { BRIDGE_FIRST_WIN, dayKey, loadLokPartyMeta, markGrantPaid, pendingGrants, saveLokPartyMeta, type BridgeGrant, type KeyValueStore, type LokPartyMeta } from './lokPartyMeta';

export const PARTY_OUTBOX_EVENT = 'lok:party-outbox';
export const PARTY_RECEIPT_EVENT = 'lok:party-receipts';
const PREFIX = 'lokparty:first-win:survivor616:';
export const partyGrantClaimKey = (id: string) => `lokparty:${id}`;
/** Legacy receipt keys are 50 characters; keep them through the main save loader. */
export const isPartyGrantReceiptKey = (key: string) => /^lokparty:lokparty:first-win:survivor616:\d{4}-\d{2}-\d{2}$/.test(key);

export function validSurvivorGrantId(id: unknown, cred: unknown, now: number): id is string {
  if (typeof id !== 'string' || !id.startsWith(PREFIX) || cred !== BRIDGE_FIRST_WIN.survivor616.amount) return false;
  const day = id.slice(PREFIX.length);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day > dayKey(now)) return false;
  const [y, m, d] = day.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d).getTime()) === day;
}

/** Previously paid grants are never replayed; delayed grants share the same one-per-day delivery limit. */
export function partyPaidToday(claims: Record<string, number>, now: number): boolean {
  return Object.entries(claims).some(([key, at]) => isPartyGrantReceiptKey(key) && dayKey(at) === dayKey(now));
}

export function nextSurvivorGrant(meta: LokPartyMeta, claims: Record<string, number>, now: number): BridgeGrant | undefined {
  if (partyPaidToday(claims, now)) return undefined;
  return pendingGrants(meta, 'survivor616').filter(g =>
    g && g.kind === 'cred' && validSurvivorGrantId(g.id, g.amount, now)
    && Number.isFinite(g.createdAt) && g.createdAt > 0 && g.createdAt <= now
    && claims[partyGrantClaimKey(g.id)] === undefined
  ).sort((a, b) => a.id.localeCompare(b.id))[0];
}

/** Re-read Party before writing so an older in-memory snapshot cannot replace newer saved progress.
 * Call only after the Survivor snapshot containing these receipts has been persisted. */
export function acknowledgePartyGrants(store: KeyValueStore | null | undefined, claims: Record<string, number>): string[] {
  if (!store) return [];
  const meta = loadLokPartyMeta(store);
  const ids = [...new Set(pendingGrants(meta, 'survivor616').filter(g => g && typeof g.id === 'string'
    && g.id.startsWith(PREFIX) && claims[partyGrantClaimKey(g.id)] !== undefined).map(g => g.id))];
  if (!ids.length) return [];
  const next = ids.reduce(markGrantPaid, meta);
  return saveLokPartyMeta(store, next) ? ids : [];
}
