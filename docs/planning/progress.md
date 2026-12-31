# Progress log

Newest first. Every entry states what was verified and how.

## 2027-01-01 — Campaign dates: server side (QB-104)

**Summary:** Next in the plan: the rest of the campaign schedule. Every campaign now says where it stands (draft,
scheduled, live, paused or ended), worked out from its dates with the server's own clock at each request, so a
published campaign opens at its start and closes at its end on time, with no background job. Customers cannot play
before the start or after the end. An end that has already passed is refused when saved, and once a campaign's end has
passed it can no longer be paused, resumed, restyled or given new QR codes (D-045). Screens next, as mockups for the
owner first.

| Check | Result |
| --- | --- |
| `pnpm check` (format, lint, typecheck, unit tests, build) | pass: 38/38 tasks |
| Integration tests (real PostgreSQL) | 166 pass: api 141 (5 new), db 20, worker 5 |
| OpenAPI | regenerated: `phase` on campaigns |

## 2027-01-01 — Prize budget screens built (owner approved the mockups)

**Summary:** The owner approved the four mockups ("Yes", D-044). When setting up any game, each prize now has a
"What one costs you" field, and a Prize budget card can be switched on: the most to spend on prizes, with an estimate
of what all the stock is worth and whether the budget runs out first. A missing cost, a cost above the whole budget or
an unusable budget is named beside the field, and nothing is saved until it is fixed. The campaign page shows each
prize's cost and how much of the budget is used; once the money left cannot pay for any prize still in stock, it says
"Used up" and explains why customers now get "Better luck next time". Screenshots in `docs/design/budget/`.

| Check | Result |
| --- | --- |
| `pnpm check` (format, lint, typecheck, unit tests, build) | pass: 38/38 tasks (dashboard 29 tests, 7 new) |
| Integration tests (real PostgreSQL) | 161 pass: api 136, db 20, worker 5 (no server change since the previous entry) |
| Browser journey `budget.mjs` (production builds) | all 7 steps pass; no console errors except the expected 401 session check; axe-core: no WCAG 2.2 A/AA problems on the budget screens, phone included |

## 2026-12-28 — Prize budget: server side (QB-111)

**Summary:** Next in the plan: the rest of the reward engine. A campaign can now have a prize budget, and each prize
its cost to the business. When a play draws a prize that the rest of the budget cannot pay for, the customer gets the
"no prize" result, exactly as when stock runs out, and plays at the same moment cannot go over the budget. Every
voucher with a cost gets one entry in an append-only budget ledger, so the spend always matches the vouchers. The
plan's acceptance test passes: 100 phones playing at once for the last prize give exactly one voucher. Reservations
that expire wait for the claim step (D-043). Screens next, as mockups for the owner first.

| Check | Result |
| --- | --- |
| `pnpm check` (format, lint, typecheck, unit tests, build) | pass: 38/38 tasks |
| Integration tests (real PostgreSQL) | 161 pass: api 136 (8 new), db 20, worker 5 |
| OpenAPI | regenerated: budget on campaigns, cost on prizes |

## 2026-12-28 — Private feedback screens built (owner approved the mockups)

**Summary:** The owner approved the five mockups ("Build", D-042). After any game, customers now see "How was your
visit?" under the result (and under the voucher after a win, and on Your vouchers): stars first, then an optional
0 to 10 and an optional comment, then a thank-you. If the branch has a review link, every customer gets the same
"Write a review" invitation. The dashboard has a Feedback section with the average stars, the recommend score and
every comment, with filters; owners and admins can set each branch's review link under Locations. Screenshots in
`docs/design/feedback/`.

| Check | Result |
| --- | --- |
| `pnpm check` (format, lint, typecheck, unit tests, build) | pass: 38/38 tasks (ui 116 tests, 10 new; dashboard 22, 8 new) |
| Integration tests (real PostgreSQL) | 153 pass: api 128, db 20, worker 5 |
| Browser journey `feedback.mjs` (production builds) | all steps pass, no console errors except the expected 401 session check and the 422 for the deliberately wrong link |

