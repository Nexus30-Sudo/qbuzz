# Rewards for owners and finance, and installing the counter

Screens built from the mockups the owner approved on 27 Dec 2026 (D-031), on the design canvas "QBUZZ vouchers and
counter screens" (Dashboard row, and "Counter · install on a phone" at the end of the Counter row). Captured from
production builds with fictional demo data (Demo Cafe), phone size unless noted.

| File | What it shows |
| --- | --- |
| `01-report-finance.png` | Finance opens Rewards: period and campaign filters, demo note, six totals, by branch, downloads |
| `02-undo-requests-finance.png` | Undo requests from every branch finance covers, with Approve undo and Reject |
| `03-undo-approved-finance.png` | After approving: "Undone. The customer can use the voucher again." and the decided list |
| `04-vouchers-owner.png` | The owner's vouchers list: open vouchers, newest first, no codes |
| `05-cancel-voucher-owner.png` | A voucher found by its code, with the cancel form (reason, details, warning) |
| `06-voucher-cancelled-owner.png` | After cancelling: who, when, why, and the confirmation |
| `07-customer-cancelled.png` | The customer's phone: "Your voucher · Cancelled", no code |
| `08-counter-cancelled.png` | The counter, after typing the cancelled code: do not hand over the reward |
| `09-counter-install.png` | "Install on this phone" from the counter's account menu (no Install button here because the test browser cannot install; on Android Chrome over https it shows one) |
| `10-report-desktop.png` | The report on a computer (1280 wide), with every column of the branch table |

Icons for the installed counter are rendered from the QBUZZ mark (`apps/staff/app/icon.svg`): `public/icons/icon-192.png`
and `icon-512.png` (rounded tile), `icon-maskable-512.png` (full bleed, mark inside the safe circle) and
`app/apple-icon.png` (180 px, no transparency).
