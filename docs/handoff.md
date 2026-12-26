# Hand-off notes

Last updated: 26 Dec 2026 (end of Phase 0 build session). Read with [AGENTS.md](../AGENTS.md).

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

Wheel styles are stacked on Sprint 1 (PR #3, branch `feat/QB-101-wheel-styles`): six approved styles with celebration
effects, a Wheel style page, a phone preview and a themed customer page (ADR 0014). The brand-colours style is designed
in the canvas but waits for the owner's approval before it is built.

## Where things are

- Rules for agents: `AGENTS.md`. Baseline spec: `docs/product/master-development-plan.md`.
- What to build next: `docs/planning/current-sprint.md`, `docs/planning/development-backlog.md` (Phase 1 stories with acceptance criteria).
- Why it is built this way: `docs/architecture/decisions/` (ADR-0001…0014), `docs/planning/decision-log.md`.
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
| New game | `packages/games/src/<type>/definition.ts` implementing `GameDefinition`; register in `createGameRegistry()` |
| UI | `@qbuzz/ui` components; `useSession()`/`useResource()`; `api` client from `lib/api.ts` |
| Customer game screen | `PlayStage` and `SpinWheel` from `@qbuzz/ui/spin-wheel`; styles in `themes.ts` (add a style = theme entry + check-constraint migration + design review) |
| New UI | Mock it up in the design canvas and get the owner's approval before building (D-021) |
| Tests | `startHarness()` + `seedWorld()` in `apps/api/test/helpers/harness.ts`; `createTestDatabase()` for DB tests |

## Blockers and decisions waiting on the owner

1. **Phase 0 gate: review [PR #1](https://github.com/Nexus30-Sudo/qbuzz/pull/1)** — approve scope, UX direction (see
   screenshots in `docs/design/phase-0/`), architecture and test plan (QB-019).
2. Trademark/domain check for "QBUZZ" (R-01).
3. Hosting choice and budget (DEP-02) → unblocks Dockerfiles/staging (QB-020), backups, monitoring.
4. OTP/e-mail providers (GAP-01, DEP-03); start DLT/WhatsApp paperwork early.
5. Proposals to approve: identity rule for value rewards (GAP-02), void policy (GAP-04), retention periods (GAP-05),
   device matrix (GAP-07), session lifetimes (D-018), CI trigger policy (D-019).
6. Legal review plan for promotional games and DPDP (DEP-06).
7. Branch protection: needs a paid GitHub plan for a private repo; if available, the owner sets it with the settings in
   `CONTRIBUTING.md`, otherwise the PR convention stays (R-11).

## Known limitations (honest list)

- No MFA yet (QB-119) — do not onboard real businesses before it ships.
- Rate limiting is per process (TD-03); web CSP allows inline scripts (TD-02).
- Invitation links are copied manually (no e-mail provider yet).
- Docker images not written; containers not started in the build sandbox (Docker daemon unavailable).
- Branch protection is off. Claude sessions cannot change it (the GitHub proxy blocks that API), and GitHub Free does
  not offer it for private repositories (needs Pro, Team or Enterprise). `main` is protected by convention only (R-11).
- Campaigns are demo only (`demo_mode` forced): simulated stock, no vouchers, no staff redemption yet (QB-111–113).
- The daily play limit is per device cookie, so clearing cookies gets another spin (R-14); OTP-verified customers fix it.
- No schedule UI yet (API accepts start/end instants); no campaign versions/rollback; QR codes cannot be re-pointed.
- Staff redemption and agency portal are shells — staff features are Phase 1, agency is Phase 4.
- Wheel sound and vibration were checked in code and headless Chrome, not yet on real phones.

## Next tasks (in order)

1. Owner reviews PR #1 (Phase 0 gate), PR #2 (Sprint 1) and PR #3 (wheel styles); fix anything the reviews find.
2. Merge PR #1, then PR #2, then PR #3 (GitHub retargets each to the branch below once that one is merged and deleted).
3. If the owner approves the brand-colours design, add it as a seventh style (D-023).
4. Sprint 2: real rewards and staff redemption (QB-111 budget ledger and reservations, QB-112 vouchers, QB-113 staff
   validate/redeem), then MFA (QB-119), Playwright in CI (QB-123) and the schedule UI.
