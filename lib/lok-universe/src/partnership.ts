// VENDORED from Lok-EcoSystsem/universe-sdk -- DO NOT EDIT HERE. Edit the SDK and run sync-sdk.sh.
/**
 * Lok partnership terms and revenue share: one shared, controlled way to say who gets what from a creator's
 * platform-enabled revenue, to compute it exactly, and to prove what was agreed.
 *
 * Money is always whole cents (integers) and shares are basis points (bps, 100 bps = 1 percent). Nothing here is a
 * contract or legal advice; it is the calculator and the controls. A written agreement, reviewed by a qualified
 * person, is what binds the parties. Plan and templates: docs/LOK_PARTNERSHIP_MODULE.md and docs/business/.
 *
 * Controls (the "well controlled" part):
 * - Terms are versioned and immutable once agreed: any change is a new version that must be approved again.
 * - A set of guardrails (POLICY) limits what can be proposed: the platform's total share, a minimum the creator keeps,
 *   and which streams may carry a share at all. Breaking one needs an explicit, recorded override.
 * - Approval is by named parties; terms are only "agreed" when every required approver has approved that exact version.
 * - A fingerprint (SHA-256 of the canonical terms) is stored with each approval, so anyone can check later that the
 *   terms in use are the terms that were approved.
 * - Every state change is written to an audit log.
 * - Statements are repeatable: the same sales and terms always give the same numbers, duplicate sales are ignored,
 *   and each cent is allocated exactly (no cent is created or lost).
 *
 * Framework-free; pure functions. Tests: universe-sdk/test/partnership.test.ts
 */

// ---------------------------------------------------------------- types

export type PartyRole = "platform" | "creator" | "partner" | "other";
export interface Party { id: string; name: string; role: PartyRole }

/** What kind of money. Extend freely; unknown streams fall back to `defaults`. */
export type StreamKind = "quarters" | "frames" | "boosts" | "cosmetics" | "tips" | "song_requests" | "merch" | "subscriptions" | "events" | "other" | (string & {});
/** gross: share of what the buyer paid. net: share of what is left after payment processing. */
export type Basis = "gross" | "net";
export type Rounding = "half_up" | "floor" | "half_even";

export interface Tier { /** Band ends at this cumulative base (cents) for the period; omit for the last band. */ upToCents?: number; bps: number }
export interface Share {
  party: string;
  /** Flat share in bps. If `tiers` is set it replaces this with marginal bands over the period's cumulative base. */
  bps: number;
  tiers?: Tier[];
  /** Smallest amount this party takes per sale (never more than the base). */
  minCents?: number;
  /** Most this party can earn from this stream in one period. */
  capCents?: number;
}
export interface StreamTerms { stream: StreamKind; basis: Basis; shares: Share[]; note?: string }

export interface Processing { percentBps: number; fixedCents: number }
export interface Setup {
  /** Who recoups (usually the platform). */
  party: string;
  /** Up-front cost to recover. */
  recoupCents: number;
  /** The party's share while recouping (on every stream where they have a share). Afterwards the normal share applies. */
  recoupBps: number;
}

export type TermsStatus = "draft" | "proposed" | "agreed" | "expired" | "terminated";
export interface Approval { party: string; at: number; by: string; fingerprint: string }
export interface AuditEntry { at: number; by: string; action: string; summary: string }

export interface Terms {
  id: string;
  version: number;
  creatorId: string;
  parties: Party[];
  currency: string;
  effectiveFrom: number;
  effectiveTo?: number;
  processing: Processing;
  streams: StreamTerms[];
  /** For any stream not listed: usually no share (the creator keeps it all). */
  defaults?: Omit<StreamTerms, "stream">;
  setup?: Setup;
  rounding: Rounding;
  /** Below this a payout waits and carries into the next statement. */
  minimumPayoutCents: number;
  /** A slice of the creator's payable held back against chargebacks. */
  reserveBps: number;
  reserveHoldDays: number;
  /** Who must approve for the terms to be agreed. */
  requiredApprovers: string[];
  reviewEveryDays: number;
  status: TermsStatus;
  approvals: Approval[];
  audit: AuditEntry[];
  /** Guardrail overrides that were consciously granted, with the reason. */
  overrides?: { rule: string; reason: string; by: string; at: number }[];
  notes?: string;
}

