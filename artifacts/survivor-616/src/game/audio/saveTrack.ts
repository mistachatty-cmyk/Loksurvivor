/** Saves a catalog song to the listener's device. Only called for tracks the catalog marks downloadable. */
export function saveFileName(title: string, url: string): string {
  const ext = (url.split('?')[0].match(/\.([a-z0-9]{2,4})$/i)?.[1] ?? 'mp3').toLowerCase();
  const clean = title.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() || 'song';
  return `${clean}.${ext}`;
}

export async function saveTrack(track: { title: string; url: string }): Promise<boolean> {
  const name = saveFileName(track.title, track.url);
  try {
    const res = await fetch(track.url);
    if (!res.ok) throw new Error(String(res.status));
    const href = URL.createObjectURL(await res.blob());
    const a = document.createElement('a');
    a.href = href; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 10000);
    return true;
  } catch {
    // Fall back to opening the file so the browser's own save menu can take over.
    window.open(track.url, '_blank', 'noopener');
    return false;
  }
}
