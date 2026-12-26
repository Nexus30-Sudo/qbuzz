# Test strategy

Risk-based: the most effort goes where money-like value, personal data and tenant boundaries are at stake. Results are
reported honestly — "tested" means an automated or manual run actually happened, labelled as such.

## Layers and tools

| Layer | Tool | Where | What | Runs in |
| --- | --- | --- | --- | --- |
| Unit / property | Vitest, fast-check | `packages/*/test`, `src/**/*.test.ts` | Permission matrix, schemas, cursors, password policy, tokens, CSPRNG bounds, weighted draws, chance fallback, game configs | `pnpm test` |
| Component + a11y | Vitest + Testing Library + axe-core (jsdom) | `packages/ui/test` | Components, keyboard/ARIA wiring, token contrast (WCAG AA) | `pnpm test` |
| Database integration | Vitest + real PostgreSQL | `packages/db/test/*.int.test.ts` | RLS, guardrails, append-only, composite FKs, definer function | `pnpm test:integration` |
| API integration | Vitest + supertest + real PostgreSQL | `apps/api/test/*.int.test.ts` | Auth, sessions, CSRF/Origin, RBAC, branch scope, tenant isolation, invitations, idempotency, concurrency, If-Match, audit/outbox, rate limits, problem details | `pnpm test:integration` |
| Worker integration | Vitest + real PostgreSQL | `apps/worker/test` | Dispatch, retry, dead-letter, parallel workers, crash recovery | `pnpm test:integration` |
| Contract | Vitest | `packages/contracts/test` | Route registry consistency; OpenAPI covers every route; drift check in CI | `pnpm test`, `pnpm openapi:check` |
| Browser E2E | Playwright (Phase 1, QB-123) | `tests/e2e` | Merchant → publish → QR → play → reward → claim → redeem → analytics; all 18 games; keyboard, reduced motion, reload | CI (Phase 1) |
| Load | k6 (Phase 1) | `tests/load` | Burst scans, last-stock contention, 100 concurrent completions, notification backlog | Pre-release |
| Security | gitleaks, pnpm audit (now); ZAP/manual pen test (pre-pilot) | CI, `tests/security` | Secrets, vulnerable deps, OWASP checks, abuse cases | CI + release gate |
| Reliability | Vitest + scripts (Phase 1) | — | Outbox replay, worker crash, provider outage, backup restore, rollback | Pre-release |
| UAT | Manual with pilot merchants | — | Real campaigns, staff redemption, accessibility, Tamil layout, exports, support | Phase 1 gate |

## Test data and environments

- Each integration test **file** gets its own database cloned from a migrated template (`createTestDatabase()`), so files
  run in parallel and never share state. Template is rebuilt once per run (global setup).
- Fixtures use the reserved `.test` domain and test-only passwords. No production data is ever used outside production.
- The dev seed (`pnpm db:seed`) creates two demo tenants to make isolation visible.

## Coverage priorities (must never regress)

1. Tenant isolation (DB + API), branch scope.
2. Authentication/session security and CSRF.
3. Idempotency and concurrency of state changes (later: issuance, redemption, ledger).
4. Server-authoritative game outcomes and fallback rules.
5. Accessibility of shared components and colour tokens.

Target: ≥ 80 % statement coverage on domain logic packages from Phase 1 (`@vitest/coverage-v8`); coverage is a signal, not a goal.

## Entry and exit criteria

- **PR entry:** acceptance criteria written; tests for new behaviour.
- **PR exit:** CI green (format, lint, typecheck, unit, build, OpenAPI drift, integration, audit, secret scan); reviewer approval.
- **Phase exit:** the phase's testing requirements in the [roadmap](../planning/roadmap.md) are met with evidence; no open P0/P1 defects; zero known critical/high exploitable security defects.

## Game test template (each G01–G18)

Config validation (bounds, required art, odds = 100 % for chance games, fallback rules) · outcome/score validation on the
server · replay/retry returns the same result · abandoned session · invalid/duplicate input · boundary cases from the
catalogue's "distinctive tests" · accessibility alternative · mobile layout · preview never consumes inventory.

## Defect reporting

Bug template in `.github/ISSUE_TEMPLATE/bug_report.md` (include trace id; never include secrets or personal data).
Severity: P0 data loss/security/double spend; P1 core flow broken; P2 degraded; P3 cosmetic.

## Current results

See [progress](../planning/progress.md) for the latest executed run and counts.
