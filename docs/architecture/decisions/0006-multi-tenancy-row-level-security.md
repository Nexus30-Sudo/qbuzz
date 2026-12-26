# ADR-0006: Shared-schema multi-tenancy with row-level security as defense in depth

- Status: Accepted · Date: 2026-12-26

## Context
Cross-tenant leakage is the top threat (plan §10). The plan asks for tenant_id on all tenant-owned rows, composite keys
and "explicit scoping and defense-in-depth PostgreSQL row-level security".

## Decision
1. Every tenant-owned table has `tenant_id`, a `UNIQUE (tenant_id, id)` and composite foreign keys to other tenant rows.
2. **RLS** on every tenant-owned table: policy `tenant_isolation` with `tenant_id = app.current_tenant_id()` for
   `USING` and `WITH CHECK`. `memberships`/`membership_locations` also allow a user to read their own rows
   (`member_self_read`) for the tenant switcher.
3. Two database roles: `qbuzz_owner` owns objects and runs migrations; `qbuzz_app` (API/worker) is not an owner, has
   no `BYPASSRLS`, and has no UPDATE/DELETE on audit tables. No table uses `FORCE ROW LEVEL SECURITY`.
4. Each request runs in one transaction that sets `app.tenant_id`/`app.user_id` with `set_config(..., true)`
   (transaction-local; verified not to leak across pooled connections).
5. Services **also** filter by `tenant_id` explicitly.
6. Lookups that must happen before a tenant is known (invitation tokens; later QR codes) use narrow `SECURITY DEFINER`
   functions that return ids only.
7. A guardrail test fails CI if any table with `tenant_id` lacks RLS and a `tenant_isolation` policy.
8. Platform tables (users, sessions, tenants, platform audit, idempotency, outbox) have no tenant RLS; access is enforced
   in the API. Workers set the tenant context per event.

## Consequences
A bug in one layer does not leak data on its own. Small cost: one extra `set_config` per transaction.

## Alternatives
Schema-per-tenant or database-per-tenant (operational overhead, migrations × tenants); application-only filtering (single point of failure).
