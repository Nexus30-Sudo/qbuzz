# QBUZZ

Multi-tenant B2B SaaS for **QR-first customer engagement**: branded games, rewards, loyalty, forms and feedback that
customers use from their phone browser — no app install. Businesses build experiences in a no-code builder.

> Status: **Phase 0 — foundations** (see [progress](docs/planning/progress.md)). Not production-ready. Proprietary — all rights reserved.

## What is in this repository

| Path | What |
| --- | --- |
| `apps/api` | NestJS REST API (modular monolith): auth, tenancy, RBAC, locations, team, invitations, audit |
| `apps/worker` | Background worker: transactional-outbox dispatcher |
| `apps/dashboard` | Business dashboard (Next.js) |
| `apps/admin` | Platform super admin console (Next.js) |
| `apps/staff` | Staff and reward-redemption portal (Next.js, mobile-first) |
| `apps/customer` | Customer web app / PWA (Next.js) |
| `apps/agency` | Agency and reseller portal (Phase 4 placeholder) |
| `packages/contracts` | Zod API contracts, route registry, permission matrix, OpenAPI generator |
| `packages/db` | PostgreSQL schema (Drizzle), SQL migrations, row-level security, seed, test helpers |
| `packages/auth` | Password hashing/policy, tokens, CSRF |
| `packages/telemetry` | Structured logging with redaction |
| `packages/game-sdk` | Shared game-engine contract, CSPRNG, outcome policies |
| `packages/games` | Game modules (Spin & Win rules) and the 18-game catalogue |
| `packages/ui` | QBUZZ design system and browser API client |
| `docs/` | Product, planning, architecture, security, testing and deployment docs |

## Quick start

Requires Node 22, pnpm 10 and PostgreSQL 16 (Docker or local).

```bash
pnpm install
cp .env.example .env        # set CSRF_SECRET, VOUCHER_CODE_SECRET, SEED_DEFAULT_PASSWORD
docker compose up -d
set -a; source .env; set +a
pnpm build && pnpm db:bootstrap && pnpm db:migrate && pnpm db:seed
pnpm dev
```

Open the dashboard at http://localhost:3001 and sign in with `owner@demo-cafe.qbuzz.test` and your seed password.
Full instructions: [deployment guide](docs/deployment/deployment-guide.md).

## Checks

```bash
pnpm check              # format, lint, typecheck, unit tests, build
pnpm test:integration   # PostgreSQL-backed tests
```

## Documentation map

- Product: [master plan](docs/product/master-development-plan.md) · [PRD](docs/product/PRD.md) · [modules](docs/product/module-register.md) · [games](docs/product/game-catalog.md) · [user flows](docs/product/user-flows.md) · [gap analysis](docs/product/gap-analysis.md)
- Planning: [roadmap](docs/planning/roadmap.md) · [backlog](docs/planning/development-backlog.md) · [current sprint](docs/planning/current-sprint.md) · [progress](docs/planning/progress.md) · [decisions](docs/planning/decision-log.md) · [RAID](docs/planning/raid-log.md)
- Architecture: [system](docs/architecture/system-architecture.md) · [database](docs/architecture/database-schema.md) · [API](docs/architecture/api-contracts.md) · [ADRs](docs/architecture/decisions/README.md)
- [Threat model](docs/security/threat-model.md) · [Test strategy](docs/testing/test-strategy.md) · [Hand-off](docs/handoff.md) · [Changelog](CHANGELOG.md)

Contributing: [CONTRIBUTING.md](CONTRIBUTING.md). AI agents: read [AGENTS.md](AGENTS.md) first.
