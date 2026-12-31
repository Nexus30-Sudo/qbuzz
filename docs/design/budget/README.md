# Prize budget

Screens built from the four mockups the owner approved on 31 Dec 2026 ("Yes", D-044), on the design canvas
"QBUZZ vouchers and counter screens" (the row "Prize budget · dashboard"). Captured from production builds by the
browser journey, with fictional demo data (Demo Cafe, Pollachi): 1280 wide, and 390 wide for the phone views.

| File | What it shows |
| --- | --- |
| `01-setup.png` | New Scratch & Win: each prize's cost (₹40, ₹25), the budget switched on at ₹3,000, and the estimate: all the stock is worth ₹4,500, so the budget runs out first |
| `02-errors.png` | Create draft with one cost empty and one at ₹3,500: each message sits under its prize, "Not saved yet" at the top, the budget kept as typed |
| `03-draft.png` | The saved draft: a "Cost each" column in the odds table and the budget card at ₹0 of ₹3,000 |
| `04-running.png` | A live sure-win campaign (₹40 coffee, ₹180 budget) after three wins: ₹120 of ₹180 used, 67%, ₹60 left |
| `05-used-up.png` | After the fourth win only ₹20 is left, less than any prize: "Used up". The fifth play got "No prize this time" while 46 coffees are still in stock |
| `06-phone-costs.png` | The cost row on a phone |
| `07-phone-budget.png` | The budget card and its estimate on a phone |

The journey also checks that a fixed mistake loses its message at once, that the draft is not created while a cost is
wrong, that the saved draft holds exactly the typed budget and costs, that Spin & Win (4 prizes) and Mystery Box
(2 prizes) show and save the costs the same way (with "That fits in your budget of ₹5,000."), that no page scrolls
sideways on a phone, and that axe-core finds no WCAG 2.2 A or AA problem on these screens.
