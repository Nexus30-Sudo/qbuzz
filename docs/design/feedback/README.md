# Private feedback and the review link

Screens built from the five mockups the owner approved on 28 Dec 2026 ("Build", D-042), on the design canvas
"QBUZZ vouchers and counter screens" (the rows "Private feedback after the game · on the customer's phone" and
"Feedback inbox and review link · dashboard"). Captured from production builds by the browser journey, with fictional
demo data (Demo Cafe): phone size for the customer, 1280 wide for the dashboard. Earlier runs of the journey left
their feedback in the inbox, so it holds several copies of the same answers.

| File | What it shows |
| --- | --- |
| `01-review-link-error.png` | Locations › Edit Pollachi: a link without https:// is refused, with the reason under the field |
| `02-edit-branch.png` | The same form with a full https:// link, and what every customer will see after playing |
| `03-locations.png` | Saved: "Review link: g.page" under Pollachi, "not set" under R.S. Puram |
| `04-after-the-game.png` | Royal Gold scratch card won: "How was your visit?" with five stars, then the review invitation |
| `05-feedback-filled.png` | 4 stars ("Good"), would recommend 9, a comment with its 59/500 counter, Send to Demo Cafe |
| `06-thanks.png` | "Thanks for telling us", repeating the stars, the 9 and the comment; the review invitation unchanged |
| `07-offline.png` | Sending while offline: the answers stay and the card says how to try again |
| `08-neon-voucher.png` | A wheel win in Neon Carnival: the card sits under the voucher, 5 stars chosen |
| `09-luxe-boxes.png` | Boxes in Luxe Noir (a dark card) at R.S. Puram, which has no review link, so none is offered |
| `10-inbox.png` | The Feedback inbox: average stars and each star's count, the recommend score, every comment newest first |
| `11-inbox-filtered.png` | One campaign (2 visits, 2.5 stars, +100) with only 1-star feedback shown |

The review invitation looks the same for every customer and never depends on the stars, the result or the prize: the
journey checks that a winner who gave 4 stars and a non-winner who gave 1 get the very same link (D-041).
