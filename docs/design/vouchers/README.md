# Voucher and counter screens (Sprint 2)

**Status: built.** The owner approved the 9 mockups on the design canvas "QBUZZ vouchers and counter screens"
(https://claude.ai/artifact/Y2ZWXdCvEd8iXtMEtuLsVp, private to the owner) on 26 Dec 2026 (D-030), and they are now built
in the customer app and the staff app ("QBUZZ Counter"). The API behind them is described in ADR 0015.

Screenshots below come from the browser journey on production builds with fictional demo data (Demo Cafe, Pollachi
branch, cashier Priya, owner Arun). The counter's camera was fed the QR code exactly as the customer's screen drew it,
so the scan path (jsQR in the browser) was exercised end to end.

| File | What it shows |
| --- | --- |
| `01-customer-wheel-win.png` | The wheel lands on the prize, confetti, "Your voucher is coming up…" |
| `02-customer-you-won-voucher.png` | "You won": prize, QR code, code, copy, valid until, "Demo · practice only" (Royal Gold) |
| `03-customer-your-vouchers.png` | Coming back another day: today's spin, then a usable, an expired and a used voucher |
| `03b-customer-saved-voucher.png` | A voucher opened from the list, with a way back |
| `03c-staff-scan-or-type.png` | Counter: "Use camera" before the camera is allowed; the code box adds dashes |
| `04-staff-valid.png` | The camera read the code: Valid, prize, campaign, dates, demo notice, Redeem now |
| `05-staff-redeemed.png` | Redeemed: time, staff member, branch, campaign; Next customer; Ask to undo |
| `06-staff-ask-to-undo.png` | The cashier's undo sheet: reasons, details, Send to manager |
| `07-staff-already-redeemed.png` | Scanning a used voucher: where and when it was redeemed |
| `08a-staff-expired.png` | An expired voucher (typed in lower case with spaces) |
| `08b-staff-not-found.png` | An unknown code |
| `09-staff-history.png` | Today's redemptions: redeemed, undo waiting, undone (by whom) |
| `10-staff-choose-branch.png` | Someone with several branches picks where they work today |
| `11-manager-undo-requests.png` | Waiting undo requests with Approve undo / Reject |
| `12-manager-decided.png` | After approving: confirmation and "Decided today" |
| `13-voucher-{classic,luxe,cosmic,brand}.png` | The voucher in four more wheel styles |

The local database had earlier journey runs on the same branch, so the history and undo screens list a few more
entries than one run would make.

## What changed from the mockups

- The counter's header carries the QBUZZ logo; the account menu (under the name) has Change branch and Sign out.
- A staff member who works at several branches is asked where they are today; the choice is remembered on the phone.
- History rows that can still be undone open the same undo sheet, so a mistake noticed later can still be fixed.
- After a loss, the wheel screen offers "Your vouchers (n)" next to Chances & rules when the phone has vouchers.
