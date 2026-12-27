# ADR 0015 — Vouchers and staff redemption

- Status: Accepted (QB-112 and QB-113: vouchers, counter screens, approved undos, cancelling, report and downloads; screens approved, D-030 and D-031)
- Date: 2026-12-26

## Context

The plan's M07/M08 ask for high-entropy, non-sequential voucher tokens, a minimal preview for authorised staff, an atomic
redeem in which a repeat returns the earlier answer only for the same Idempotency-Key and otherwise "already redeemed",
branch and expiry rules, "cashier cannot edit reward value", and voids only through a "restricted, audited compensating
operation", where we must "define whether a void restores entitlement". Customers have no account yet: a phone is known
only by its device cookie (ADR 0013), and real-value public prizes wait for OTP verification (R-14, GAP-01/02), so
campaigns stay in demo mode.

## Decision

1. **One voucher per win.** A spin that lands on a prize inserts an `issued_rewards` row in the same transaction as the
   outcome (unique `outcome_id`). It keeps the prize name as won, the branch whose QR was scanned, and `expires_at`:
   midnight at that branch after the 30th day following the win (`VOUCHER_VALID_DAYS`). Expiry is derived when read,
   never stored as a status. Issued vouchers outlive their campaign: ending or pausing a campaign never cancels them.
2. **Codes without storing them.** The code is HMAC-SHA-256(key, voucher id) written as 12 Crockford base32 characters
   (60 bits), shown as `ABCD-EFGH-JKMN`. Only a second keyed hash (`code_hash`, HMAC under a key derived separately) is
   stored, so a database copy alone yields no usable code and nothing to brute-force offline. Because the code is
   derived, the winning phone can be shown it again after a reload or on another day. `VOUCHER_CODE_SECRET` is required;
   `VOUCHER_CODE_SECRET_PREVIOUS` keeps vouchers issued before a key rotation visible and redeemable. Input accepts any
   case, spaces and dashes, and reads I and L as 1 and O as 0. Codes travel only in request bodies, never in URLs, and
   are kept out of outbox events and idempotency records (which store a request hash).
3. **What the phone sees.** The play outcome carries its voucher; the play view lists the device's vouchers for the
   campaign, newest first (at most 20). The code and QR appear only while the voucher can be used.
4. **Counter routes carry the branch.** `/v1/tenants/{tenantId}/locations/{locationId}/redemptions/...` (the plan wrote
   `/v1/staff/...`; every tenant route here lives under the tenant), so the auth guard checks branch scope before any
   handler runs. Check and redeem are staff-app only, need `redemption.perform` at an active branch of the business,
   and any active branch may redeem any of the business's vouchers. A per-prize list of eligible branches can come
   later.
5. **Exactly once.** Redeeming locks the voucher row, refuses `already_redeemed` (409) and `voucher_expired` (410),
   writes a `redemptions` row and marks the voucher redeemed. A partial unique index allows one live redemption per
   voucher, so a double spend fails even if the code above had a bug. Idempotency-Key replays return the first answer.
6. **Voids give the voucher back.** Reversing a redemption needs `redemption.void.approve` at its branch (branch
   manager, finance, admin, owner). A cashier files a request with a reason; an approver approves or rejects it with
   If-Match. When an approver files it, it takes effect at once and the audit log marks it `selfApproved`. An approved
   void marks the redemption `voided` (it is never deleted) and returns the voucher to `issued` until its original
   expiry. One open and one approved request per redemption, enforced by partial unique indexes. Lock order everywhere:
   void request, redemption, voucher; redeeming locks only the voucher, so the two cannot deadlock.
7. **Records that cannot be rewritten.** The runtime role may update only state columns (column-level grants) and may
   delete none of these rows (revoked, plus statement-level triggers that also stop the owner role and
   `TRUNCATE ... CASCADE`). Demo only for now, like outcomes (`demo` check constraint), lifted with the OTP decision.
8. **Audit and events.** Staff actions are audited (`voucher.redeemed`, `redemption.void_requested`,
   `redemption.voided`, `redemption.void_rejected`) with the branch; outbox events (`reward.issued`, `reward.redeemed`,
   `redemption.*`) carry ids, never codes. The plan's `reward_events` table is covered by these two logs for now.

## Consequences

- Demo campaigns now issue demo vouchers that staff can practise redeeming; every screen labels them "practice only",
  and the `demo` flag lets reward reports leave them out (D-027).
- Losing `VOUCHER_CODE_SECRET` makes unused codes impossible to show or find; it must be backed up like any production
  secret and rotated only through the previous-key setting.
- Self-approved voids trust branch managers with their own corrections; the audit trail and reconciliation are the
  control, as for any manager handing out goods.
- Still to come: per-prize validity and branches, claim into a verified wallet once codes by WhatsApp, SMS or e-mail
  exist (D-034).

## Amendment, 27 Dec 2026: cancelling, the report and downloads (D-032)

- A voucher gains a final **cancelled** status with who cancelled it, when and why (migration 0007). Only the owner or
  an admin (`reward.manage`) can cancel, only an unused voucher that has not expired, and only with the version they
  saw (If-Match). A row trigger refuses any change to a cancelled voucher and any cancel of a voucher that is not unused,
  for every database role, so it holds even if the API had a bug. The counter answers 410 `voucher_cancelled`; the
  customer's phone shows "Cancelled" and no code. Cancelling locks the voucher row, like redeeming, so of a cancel and
  a redemption at the same moment exactly one wins (tested).
- The rewards report counts the vouchers won from the first day to the last, as they stand now, in total and by the
  branch where each was won; each branch counts its own days in its own time zone. One cohort only, so the numbers add
  up: won = redeemed + open + expired + cancelled; "undone" counts reversed redemptions of those vouchers.
- Two downloads for the accounts (`reward.reconcile`: finance, owner, admin), 500 rows a page: every redemption made in
  the period (undone ones included and marked, with who approved the undo) and every voucher won in the period. Never
  the codes. They are POSTs because the first page of each download is written to the audit log and GET requests run in
  read-only transactions. The dashboard builds the CSV in the browser (UTF-8 with a byte-order mark, CRLF, and any cell
  that starts like a formula prefixed with an apostrophe).
- `reward.read` is not a branch-scoped permission, so these routes limit members who have only some branches to the
  vouchers won there (and, for the redemptions download, redeemed there).

## Alternatives considered

- **Random codes stored as plain SHA-256.** Shown once, the code would be lost on reload; and 60 bits of plain SHA-256
  from a leaked table can be brute-forced in hours on one GPU.
- **Encrypted codes.** Works, but needs nonce handling and key versioning for no gain over derivation.
- **Longer codes (80 bits) to allow an unkeyed hash.** Too long to read out at a counter.
- **Two-person rule for every void.** Safer on paper, but blocks the many small shops where the owner is also at the
  counter; the audit flag gives the same visibility.