export interface Sale {
  id: string;
  stream: StreamKind;
  /** Amount paid (or refunded) in cents, always positive. */
  grossCents: number;
  at: number;
  kind?: "sale" | "refund";
  /** The real fee if known (for example from Stripe); otherwise it is estimated from the terms. */
  processingCents?: number;
  /** Free grants, promo codes and gifts earn no share. */
  promo?: boolean;
  /** For a refund: the sale it reverses. */
  originalId?: string;
  currency?: string;
}
export interface Line { party: string; cents: number; bps: number }
export interface SaleResult {
  id: string;
  stream: StreamKind;
  kind: "sale" | "refund";
  grossCents: number;
  processingCents: number;
  netCents: number;
  baseCents: number;
  lines: Line[];
  creatorCents: number;
  /** For refunds: the processing fee that is not returned and so is a loss. */
  lostFeeCents?: number;
}
/** Running totals for the period, so tiers, caps and recouping carry from sale to sale. */
export interface Ctx { baseByStream: Record<string, number>; earnedByShare: Record<string, number>; recouped: number }
export const newCtx = (): Ctx => ({ baseByStream: {}, earnedByShare: {}, recouped: 0 });

// ---------------------------------------------------------------- guardrails

/** Limits the owner chose. Change these in one place; a proposal that breaks one needs a recorded override. */
export const POLICY = {
  /** The most all non-creator parties together may take of any stream. */
  maxOthersBps: 3000,
  /** The least the creator must keep of net on any stream. */
  minCreatorKeepBps: 6000,
  /** Streams that may carry a share at all. Everything else must be 0 unless overridden. */
  shareableStreams: ["quarters", "frames", "boosts", "cosmetics", "events"] as readonly string[],
  /** A written review of the terms at least this often. */
  maxReviewDays: 365,
  maxProcessingPercentBps: 600,
  maxProcessingFixedCents: 100,
} as const;

// ---------------------------------------------------------------- money helpers

export function roundDiv(n: number, d: number, mode: Rounding): number {
  if (d === 0) return 0;
  const neg = n < 0 !== d < 0, a = Math.abs(n), b = Math.abs(d), q = Math.floor(a / b), r = a - q * b;
  let out = q;
  if (mode === "half_up") out = r * 2 >= b ? q + 1 : q;
  else if (mode === "half_even") out = r * 2 > b ? q + 1 : r * 2 < b ? q : q % 2 === 0 ? q : q + 1;
  return neg ? -out : out;
}
/** Splits a whole number of cents across weights so the parts add up exactly (largest remainder). */
export function allocate(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (!weights.length) return [];
  if (sum <= 0 || total === 0) return weights.map(() => 0);
  const sign = total < 0 ? -1 : 1, t = Math.abs(total);
  const parts = weights.map((w) => Math.floor((t * w) / sum));
  let left = t - parts.reduce((a, b) => a + b, 0);
  const order = weights.map((w, i) => ({ i, r: (t * w) % sum })).sort((x, y) => y.r - x.r || x.i - y.i);
  for (let k = 0; left > 0 && k < order.length; k++, left--) parts[order[k].i]++;
  return parts.map((p) => p * sign);
}
export const estimateProcessing = (p: Processing, grossCents: number, mode: Rounding = "half_up") =>
  grossCents <= 0 ? 0 : roundDiv(grossCents * p.percentBps, 10000, mode) + p.fixedCents;

// ---------------------------------------------------------------- the calculator

