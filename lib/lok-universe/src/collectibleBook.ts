// VENDORED from Lok-EcoSystsem/universe-sdk -- DO NOT EDIT HERE. Edit the SDK and run sync-sdk.sh.
/**
 * Lok collectible book: the shared rules behind any creator's "poster book" (flip-through collectibles that unlock through
 * play). A creator supplies a collection (data); this module decides what is unlocked, how close a sealed item is, what the
 * pages are, which pictures may be used as a profile picture, and whether a collection is valid. Rendering stays in the
 * creator's app. First consumer: the DJ Shoey arcade Poster Book.
 *
 * Controls: a collection is validated before use (unique ids, known rarities, sane rules, safe picture hosts); progress and
 * unlocks are pure functions of the player's stats; picture sources are checked so only small PNG data pictures or pictures
 * from an allowed host can become a profile picture. Framework-free. Tests: universe-sdk/test/collectibleBook.test.ts
 */
export type CollectibleRarity = "common" | "uncommon" | "rare" | "legendary";
export const COLLECTIBLE_RARITIES: readonly CollectibleRarity[] = ["common", "uncommon", "rare", "legendary"];

/** A stat is a named number the creator's app keeps (best height, kicks, tokens...). Rules compare a stat with a target. */
export type UnlockRule =
  | { type: "open" }
  | { type: "stat_at_least"; stat: string; at: number; label?: string }
  | { type: "flag"; stat: string; equals: string | number | boolean }
  | { type: "any"; of: UnlockRule[] }
  | { type: "all"; of: UnlockRule[] };
export type BookStats = Record<string, number | string | boolean | undefined>;
export interface CollectibleItem { id: string; title: string; line: string; rarity: CollectibleRarity; rule: UnlockRule; hint: string; accent?: string }
export interface CollectibleCollection { id: string; title: string; items: CollectibleItem[]; allowedPictureHosts?: string[] }

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
export function ruleUnlocked(rule: UnlockRule, s: BookStats): boolean {
  switch (rule.type) {
    case "open": return true;
    case "stat_at_least": return num(s[rule.stat]) >= rule.at;
    case "flag": return s[rule.stat] === rule.equals;
    case "any": return rule.of.some((r) => ruleUnlocked(r, s));
    case "all": return rule.of.every((r) => ruleUnlocked(r, s));
  }
}
/** 0 to 1 toward unlocking. For "any" the best branch, for "all" the average, for a flag 0 or 1. */
export function ruleProgress(rule: UnlockRule, s: BookStats): number {
  const clamp = (n: number) => Math.max(0, Math.min(1, n));
  switch (rule.type) {
    case "open": return 1;
    case "stat_at_least": return rule.at <= 0 ? 1 : clamp(num(s[rule.stat]) / rule.at);
    case "flag": return s[rule.stat] === rule.equals ? 1 : 0;
    case "any": return rule.of.length ? Math.max(...rule.of.map((r) => ruleProgress(r, s))) : 0;
    case "all": return rule.of.length ? rule.of.reduce((a, r) => a + ruleProgress(r, s), 0) / rule.of.length : 1;
  }
}
/** A short "have / need" phrase for the first measurable part of a rule. */
export function ruleProgressLabel(rule: UnlockRule, s: BookStats): string {
  switch (rule.type) {
    case "open": return "";
    case "stat_at_least": return `${Math.min(num(s[rule.stat]), rule.at).toLocaleString("en-US")} / ${rule.at.toLocaleString("en-US")}${rule.label ? " " + rule.label : ""}`;
    case "flag": return s[rule.stat] === rule.equals ? "Done" : "Not yet";
    case "any": { const best = [...rule.of].sort((a, b) => ruleProgress(b, s) - ruleProgress(a, s))[0]; return best ? ruleProgressLabel(best, s) : ""; }
    case "all": { const next = rule.of.find((r) => !ruleUnlocked(r, s)); return next ? ruleProgressLabel(next, s) : "Done"; }
  }
}
export const bookUnlockedIds = (c: CollectibleCollection, s: BookStats) => c.items.filter((i) => ruleUnlocked(i.rule, s)).map((i) => i.id);
/** Items that became unlocked since the player last looked (for a NEW badge and a ceremony). */
export const bookNewlyUnlocked = (c: CollectibleCollection, s: BookStats, seen: readonly string[]) => bookUnlockedIds(c, s).filter((id) => !seen.includes(id));

