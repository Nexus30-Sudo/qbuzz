# Current sprint

## Sprint 0 — Phase 0 foundations (26 Dec 2026 – 8 Jan 2027)

**Goal:** a reviewed foundation that every later module builds on: repository, docs, CI, database with tenant isolation,
authentication, RBAC with branch scope, invitations, audit, outbox, design system, app shells and the game-engine SDK.

| Story | Status | Notes |
| --- | --- | --- |
| QB-001 Monorepo, tooling, governance | done | On GitHub: `Nexus30-Sudo/qbuzz`, PR #1 |
| QB-002 CI pipeline | done | First GitHub run on PR #1: all 3 jobs green |
| QB-003 Architecture, ADRs, threat model, test strategy | done | |
| QB-004 Product and planning docs | done | |
| QB-005 Database foundation with RLS | done | 17 DB integration tests |
| QB-006 Logging, trace ids, problem details, health | done | |
| QB-007 Staff authentication and sessions | done | MFA is Phase 1 (QB-119) |
| QB-008 Tenant onboarding and suspension | done | |
| QB-009 Invitations | done | Link shown once until e-mail provider exists |
| QB-010 Member management | done | |
| QB-011 Audit log and outbox events | done | |
| QB-012 Idempotency and optimistic concurrency | done | |
| QB-013 Outbox worker | done | |
| QB-014 Game SDK + G01 rules | done | Runtime/UI in Phase 1 |
| QB-015 Design system | done | |
| QB-016 Five app shells | done | |
| QB-017 Local setup and seed | done | Docker not runnable in build sandbox |
| QB-018 OpenAPI generation | done | |
| QB-019 Phase 0 gate review | **todo — owner** | Review PR, approve scope/UX/architecture |
| QB-020 Container images + environment plan | **blocked** | Needs hosting decision (DEP-02) |

**Blockers:** owner review of PR #1 (QB-019); hosting decision for QB-020.

## Sprint 1 — demo Spin & Win campaign (started 26 Dec 2026; in review as PR #2)

**Goal from the plan:** tenant-scoped vertical skeleton and a demo Spin & Win campaign with simulated stock, no real
reward issuance. Built on branch `feat/QB-104-spin-win-demo-campaign`, stacked on PR #1 (the owner asked to continue
while Phase 0 is reviewed).

| Story | Status | Notes |
| --- | --- | --- |
| QB-104 Campaign lifecycle | done (demo scope) | draft → published ⇄ paused → ended, If-Match, audited; optional start/end instants enforced. Not yet: schedule UI in the location time zone, versions/rollback |
| QB-105 Participation rules | partial | One session per device per campaign per local day (unique index). Not yet: per-customer limits (needs verified customers) |
| QB-106 QR codes and resolver | partial | 128-bit codes, definer-function resolver, disable/enable, SVG download, friendly inactive page. Not yet: PNG export, changing a code's campaign |
| QB-107 Customer identity / guest sessions | partial | Guest device cookie only (hashed). Not yet: verified customers, consent events |
| QB-108 Game sessions | done (demo scope) | Server-created, pinned to campaign and device, resume after reload, day-bound expiry, forged ids → 404 |
| QB-109 Outcome service + simulated stock | done | Exactly one outcome per session; retries replay it; demo never issues real rewards |
| QB-110 Spin & Win renderer | done | Wheel turns to the server's slice; screen-reader announcement; reduced motion; odds and rules visible |
| QB-111 Reward engine | partial | Row-locked stock with declared fallback; 12 parallel spins on the last unit → 1 winner. Not yet: budget ledger, reservations, real vouchers (budget ledger and vouchers came later: D-043, ADR 0015; reservations wait for QB-129/QB-130) |
| QB-102 Experience drafts/versions | not started | Campaigns hold the game config directly for now |
| QB-119 MFA, QB-123 Playwright in CI | not started | Browser journey ran manually (screenshots in `docs/design/sprint-1/`) |

**Tests added:** 19 API integration tests, 7 UI tests (property-tested wheel geometry), contract guard for natural
idempotency. Totals: 87 unit tests, 90 integration tests.

## Wheel styles — QB-101 in part (started 26 Dec 2026; in review as PR #3)

The owner approved six wheel styles in the design canvas and asked for them to be built (D-021). Branch
`feat/QB-101-wheel-styles`, stacked on PR #2.

