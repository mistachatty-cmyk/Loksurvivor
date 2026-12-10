/** Portable cosmetic collection. Local discovery is not proof of account ownership. */
export type DiscoveryEvent = 'visit' | 'postcard' | 'knock' | 'conversation' | 'misdelivery' | 'encouragement';
export type CollectibleKind = 'postcard' | 'keepsake' | 'sketch';
export interface CollectibleDef {
  id: string; game: string; kind: CollectibleKind; title: string; message: string;
  art?: string; tint: string; series: string; hint: string;
  trigger: DiscoveryEvent;
  /** Local hour window, inclusive start/exclusive end; supports midnight wrap. */
  hours?: readonly [number, number];
  count?: number;
  /** Published creator notes only. Never private working files. */
  archiveNote?: string;
  attribution?: string;
}
export interface CollectionEntry { id: string; discoveredAt: number }
export interface Collection { version: 1; entries: CollectionEntry[] }
export const emptyCollection = (): Collection => ({ version: 1, entries: [] });
const validId = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9-]+:[a-z0-9-]+$/.test(v) && v.length <= 100;
export function normalizeCollection(raw: unknown): Collection {
  if (!raw || typeof raw !== 'object') return emptyCollection();
  const data = raw as Partial<Collection>;
  if (data.version !== 1 || !Array.isArray(data.entries)) return emptyCollection();
  const entries: CollectionEntry[] = [];
  const seen = new Set<string>();
  for (const e of data.entries.slice(0, 5000)) {
    if (!e || !validId(e.id) || !Number.isFinite(e.discoveredAt) || e.discoveredAt < 0 || e.discoveredAt > 8.64e15 || seen.has(e.id)) continue;
    entries.push({ id: e.id, discoveredAt: e.discoveredAt }); seen.add(e.id);
  }
  return { version: 1, entries };
}
export function discoverCollectible(collection: Collection, catalog: readonly CollectibleDef[], event: DiscoveryEvent, now: Date, count = 1): { collection: Collection; found?: CollectibleDef } {
  if (event === 'encouragement' && now.getDay() !== 0) return { collection };
  if (event === 'misdelivery' && now.getDay() !== 6) return { collection };
  if (!Number.isFinite(now.getTime()) || collection.entries.length >= 5000) return { collection };
  const owned = new Set(collection.entries.map(e => e.id));
  // A postcard route delivers at most one new card per local calendar day.
  const day = (d: Date) => [d.getFullYear(), d.getMonth(), d.getDate()].join('-');
  if ((event === 'postcard' || event === 'misdelivery' || event === 'encouragement') && collection.entries.some(e => catalog.some(c => c.id === e.id && c.trigger === event) && day(new Date(e.discoveredAt)) === day(now))) return { collection };
  const hour = now.getHours();
  const found = catalog.find(d => validId(d.id) && !owned.has(d.id) && d.trigger === event && count >= (d.count ?? 1) &&
    (!d.hours || (d.hours[0] < d.hours[1] ? hour >= d.hours[0] && hour < d.hours[1] : hour >= d.hours[0] || hour < d.hours[1])));
  if (!found) return { collection };
  return { collection: { version: 1, entries: [...collection.entries, { id: found.id, discoveredAt: now.getTime() }] }, found };
}

/** Album progress is derived, never persisted as an entitlement. Unknown IDs are retained but not counted. */
export function collectionAlbums(catalog: readonly CollectibleDef[], collection: Collection) {
  const owned = new Set(collection.entries.map(e => e.id));
  const seen = new Set<string>();
  const albums = new Map<string, { name: string; owned: number; total: number; complete: boolean }>();
  for (const card of catalog) {
    if (seen.has(card.id)) continue;
    seen.add(card.id);
    const album = albums.get(card.game) ?? { name: card.game, owned: 0, total: 0, complete: false };
    album.total++;
    if (owned.has(card.id)) album.owned++;
    album.complete = album.owned === album.total;
    albums.set(card.game, album);
  }
  return [...albums.values()];
}
