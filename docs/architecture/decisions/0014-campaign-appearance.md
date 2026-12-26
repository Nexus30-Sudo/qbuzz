# ADR 0014 — Campaign appearance: wheel styles kept apart from the game

- Status: Accepted (wheel styles, QB-101 in part)
- Date: 2026-12-26

## Context

Businesses want the wheel to suit their place and the occasion: a jeweller's opening, a Pongal offer, a salon. The owner
asked for themed wheels that give customers a "surreal" experience and approved six styles in a design review (Royal
Gold, Neon Carnival, Festive Marigold, Cosmic Aurora, Midnight Luxe, QBUZZ Classic), then a seventh, "Your brand
colours", built from a business's own three colours. A style must never change what a
customer can win: odds, prizes and stock are fixed once a campaign is published. The customer page runs on low-cost
phones, must stay readable (WCAG 2.2 AA) and must respect people who prefer less motion or no sound.

## Decision

1. **Separate column.** A campaign's look is stored in `campaigns.appearance` (JSONB: `style`, four effects —
   lights, confetti, sound, vibration — `shine` (`glossy`, `soft` or `flat`; absent means glossy) and, for the brand
   style, `brand` with three `#rrggbb` colours), not inside the Spin & Win game config. Check constraints limit `style`
   to the seven known keys and `shine` to the three levels, and require `brand` when the style is `brand`; the contract
   validates the whole shape, and the API stores colours in lowercase. Brand colours are kept when
   another style is chosen, so switching back restores them. New campaigns default to QBUZZ Classic with all effects on.
2. **Changeable until the end.** `PUT /v1/tenants/{tenantId}/campaigns/{campaignId}/appearance` needs `campaign.edit`
   and `If-Match`, works while the campaign is a draft, live or paused, returns 409 once it has ended, and is audited as
   `campaign.appearance_changed`. It cannot touch odds or prizes. The public play view returns the appearance.
3. **Styles live in code.** Palettes, fonts, pointers, lights and page backgrounds are defined in
   `packages/ui/src/spin-wheel/themes.ts`; the database stores only the style key (and the brand colours). The brand
   style is computed from the three colours (`brandStyle()`, cached). The style's palette replaces the stored per-slice
   colours when drawing; stored colours stay for compatibility. When the last slice would share the first slice's
   colour (odd counts on two-colour styles, 7 slices on six-colour styles), it takes a different colour.
4. **One stage, two places.** `PlayStage` (in `@qbuzz/ui/spin-wheel`) draws the whole customer screen. The customer page
   wires it to the API; the dashboard's "Preview on a phone" wires it to a local practice spin, so merchants preview
   exactly what customers get. Practice spins are labelled "Preview only"; real outcomes still come only from the server.
5. **Accessible by default.** Unit tests check every style's slice labels reach 4.5:1 where they sit on the gradient,
   and centre and Spin buttons meet their thresholds. The business picks the shine: glossy (as designed), soft (half)
   or flat (none). The shine and the winner's highlight can lighten a slice, so a light label that could drop below
   4.5:1 gets a thin outline in a deep shade of its slice, measured at full strength for the chosen level; on a flat
   wheel only a winning label can need one, once its highlight shows. Tests cover every style at every level.
   For brand colours, any colour that would leave text below 4.5:1 is used a shade darker (the dashboard says which),
   and property tests check labels, buttons and page text across random colour sets. Reduced motion: no spin animation,
   no confetti, no twinkling, lights steady. Sound starts only from a tap and customers can mute (remembered on their
   phone); vibration only where the phone allows it. Labels are radial, as on a physical wheel; the winning slice reads
   correctly at the pointer.
6. **Self-hosted fonts.** The six display fonts come from Fontsource packages inside the apps, not a font CDN, so
   customers' phones make no third-party requests; each font downloads only when a page uses it.

## Consequences

- Adding or changing a style is a code change with a design review and a migration for the check constraint; merchants
  pick a style, and for the brand style their three colours, but do not edit other palette details.
- A brand colour that is too light or mid-toned for readable text is shown a shade darker than the business picked;
  the dashboard tells them, so the difference is expected.
- The wheel is sized by measuring its area (ResizeObserver). CSS container height units resolved to zero on the
  customer page in Chrome, because the page grows with its content and has no fixed height; the browser journey caught
  this and the measured size fixes it.
- Celebration sounds are synthesised with Web Audio, so there are no audio files to host or license.

## Alternatives considered

- **Appearance inside the game config:** would lock the look at publish together with the odds and mix cosmetic data
  with fairness-critical data; rejected.
- **Theme tables per tenant:** premature before white-label and asset uploads (QB-101 assets, Phase 4 agency); rejected
  for now.
- **Google Fonts or another font CDN:** third-party requests from every customer's phone; rejected.