| Item | Status | Notes |
| --- | --- | --- |
| Store style and effects per campaign | done | Own `appearance` column and PUT route with If-Match, audited, 409 once ended (ADR 0014) |
| Six themed wheels and celebration | done | Royal Gold, Neon Carnival, Festive Marigold, Cosmic Aurora, Midnight Luxe, QBUZZ Classic; chasing lights, confetti, sound, vibration; calm version for reduced motion |
| Customer page in the campaign's style | done | Themed background, title, Spin button, result card, chances sheet, mute button |
| Dashboard: choose a style | done | In the campaign builder and on a Wheel style page; "Preview on a phone" with a practice spin |
| Brand colours style | done | Approved by the owner (D-023); three colour pickers, colours darkened only where text would be hard to read, and the dashboard says which |
| Readability fixes | done | Outline on light labels where the shine could drop them below 4.5:1; no two neighbouring slices share a colour on odd counts (D-024) |
| Shine level | done | Glossy, Soft or Flat per campaign, mocked up and approved first (D-025); outlines appear only where words need them |
| Asset uploads (rest of QB-101) | not started | |

**Tests added:** 6 API integration tests (default and chosen style; restyle a live campaign; 422, 412 and 409; brand
colours stored, shown and kept; brand colours required and checked; shine stored, shown and checked), 3 contract tests,
42 in the UI package (readable labels and buttons in every style, labels at every shine level including the winning
slice, odd slice counts, brand colours as a property test over random colour sets, wheel geometry for both pointer
positions, the customer stage, confetti, the wheel reporting its stop exactly once, the PUT client). Totals: 132 unit
tests, 96 integration tests.

## Sprint 2, part 1 — vouchers and staff redemption (started 26 Dec 2026)

**Goal from the plan:** "harden transaction and staff redemption before additional game modules". The owner asked
engineering to choose the next step. Branch `feat/QB-112-vouchers-and-redemption`, stacked on PR #3.

Server first; every new screen (customer voucher, cashier redeem, approvals) is mocked up for the owner before it is
built. Campaigns stay in demo mode: real-value public prizes need customer verification by OTP, which waits on the
owner's choice of SMS/e-mail provider (R-07, R-14, GAP-01/02).

| Story | Status | Notes |
| --- | --- | --- |
| QB-112 Issue a voucher on every win | done (server, demo scope) | One per win, in the spin transaction; code derived from a server key, only a keyed hash stored; valid to midnight at the branch 30 days on; shown again after reloads and on later days (ADR 0015) |
| QB-113 Staff check, redeem, undo | done (server) | Branch in the path; check (minimal preview), redeem exactly once, branch history, undo requests approved by a manager; an approved undo gives the voucher back; audited |
| Voucher and counter screens | done | Approved by the owner (D-030) and built: customer voucher and "Your vouchers"; staff app "QBUZZ Counter" with camera scan (browser reader or jsQR), typed codes, redeem, undo, history and managers' undo requests. Screens in `docs/design/vouchers/` |
| QB-113 rest: cancel, report, downloads | done (part 2) | See below |
| Real-value vouchers | **waiting on screens** | Owner decided (D-034): campaigns choose open (no details) or a WhatsApp, SMS or e-mail code, and open is allowed for real prizes. Mockup sent; code options need providers (QB-129, QB-130) |

