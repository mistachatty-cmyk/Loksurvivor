/**
 * boothAlbum.ts -- the Photo Booth's small on-device album and the prompt of the day. Pure and storage
 * agnostic so it can be tested; photos are small JPEG data URLs, capped so the album never crowds
 * localStorage. Nothing here touches the network.
 */

export const ALBUM_KEY = 'lokparty.booth.album.v1';
export const ALBUM_MAX = 8;

export interface AlbumShot {
  id: string;
  at: number;
  src: string;
}

interface Store {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

export function loadAlbum(store: Store | null): AlbumShot[] {
  if (!store) return [];
  try {
    const raw = JSON.parse(store.getItem(ALBUM_KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter((s) => s && typeof s.id === 'string' && typeof s.src === 'string' && s.src.startsWith('data:image/')).slice(0, ALBUM_MAX) : [];
  } catch {
    return [];
  }
}

/** Newest first; drops the oldest past the cap, and keeps dropping if the browser says the store is full. */
export function addToAlbum(store: Store | null, album: AlbumShot[], shot: AlbumShot): AlbumShot[] {
  let next = [shot, ...album.filter((s) => s.id !== shot.id)].slice(0, ALBUM_MAX);
  if (!store) return next;
  while (next.length) {
    try {
      store.setItem(ALBUM_KEY, JSON.stringify(next));
      return next;
    } catch {
      next = next.slice(0, next.length - 1);
    }
  }
  return next;
}

export function removeFromAlbum(store: Store | null, album: AlbumShot[], id: string): AlbumShot[] {
  const next = album.filter((s) => s.id !== id);
  try {
    store?.setItem(ALBUM_KEY, JSON.stringify(next));
  } catch {
    /* a smaller album always fits */
  }
  return next;
}

/** The booth's prompt of the day: same for everyone on a given day (local date), a different one tomorrow. */
export const PROMPT_COUNT = 14;
export function promptOfDay(date: Date): number {
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
  return ((day * 5 + 3) % PROMPT_COUNT + PROMPT_COUNT) % PROMPT_COUNT;
}

// ------------------------------------------------------------------ remembered look

export const LOOK_KEY = 'lokparty.booth.look.v1';
export interface BoothLook {
  bg: string;
  night: boolean;
}

/** The backdrop and day/night mood from the last visit, so the Booth opens the way you left it. */
export function loadLook(store: { getItem(k: string): string | null } | null, validBgs: readonly string[], firstBg = 'studio'): BoothLook {
  const fallback: BoothLook = { bg: validBgs.includes(firstBg) ? firstBg : 'studio', night: false };
  try {
    const raw = JSON.parse(store?.getItem(LOOK_KEY) ?? 'null');
    if (raw && typeof raw.bg === 'string' && validBgs.includes(raw.bg)) return { bg: raw.bg, night: raw.night === true };
  } catch {
    /* unreadable: start from the studio */
  }
  return fallback;
}

export function saveLook(store: { setItem(k: string, v: string): void } | null, look: BoothLook): void {
  try {
    store?.setItem(LOOK_KEY, JSON.stringify(look));
  } catch {
    /* storage full or blocked: the look just is not remembered */
  }
}
