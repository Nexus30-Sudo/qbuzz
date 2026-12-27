# Changelog

All notable changes to this project are documented here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
versions follow [SemVer](https://semver.org/) once releases start.

## [Unreleased]

### Added — Sprint 3: Scratch & Win and Mystery Box screens (2026-12-27)

- Customer screens (approved mockups, D-039): scratch the card with a finger or tap Reveal it all; the server decides
  at the first touch and the card clears once the campaign's share is scratched. Pick one of 3 to 8 boxes; it opens
  with the result and only that box is shown. A win leads to the usual voucher; after a reload the card stays scratched
  and the box stays open. Card and box colours for all seven styles; sound, confetti, vibration and twinkling lights as
  chosen; reduced motion respected.
- Dashboard: the game picker on the new campaign page, each game's results editor (shared with the wheel), when the
  card clears (40, 60 or 80%), how many boxes (3 to 8), look and feel for the card and the boxes, and the phone preview
  for every game.
- `@qbuzz/ui/games`: `ScratchStage`, `BoxStage`, `ScratchCard`, card and box themes; `GAME_COPY` for game-specific
  words on the shared screens.

### Added — Sprint 3: Scratch & Win and Mystery Box, server side (2026-12-27)

- Game rules for G02 Scratch & Win (the card clears after 30–90% is scratched, 60% by default) and G04 Mystery Box
  (3–8 boxes, 4 by default), on the wheel's odds rules: integer odds totalling 100%, one cryptographic draw, the
  declared no-prize fallback when the drawn prize is out of stock, never a re-roll.
- Campaigns can be saved as `scratch-win` or `mystery-box` with their settings under `scratchWin` or `mysteryBox`;
  errors point at the exact field; a draft cannot change game (422 `game_mismatch`). Migration 0008.
- The play view describes the campaign's game (`spin-win`, `scratch-win` or `mystery-box`) with odds and labels only.
- `POST /v1/public/q/{code}/sessions/{sessionId}/complete` finishes every chance game. Mystery Box sends the box
  opened (`choice`), which is stored and never changes the result; the first valid call decides.

### Changed

- **Breaking (nothing is deployed yet):** `POST .../sessions/{sessionId}/spin` is replaced by `.../complete` with a JSON
  body (`{}` for games without a pick); outcomes carry `resultId`, `resultIndex` and `choice` instead of `sliceId` and
  `sliceIndex`; `Campaign` and `CreateCampaignRequest` are unions by `gameType` (D-037, ADR 0011 amendment).
- Dashboard: the campaign list and page name each campaign's game; the odds table lists slices or results.

### Fixed

- A database connection closed by the server (restart, failover, admin command) no longer stops the API or the worker:
  the pool now always handles its `error` event and the apps log a warning.

### Added — Sprint 2, part 2: rewards for owners and finance (2026-12-27)

- Cancel an unused voucher (owner and admins, with a reason, If-Match): final, held by a database trigger (migration
  0007); the counter answers 410 `voucher_cancelled` and the customer's phone shows "Cancelled" with no code. Audited.
- Dashboard routes: list vouchers by status, campaign and branch (never codes); find one by its code; rewards report
  for a period (vouchers won and what happened to them, by branch, on each branch's own days, with the period's
  campaigns for the filter); downloads of redemptions and vouchers won (finance, owner, admin; POST so each download is
  audited). Members limited to some branches see only those branches. Void requests take `status=decided`.
- Dashboard Rewards section (approved mockups, D-031): Report with spreadsheet downloads (CSV with a byte-order mark,
  safe against formula injection), Vouchers with code search and the cancel sheet, Undo requests for finance and owners.
  The menu shows only the sections a role can use.
- The counter installs on phones: web app manifest, QBUZZ icons (any, maskable, Apple), and "Install on this phone"
  in the account menu (Chrome's Install button, Safari's steps on iPhone). Needs the hosted https address.
- Demo seed: a fictional finance member (Kavitha Selvam) for Demo Cafe.

### Added — Sprint 2, part 1: vouchers and staff redemption (2026-12-26)

- Every win issues a voucher in the same transaction as the outcome: a 12-character code (`ABCD-EFGH-JKMN`) derived
  from a server key, of which only a keyed hash is stored; valid until midnight at the branch 30 days after the win.
  The spin result carries it and the play page lists the phone's vouchers on later visits (ADR 0015, migration 0006).
- Staff routes under the branch: check a voucher (minimal preview), redeem it exactly once (Idempotency-Key; 409
  `already_redeemed`, 410 `voucher_expired`, 409 `location_archived`), list a branch's redemptions, ask to undo a
  redemption, and approve or reject undo requests (If-Match). An approved undo gives the voucher back. All audited, with
  outbox events.
- Database guarantees: one voucher per win, one live redemption per voucher, one open and one approved undo request
  per redemption; the runtime role can update only state columns and can delete none of these records.
- New settings: `VOUCHER_CODE_SECRET` (required) and `VOUCHER_CODE_SECRET_PREVIOUS` (key rotation).
- Screens, approved by the owner on the design canvas first (D-030):
  - Customer: "You won" with the voucher (QR code, code, copy, valid until, demo label) in the campaign's wheel style,
    and "Your vouchers" on later visits (usable, used, expired), with a way to open each one.
  - Staff app "QBUZZ Counter": scan the customer's QR code with the camera (the browser's own reader, or jsQR) or type
    the code; Valid / Already redeemed / Expired / Not found; Redeem now; ask to undo; History; branch picker.
  - Managers: undo requests with Approve undo / Reject, and what was decided today.