## 2026-12-27 — Private feedback: server side (QB-115)

**Summary:** The owner chose password-only sign-in for now (D-040, R-15 accepted), so the next item in the plan is
the private feedback inbox. After playing, a customer can give stars, say whether they would recommend the place and
leave a short comment, once per visit and without giving any details about themselves. Each branch can have a review
link, shown to every customer alike. Owners and managers get a feedback inbox with filters and a summary. Rules in
D-041. Screens next, as mockups for the owner first.

| Check | Result |
| --- | --- |
| `pnpm check` (format, lint, typecheck, unit tests, build) | pass: 38/38 tasks |
| Integration tests (real PostgreSQL) | 153 pass: api 128 (15 new), db 20, worker 5 |
| OpenAPI | regenerated: 3 new routes, review link on branches and the play page |

## 2026-12-27 — Scratch & Win and Mystery Box screens built (owner approved the mockups)

**Summary:** The owner approved the seven mockups ("Yes build"), so they are built. Customers scratch the card with a
finger (or tap Reveal it all); the server decides at the first touch and the card clears once 60% (or the campaign's
share) is scratched. In Mystery Box they pick one of 3 to 8 boxes; it wobbles while the server answers, then the lid
flies off and the result rises out. A win leads to the usual voucher. Owners choose the game when they create a
campaign, then set its results, when the card clears or how many boxes, and its style; the style page and the phone
preview work for every game. All seven styles have their own card and box colours. Added to PR #5.

| Check | Result |
| --- | --- |
| `pnpm check` (format, lint, typecheck, unit tests, build) | pass: 38/38 tasks; 205 unit tests (ui 106, contracts 29, games 20, dashboard 14, auth 10, game-sdk 9, staff 9, api 6, telemetry 2) |
| Integration tests (real PostgreSQL) | 138 pass: api 113, db 20, worker 5 |
| Browser run (production builds, phone size and 1280 wide) | the owner creates Scratch & Win (default results at 100%, 60% recommended, Royal Gold, phone preview with Reveal it all) and Mystery Box (5 boxes); customers: one play call at the first touch (`{}`), drag strokes past 60% clear the card, "You won", Show my voucher; the next phone gets the fallback once the last prize is gone and its card stays scratched after a reload; box 3 is sent as choice 2 and opens with the prize; Neon Carnival card and Festive Marigold boxes; the wheel still spins |
| Console | no errors except the expected 401 from the sign-in page's session check |

## 2026-12-27 — Scratch & Win and Mystery Box: server side; screens mocked up

**Summary:** The owner set the join options and real prizes aside and asked to move on (D-036), so the next item in the
plan started: more game modules. Scratch & Win (G02) and Mystery Box (G04) now work on the server exactly like the
wheel: the business saves the game with its odds and prizes, customers see the odds but never prize ids, the server
decides once, a win issues a voucher and stock is never oversold. In Mystery Box the box the customer opens is kept
for the record but never changes the result (D-038). One `/complete` call now finishes every game (D-037). The
customer and dashboard screens for the new games are mocked up for the owner's approval; until then those campaigns
show "This game opens soon". The tests also found that a database connection closed by the server could stop the API
or worker; fixed. New PR #5, stacked on PR #4.

| Check | Result |
| --- | --- |
| `pnpm check` (format, lint, typecheck, unit tests, build) | pass: 38/38 tasks; 182 unit tests (ui 89, contracts 29, games 20, auth 10, game-sdk 9, staff 9, dashboard 8, api 6, telemetry 2) |
| Integration tests (real PostgreSQL) | 138 pass: api 113 (11 new), db 20 (1 new), worker 5 |
| `pnpm openapi:check` | up to date (`/complete` replaces `/spin`; campaign and play view unions by game) |
| Migration 0008 on the existing local database | applied over earlier data; the demo seed ran again |
| The pool fix | the new test fails without the fix (the same uncaught error seen once in the API run) and passes with it |
| Browser run (production builds) | the wheel spins through `/complete` and shows the voucher, also after a reload; a Scratch & Win campaign shows "This game opens soon"; the dashboard lists its results under "Result", names the game in the list and on the page, and keeps the wheel style card for the wheel only |
| Console | no errors except the expected 401 from the sign-in page's session check |

