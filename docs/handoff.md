# Hand-off notes

Last updated: 26 Dec 2026 (end of Phase 0 build session). Read with [AGENTS.md](../AGENTS.md).

## State in one paragraph

Phase 0 foundations are built and tested locally: monorepo, CI definition, PostgreSQL schema with row-level security,
staff authentication with per-app sessions and CSRF, RBAC with branch scope, tenant onboarding, invitations, member
management, locations with idempotency and optimistic concurrency, audit logs, transactional outbox and worker, game SDK
with Spin & Win server rules, QBUZZ design system and five Next.js apps (dashboard, admin and staff wired to the API).
Everything passes format, lint, typecheck, unit, integration and build. The repo is `Nexus30-Sudo/qbuzz`; the code is
not on GitHub yet because the Claude GitHub App cannot push to it until the owner grants access (I-01).

## Where things are

- Rules for agents: `AGENTS.md`. Baseline spec: `docs/product/master-development-plan.md`.
- What to build next: `docs/planning/current-sprint.md`, `docs/planning/development-backlog.md` (Phase 1 stories with acceptance criteria).
- Why it is built this way: `docs/architecture/decisions/` (ADR-0001…0012), `docs/planning/decision-log.md`.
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
| Tests | `startHarness()` + `seedWorld()` in `apps/api/test/helpers/harness.ts`; `createTestDatabase()` for DB tests |

## Blockers and decisions waiting on the owner

1. **Give the Claude GitHub App access to `Nexus30-Sudo/qbuzz`** (repo created; pushes refused until then — I-01).
2. Phase 0 gate: approve scope, UX direction (see screenshots in `docs/design/phase-0/`), architecture and test plan (QB-019).
3. Trademark/domain check for "QBUZZ" (R-01).
4. Hosting choice and budget (DEP-02) → unblocks Dockerfiles/staging (QB-020), backups, monitoring.
5. OTP/e-mail providers (GAP-01, DEP-03); start DLT/WhatsApp paperwork early.
6. Proposals to approve: identity rule for value rewards (GAP-02), void policy (GAP-04), retention periods (GAP-05),
   device matrix (GAP-07), session lifetimes (D-018), CI trigger policy (D-019).
7. Legal review plan for promotional games and DPDP (DEP-06).
8. Branch protection needs a paid GitHub plan for a private repo (R-11) — keep the convention or upgrade.

## Known limitations (honest list)

- No MFA yet (QB-119) — do not onboard real businesses before it ships.
- Rate limiting is per process (TD-03); web CSP allows inline scripts (TD-02).
- Invitation links are copied manually (no e-mail provider yet).
- Docker images not written; containers not started in the build sandbox (Docker daemon unavailable).
- Branch protection is not available on GitHub Free for private repositories (needs Pro, Team or Enterprise — owner
  decision, R-11). Main is protected by convention only.
- Customer app, staff redemption and agency portal are shells — their features are Phase 1 (customer, staff) and Phase 4 (agency).

## Next tasks (in order)

1. Push `main` (bootstrap) and `feat/phase-0-foundations`, open the PR, let CI run, fix anything CI finds.
2. Phase 0 gate review with the owner.
3. Sprint 1: experiences → campaigns → QR → sessions → Spin & Win demo with simulated stock (see current sprint).