- The play view gives the branch's time zone, so voucher dates match the shop; undo requests can be listed per branch.
- The staff app may use the camera (`Permissions-Policy: camera=(self)`); demo staff accounts have person-like
  fictional names.

### Changed

- Demo campaigns now issue demo vouchers that staff can practise redeeming, labelled "practice only" (D-027).

### Added — Wheel styles (2026-12-26)

- Six Spin & Win wheel styles approved in the design review: Royal Gold, Neon Carnival, Festive Marigold, Cosmic
  Aurora, Midnight Luxe and QBUZZ Classic, each with its own wheel, pointer, lights, fonts and page.
- Celebration effects a business can switch on or off: chasing lights, confetti, sound (customers can mute) and
  vibration. People who prefer reduced motion get the result straight away, with no confetti.
- Customer page `/q/{code}` drawn in the campaign's style: themed title, Spin button, result card and chances sheet.
- Dashboard: style cards in the campaign builder, a Wheel style page, and "Preview on a phone" with a practice spin.
- API: `PUT /v1/tenants/{tenantId}/campaigns/{campaignId}/appearance` (If-Match, audited, closed once a campaign ends);
  the public play view returns the style (ADR 0014).
- `PlayStage`, themed `SpinWheel`, confetti and sound helpers in `@qbuzz/ui/spin-wheel`; `put()` in the API client.
- "Your brand colours": a seventh style built from a business's main, second and highlight colours. Colours that would
  make text hard to read are used a shade darker, and the dashboard says which. Stored as `appearance.brand`
  (migration 0004), kept when another style is chosen.
- Light wheel labels get a thin outline where the wheel's shine could make them hard to read; the last slice never
  shares the first slice's colour (Royal Gold gets a wine closing slice).
- Shine level: a business picks Glossy (default), Soft or Flat for its wheel (`appearance.shine`, migration 0005).

### Added — Sprint 1: demo Spin & Win campaign (2026-12-26)

- Campaigns with a Spin & Win wheel builder (live preview, odds must total 100%, no-prize fallback), demo prize stock,
  draft editing with If-Match, publish/pause/resume/end with audit, branch scope.
- QR codes (128-bit, SVG download, disable/enable) and a public play API: one session per device per day, server-decided
  outcome stored once and replayed, row-locked stock with declared fallback (ADR 0013).
- Customer page `/q/{code}` with the animated wheel, disclosed odds and rules, screen-reader result, reduced motion.
- Shared `SpinWheel` component in `@qbuzz/ui`; G01 is demo-playable.

### Added — Phase 0 foundations (2026-12-26)

- Monorepo (pnpm + Turborepo), strict TypeScript 6, ESLint (type-aware) and Prettier, Vitest, GitHub Actions CI
  (format, lint, typecheck, unit, build, OpenAPI drift, PostgreSQL integration tests, dependency audit, secret scan),
  Dependabot, PR and issue templates, CODEOWNERS.
- `@qbuzz/db`: PostgreSQL schema for identity and tenancy (users, platform staff, sessions, tenants, locations,
  memberships with branch scope, invitations, tenant and platform audit, idempotency records, outbox), SQL migrations,
  owner/app roles, row-level security on every tenant table, append-only audit triggers, invitation lookup function,
  bootstrap/migrate/seed scripts, test-database helpers and guardrail tests.
- `@qbuzz/contracts`: Zod contracts, route registry, permission matrix (7 tenant roles, 5 platform roles), opaque cursors,
  OpenAPI 3.1 generator (`docs/architecture/openapi.json`).
- `@qbuzz/auth` (argon2id, password policy, tokens, CSRF) and `@qbuzz/telemetry` (pino with redaction, trace ids).
- `apps/api`: NestJS 12 API with contract-bound routes, deny-by-default guard, per-app sessions, CSRF + Origin checks,
  login lockout, rate limits, unit-of-work transactions with RLS context, idempotency keys, If-Match, RFC 9457 errors,
  tenant onboarding/suspension, locations, members, invitations and acceptance, tenant/platform audit logs, health probes.
- `apps/worker`: outbox dispatcher with SKIP LOCKED, retries, dead-lettering and crash recovery.
- `@qbuzz/game-sdk` and `@qbuzz/games`: game-definition contract, registry, CSPRNG and seeded RNG, weighted draw,
  chance-outcome fallback policy, G01 Spin & Win server rules, 18-entry catalogue.
- `@qbuzz/ui`: QBUZZ design tokens (WCAG AA contrast tested), Tailwind v4 theme, accessible components, API client and
  session provider; five Next.js apps (dashboard, admin, staff, customer PWA shell, agency placeholder).
- `pnpm lint` builds shared packages first, so type-aware lint works in a fresh clone and in CI.
- Documentation: master plan transcription, PRD, module register, game catalogue, user flows, gap analysis, roadmap,
  backlog, sprint, progress, decision and RAID logs, system architecture, database schema, API contracts, 12 ADRs,
  threat model, test strategy, deployment guide, hand-off notes.
