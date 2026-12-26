# ADR-0005: PostgreSQL with Drizzle ORM and committed SQL migrations

- Status: Accepted · Date: 2026-12-26

## Context
PostgreSQL is the authoritative store (plan §7). The domain needs row locks, `SKIP LOCKED`, conditional updates, partial
unique indexes and row-level security. Some ORMs need native engine binaries that cannot be downloaded in restricted CI
or sandboxes.

## Decision
- **Drizzle ORM** (pure TypeScript, SQL-first) with the `node-postgres` driver.
- Schema in `packages/db/src/schema`; `drizzle-kit generate` produces SQL migrations that are reviewed and committed.
  RLS policies, grants, triggers and functions live in hand-written custom migrations.
- Migrations only — no schema changes outside migrations (plan §7). Apply with `pnpm db:migrate` as the owner role.
- **UUIDv7** ids generated in the application (time-ordered, good index locality, natural keyset pagination).
- PostgreSQL 16 locally and in CI (managed providers offer 16+).

## Consequences
Readable SQL in review; no binaries; explicit control of locking. Drizzle is pre-1.0 (`0.45`) — pinned and covered by tests.

## Alternatives
Prisma (engine binaries, interactive transactions needed for RLS), TypeORM (weaker typing), Kysely (no schema-as-code).