const streamFor = (terms: Terms, stream: StreamKind): StreamTerms =>
  terms.streams.find((s) => s.stream === stream) ?? { stream, basis: terms.defaults?.basis ?? "net", shares: terms.defaults?.shares ?? [] };

/** Marginal bps-cents for a share over the next `base` cents, given what the period already counted. Returns bps*cents. */
function shareNumerator(share: Share, base: number, cumBefore: number, recoupBps: number | null): number {
  if (base <= 0) return 0;
  if (recoupBps !== null) return base * recoupBps;
  if (!share.tiers?.length) return base * share.bps;
  const tiers = [...share.tiers].sort((a, b) => (a.upToCents ?? Infinity) - (b.upToCents ?? Infinity));
  let lower = 0, total = 0;
  const from = cumBefore, to = cumBefore + base;
  for (const t of tiers) {
    const upper = t.upToCents ?? Infinity;
    const portion = Math.max(0, Math.min(to, upper) - Math.max(from, lower));
    total += portion * t.bps;
    lower = upper;
    if (to <= upper) break;
  }
  return total;
}

/** Splits one sale. Updates `ctx` so the next sale in the same period sees the new totals. */
export function computeSale(terms: Terms, sale: Sale, ctx: Ctx = newCtx(), original?: SaleResult): SaleResult {
  const st = streamFor(terms, sale.stream);
  const kind = sale.kind ?? "sale";
  const zero = (): SaleResult => ({ id: sale.id, stream: sale.stream, kind, grossCents: 0, processingCents: 0, netCents: 0, baseCents: 0, lines: [], creatorCents: 0 });
  if (sale.promo || sale.grossCents <= 0) return zero();
  if (kind === "refund") {
    if (!original) {
      // No original on hand: recompute the original sale's split on the same numbers, then reverse it.
      const again = computeSale(terms, { ...sale, kind: "sale" }, newCtx());
      return reverse(again, sale.grossCents, again.grossCents);
    }
    return reverse(original, sale.grossCents, original.grossCents);
  }
  const mode = terms.rounding;
  const processing = sale.processingCents ?? estimateProcessing(terms.processing, sale.grossCents, mode);
  const net = Math.max(0, sale.grossCents - processing);
  const base = st.basis === "gross" ? sale.grossCents : net;
  const cumBefore = ctx.baseByStream[sale.stream] ?? 0;
  const recouping = terms.setup && ctx.recouped < terms.setup.recoupCents;
  // exact numerators in cents*10000 per share
  const nums = st.shares.map((sh) => shareNumerator(sh, base, cumBefore, recouping && terms.setup!.party === sh.party ? terms.setup!.recoupBps : null));
  const totalNum = nums.reduce((a, b) => a + b, 0);
  let othersTotal = roundDiv(totalNum, 10000, mode);
  let cents = allocate(othersTotal, nums);
  // per-share minimum, then caps for the period
  cents = cents.map((c, i) => {
    const sh = st.shares[i];
    let v = c;
    if (sh.minCents && base > 0) v = Math.max(v, Math.min(sh.minCents, base));
    if (sh.capCents !== undefined) {
      const key = `${sale.stream}:${sh.party}`, earned = ctx.earnedByShare[key] ?? 0;
      v = Math.max(0, Math.min(v, sh.capCents - earned));
    }
    return v;
  });
  // never give the others more than the base
  let sumOthers = cents.reduce((a, b) => a + b, 0);
  if (sumOthers > base) { cents = allocate(base, cents); sumOthers = base; }
  const creator = st.basis === "gross" ? sale.grossCents - processing - sumOthers : net - sumOthers;
  st.shares.forEach((sh, i) => { const key = `${sale.stream}:${sh.party}`; ctx.earnedByShare[key] = (ctx.earnedByShare[key] ?? 0) + cents[i]; });
  ctx.baseByStream[sale.stream] = cumBefore + base;
  if (terms.setup) { const idx = st.shares.findIndex((s) => s.party === terms.setup!.party); if (idx >= 0) ctx.recouped += cents[idx]; }
  const lines = st.shares.map((sh, i) => ({ party: sh.party, cents: cents[i], bps: base > 0 ? Math.round((cents[i] * 10000) / base) : 0 }));
  return { id: sale.id, stream: sale.stream, kind: "sale", grossCents: sale.grossCents, processingCents: processing, netCents: net, baseCents: base, lines, creatorCents: creator };
}
/** A refund reverses the sale's split in proportion. The processing fee is not returned, so the creator carries that loss (creator + others always add up to the refund). */
export function reverse(original: SaleResult, refundCents: number, ofGrossCents: number): SaleResult {
  const frac = ofGrossCents > 0 ? Math.min(1, refundCents / ofGrossCents) : 0;
  const lines = original.lines.map((l) => ({ ...l, cents: -Math.round(l.cents * frac) }));
  const lost = Math.round(original.processingCents * frac);
  const others = lines.reduce((a, l) => a + l.cents, 0);
  return { id: original.id, stream: original.stream, kind: "refund", grossCents: -refundCents, processingCents: 0, netCents: -refundCents, baseCents: -Math.round(original.baseCents * frac), lines, creatorCents: -refundCents - others, lostFeeCents: lost };
}