## 2026-12-27 — Rewards for owners and finance; the counter installs on phones

**Summary:** The owner asked to finish the open items and where the installable app is. Six new screens were mocked up
and approved ("Build as shown"), then built. Finance and owners have a Rewards section in the dashboard: a report of
the vouchers won and what happened to them, two spreadsheet downloads for the accounts, a vouchers list with code
search, cancelling an unused voucher (owner and admins), and undo requests from every branch. A cancelled voucher shows
as cancelled on the customer's phone and at the counter. The counter can be installed on a phone from the browser; there
is no APK, and installing needs the hosted address (hosting: "not yet", D-035). The owner also decided how customers
will join campaigns (D-034); that design is mocked up for approval. Added to PR #4.

| Check | Result |
| --- | --- |
| `pnpm check` (format, lint, typecheck, unit tests, build) | pass: 38/38 tasks; 171 unit tests (ui 89, contracts 29, auth 10, game-sdk 9, games 9, staff 9, dashboard 8, api 6, telemetry 2) |
| Integration tests (real PostgreSQL) | 126 pass: api 102 (11 new), db 19, worker 5 |
| `pnpm openapi:check` | up to date (6 new routes; cancelled status; void requests take status=decided) |
| Migration 0007 on the existing local database | applied over earlier data; the demo seed ran twice (idempotent) and added the finance member |
| Browser run (production builds, phone size and 1280 wide) | finance opens Rewards (no Campaigns in the menu), downloads both CSV files (byte-order mark, header, undone rows; no codes in the vouchers file) and approves an undo; the owner finds a voucher by a loosely typed code and cancels it with a reason; the customer's phone then says "Your voucher · Cancelled" with no code; the counter says Cancelled; the install sheet opens from the account menu |
| Install check (Chrome DevTools protocol on localhost) | manifest has no errors, its 3 icons load as PNG; Chrome's only installability note is "in incognito", from the headless browser |
| Console | no errors except the expected 401 from the sign-in page's session check |

## 2026-12-27 — Voucher and counter screens built (owner approved the mockups)

**Summary:** The owner approved the 9 mockups, so they are built. Customers see their voucher straight after a win
(QR code, code, copy button, valid until, "practice only" for demo campaigns) and every voucher on later visits. The
staff app is now "QBUZZ Counter": scan the customer's QR code with the phone camera or type the code, see whether it is
valid, redeem it once, ask a manager to undo a mistake; managers approve or reject undo requests; History lists the
branch's redemptions. Added to PR #4.