**Tests added:** 17 API integration tests (voucher on every win and none on a blank slice; same voucher after retry,
reload and on another day, to that phone only; code never stored or sent in events; preview however the code is typed;
redeem exactly once with replay; 8 simultaneous redeems → 1 success; any branch; branch scope, other businesses and
other apps refused; unknown and archived branches; unknown, malformed and expired codes; branch history by page; the
runtime role cannot edit or delete records; undo asked, approved and voucher back; manager's own undo; rejected undo;
approvals limited to the approver's branches, finance anywhere), 2 database guardrail tests, 4 contract tests and 6
unit tests for the codes. Screens: 10 UI tests (ticket, list and both voucher screens, a QR code our scanner reads back,
readable colours in every style) and 9 staff-app tests (code box, dates, undo reasons). Totals: 161 unit tests, 115
integration tests.

## Sprint 2, part 2 — rewards for owners and finance (27 Dec 2026)

The owner asked to finish the open items and where to find an installable app. Screens mocked up first and approved
("Build as shown", D-031). Same branch and PR (#4).

| Item | Status | Notes |
| --- | --- | --- |
| Cancel an unused voucher | done | Owner or admin, with a reason; final, held by a database trigger; counter refuses it (410); the customer sees "Cancelled" (D-032) |
| Vouchers list and code search | done | By status, newest first, page by page; find one by its code however it is typed; never shows codes |
| Rewards report | done | Period and campaign filters; totals that add up (one cohort); by branch, on each branch's own days |
| Downloads for the accounts | done | Redemptions and vouchers won as CSV; finance, owner, admin; audited; safe against formula injection |
| Undo requests in the dashboard | done | Finance and owners approve or reject from every branch they cover; decided in the last 7 days |
| Menu by role | done | Finance sees Overview, Rewards and Locations; no Campaigns or Team |
| Counter installable on phones | done (needs hosting) | Manifest, QBUZZ icons, "Install on this phone"; works once the counter has its https address (D-033, D-035) |
| Finance member in the demo seed | done | Kavitha Selvam (fictional) |
| Try on real phones | **waiting** | Needs hosting (D-035) |

**Tests added:** 11 API integration tests (list by status without codes; find however typed, other businesses refused;
branch-limited members; cancel for good with customer and counter views and audit; refusals for redeemed, expired,
missing If-Match and other roles; a cancel and a redemption at the same moment, three times, exactly one wins; the
database keeps a cancelled voucher final for the runtime role; report cohort by branch and branch days including a
voucher won at 23:30 the day before; branch-limited report and date checks; both downloads with undone rows, paging,
roles and audit), 2 UI tests (cancelled ticket and list, "Your voucher" after a cancelled win) and 8 dashboard tests
(periods, labels, times, codes as typed, CSV quoting and formula safety, both CSV layouts). A browser run on production
builds covered finance, the owner, the customer and the counter (screens in `docs/design/rewards/`). Totals: 171 unit
tests, 126 integration tests.

## Sprint 3 — Scratch & Win and Mystery Box (27 Dec 2026)

The owner set the join options and real prizes aside for now and asked to move to the next item (D-036). The plan's
next item after redemption is more game modules, so this sprint adds G02 Scratch & Win and G04 Mystery Box (QB-114) on
the same rules, vouchers and stock as the wheel. Branch `feat/QB-114-scratch-and-mystery-box`, PR #5, stacked on PR #4.
Server first; the customer and dashboard screens are mocked up for the owner before they are built (D-021).

| Item | Status | Notes |
| --- | --- | --- |
| Game rules for both games | done | Same odds rules and no-prize fallback as the wheel; a scratch card clears after 60% is scratched (30–90%); 3 to 8 boxes, 4 by default |
| Saving the games | done (server) | Each game's settings under its own name, checked with errors at the exact field; a draft keeps its game (D-037) |
| Playing the games | done (server) | One `/complete` call for every game; Mystery Box sends the box opened, which never changes the result; the first tap decides (D-038) |
| Vouchers and stock | done (server) | Same as the wheel: a voucher with every win, stock never oversold |
| Customer screens | done | Approved ("Yes build", D-039) and built: scratch with a finger or Reveal it all, the card clears at the campaign's share; pick a box, it opens with the result; all seven styles; screens in `docs/design/games/` |
| Dashboard game picker and settings | done | One page: choose the game, then its results, when the card clears or how many boxes, and look and feel; the style page and phone preview work for every game |
| Fix: closed idle database connections | done | A connection closed by the server no longer stops the API or worker (found by the tests) |

**Tests added:** 11 API integration tests (both games saved with their prizes and defaults; exact errors for odds,
fallback, stock, box count and reveal share; settings under the wrong game; a draft keeps its game; the customer sees
odds and labels but never prize ids; one decision, a voucher and the same answer on retry; Scratch & Win and the wheel
refuse a box; Mystery Box needs a box on offer and keeps the first; 8 taps at once on different boxes → one outcome,
one voucher, stock taken once; 10 phones for the last prize → one winner), 11 game unit tests and 1 database test (the
pool survives a closed connection). A browser run on production builds checked the wheel through `/complete`, the
holding notice and the dashboard campaign pages.

**Screens (after approval):** 17 UI tests (scratch grid maths; card, cover label and badge readable in every style
and with very light or dark brand colours; box layout; both stages: first touch asks once, Reveal it all, voucher
button, stored results, closed campaigns, errors, axe) and 6 dashboard tests (setup sent to the API for each game,
fallback, decimals). A browser run on production builds: the owner creates both games in the dashboard (picker,
results, 60% reveal, 5 boxes, Royal Gold, phone preview) and customers scratch with drag strokes, use Reveal it all,
reload, open a box and see their vouchers; the wheel still plays. Totals: 205 unit tests, 138 integration tests.

## Sprint 3, part 2 — private feedback (27 Dec 2026)

The owner chose password-only sign-in for now (D-040), so the next item in the plan is the private feedback inbox
(QB-115, M09). Branch `feat/QB-115-feedback-inbox`, stacked on PR #5. Server first; the screens are mocked up for the
owner before they are built (D-021).

| Item | Status | Notes |
| --- | --- | --- |
| Feedback after a game | done (server) | Stars 1 to 5, an optional "would you recommend us" 0 to 10, an optional comment; only after playing, only from the phone that played, once per visit; no customer details (D-041) |
| Review link per branch | done (server) | https only; on the play page for every customer alike, whatever they rated or won |
| Feedback inbox and summary | done (server) | Newest first; filters for period, branch, campaign, stars and comments; branch-limited members see their branches only; average stars, count per star, recommend score, comments |
| Customer and dashboard screens | done | Approved and built on 28 Dec (D-042): the card under every game's result, under the voucher and on Your vouchers; the dashboard Feedback section; the branch review link |

**Tests added:** 15 API integration tests (the review link is set, cleared and must be https; feedback before playing
is refused; one entry per visit, trimmed, and a retry gets what was stored; an empty comment stays empty; exact errors
for stars, recommend and comment; only the phone that played may send it; the same review link for a winner who gave 5
stars and a non-winner who gave 1; the inbox order, names, filters and paging; the summary maths; the period; a branch
manager sees only their branch; roles without access get 403 and other businesses 404; stored feedback cannot be
changed or deleted). The database guardrail tests now cover the new append-only table.

**Screens (28 Dec):** 10 UI tests for the feedback card (stars first, then the optional questions; only what was
answered is sent, trimmed; the thanks takes focus; a failed send keeps the answers; the comment limit; the same review
link before and after, opened safely in a new tab; no link when the branch has none or it is not https; no axe
problems; readable card colours) and 8 dashboard tests (filters, recommend shares that add up to 100, score and
average labels). A browser journey on production builds covers the owner setting the review link, four phones in three
styles (one offline at first), the inbox and its filters, and who sees the Feedback menu (`docs/design/feedback/`).

## Sprint 3, part 3 — prize budget (28 Dec 2026)

Next in the plan after private feedback: the rest of the reward engine (QB-111, M07). Branch
`feat/QB-111-prize-budget`, stacked on PR #6. Server first; the screens are mocked up for the owner before they are
built (D-021).

| Item | Status | Notes |
| --- | --- | --- |
| Prize budget and cost per prize | done (server) | Optional budget per campaign; each prize's cost to the business; with a budget every prize needs a cost that fits (D-043) |
| Budget at play time | done (server) | A prize the rest of the budget cannot pay for gives the "no prize" result, as when stock runs out; no overspend under parallel plays |
| Budget ledger | done (server) | One append-only entry per voucher with a cost; the spend always matches the vouchers |
| 100 parallel plays on the last unit | done | Exactly one voucher (the plan's acceptance test) |
| Reservations that expire | later | Need the claim step (customers verifying to claim), which is set aside (D-036); in scope with QB-129/QB-130 |
| Budget screens | done | Approved by the owner ("Yes", D-044) and built as mocked up: each prize's cost in every game's setup, the Prize budget card with its estimate, the messages for a missing or too-high cost, and the budget card on the campaign page while it runs and once used up |

**Tests added:** 8 API integration tests (a budget needs every prize's cost, and none above the budget; a budget added
later is checked against the prizes set, and can be removed; no prize once the next would go over the budget, with the
ledger matching the vouchers; 30 parallel plays with a budget for 3 give exactly 3; costs recorded without a budget,
which then limits nothing; a cancelled voucher keeps its cost spent; the ledger cannot be changed or deleted; 100
parallel plays on the last unit give exactly one voucher). For the screens: 7 dashboard unit tests (rupees typed with
₹, commas or paise; the cost and budget messages; what the stock is worth; when the budget counts as used up; each
typed cost sent in paise for every game). A browser journey on production builds covers the owner setting costs and a
budget, the mistakes the form catches, a sure-win campaign played until its budget is used up, the wheel and the
boxes, a phone-sized screen, and axe checks on every budget screen (`docs/design/budget/`).

## Sprint 3, part 4 — campaign dates (1 Jan 2027)

Next in the plan after the prize budget: the rest of the campaign lifecycle and schedule (QB-104, M04). Branch
`feat/QB-104-campaign-schedule`, stacked on PR #7. Server first; the screens are mocked up for the owner before they
are built (D-021).

| Item | Status | Notes |
| --- | --- | --- |
| Where a campaign stands now (`phase`) | done (server) | Draft, scheduled, live, paused or ended, worked out from its status and dates with the server's clock at each request (D-045) |
| Start and end enforced on time | done (server) | No background job needed: a published campaign opens at its start and closes at its end; customers cannot play before or after |
| An end already passed | done (server) | Refused when saved, as before when publishing; after the end, pause, resume, restyling and new QR codes are refused |
| Date screens | mockups | Setting the dates in the branch's time, the mistakes caught, the campaign page and list, and what customers see before, during and after; wait for the owner's approval |
| Moving the dates of a running campaign | question | Asked of the owner with the mockups |
| Archive, versions and rollback | later | Still part of QB-104; not in this part |

**Tests added:** 5 API integration tests (scheduled, then live, then ended by the server's clock with the stored status
untouched, and plays refused before the start and after the end; pausing, resuming, restyling and new QR codes refused
after the end, while ending by hand still works; a paused campaign stays paused through its start; a start already
passed, or none, opens on publishing; an end that has passed or comes before the start is refused when saving and
when publishing, and a new end fixes it).
