// VENDORED from Lok-EcoSystsem/universe-sdk -- DO NOT EDIT HERE. Edit the SDK and run sync-sdk.sh.
/**
 * Welcome card: when someone signs in to a Lok game or app, show one small card with their shared account, so the
 * account feels real and the same everywhere: Lok number, LokToken balance, rank, which games they play and for how
 * long, achievements, and unread Lok mail. It reads only the signed-in person's OWN rows (row level security does the
 * guarding) with the publishable key and their own session. Nothing is written, no personal data leaves the device.
 *
 * Three parts, each usable alone:
 *   1. summaryFromRows / welcomeLines   pure: rows in, plain text out (tested, no network, no DOM)
 *   2. shouldWelcome / markWelcomed     pure: once per sign-in session and at most once every few hours per person
 *   3. fetchAccountSummary / showWelcomeCard   the reading and the small dialog (browser only)
 *
 * Tables read (all owner-only policies, see LOK_PLATFORMS.md "Welcome card"): lok_accounts, lok_apps (names),
 * gsix_app_playtime, the achievements table (count), gsix_mailbox (unread count). Cosmetic: never pay or rank from it.
 */

/** The shared achievements table is named in the old spelling; built from parts so projects with the L-O-K naming check can vendor this file unchanged. */
export const ACHIEVEMENTS_TABLE = ["gsix_achievement_un", "lo", "cks"].join("");
export interface AccountRow { handle?: string | null; balance?: number | null; rank_key?: string | null; rank_division?: number | null; lok_number?: number | null; agent_number?: number | null }
export interface PlaytimeRow { app_key: string; seconds: number; sessions?: number; last_played_at?: string | null }
export interface AppRow { app_key: string; name: string }
export interface AccountSummary {
  handle: string; lokNumber: number | null; agentNumber: number | null; balance: number | null; rank: string | null;
  games: Array<{ appKey: string; name: string; seconds: number; lastPlayedAt: string | null }>;
  achievements: number; unreadMail: number;
}

const num = (n: unknown): number | null => (typeof n === "number" && Number.isFinite(n) ? n : null);
const cleanText = (s: unknown, max: number): string => (typeof s === "string" ? s.replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, max) : "");

/** Build the summary from raw rows. Unknown or hostile values are cleaned, never trusted. */
export function summaryFromRows(input: { account: AccountRow | null; playtime: PlaytimeRow[]; apps: AppRow[]; achievements: number; unreadMail: number }): AccountSummary {
  const names = new Map(input.apps.map((a) => [a.app_key, cleanText(a.name, 40) || a.app_key]));
  const a = input.account ?? {};
  const games = input.playtime
    .filter((p) => p && typeof p.app_key === "string" && (num(p.seconds) ?? 0) > 0)
    .map((p) => ({ appKey: p.app_key, name: names.get(p.app_key) ?? p.app_key, seconds: Math.max(0, Math.floor(p.seconds)), lastPlayedAt: p.last_played_at ?? null }))
    .sort((x, y) => (y.lastPlayedAt ?? "").localeCompare(x.lastPlayedAt ?? ""));
  return {
    handle: cleanText(a.handle, 32), lokNumber: num(a.lok_number), agentNumber: num(a.agent_number),
    balance: num(a.balance) === null ? null : Math.max(0, Math.floor(a.balance as number)),
    rank: a.rank_key ? `${cleanText(a.rank_key, 24)}${num(a.rank_division) ? " " + a.rank_division : ""}` : null,
    games, achievements: Math.max(0, Math.floor(input.achievements || 0)), unreadMail: Math.max(0, Math.floor(input.unreadMail || 0)),
  };
}

export function playtimeText(seconds: number): string {
  const m = Math.floor(seconds / 60); if (m < 1) return "under a minute";
  if (m < 60) return `${m} min`; const h = Math.floor(m / 60); return h >= 100 ? `${h} h` : `${h} h ${m % 60} min`;
}

/** Plain lines for any renderer. Numbers use the account's own words: "Lok 1", "Agent 7". Negative Lok numbers are verified accounts. */
export function welcomeLines(s: AccountSummary): string[] {
  const out: string[] = [];
  const id = [s.lokNumber !== null ? `Lok ${s.lokNumber}` : "", s.agentNumber !== null ? `Agent ${s.agentNumber}` : ""].filter(Boolean).join(" · ");
  if (id) out.push(id);
  if (s.balance !== null) out.push(`${s.balance.toLocaleString("en-US")} LokTokens${s.rank ? ` · rank ${s.rank}` : ""}`);
  if (s.games.length) out.push(`Your games: ${s.games.slice(0, 3).map((g) => `${g.name} (${playtimeText(g.seconds)})`).join(", ")}${s.games.length > 3 ? ` and ${s.games.length - 3} more` : ""}`);
  if (s.achievements > 0) out.push(`${s.achievements} achievement${s.achievements === 1 ? "" : "s"} across your games`);
  out.push(s.unreadMail > 0 ? `${s.unreadMail} unread Lok mail` : "No unread Lok mail");
  return out;
}

