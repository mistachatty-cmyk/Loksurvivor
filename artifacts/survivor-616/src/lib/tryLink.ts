// "Try" a locked theme from the GSix library (?lok_try=1). The server says whether this account has played here
// long enough; if not, or signed out, or offline, nothing changes. Colors only, for this one visit, never saved.
const COOKIE = 'sb-jfavkudihasswkhkouxq-auth-token';
const DB = 'https://jfavkudihasswkhkouxq.supabase.co';
const KEY = 'sb_publishable_ipcGPahvt2-j2YwBFBbvUQ_EJo2WJID';

export async function mayTry(app: string): Promise<boolean> {
  try {
    const name = `${encodeURIComponent(COOKIE)}=`;
    const part = document.cookie.split(';').map((v) => v.trim()).find((v) => v.startsWith(name));
    if (!part) return false;
    const token = (JSON.parse(decodeURIComponent(part.slice(name.length))) as { access_token?: string }).access_token;
    const r = await fetch(`${DB}/rest/v1/rpc/lok_try_state`, {
      method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: '{}',
    });
    return r.ok && ((await r.json()) as Record<string, { ready?: boolean }>)[app]?.ready === true;
  } catch {
    return false;
  }
}