// ---- pages
export type BookPage<T = never> = { kind: "cover" } | { kind: "contents" } | { kind: "item"; item: CollectibleItem } | { kind: "divider"; title: string; line: string } | { kind: "extra"; extra: T } | { kind: "back" };
/** Cover, contents, every item, then any extra pages (for example keepsakes from a shared registry) after a divider, then the back page. */
export function buildBook<T = never>(c: CollectibleCollection, extras: T[] = [], divider = { title: "MORE", line: "" }): BookPage<T>[] {
  const pages: BookPage<T>[] = [{ kind: "cover" }, { kind: "contents" }, ...c.items.map((item) => ({ kind: "item" as const, item }))];
  if (extras.length) pages.push({ kind: "divider", ...divider }, ...extras.map((extra) => ({ kind: "extra" as const, extra })));
  pages.push({ kind: "back" });
  return pages;
}
export const clampBookPage = (i: number, count: number) => Math.max(0, Math.min(Math.max(0, count - 1), Math.floor(i) || 0));

// ---- profile picture sources
export type BookPictureSource = { kind: "character" } | { kind: "item" | "gift"; id: string; name: string; url: string };
export const MAX_BOOK_PICTURE_URL = 120_000;
/** Only a small PNG data picture, or an https picture from an allowed host, may become a profile picture. */
export function bookPictureUrlOk(url: unknown, allowedHosts: readonly string[] = []): url is string {
  if (typeof url !== "string" || url.length === 0 || url.length > MAX_BOOK_PICTURE_URL) return false;
  if (url.startsWith("data:image/png;base64,")) return /^[A-Za-z0-9+/=]+$/.test(url.slice(22));
  try { const u = new URL(url); return u.protocol === "https:" && allowedHosts.some((h) => u.hostname === h || u.hostname.endsWith("." + h)); } catch { return false; }
}
export function checkBookPicture(p: unknown, allowedHosts: readonly string[] = []): BookPictureSource {
  const v = (p ?? {}) as Record<string, unknown>;
  if ((v.kind === "item" || v.kind === "gift") && typeof v.id === "string" && typeof v.name === "string" && bookPictureUrlOk(v.url, allowedHosts)) return { kind: v.kind, id: v.id.slice(0, 80), name: v.name.slice(0, 60), url: v.url };
  return { kind: "character" };
}

// ---- control: validate a collection before it ships
export interface BookProblem { level: "error" | "warn"; rule: string; text: string }
function checkRule(r: UnlockRule, where: string, out: BookProblem[], depth = 0) {
  if (depth > 4) { out.push({ level: "error", rule: "rule_depth", text: `${where}: rules are nested too deeply.` }); return; }
  switch (r.type) {
    case "open": return;
    case "stat_at_least": if (!r.stat || !Number.isFinite(r.at) || r.at < 0) out.push({ level: "error", rule: "rule_stat", text: `${where}: a stat rule needs a stat name and a target of zero or more.` }); return;
    case "flag": if (!r.stat) out.push({ level: "error", rule: "rule_flag", text: `${where}: a flag rule needs a stat name.` }); return;
    case "any": case "all": if (!r.of.length) out.push({ level: "error", rule: "rule_empty", text: `${where}: ${r.type} needs at least one rule.` }); r.of.forEach((x) => checkRule(x, where, out, depth + 1)); return;
  }
}
export function validateBookCollection(c: CollectibleCollection): BookProblem[] {
  const out: BookProblem[] = [];
  if (!c.id || !c.title) out.push({ level: "error", rule: "collection", text: "A collection needs an id and a title." });
  if (!c.items.length) out.push({ level: "error", rule: "items", text: "A collection needs at least one item." });
  if (c.items.length > 200) out.push({ level: "error", rule: "too_many", text: "A book should have 200 items or fewer." });
  const seen = new Set<string>();
  for (const i of c.items) {
    if (!/^[a-z0-9-]{3,60}$/.test(i.id)) out.push({ level: "error", rule: "id", text: `Item id "${i.id}" must be 3 to 60 lowercase letters, numbers or dashes.` });
    if (seen.has(i.id)) out.push({ level: "error", rule: "dup", text: `Item id "${i.id}" is used twice.` });
    seen.add(i.id);
    if (!COLLECTIBLE_RARITIES.includes(i.rarity)) out.push({ level: "error", rule: "rarity", text: `${i.id}: unknown rarity "${i.rarity}".` });
    if (!i.title.trim() || !i.hint.trim()) out.push({ level: "error", rule: "text", text: `${i.id}: a title and a hint are required.` });
    checkRule(i.rule, i.id, out);
  }
  if (!c.items.some((i) => i.rule.type === "open")) out.push({ level: "warn", rule: "first_open", text: "Include at least one open item so the first page is not empty." });
  if (c.items.filter((i) => i.rarity === "legendary").length > Math.ceil(c.items.length / 4)) out.push({ level: "warn", rule: "legendary_share", text: "More than a quarter of the items are legendary; rarity loses its meaning." });
  for (const h of c.allowedPictureHosts ?? []) if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(h)) out.push({ level: "error", rule: "host", text: `"${h}" is not a valid host name.` });
  return out;
}
export const bookHasErrors = (p: BookProblem[]) => p.some((x) => x.level === "error");
