# Hand-off notes

Last updated: 1 Jan 2027 (Sprint 3, part 4). Read with [AGENTS.md](../AGENTS.md).

## State in one paragraph

Phase 0 foundations are built and tested locally: monorepo, CI definition, PostgreSQL schema with row-level security,
staff authentication with per-app sessions and CSRF, RBAC with branch scope, tenant onboarding, invitations, member
management, locations with idempotency and optimistic concurrency, audit logs, transactional outbox and worker, game SDK
with Spin & Win server rules, QBUZZ design system and five Next.js apps (dashboard, admin and staff wired to the API).
Everything passes format, lint, typecheck, unit, integration and build, locally and in GitHub Actions. The code is on
GitHub (`Nexus30-Sudo/qbuzz`): `main` holds the bootstrap commit and PR #1 holds Phase 0, waiting for owner review.

Sprint 1 is stacked on top (PR #2, branch `feat/QB-104-spin-win-demo-campaign`): campaigns with a Spin & Win wheel
builder, QR codes, and public play where the server decides one outcome per device per day against simulated prize
stock. Demo only: nothing is redeemable yet. Status per story: `docs/planning/current-sprint.md`; design: ADR 0013.

Wheel styles are stacked on Sprint 1 (PR #3, branch `feat/QB-101-wheel-styles`): seven approved styles, including
"Your brand colours" (a business's own three colours), a shine level (Glossy, Soft or Flat), celebration effects, a
Wheel style page, a phone preview and a themed customer page (ADR 0014).

Sprint 2, part 1 is stacked on the wheel styles (PR #4, branch `feat/QB-112-vouchers-and-redemption`): every win
issues a voucher (code derived from `VOUCHER_CODE_SECRET`, only a keyed hash stored), staff check and redeem it exactly
once at a branch, and managers approve undos, which give the voucher back (ADR 0015). The owner approved the screens
(D-030) and they are built: the customer's voucher and "Your vouchers", and the staff app "QBUZZ Counter" (camera or
typed codes, redeem, undo, history, managers' undo requests). Demo vouchers only for now.

Sprint 2, part 2 is on the same branch and PR (#4): the dashboard has a Rewards section (report, two CSV downloads for
the accounts, vouchers list with code search, cancelling an unused voucher, undo requests for finance and owners), a
cancelled voucher shows as cancelled to the customer and at the counter, and the counter installs on phones from the
browser once it is hosted (D-031 to D-033). The owner decided how customers will join campaigns: open with no details,
or a WhatsApp, SMS or e-mail code, with open allowed for real prizes (D-034). That design is mocked up on the canvas;
the owner then set it aside for now (D-036).

Sprint 3 is stacked on PR #4 (PR #5, branch `feat/QB-114-scratch-and-mystery-box`): Scratch & Win (G02) and Mystery Box
(G04) work like the wheel (settings checked on save, odds without prize ids, one decision, a voucher with every win,
stock never oversold), and one `/complete` call finishes every game (D-037, D-038, ADR 0011 amendment). The owner
approved the seven screens and they are built (D-039): scratching the card or Reveal it all, picking and opening a box,
the game picker and each game's settings, in all seven styles (`@qbuzz/ui/games`).

Sprint 3, part 2 is stacked on PR #5 (PR #6, branch `feat/QB-115-feedback-inbox`): private feedback after a game
(stars, an optional 0 to 10 "would you recommend us" and an optional comment; once per visit, from the phone that
played, no customer details, never editable), a public review link per branch that every customer sees alike, and a
feedback inbox with a summary for the dashboard (D-041). The owner approved the five mockups and the screens are built (D-042): the card under every
game's result, under the voucher and on Your vouchers, the dashboard Feedback section, and the review link on the
branch edit form. Sign-in stays password only for now (D-040).

Sprint 3, part 3 is stacked on PR #6 (PR #7, branch `feat/QB-111-prize-budget`): the prize budget (D-043). A campaign
may have a budget and each prize its cost to the business; a prize the rest of the budget cannot pay for gives the
"no prize" result, as when stock runs out, with no overspend under parallel plays; every voucher with a cost has one
append-only ledger entry. The plan's acceptance test now passes: 100 parallel plays on the last unit give exactly one
voucher. Reservations that expire wait for the claim step (QB-129/QB-130). The owner approved the four budget screens
and they are built (D-044): each prize's cost and the Prize budget card with its estimate when setting up any game, the
messages for a missing or too-high cost, and the budget on the campaign page while it runs and once used up.

Sprint 3, part 4 is stacked on PR #7 (PR #8, branch `feat/QB-104-campaign-schedule`): campaign dates (D-045). Every
campaign says where it stands (draft, scheduled, live, paused or ended), worked out from its start and end with the
server's clock at each request, so it opens and closes on time with no background job; customers cannot play outside
the dates; an end that has passed is refused when saved, and after the end the campaign can no longer be paused,
resumed, restyled or given QR codes. The server side is built and tested; the date screens are mocked up on the canvas
and wait for the owner's approval, with one question: may a running campaign's dates move?

## Where things are

- Rules for agents: `AGENTS.md`. Baseline spec: `docs/product/master-development-plan.md`.
- What to build next: `docs/planning/current-sprint.md`, `docs/planning/development-backlog.md` (Phase 1 stories with acceptance criteria).
- Why it is built this way: `docs/architecture/decisions/` (ADR-0001…0015), `docs/planning/decision-log.md`.
- Risks and open questions: `docs/planning/raid-log.md`, `docs/product/gap-analysis.md`.

## How to run

See `docs/deployment/deployment-guide.md`. Short version: `pnpm install`, PostgreSQL 16, `.env` from `.env.example`,
`pnpm build && pnpm db:bootstrap && pnpm db:migrate && pnpm db:seed && pnpm dev`.

## Key patterns to reuse (do not reinvent)

| Need | Use |
| --- | --- |
| New API route | Add to `packages/contracts/src/routes.ts`, implement with `@Route()`; read input with `@Input('body' \| 'params' \| 'query')` |
| Tenant data access | `RequestContext.tx()` + explicit `eq(table.tenantId, tenantId)`; RLS is the safety net |
| New tenant table | Drizzle schema + generated migration + custom migration with `ENABLE ROW LEVEL SECURITY` and `tenant_isolation` policy |
| Audit / side effects | `AuditService.tenantEvent()`, `.platformEvent()`, `.publish()` (outbox) inside the request transaction |
| Errors | `throw problem.xxx(...)` from `apps/api/src/common/problem.ts` |
| Idempotent create | `idempotency: 'required'` on the route — the interceptor does the rest |
| Edit with concurrency | `ifMatch: true` on the route; `version` column; conditional UPDATE |
| Pre-tenant lookup by token | Narrow `SECURITY DEFINER` function returning ids (see `app.find_invitation_by_token`) |
| Background work | Register an idempotent handler in `apps/worker/src/handlers.ts` |
| New game | `packages/games/src/<type>/definition.ts` implementing `GameDefinition` (`choiceCount` if the customer picks); register in `createGameRegistry()`; add the type to `GAME_TYPES` (check-constraint migration), `GameType` and the unions in `packages/contracts/src/campaigns.ts` and `play.ts`, and to `apps/api/src/modules/campaigns/game-setup.ts` |
| UI | `@qbuzz/ui` components; `useSession()`/`useResource()`; `api` client from `lib/api.ts` |
| Customer game screen | `PlayStage` and `SpinWheel` from `@qbuzz/ui/spin-wheel`; `ScratchStage` and `BoxStage` from `@qbuzz/ui/games` (card and box colours in `games/themes.ts`); page styles in `themes.ts`, resolved with `wheelThemeFor()`/`stageThemeFor()` (add a style = theme entry + card and box colours + check-constraint migration + design review); words per game in `GAME_COPY` |
| New UI | Mock it up in the design canvas and get the owner's approval before building (D-021) |
| Tests | `startHarness()` + `seedWorld()` in `apps/api/test/helpers/harness.ts`; `createTestDatabase()` for DB tests |

## Blockers and decisions waiting on the owner

1. **Phase 0 gate: review [PR #1](https://github.com/Nexus30-Sudo/qbuzz/pull/1)** — approve scope, UX direction (see
   screenshots in `docs/design/phase-0/`), architecture and test plan (QB-019).
2. Trademark/domain check for "QBUZZ" (R-01).
3. Hosting (DEP-02): the owner said "not yet" on 27 Dec (D-035). It blocks testing on real phones, installing the
   counter, Dockerfiles/staging (QB-020), backups and monitoring.
4. Set aside for now (D-036): how customers join a campaign and going live with real prizes (D-034, QB-129/QB-130).
   When it resumes, the code options need accounts: WhatsApp Business (Meta), DLT registration for SMS, an e-mail
   service (GAP-01, DEP-03).
5. Proposals to approve: identity rule for value rewards (GAP-02), void policy (GAP-04; engineering's default is D-028),
   retention periods (GAP-05), device matrix (GAP-07), session lifetimes (D-018), CI trigger policy (D-019), voucher
   defaults (D-026: 30 days, any branch) and demo vouchers (D-027).
6. Legal review plan for promotional games and DPDP (DEP-06).
7. Branch protection: needs a paid GitHub plan for a private repo; if available, the owner sets it with the settings in
   `CONTRIBUTING.md`, otherwise the PR convention stays (R-11).

## Known limitations (honest list)

- Sign-in is password only (no authenticator codes): the owner's choice for now (D-040, R-15). MFA is QB-119 when wanted.
- Rate limiting is per process (TD-03); web CSP allows inline scripts (TD-02).
- Invitation links are copied manually (no e-mail provider yet).
- Docker images not written; containers not started in the build sandbox (Docker daemon unavailable).
- Branch protection is off. Claude sessions cannot change it (the GitHub proxy blocks that API), and GitHub Free does
  not offer it for private repositories (needs Pro, Team or Enterprise). `main` is protected by convention only (R-11).
- Campaigns are demo only (`demo_mode` forced): simulated stock and demo vouchers (practice only). Real prizes are set
  aside for now (D-036).
- Scratching was tested with mouse strokes in headless Chrome, not yet with fingers on real phones (needs hosting).
- A business cannot upload its own picture for the scratch card yet: the card follows the campaign's style (needs
  file storage once hosted).
- No APK. The counter installs from the browser, and only from an https address, so not until it is hosted (D-033).
- The CSV downloads are built in the browser from pages of 500 rows (up to 100,000 rows a file); very large exports
  would move to the worker later.
- The counter's camera scan was tested with Chrome's fake camera on Linux (jsQR path), not yet on real phones
  (Android uses the browser's own QR reader where it has one).
- The daily play limit is per device cookie, so clearing cookies gets another spin (R-14). The owner accepted this for
  open campaigns at the billing counter; the code options will limit by phone number or e-mail.
- No date screens yet: the API takes start and end, and enforces them (D-045); the screens wait for approval. No campaign
  versions/rollback or archive yet; QR codes cannot be re-pointed.
- The agency portal is a shell (Phase 4).
- Feedback comments are free text, so a customer could type personal details; how long feedback is kept, and deleting
  it on request, come with the privacy work before real customers (DEP-06). Feedback from demo campaigns is not marked
  as practice in the inbox.
- Wheel sound and vibration were checked in code and headless Chrome, not yet on real phones.
- A prize budget, like every campaign setting, is set while the campaign is a draft: to give more prizes once it is
  used up, the owner ends the campaign and starts a new one (D-043). The spend shows per campaign only; a report across
  campaigns can come later from the same ledger.

## Next tasks (in order)

1. Owner reviews PR #1 (Phase 0 gate), PR #2 (Sprint 1), PR #3 (wheel styles), PR #4 (vouchers and redemption),
   PR #5 (Scratch & Win and Mystery Box), PR #6 (private feedback), PR #7 (prize budget) and PR #8 (campaign dates);
   fix anything the reviews find.
2. Owner approves the date mockups (canvas rows "Campaign dates · dashboard" and "Campaign dates · on the customer's
   phone") and says whether a running campaign's dates may move; then build them on PR #8.
3. Merge PR #1, then #2 to #8 in order (GitHub retargets each to the branch below once that one is merged and
   deleted).
4. When the owner resumes it (D-036): open campaigns with real prizes first (no provider needed), then the WhatsApp,
   SMS and e-mail codes as the owner's accounts become ready (QB-129, QB-130).
5. Once hosted: try the counter and the new games on real phones (Android and iPhone camera scan, installing) before a pilot.
6. Then Playwright in CI (QB-123), and archive, versions and rollback for campaigns (the rest of QB-104). MFA (QB-119)
   only when the owner asks (D-040).
