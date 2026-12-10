# Survivor 616 — Lok Party synchronization and reward recovery

Version 0.43.46, continuation of issue #419 and the December 5–6 quality passes.
This is a local release candidate; no source publication or hosted deployment.

## Findings and fixes

| Priority | Confirmed implementation defect | Fix |
| --- | --- | --- |
| P0 | Guest reports were stored by seat before checking their round, so a delayed packet could erase a current score and force a timeout. | Validate the active round, guest seat and finite nonnegative score before storing it. Keep the first accepted report; harmless identical repeats are accepted. |
| P0 | Guests could apply malformed host placements, and early valid results could be dropped while a minigame was queued. | Validate the whole placement permutation and active board phase/round; retain the first valid result while the local arena finishes. |
| P0 | The Party outbox was marked paid after dispatching a reward rather than after a successful Survivor save. A capped, blocked, or interrupted save could permanently consume the grant. | Save the Party outbox first, then let the main store award through its existing capped reward path; acknowledge only when the persisted real save contains the receipt. Re-read the Party snapshot before acknowledging and retry on reload/focus/Party entry. |
| P0 | The existing receipt key is 50 characters but the save loader rejects generic keys over 48. This could discard receipts during reload. | Preserve the specific existing first-win receipt format through normalization, including legacy saves. |
| P1 | Player-facing reward messaging could report a delivery that had not happened. | Show pending counts in the hub and distinguish earned/pending rewards from delivered rewards on the results screen. |

The bridge accepts the canonical Survivor first-win grant ID and fixed 15 Cred amount. It
never pays into developer-mode progress or consumes a partial grant. The existing 60 Cred
overall daily allowance remains, and delayed Party rewards share the original one-first-win
per local calendar day constraint. Queens N Kings grants are untouched. No additional
currency path, real purchase, backend entitlement, or account transaction was introduced.

The acknowledgement sequence handles either failed storage write: if the main save fails,
the outbox remains pending; if Party's acknowledgement fails after the main save succeeds,
the durable receipt prevents a subsequent double payout. Previously deleted outbox records
cannot be reconstructed from this change.

## Final verification

- TypeScript no-emit passed.
- Full unit suite: 1,585 passed, zero failed, including five new reliability regressions.
- Chromium Playwright: five passed (three existing controls tests and two new save-failure/
  reload cases). Browser fixtures proved that a pending 15 Cred grant moved a synthetic
  100 Cred balance to 115 exactly once across repeated reloads, including failure of the
  acknowledgement write.
- Reviewed the pending-reward UI screenshot at a 390 x 844 phone viewport; the status notice
  sits above the first board card with readable text and no observed clipping.
- Main and public overlay production builds passed. Pre-existing large-chunk warnings
  remain; the dev browser error reporter also logged a style resource warning. The initial
  test-browser executable was unavailable; the successful suite used a local alternate
  Chromium executable.
- Whitespace and no-emoji checks passed. Public update feed regenerated (284 entries).

## Limits and next ranked work

Online message validation is defensive client code, not authenticated scoring or
a live-relay integration test. Ranked crew results remain disabled. Physical Xbox
controllers, real iPhone Safari, and live two-device sessions still need testing.

Next: investigate the Party cosmetic equip bridge without combat effects; same-seed
practice rematch without duplicating streaks/rewards; broader run-result recovery;
and mobile/console rendering and actual performance measurements. Pending outbox retries
also merit a focused review for redundant save writes and multi-tab competition.

See the preceding [control audit](SURVIVOR616_LOK_PARTY_CONTROL_AUDIT_2026-12-06.md).
