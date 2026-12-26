# Voucher and counter screens (Sprint 2) — mockups

**Status: waiting for the owner's approval.** Nothing here is built yet; the owner's rule is mockup first, build after
approval.

Design canvas: "QBUZZ vouchers and counter screens" (https://claude.ai/artifact/Y2ZWXdCvEd8iXtMEtuLsVp, private to the
owner). The API behind every screen exists (ADR 0015).

| Screen | What it shows |
| --- | --- |
| Customer · you won a voucher | Result in the campaign's wheel style (Royal Gold shown): prize, QR code, `7Q2M-9XKD-4TWP`, copy button, valid until, "practice only" for demo campaigns |
| Customer · coming back another day | Today's spin plus "Your vouchers": usable (Show code), used and expired |
| Counter · scan or type the code | Camera viewfinder, or type the code (dashes added); "Check voucher" |
| Counter · voucher is valid | Green "Valid", prize, campaign, dates, demo notice; "Redeem now" or Cancel |
| Counter · redeemed | Big tick, prize, time, staff member, branch; "Next customer"; "Made a mistake? Ask to undo" |
| Counter · ask to undo a mistake | Reasons to pick, optional details, "Send to manager" (managers see "Undo now") |
| Counter · when a code can't be used | Already redeemed (where and when), expired, no voucher found |
| Manager · undo requests | Waiting requests with reason, Approve undo / Reject; decided today |
| Counter · today's redemptions | Time, prize, staff member and status (redeemed, undo waiting, undone) |

The canvas's counter screens can be tapped through: Check voucher → Redeem now → Next customer.