/** What-if numbers for a proposal: one sale per price, from a clean period. */
export function scenarioTable(terms: Terms, stream: StreamKind, pricesCents: number[]) {
  return pricesCents.map((price) => {
    const r = computeSale(terms, { id: `scn-${price}`, stream, grossCents: price, at: terms.effectiveFrom }, newCtx());
    const others = r.lines.reduce((a, l) => a + l.cents, 0);
    return { priceCents: price, processingCents: r.processingCents, netCents: r.netCents, othersCents: others, creatorCents: r.creatorCents, creatorPctOfGross: price ? Math.round((r.creatorCents * 1000) / price) / 10 : 0, lines: r.lines };
  });
}

// ---------------------------------------------------------------- statements

export interface StatementLine extends SaleResult { at: number }
export interface Statement {
  termsId: string; termsVersion: number; from: number; to: number; currency: string;
  lines: StatementLine[];
  skipped: { id: string; why: "duplicate" | "outside_terms" | "outside_period" | "currency" | "unknown_original" }[];
  byStream: Record<string, { grossCents: number; refundsCents: number; processingCents: number; creatorCents: number; others: Record<string, number> }>;
  grossCents: number; refundsCents: number; processingCents: number; lostFeesCents: number;
  /** Earned in this period per party (creator included). */
  earned: Record<string, number>;
  /** Carried in from before, then the amount payable now or carried on. */
  carryIn: Record<string, number>;
  payable: Record<string, number>;
  carryOut: Record<string, number>;
  /** Held back from the creator against chargebacks, and when it can be released. */
  reserveCents: number; reserveReleaseAt: number;
  warnings: string[];
}
export function buildStatement(terms: Terms, sales: Sale[], opts: { from: number; to: number; carryIn?: Record<string, number>; ctx?: Ctx }): Statement {
  const ctx = opts.ctx ?? newCtx();
  const seen = new Set<string>(), done = new Map<string, SaleResult>();
  const lines: StatementLine[] = [], skipped: Statement["skipped"] = [], warnings: string[] = [];
  const ordered = [...sales].sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
  for (const s of ordered) {
    const key = `${s.kind ?? "sale"}:${s.id}`;
    if (seen.has(key)) { skipped.push({ id: s.id, why: "duplicate" }); continue; }
    seen.add(key);
    if (s.at < opts.from || s.at > opts.to) { skipped.push({ id: s.id, why: "outside_period" }); continue; }
    if (s.at < terms.effectiveFrom || (terms.effectiveTo !== undefined && s.at > terms.effectiveTo)) { skipped.push({ id: s.id, why: "outside_terms" }); continue; }
    if (s.currency && s.currency !== terms.currency) { skipped.push({ id: s.id, why: "currency" }); continue; }
    let orig: SaleResult | undefined;
    if ((s.kind ?? "sale") === "refund") {
      orig = done.get(s.originalId ?? "");
      if (s.originalId && !orig) warnings.push(`Refund ${s.id} refers to ${s.originalId}, which is not in this period; its split was recomputed.`);
    }
    const r = computeSale(terms, s, ctx, orig);
    if (r.kind === "sale") done.set(s.id, r);
    lines.push({ ...r, at: s.at });
  }
  const byStream: Statement["byStream"] = {}, earned: Record<string, number> = {};
  let gross = 0, refunds = 0, processing = 0, lost = 0, creator = 0;
  for (const l of lines) {
    const bs = (byStream[l.stream] ??= { grossCents: 0, refundsCents: 0, processingCents: 0, creatorCents: 0, others: {} });
    if (l.kind === "refund") { bs.refundsCents += -l.grossCents; refunds += -l.grossCents; } else { bs.grossCents += l.grossCents; gross += l.grossCents; }
    bs.processingCents += l.processingCents; processing += l.processingCents; lost += l.lostFeeCents ?? 0;
    bs.creatorCents += l.creatorCents; creator += l.creatorCents;
    for (const ln of l.lines) { bs.others[ln.party] = (bs.others[ln.party] ?? 0) + ln.cents; earned[ln.party] = (earned[ln.party] ?? 0) + ln.cents; }
  }
  earned[terms.creatorId] = (earned[terms.creatorId] ?? 0) + creator;
  const carryIn = opts.carryIn ?? {}, payable: Record<string, number> = {}, carryOut: Record<string, number> = {};
  const reserve = Math.max(0, roundDiv(Math.max(0, earned[terms.creatorId]) * terms.reserveBps, 10000, terms.rounding));
  for (const party of new Set([...Object.keys(earned), ...Object.keys(carryIn)])) {
    let total = (earned[party] ?? 0) + (carryIn[party] ?? 0);
    if (party === terms.creatorId) total -= reserve;
    if (total >= terms.minimumPayoutCents && total > 0) { payable[party] = total; carryOut[party] = 0; }
    else { payable[party] = 0; carryOut[party] = total; }
  }
  if (Object.values(carryOut).some((v) => v < 0)) warnings.push("A party has a negative balance (refunds after earnings were paid). It carries into the next statement.");
  return { termsId: terms.id, termsVersion: terms.version, from: opts.from, to: opts.to, currency: terms.currency, lines, skipped, byStream, grossCents: gross, refundsCents: refunds, processingCents: processing, lostFeesCents: lost, earned, carryIn, payable, carryOut, reserveCents: reserve, reserveReleaseAt: opts.to + terms.reserveHoldDays * 86400e3, warnings };
}

