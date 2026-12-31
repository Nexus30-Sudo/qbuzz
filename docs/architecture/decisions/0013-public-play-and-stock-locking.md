# ADR 0013 — Public play: QR resolver, device cookie, natural idempotency and stock locking

- Status: Accepted (Sprint 1, demo scope)
- Date: 2026-12-26

## Context

Customers play without an account after scanning a QR code. The API must find the right business
without trusting anything the browser says about tenants, limit plays fairly, decide every outcome on
the server, and never hand out more prizes than exist, including when many people spin at once.

## Decision

1. **QR resolver.** QR codes carry an opaque 128-bit code. A narrow `SECURITY DEFINER` function,
   `app.resolve_qr_code(code)`, returns only the QR code id and tenant id. The API then sets that
   tenant's RLS context and reads everything else under RLS, like any tenant request.
2. **Device identity.** The first view sets an http-only, `SameSite=Lax` cookie (`__Host-qbz_device`
   in production) holding 256 random bits; only its SHA-256 is stored. Writes also pass the Origin
   allowlist, so other sites cannot play on a visitor's behalf.
3. **Participation rule.** One session per device per campaign per local day, enforced by a unique
   index on (campaign, device hash, location-local date). Starting again returns the same session.
4. **Natural idempotency.** Public writes are idempotent through unique constraints (one session
   per device per day, one outcome per session) rather than an `Idempotency-Key` header. The route
   registry marks them `idempotency: 'natural'`, and contract tests allow this only on public routes.
5. **Outcome and stock.** Spinning locks the session row, then the campaign's prize rows in id order,
   asks the game definition for the outcome with stock as seen under the lock, decrements stock with a
   conditional update, and inserts the outcome. When the drawn prize has no stock, the declared
   no-prize fallback slice is shown; the wheel never re-rolls. Outcomes are append-only.
6. **Demo only.** `demo_mode` is forced by check constraints until the reward engine exists
   (QB-111/112): stock is simulated and nothing is redeemable.

## Consequences

- Concurrent spins on one campaign serialise on its prize rows. That is fine for pilot volumes;
  the reward engine can move to per-prize locks or reservations if a campaign becomes hot.
- Clearing cookies gives a new device, so the daily limit is a soft limit until customers verify by
  OTP (GAP-01, GAP-02). Per-IP rate limits apply now; distributed limits come with QB-121.
- The test suite proves the main guarantees: one outcome per session, retries replay it, another
  device cannot use a session, and 12 parallel spins on the last unit produce exactly one winner.

## Amendment (2026-12-28): the prize budget (QB-111, D-043)

- The same lock covers the budget. After the campaign's prize rows are locked, the play reads the
  campaign's spend (the sum of its `prize_budget_entries`); a drawn prize that would take the spend
  over `campaigns.prize_budget_minor` counts as out of stock, so the declared fallback applies.
- When a voucher is issued for a prize with a cost, one ledger entry is written in the same
  transaction (unique per voucher; append-only for the runtime role). Because every play of the
  campaign waits on the same rows, two plays can never both spend the budget's last amount.
- Tested: 30 parallel plays with a budget for 3 prizes give exactly 3, and 100 parallel plays on the
  last unit give exactly one voucher.

## Alternatives considered

- **Tenant id in public URLs:** simpler, but exposes ids and invites tampering; rejected.
- **Idempotency-Key on public writes:** adds a client duty for no extra safety here; rejected.
- **Optimistic stock decrement without locks:** works, but the outcome would have to be recomputed
  on conflict; the lock keeps "no re-roll" obviously true.
