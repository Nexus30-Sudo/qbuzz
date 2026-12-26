# AGENTS.md — rules for AI coding agents

Read this file, then [`docs/handoff.md`](docs/handoff.md) and [`docs/planning/current-sprint.md`](docs/planning/current-sprint.md)
before changing anything. Use plain, simple language with the product owner.

## Non-negotiable rules

1. **Scope:** never remove or defer any of the 20 modules or 18 games without the owner's written approval. Never silently change approved requirements — record changes in `docs/planning/decision-log.md`.
2. **Honesty:** never mark work done unless its acceptance criteria are met and tests were actually run. Say what was not tested. No mock implementations presented as finished features.
3. **Git:** work on a feature branch (`feat/…`, `fix/…`, `docs/…`); meaningful commits; open a PR for significant changes. Never force-push, never push directly to `main` except the initial bootstrap, never merge your own PR without owner approval.
4. **Secrets:** never commit credentials, API keys, tokens, `.env` files or real personal data. Use `.env.example` with local-only placeholders.
   Test secrets are generated at runtime (no secret-like literals), and demo data, seeds and screenshots use fictional
   business names only — never a real client's.
5. **Money and production:** never deploy to production, create paid infrastructure or commit to external services without owner approval.
6. **Escalate** major architecture changes, scope changes, costs, external commitments, security/privacy risks, destructive operations and production deployments. Make other reversible decisions yourself and log them.

## Engineering rules

- TypeScript strict; ES modules; no `any` leaks (lint enforces type-aware rules).
- **API routes are contract-first:** add the route to `packages/contracts/src/routes.ts` (auth, clients, permission, schemas, idempotency/If-Match), then implement with `@Route(routes.x)`. Run `pnpm openapi:generate`.
- **Tenant data:** every tenant-owned table has `tenant_id`, `UNIQUE (tenant_id, id)`, composite FKs and an RLS `tenant_isolation` policy in a migration. Services filter by `tenant_id` explicitly as well. Access tenant data only through `RequestContext.tx()` (API) or `withContext()` (worker/scripts).
- **State changes:** creates use `idempotency: 'required'`; edits of shared records use `ifMatch`; side effects go through the outbox (`AuditService.publish`) in the same transaction; audit with `AuditService.tenantEvent/platformEvent` (no e-mails or secrets in metadata).
- **Games:** implement `GameDefinition` in `packages/games`; outcomes are decided on the server only; chance games use `cryptoRandom`, integer weights and a no-prize fallback; never re-roll.
- **UI:** use `@qbuzz/ui` components and tokens; cover loading, empty, error and success states; keyboard and screen-reader friendly; WCAG 2.2 AA.
- Database changes only through migrations (`pnpm db:generate`; RLS/grants in custom migrations).

## Before you push

```bash
pnpm format:check && pnpm lint
pnpm turbo run typecheck test build
pnpm test:integration          # needs PostgreSQL (see docs/deployment/deployment-guide.md)
pnpm openapi:check
```

Then update `docs/planning/progress.md`, `docs/planning/current-sprint.md`, `docs/handoff.md`, the backlog status and
`CHANGELOG.md`.

## Environment notes for sandboxed agents

- PostgreSQL superuser URL for tests: `TEST_DATABASE_ADMIN_URL` (default `postgresql://postgres:localdev@localhost:5432/postgres`).
- Disable telemetry: `TURBO_TELEMETRY_DISABLED=1 NEXT_TELEMETRY_DISABLED=1`.
- Browser checks: Playwright can use a system Chrome (`/usr/bin/google-chrome`) when browser downloads are blocked.