| Check | Result |
| --- | --- |
| `pnpm check` (format, lint, typecheck, unit tests, build) | pass: 37/37 tasks; 161 unit tests (ui 87, contracts 29, auth 10, game-sdk 9, games 9, staff 9, api 6, telemetry 2) |
| Integration tests (real PostgreSQL) | 115 pass: api 91, db 19, worker 5 |
| `pnpm openapi:check` | up to date (play view gives the branch's time zone; undo requests filter by branch) |
| Browser journey (production builds, phone size) | a customer wins and sees the voucher, also after a reload; the cashier's camera reads the QR code from the customer's screen (fed to Chrome's fake camera) and shows Valid; redeem; ask to undo; scanning again says Already redeemed; the owner picks Pollachi, approves the undo; the customer's code is back; redeemed again; History shows all three; later visits list usable, expired and used vouchers; typed codes (lower case, spaces) for an expired and an unknown voucher; a short code is caught before sending |
| Wheel styles | the voucher looked at in Royal Gold, Classic, Midnight Luxe, Cosmic Aurora and brand colours; a unit test checks words, pill and QR contrast in all seven |
| Console | no errors except the expected 401 session probe and the 404 answer for the unknown code |

## 2026-12-26 — Sprint 2, part 1: vouchers and staff redemption (server) and screen mockups

**Summary:** The owner asked engineering to choose the next step, so Sprint 2 started with the plan's "harden
transaction and staff redemption". Every win now issues a voucher with a hard-to-guess code; staff at a branch check
it and redeem it exactly once; a mistaken redemption can be undone with a manager's approval, which gives the voucher
back. All screens for this were mocked up on a new design canvas for the owner to approve; none is built yet.
Campaigns stay in demo mode (demo vouchers, D-027). Branch `feat/QB-112-vouchers-and-redemption`, PR #4.

| Check | Result |
| --- | --- |
| `pnpm check` (format, lint, typecheck, unit tests, build) | pass: 36/36 tasks; 142 unit tests (ui 77, contracts 29, auth 10, game-sdk 9, games 9, api 6, telemetry 2) |
| Integration tests (real PostgreSQL) | 115 pass: api 91 (17 new), db 19 (2 new), worker 5 |
| GitHub Actions on PR #4 | all 3 jobs green; same counts as local |
| `pnpm openapi:check` | up to date |
| Migration 0006 on the existing local database | applied over Sprint 1 data |
| Live API smoke test (local build) | a spin on a demo campaign issued a voucher ending at local midnight 30 days on; the staff app checked it ("valid"), redeemed it, and a second attempt got 409 `already_redeemed` |
| Screen mockups | 9 phone screens on the canvas "QBUZZ vouchers and counter screens", looked at in the canvas viewer: no overlaps or cut-off text |

## 2026-12-26 — Shine level: Glossy, Soft or Flat

**Summary:** The owner kept the label outline and asked for the shine to be the merchant's choice. After a canvas mockup
was approved, businesses now pick Glossy (default), Soft or Flat on the Wheel style page and in the builder; the style
cards, previews and customer page follow it. Outlines stay automatic: on a flat wheel no label needs one, except a
winning label once its highlight shows, where that would otherwise drop below 4.5:1. Added to PR #3 (migration 0005).

| Check | Result |
| --- | --- |
| `pnpm check` (format, lint, typecheck, unit tests, build) | pass: 36/36 tasks; 132 unit tests (ui 77, contracts 25, auth 10, game-sdk 9, games 9, telemetry 2) |
| Integration tests (real PostgreSQL) | 96 pass: api 74 (1 new for shine), db 17, worker 5 |
| `pnpm openapi:check` | up to date |
| Browser journey (production builds) | everything before, plus: Flat chosen on the style page and saved → a fresh phone shows the wheel with no shine and no outlined labels. Screenshots 23–24 in `docs/design/wheel-styles/` |

## 2026-12-26 — "Your brand colours" style; readability fixes to the six styles

**Summary:** The owner approved the brand-colours design, so it is built as the seventh style: a business picks a main
colour, a second colour and a highlight. Any colour that would make text hard to read is used a shade darker, and the
dashboard says which. While building it, measuring showed that the wheel's shine took some resting labels in the six
styles down to about 3:1, so light labels now get a thin outline where needed; and two-colour wheels with an odd number
of slices no longer put two same-coloured slices side by side. Added to PR #3.

| Check | Result |
| --- | --- |
| `pnpm check` (format, lint, typecheck, unit tests, build) | pass: 36/36 tasks; 130 unit tests (ui 76, contracts 24, auth 10, game-sdk 9, games 9, telemetry 2) |
| Brand readability property test | 400 random colour sets in CI; also run once with 20,000 locally: labels, centre button, Spin button and page text all pass |
| Integration tests (real PostgreSQL) | 95 pass: api 73 (2 new for brand colours), db 17 (migration 0004 applied), worker 5 |
| `pnpm openapi:check` | up to date |
| Browser journey (production builds) | as before for the six styles, plus: a 7-slice campaign in blue, amber and pink built in the builder (note shown for the two darkened colours) → published → played on a fresh phone → wheel stopped on the server's slice → style page shows the colour fields. Screenshots 19–22 in `docs/design/wheel-styles/` |

Found and fixed: the property test found a colour set where a title colour reached only 2.996:1, because the page
without its glow was not counted as a background; it is now.

**Not done / not verified:** asset uploads, sound and vibration on real phones, Playwright in CI.

## 2026-12-26 — Wheel styles: six themed Spin & Win wheels

**Summary:** Businesses choose one of six approved styles for their wheel, plus chasing lights, confetti, sound and
vibration. Customers see the whole page in that style, and the dashboard previews it on a phone. The look can change
until the campaign ends; odds and prizes cannot change through it (ADR 0014). Branch `feat/QB-101-wheel-styles`,
stacked on PR #2.

| Check | Result |
| --- | --- |
| `pnpm check` (format, lint, typecheck, unit tests, build) | pass: 36/36 tasks; 113 unit tests (ui 61, contracts 22, auth 10, game-sdk 9, games 9, telemetry 2) |
| Integration tests (real PostgreSQL) | 93 pass: api 71 (3 new for the style), db 17, worker 5 |
| `pnpm openapi:check` | up to date |
| Browser journey (headless Chrome, production builds) | builder with style cards → phone preview spin → publish → phone scan in Royal Gold → spin → result → reload → chances sheet → each of the other five styles saved and shown on a fresh phone → reduced motion (result in about 0.1 s) → paused → ended (style read-only). The wheel stopped on the server's slice for Royal Gold's side pointer and for Cosmic. Screenshots in `docs/design/wheel-styles/` |
| Keyboard | arrow keys move between style cards; the focused card shows a 3 px outline |

Found and fixed during the journey: on the customer page the wheel had zero size because CSS container height units
resolve to 0 in a page that grows with its content; it is now sized by measuring its area. Also fixed: the wheel could
report its stop twice under reduced motion, and a backgrounded tab could miss the stop (now a timer backs it up).

**Not done / not verified:** the brand-colours style (waiting for owner approval), asset uploads, sound and vibration on
real phones (checked in code and in headless Chrome only), Playwright in CI.

## 2026-12-26 — Sprint 1: demo Spin & Win campaign, end to end

**Summary:** A business builds a Spin & Win wheel, publishes it and prints a QR code; a customer scans it, spins once a
day, and the server decides and stores the result while simulated prize stock goes down. Branch
`feat/QB-104-spin-win-demo-campaign`, stacked on PR #1. See `current-sprint.md` for story-by-story status.

| Check | Result |
| --- | --- |
| `pnpm lint`, format | pass, 0 warnings |
| `pnpm turbo run typecheck test build` | 36/36 tasks; 87 unit tests (ui 35, contracts 22, auth 10, game-sdk 9, games 9, telemetry 2) |
| API integration (real PostgreSQL) | 68 pass, incl. 19 new: lifecycle, 422 wheel validation, roles, isolation, QR, play, replay, forged session, expiry, pause/end, disabled code, 12 parallel spins → exactly 1 winner |
| DB integration | 17 pass (guardrails now cover the 5 new tables and append-only outcomes) |
| Browser journey (headless Chrome, production builds) | build → publish → QR → phone scan → spin → result → reload → pause → unknown code; reduced motion result in under 250 ms; screenshots in `docs/design/sprint-1/` |

**Not done / not verified:** schedule UI in the location time zone, campaign versions, verified customers and consent,
real rewards and staff redemption, MFA, Playwright in CI, load testing. The daily limit is per device cookie, so it is a
soft limit until customers verify (ADR 0013, R-14).

## 2026-12-26 — Code on GitHub; first CI run green

**Summary:** The owner created `Nexus30-Sudo/qbuzz` and gave the Claude GitHub App access. `main` (bootstrap commit)
and `feat/phase-0-foundations` are pushed, and [PR #1](https://github.com/Nexus30-Sudo/qbuzz/pull/1) is open for the
Phase 0 gate review (QB-019).

| Check (GitHub Actions, [run 51888827854](https://github.com/Nexus30-Sudo/qbuzz/actions/runs/51888827854)) | Result |
| --- | --- |
| Format, lint, typecheck, unit tests, build | pass in 1 min 38 s; 80 unit tests; 36/36 turbo tasks |
| Integration tests (PostgreSQL 16 service) | pass in 49 s; 71 tests (db 17, worker 5, api 49) |
| Dependency audit and secret scan (gitleaks) | pass in 20 s |

**Not done:** branch protection. Claude sessions cannot write that setting (the GitHub proxy returns 403 for the
protection API), and GitHub Free offers it for private repositories only on paid plans. Recommended settings are in
`CONTRIBUTING.md` (R-11).

**Next:** owner reviews PR #1; merge after approval; then Sprint 1.

## 2026-12-26 — Phase 0 foundations built (Sprint 0)

**Summary:** Phase 0 / EP01 foundations are implemented and pass all checks locally. The owner created the private repo
`Nexus30-Sudo/qbuzz` (D-020); pushing waits for the Claude GitHub App to be given access to it (I-01).

### Delivered

- Product and planning docs: master plan transcription, PRD, module register (20), game catalogue (18), user flows, gap
  analysis (18 gaps, 9 dependencies), roadmap with phase gates, backlog (Phase 0 done/blocked; Phase 1 stories with
  acceptance criteria), RAID and decision logs.
- Architecture: system architecture, database schema, API contracts + generated OpenAPI (19 paths, 23 operations),
  12 ADRs, threat model, test strategy, deployment guide, hand-off notes.
- Code: see [CHANGELOG](../../CHANGELOG.md) — 13 workspace packages (7 apps, 6 libraries + shared config).

### Verification (automated runs on 26 Dec 2026, Node 22.24, PostgreSQL 16.16)

| Check | Result |
| --- | --- |
| `pnpm format:check` | pass |
| `pnpm lint` (type-aware, whole monorepo) | pass, 0 warnings |
| `turbo run typecheck test build` (13 packages, 36 tasks) | pass |
| Unit tests | **80 passed**: contracts 22, auth 10, telemetry 2, game-sdk 9, games 9, ui 28 |
| Integration tests (real PostgreSQL) | **71 passed**: db 17, worker 5, api 49 |
| `pnpm openapi:check` | up to date |
| `pnpm audit --prod --audit-level high` | no known vulnerabilities |
| `next build` ×5 apps | pass |
| API smoke run (built `dist/main.js`, seeded DB) | health, login, tenant-scoped locations OK |
| `pnpm dev` smoke run | API + 5 web apps respond |
| Fresh-clone run of the CI steps (new clone, `pnpm install --frozen-lockfile`, format, lint, typecheck, unit, build, integration, OpenAPI) | pass (after the lint fix below) |
| Secret scan of every file in both branches' history (key/token patterns + high-entropy assignments) | clean (gitleaks itself runs in CI; it could not be installed in the sandbox) |
| Browser walkthrough (headless Chrome, desktop + mobile) | sign-in (incl. error), overview, add location, invite cashier, accept invitation as new user, staff portal shows only assigned branch, admin creates tenant, audit log, customer landing — screenshots in `docs/design/phase-0/` |

Found and fixed during verification: a role dropdown whose accessible name included every option (now `aria-label`);
test-only RLS context mistake; Next.js Turbopack needing extensionless imports in the UI package; React effect rules.
The fresh-clone run found that type-aware lint needs the shared packages built first (`pnpm lint` now builds them).
Two test fixtures that looked like secrets are now generated at runtime, and demo screenshots use fictional business
names only; both were corrected inside the unpushed commits so they never reach GitHub.

### Not done / not verified

- Push to GitHub, GitHub-hosted CI run, PR — waiting for the repository (I-01).
- Branch protection: GitHub offers it for private repositories only on paid plans (Pro, Team, Enterprise), so it needs
  an owner decision (R-11). Until then main stays stable by convention: PRs, green CI, owner merges.
- Docker containers not started (no Docker daemon in the build sandbox); `compose.yaml` syntax validated only.
- No Dockerfiles, staging or production (needs hosting decision and approval).
- MFA, customer OTP, e-mail delivery — Phase 1.
- No independent security review or load test yet (Phase 1 gate items).

### Next

Owner: create the repo and review the Phase 0 PR (gate QB-019). Engineering: push, run CI on GitHub, then Sprint 1
(Spin & Win demo campaign with simulated stock).
