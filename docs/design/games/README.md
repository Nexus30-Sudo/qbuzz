# Scratch & Win and Mystery Box

Screens built from the seven mockups the owner approved on 27 Dec 2026 ("Yes build", D-039), on the design canvas
"QBUZZ vouchers and counter screens" (the rows "Scratch & Win and Mystery Box · on the customer's phone" and "Setting
up the new games · dashboard"). Captured from production builds with fictional demo data (Demo Cafe), phone size for
the customer and 1280 wide for the dashboard.

| File | What it shows |
| --- | --- |
| `01-new-campaign-scratch.png` | New campaign: the game picker with Scratch & Win chosen, what the card can show (chances, demo prizes, stock, fallback), when the card clears (60% recommended), look and feel |
| `02-phone-preview-scratch.png` | "Preview on a phone" after Reveal it all: a practice card with confetti and New card |
| `03-campaign-scratch.png` | The draft: "Scratch & Win · Pollachi", its results with chances and stock, and the look and feel card |
| `04-style-scratch.png` | Look and feel: the card in all seven styles, celebration effects for the card (no wheel shine) |
| `05-new-campaign-boxes.png` | New campaign with Mystery Box: 5 boxes, what can be inside, "Every box has the same chances" |
| `06-campaign-boxes.png` | The Mystery Box draft's page |
| `07-scratch-ready.png` | The customer's card in Royal Gold, before scratching, with Reveal it all |
| `08-scratching.png` | Part-scratched: the result shows through where the finger went |
| `09-scratch-won.png` | Past 60% the card cleared: "You won", the prize, Show my voucher |
| `10-scratch-voucher.png` | The voucher, the same screen as for the wheel |
| `11-scratch-no-prize.png` | The last prize was gone, so the card shows the fallback: "Better luck next time" |
| `12-boxes-pick.png` | Five boxes in Royal Gold (three, then two centred), "Every box has the same chances" |
| `13-box-open.png` | The opened box: the lid off, the prize rising, Show my voucher |
| `14-scratch-neon.png` | A card in Neon Carnival |
| `15-boxes-festive.png` | Six boxes in Festive Marigold |

The scratch layer is drawn on a canvas; how much has been scratched is counted on a grid of cells, not read back from
the pixels. The result is decided by the server at the first touch (or Reveal it all), and the box a customer opens is
sent to the server but never changes what they get (D-038).
