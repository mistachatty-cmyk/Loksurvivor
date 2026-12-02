/**
 * Snap by NFC (Web NFC, Chrome on Android only). One phone writes the crew link to the tag exchange, the other
 * reads it. Everywhere else `nfcSupported()` is false and the QR code and share link remain the way in.
 * Nothing here is saved or sent anywhere; the link is the same one the QR code carries.
 */

interface NdefRecord { recordType: string; data?: ArrayBuffer | string }
interface NdefReadingEvent { message: { records: NdefRecord[] } }
interface NdefReaderLike {
  scan(options?: { signal?: AbortSignal }): Promise<void>;
  write(message: { records: { recordType: string; data: string }[] }, options?: { signal?: AbortSignal }): Promise<void>;
  onreading: ((e: NdefReadingEvent) => void) | null;
  onreadingerror: (() => void) | null;
}
type NdefCtor = new () => NdefReaderLike;

function ctor(): NdefCtor | null {
  const g = globalThis as unknown as { NDEFReader?: NdefCtor };
  return g.NDEFReader ?? null;
}

export function nfcSupported(): boolean {
  return typeof window !== 'undefined' && window.isSecureContext && ctor() !== null;
}

/** Only links that open this same app are accepted, so a stray tag cannot send the player elsewhere. */
export function sameAppLink(url: string, origin: string): string | null {
  try {
    const u = new URL(url);
    return u.origin === origin ? u.toString() : null;
  } catch { return null; }
}

/** Offers the link to a phone held against this one. Resolves when written; reject on cancel or error. */
export async function nfcShare(link: string, signal?: AbortSignal): Promise<void> {
  const C = ctor();
  if (!C) throw new Error('nfc-unsupported');
  await new C().write({ records: [{ recordType: 'url', data: link }] }, { signal });
}

/** Listens for a link from another phone. Returns a stop function. */
export async function nfcListen(onLink: (link: string) => void, onError: () => void): Promise<() => void> {
  const C = ctor();
  if (!C) throw new Error('nfc-unsupported');
  const reader = new C();
  const abort = new AbortController();
  reader.onreading = (e) => {
    const decoder = new TextDecoder();
    for (const rec of e.message.records) {
      if (rec.recordType !== 'url' && rec.recordType !== 'text') continue;
      const raw = typeof rec.data === 'string' ? rec.data : rec.data ? decoder.decode(rec.data) : '';
      const ok = sameAppLink(raw, window.location.origin);
      if (ok) { onLink(ok); return; }
    }
  };
  reader.onreadingerror = onError;
  await reader.scan({ signal: abort.signal });
  return () => abort.abort();
}