// ---------------------------------------------------------------- control: validate, approve, version, audit

export interface Problem { level: "error" | "warn"; rule: string; text: string }
const sumBps = (sh: Share[], atCum = 0) => sh.reduce((a, s) => a + (s.tiers?.length ? Math.max(...s.tiers.map((t) => t.bps)) : s.bps), atCum);

export function validateTerms(t: Terms): Problem[] {
  const out: Problem[] = [];
  const err = (rule: string, text: string) => out.push({ level: "error", rule, text });
  const warn = (rule: string, text: string) => out.push({ level: "warn", rule, text });
  const overridden = (rule: string) => !!t.overrides?.some((o) => o.rule === rule && o.reason.trim().length >= 10);
  if (!t.parties.some((p) => p.id === t.creatorId)) err("creator_party", "The creator must be one of the parties.");
  if (t.requiredApprovers.length < 2) err("approvers", "At least two parties (the platform and the creator) must approve.");
  for (const a of t.requiredApprovers) if (!t.parties.some((p) => p.id === a)) err("approvers", `Approver ${a} is not a party.`);
  if (t.effectiveTo !== undefined && t.effectiveTo <= t.effectiveFrom) err("dates", "The end date must be after the start date.");
  if (t.reviewEveryDays <= 0 || t.reviewEveryDays > POLICY.maxReviewDays) warn("review", `Terms should be reviewed in writing at least every ${POLICY.maxReviewDays} days.`);
  if (t.processing.percentBps < 0 || t.processing.percentBps > POLICY.maxProcessingPercentBps || t.processing.fixedCents < 0 || t.processing.fixedCents > POLICY.maxProcessingFixedCents) err("processing", "Payment processing numbers are outside what is realistic.");
  if (t.reserveBps < 0 || t.reserveBps > 2000) err("reserve", "The chargeback reserve must be between 0 and 20 percent.");
  if (t.minimumPayoutCents < 0) err("minimum_payout", "The minimum payout cannot be negative.");
  const all: StreamTerms[] = [...t.streams, ...(t.defaults ? [{ stream: "default", ...t.defaults } as StreamTerms] : [])];
  const seen = new Set<string>();
  for (const s of all) {
    if (seen.has(s.stream)) err("stream_dup", `Stream ${s.stream} is listed twice.`);
    seen.add(s.stream);
    for (const sh of s.shares) {
      if (!t.parties.some((p) => p.id === sh.party)) err("share_party", `Stream ${s.stream}: ${sh.party} is not a party.`);
      if (sh.party === t.creatorId) err("share_creator", `Stream ${s.stream}: the creator is paid the remainder, not a listed share.`);
      if (sh.bps < 0 || sh.bps > 10000) err("bps_range", `Stream ${s.stream}: a share is outside 0 to 100 percent.`);
      if (sh.tiers) {
        const ups = sh.tiers.map((x) => x.upToCents ?? Infinity);
        if (ups.some((u, i) => i > 0 && u <= ups[i - 1])) err("tiers_order", `Stream ${s.stream}: tier bands must increase.`);
        if (sh.tiers.slice(0, -1).some((x) => x.upToCents === undefined)) err("tiers_open", `Stream ${s.stream}: only the last band may be open-ended.`);
      }
    }
    const others = sumBps(s.shares);
    const keep = 10000 - others;
    if (others > POLICY.maxOthersBps && !overridden("maxOthersBps")) err("maxOthersBps", `Stream ${s.stream}: others take up to ${others / 100} percent; the limit is ${POLICY.maxOthersBps / 100} percent without a recorded override.`);
    if (keep < POLICY.minCreatorKeepBps && !overridden("minCreatorKeepBps")) err("minCreatorKeepBps", `Stream ${s.stream}: the creator would keep ${keep / 100} percent; the least allowed is ${POLICY.minCreatorKeepBps / 100} percent without a recorded override.`);
    if (others > 0 && s.stream !== "default" && !POLICY.shareableStreams.includes(s.stream) && !overridden("shareableStreams")) err("shareableStreams", `Stream ${s.stream} may not carry a share without a recorded override (the creator's own income such as merch and tips stays theirs).`);
    if (others > 0 && s.stream === "default" && !overridden("shareableStreams")) err("shareableStreams", "The default for unlisted streams must carry no share without a recorded override.");
  }
  if (t.setup) {
    if (!t.parties.some((p) => p.id === t.setup!.party)) err("setup_party", "The setup party is not a party.");
    if (t.setup.recoupBps > POLICY.maxOthersBps && !overridden("maxOthersBps")) err("setup_rate", "The recouping share is above the platform limit.");
    if (t.setup.recoupCents <= 0) err("setup_amount", "The amount to recoup must be positive.");
  }
  if (t.status === "agreed" && !isFullyApproved(t)) err("agreed_unapproved", "Terms marked agreed are missing approvals for this exact version.");
  return out;
}
export const hasErrors = (p: Problem[]) => p.some((x) => x.level === "error");

