import { useSyncExternalStore } from 'react';
import { discoverCollectible, emptyCollection, normalizeCollection, type Collection, type DiscoveryEvent } from '@lok/chat';
import { CHAT_COLLECTIBLES } from '../data/chatCollectibles';

// Separate from chat history and the Survivor inventory. Device-local, not a wallet.
const KEY = 'lok.chat.cosmetics.v1';
let state: Collection | undefined;
let saved = true;
let futureVersion = false;
const listeners = new Set<() => void>();
function read(): Collection {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    futureVersion = typeof raw?.version === 'number' && raw.version > 1;
    return normalizeCollection(raw);
  } catch { return emptyCollection(); }
}
function get(): Collection { return state ??= read(); }
const server = emptyCollection();
function subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }
if (typeof window !== 'undefined') window.addEventListener('storage', event => {
  if (event.key === KEY || event.key === null) { state = read(); saved = true; listeners.forEach(fn => fn()); }
});
export function useChatCollection() { return useSyncExternalStore(subscribe, get, () => server); }
export function collectFromChat(event: DiscoveryEvent, count = 1, now = new Date()) {
  // Merge the latest persisted IDs with current memory, preserving other game IDs.
  const current = get();
  const merged = normalizeCollection({ version: 1, entries: [...current.entries, ...read().entries] });
  const outcome = discoverCollectible(merged, CHAT_COLLECTIBLES, event, now, count);
  if (outcome.found) {
    state = outcome.collection;
    try { if (futureVersion) throw new Error('Newer collection format'); localStorage.setItem(KEY, JSON.stringify(state)); saved = true; } catch { saved = false; }
    listeners.forEach(fn => fn());
  }
  return { found: outcome.found, saved };
}