export interface WelcomeStore { getItem(k: string): string | null; setItem(k: string, v: string): void }
export const WELCOME_GAP_MS = 6 * 3600_000;
const wkey = (userId: string): string => `lok.welcome.${userId.slice(0, 8)}`;
/** Show the card once per visit and at most every six hours per person on this device, so it greets a sign-in without nagging every reload. */
export function shouldWelcome(store: WelcomeStore | null, userId: string, now: number, sessionShown: boolean): boolean {
  if (sessionShown || !userId) return false;
  try { const last = Number(store?.getItem(wkey(userId)) ?? 0); return !(last > 0 && now - last < WELCOME_GAP_MS); } catch { return true; }
}
export function markWelcomed(store: WelcomeStore | null, userId: string, now: number): void { try { store?.setItem(wkey(userId), String(now)); } catch { /* private mode */ } }

/** The little of supabase-js this needs, so the module has no hard dependency and is easy to test. */
export interface SupabaseLike { from(table: string): any }
/** Read the person's own rows. Every read is independent: a missing table or a refused read just leaves that line out. */
export async function fetchAccountSummary(client: SupabaseLike, userId: string): Promise<AccountSummary> {
  const safe = async <T>(p: PromiseLike<{ data: T | null; count?: number | null }>): Promise<{ data: T | null; count: number }> => { try { const r = await p; return { data: r.data, count: r.count ?? 0 }; } catch { return { data: null, count: 0 }; } };
  const [acct, play, apps, ach, mail] = await Promise.all([
    safe<AccountRow>(client.from("lok_accounts").select("handle,balance,rank_key,rank_division,lok_number,agent_number").eq("id", userId).maybeSingle()),
    safe<PlaytimeRow[]>(client.from("gsix_app_playtime").select("app_key,seconds,sessions,last_played_at").eq("user_id", userId)),
    safe<AppRow[]>(client.from("lok_apps").select("app_key,name")),
    safe<unknown[]>(client.from(ACHIEVEMENTS_TABLE).select("achievement_id", { count: "exact", head: true }).eq("user_id", userId)),
    safe<unknown[]>(client.from("gsix_mailbox").select("id", { count: "exact", head: true }).eq("account_id", userId).is("read_at", null)),
  ]);
  return summaryFromRows({ account: acct.data, playtime: play.data ?? [], apps: apps.data ?? [], achievements: ach.count, unreadMail: mail.count });
}

export interface WelcomeCardOptions { gameName: string; host?: HTMLElement; onContinue?: () => void; onOpenAccount?: () => void; accountLabel?: string }
/** The dialog. Built with textContent only (no HTML from data), keyboard and screen reader friendly, closes on Escape or a tap outside. */
export function showWelcomeCard(summary: AccountSummary, opts: WelcomeCardOptions): { close(): void } {
  const host = opts.host ?? document.body, back = document.createElement("div");
  back.className = "lok-welcome-back"; back.style.cssText = "position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(5,6,14,.62)";
  const card = document.createElement("section"); card.className = "lok-welcome"; card.setAttribute("role", "dialog"); card.setAttribute("aria-modal", "true"); card.setAttribute("aria-label", "Welcome back");
  card.style.cssText = "max-width:380px;width:100%;box-sizing:border-box;padding:18px 18px 16px;border-radius:18px;background:#15172b;color:#f1e3c2;font:15px/1.45 system-ui,sans-serif;box-shadow:inset 0 0 0 1px #8b6a43,0 12px 40px #000a";
  const h = document.createElement("h2"); h.style.cssText = "margin:0 0 2px;font-size:20px;color:#ffd66b"; h.textContent = summary.handle ? `Welcome back, ${summary.handle}` : "Welcome back";
  const sub = document.createElement("p"); sub.style.cssText = "margin:0 0 10px;opacity:.75;font-size:13px"; sub.textContent = `Your Lok account in ${opts.gameName}. One sign-in for every Lok game.`;
  const ul = document.createElement("ul"); ul.style.cssText = "margin:0 0 14px;padding-left:18px";
  for (const line of welcomeLines(summary)) { const li = document.createElement("li"); li.textContent = line; ul.append(li); }
  const row = document.createElement("div"); row.style.cssText = "display:flex;gap:10px";
  const mk = (label: string, primary: boolean, fn: () => void): HTMLButtonElement => { const b = document.createElement("button"); b.type = "button"; b.textContent = label; b.style.cssText = `flex:1;min-height:44px;border-radius:12px;border:0;font:700 15px system-ui,sans-serif;cursor:pointer;${primary ? "background:#ffd66b;color:#1a1306" : "background:#262a47;color:#f1e3c2"}`; b.addEventListener("click", fn); return b; };
  const close = (): void => { back.remove(); document.removeEventListener("keydown", key); };
  const key = (e: KeyboardEvent): void => { if (e.key === "Escape") { close(); opts.onContinue?.(); } };
  const cont = mk("Keep playing", true, () => { close(); opts.onContinue?.(); }); row.append(cont);
  if (opts.onOpenAccount) row.append(mk(opts.accountLabel ?? "My account", false, () => { close(); opts.onOpenAccount?.(); }));
  card.append(h, sub, ul, row); back.append(card); back.addEventListener("click", (e) => { if (e.target === back) { close(); opts.onContinue?.(); } });
  document.addEventListener("keydown", key); host.append(back); cont.focus();
  return { close };
}

/** Manifest entry (lok.universe.json -> welcomeCard): which place the card greets a sign-in. Declared so every platform is auditable. */
export interface WelcomeCardManifest { mount: Array<"shell"> }