/** Canonical JSON: sorted keys, and without approvals, audit, status and notes (what was agreed, not the paperwork around it). */
export function canonicalTerms(t: Terms): string {
  const { approvals: _a, audit: _l, status: _s, notes: _n, ...core } = t;
  const sort = (v: unknown): unknown => Array.isArray(v) ? v.map(sort) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, sort(x)])) : v;
  return JSON.stringify(sort(core));
}
export async function termsFingerprint(t: Terms): Promise<string> {
  const data = new TextEncoder().encode(canonicalTerms(t));
  const buf = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export const log = (t: Terms, by: string, action: string, summary: string, at: number): Terms => ({ ...t, audit: [...t.audit, { at, by, action, summary }] });

export const approvedBy = (t: Terms) => new Set(t.approvals.map((a) => a.party));
export const isFullyApproved = (t: Terms) => t.requiredApprovers.every((p) => approvedBy(t).has(p));
export const missingApprovals = (t: Terms) => t.requiredApprovers.filter((p) => !approvedBy(t).has(p));

/** Records an approval of this exact version. Only a required approver can approve; invalid terms cannot be approved. */
export async function approve(t: Terms, party: string, by: string, at: number): Promise<Terms> {
  if (!t.requiredApprovers.includes(party)) throw new Error(`${party} is not a required approver.`);
  if (t.status === "agreed" || t.status === "terminated" || t.status === "expired") throw new Error(`Terms in status ${t.status} cannot be approved.`);
  if (hasErrors(validateTerms({ ...t, status: "proposed" }))) throw new Error("Terms with errors cannot be approved.");
  const fingerprint = await termsFingerprint(t);
  const approvals = [...t.approvals.filter((a) => a.party !== party), { party, at, by, fingerprint }];
  let next: Terms = { ...t, approvals, status: "proposed" };
  next = log(next, by, "approve", `${party} approved version ${t.version}`, at);
  if (isFullyApproved(next)) { next = { ...next, status: "agreed" }; next = log(next, by, "agreed", `Version ${t.version} is agreed by ${t.requiredApprovers.join(", ")}`, at); }
  return next;
}
/** True when the terms in use still match what each approver approved. */
export async function verifyApprovals(t: Terms): Promise<boolean> {
  const fp = await termsFingerprint(t);
  return isFullyApproved(t) && t.approvals.every((a) => a.fingerprint === fp);
}
/** A change to agreed terms is a new version, back to proposed, with no approvals carried over. */
export function proposeVersion(prev: Terms, changes: Partial<Omit<Terms, "id" | "version" | "approvals" | "audit" | "status">>, by: string, at: number): Terms {
  const next: Terms = { ...prev, ...changes, version: prev.version + 1, status: "proposed", approvals: [], audit: prev.audit };
  return log(next, by, "propose", `Version ${next.version} proposed (from ${prev.version})`, at);
}
export const isActive = (t: Terms, at: number) => t.status === "agreed" && at >= t.effectiveFrom && (t.effectiveTo === undefined || at <= t.effectiveTo);
export const reviewDueAt = (t: Terms) => (t.approvals.length ? Math.max(...t.approvals.map((a) => a.at)) : t.effectiveFrom) + t.reviewEveryDays * 86400e3;
export const reviewDue = (t: Terms, now: number) => now >= reviewDueAt(t);
export function terminate(t: Terms, by: string, at: number, reason: string): Terms {
  return log({ ...t, status: "terminated", effectiveTo: Math.min(t.effectiveTo ?? at, at) }, by, "terminate", reason, at);
}
export function grantOverride(t: Terms, rule: string, reason: string, by: string, at: number): Terms {
  if (reason.trim().length < 10) throw new Error("An override needs a written reason of at least 10 characters.");
  return log({ ...t, overrides: [...(t.overrides ?? []), { rule, reason, by, at }], approvals: [], status: "proposed" }, by, "override", `${rule}: ${reason}`, at);
}
/** A plain-language list of what changed between two versions, for the person approving. */
export function diffTerms(a: Terms, b: Terms): string[] {
  const out: string[] = [];
  const pct = (x: number) => `${x / 100}%`;
  const streams = new Set([...a.streams.map((s) => s.stream), ...b.streams.map((s) => s.stream)]);
  for (const k of streams) {
    const x = a.streams.find((s) => s.stream === k), y = b.streams.find((s) => s.stream === k);
    if (!x) out.push(`New stream ${k}.`);
    else if (!y) out.push(`Stream ${k} removed.`);
    else {
      if (x.basis !== y.basis) out.push(`${k}: basis changed from ${x.basis} to ${y.basis}.`);
      for (const sh of y.shares) { const o = x.shares.find((s) => s.party === sh.party); if (!o) out.push(`${k}: ${sh.party} added at ${pct(sh.bps)}.`); else if (o.bps !== sh.bps) out.push(`${k}: ${sh.party} changed from ${pct(o.bps)} to ${pct(sh.bps)}.`); }
      for (const sh of x.shares) if (!y.shares.some((s) => s.party === sh.party)) out.push(`${k}: ${sh.party} removed.`);
    }
  }
  if (a.processing.percentBps !== b.processing.percentBps || a.processing.fixedCents !== b.processing.fixedCents) out.push("Payment processing numbers changed.");
  if (a.minimumPayoutCents !== b.minimumPayoutCents) out.push(`Minimum payout changed from ${a.minimumPayoutCents} to ${b.minimumPayoutCents} cents.`);
  if (a.reserveBps !== b.reserveBps) out.push(`Chargeback reserve changed from ${pct(a.reserveBps)} to ${pct(b.reserveBps)}.`);
  if (JSON.stringify(a.setup) !== JSON.stringify(b.setup)) out.push("Setup recoup changed.");
  if (a.effectiveTo !== b.effectiveTo) out.push("End date changed.");
  if (a.reviewEveryDays !== b.reviewEveryDays) out.push(`Review period changed from ${a.reviewEveryDays} to ${b.reviewEveryDays} days.`);
  return out;
}

// ---------------------------------------------------------------- presets (generic; creator-specific numbers belong in that creator's own terms)

export type PresetName = "light" | "standard" | "growth";
/** Streams the platform enables. A share is 0 on the creator's own income (merch, tips, song requests, subscriptions). */
const PLATFORM_STREAMS: StreamKind[] = ["quarters", "frames", "boosts", "cosmetics", "events"];
export function presetTerms(name: PresetName, creatorId: string, opts: { platformId?: string; platformName?: string; creatorName?: string; at: number; id?: string }): Terms {
  const platform = opts.platformId ?? "lok";
  const bps = name === "light" ? 1000 : name === "standard" ? 1500 : 2000;
  const t: Terms = {
    id: opts.id ?? `${creatorId}-${name}`, version: 1, creatorId,
    parties: [{ id: platform, name: opts.platformName ?? "Lok Services", role: "platform" }, { id: creatorId, name: opts.creatorName ?? creatorId, role: "creator" }],
    currency: "usd", effectiveFrom: opts.at,
    processing: { percentBps: 290, fixedCents: 30 },
    streams: PLATFORM_STREAMS.map((s) => ({ stream: s, basis: "net" as const, shares: [{ party: platform, bps }] })),
    defaults: { basis: "net", shares: [] },
    rounding: "half_up", minimumPayoutCents: 2500, reserveBps: 500, reserveHoldDays: 60,
    requiredApprovers: [platform, creatorId], reviewEveryDays: 180,
    status: "draft", approvals: [], audit: [],
  };
  return log(t, platform, "create", `Preset ${name} created`, opts.at);
}
