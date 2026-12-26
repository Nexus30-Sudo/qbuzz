# Sprint 1 screens

Captured on 26 Dec 2026 from the running apps (production builds) with headless Chrome, using the seeded
fictional Demo Cafe. Desktop 1366 px wide; phone screens 390 px at 2× density.

| File | What it shows |
| --- | --- |
| `01-campaigns-empty.png` | Campaigns list before any campaign exists |
| `02-builder-odds-check.png` | Builder blocks a wheel whose chances total 105% |
| `03-builder.png` | Wheel builder with live preview, odds total and fallback choice |
| `04-campaign-live-with-qr.png` | Published campaign with its first QR code |
| `05-play-ready.png` | Customer page after scanning: demo notice, wheel, Spin button |
| `06-play-spinning.png` | Wheel turning to the slice the server chose |
| `07-play-result.png` | Result card (announced to screen readers) |
| `08-play-after-reload-rules.png` | Reload keeps the stored result; disclosed odds and rules |
| `09-campaign-results.png` | Dashboard: plays, prizes won and stock left after two spins |
| `10-play-paused.png` | Customer view while the campaign is paused |
| `11-play-unknown-code.png` | Friendly message for an unknown code |

The same run checked that reloading never brings the Spin button back, and that with reduced motion the result
appears without the animation (235 ms in the latest run).
