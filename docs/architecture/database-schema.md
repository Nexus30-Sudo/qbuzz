# Database schema

Source of truth: [`packages/db/src/schema`](../../packages/db/src/schema) and the SQL in
[`packages/db/migrations`](../../packages/db/migrations). Decisions: [ADR-0005](decisions/0005-postgresql-drizzle-migrations.md),
[ADR-0006](decisions/0006-multi-tenancy-row-level-security.md).

## Conventions

- Identifiers: `uuid` primary keys (UUIDv7 generated in the app). Public tokens (sessions, invitations, later vouchers and
  QR codes) are separate 256-bit random values stored as SHA-256 hashes — never ids.
- Time: `timestamptz` in UTC; location/tenant time zones stored separately (`timezone` columns).
- Tenant-owned tables: `tenant_id NOT NULL`, `UNIQUE (tenant_id, id)`, composite FKs `(tenant_id, x_id)`, RLS policy
  `tenant_isolation`. Explicit `tenant_id` filters in every query as well.
- Enumerations: `text` + `CHECK` constraints (generated from the TypeScript constants).
- Optimistic concurrency: `version integer` on editable aggregates (locations, memberships).
- Append-only: audit tables (privileges revoked + trigger).
- E-mails stored lower-case (`CHECK (email = lower(email))`).

## Roles

| Role | Used by | Notes |
| --- | --- | --- |
| `qbuzz_owner` | `pnpm db:migrate` | Owns objects; not subject to RLS (no FORCE) |
| `qbuzz_app` | API, worker, seed | No superuser/BYPASSRLS/CREATEROLE; not an owner; SELECT/INSERT/UPDATE/DELETE except audit UPDATE/DELETE |

Created idempotently by `pnpm db:bootstrap` (superuser/admin connection).

## Phase 0 tables (implemented)

```mermaid
erDiagram
  users ||--o| platform_staff : "may be"
  users ||--o{ sessions : has
  users ||--o{ memberships : has
  tenants ||--o{ memberships : has
  tenants ||--o{ locations : has
  tenants ||--o{ invitations : has
  tenants ||--o{ audit_events : logs
  memberships ||--o{ membership_locations : "scoped to"
  locations ||--o{ membership_locations : ""
  invitations ||--o{ invitation_locations : "scoped to"
  locations ||--o{ invitation_locations : ""
```

| Table | Scope | Purpose / key constraints |
| --- | --- | --- |
| `users` | platform | Staff identities; unique lower-case e-mail; argon2id hash; status; failed-login counter and `locked_until` |
| `platform_staff` | platform | One platform role per user (CHECK on role list) |
| `sessions` | platform | Hashed token (unique), client app, absolute + idle expiry, revocation, IP, user agent, `mfa_verified_at` |
| `tenants` | platform | Business accounts; unique slug (format CHECK); status; country/locale/time zone/currency |
| `platform_audit_events` | platform | Append-only platform staff actions |
| `idempotency_records` | platform | Unique `(scope, idempotency_key)`; request hash; stored response; 24 h expiry |
| `outbox_events` | platform | Event type, aggregate, payload, attempts, lock, processed/dead-lettered; partial index on pending |
| `locations` | tenant | Unique `(tenant_id, code)`; time zone; address; status; version |
| `memberships` | tenant | Unique `(tenant_id, user_id)`; role CHECK; status; `all_locations`; version |
| `membership_locations` | tenant | Branch scope; composite FKs to memberships and locations |
| `invitations` | tenant | Hashed token (unique); expiry; accepted/revoked (mutually exclusive); one pending invitation per e-mail per tenant (partial unique index) |
| `invitation_locations` | tenant | Branch scope for the invitation; composite FKs |
| `audit_events` | tenant | Append-only tenant audit (actor, action, target, location, metadata without PII, IP, UA, trace id) |

### RLS policies

| Table | Policies |
| --- | --- |
| locations, invitations, invitation_locations, audit_events | `tenant_isolation` (USING + WITH CHECK `tenant_id = app.current_tenant_id()`) |
| memberships | `tenant_isolation`; `member_self_read` (SELECT where `user_id = app.current_user_id()`) |
| membership_locations | `tenant_isolation`; `member_self_read` via the owning membership |

Helper functions in schema `app`: `current_tenant_id()`, `current_user_id()`, `reject_mutation()` (append-only trigger),
`find_invitation_by_token(bytea)` (SECURITY DEFINER, returns ids only).

### Tested invariants (Phase 0)

No rows without context; only current tenant visible; cross-tenant insert/update/move rejected; self-read of memberships
only for the user; context does not leak across pooled transactions; audit append-only even for the owner; composite FKs
block cross-tenant links; guardrail: every `tenant_id` table has RLS + policy; app role cannot bypass RLS, own tables,
create tables or read the migrations journal. See `packages/db/test/*.int.test.ts`.

## Phase 1 tables (Sprint 1, implemented)

Migration `0002_campaigns_and_play.sql`. Same conventions: `tenant_id`, RLS `tenant_isolation`, composite FKs.

| Table | Purpose | Key constraints |
| --- | --- | --- |
| `campaigns` | Spin & Win campaign at one location: game config (JSON, validated by the game definition), status `draft/published/paused/ended`, optional window | FK location; `ends_at > starts_at`; `demo_mode` forced true until the reward engine exists |
| `campaign_prizes` | Demo prize pool with simulated stock | `0 <= stock_remaining <= stock_total`; cascade with campaign |
| `qr_codes` | Opaque 128-bit public code per placement | Unique `code`; FK campaign and location; `active/disabled`; version |
| `game_sessions` | One play attempt by a device | **Unique (campaign, device_hash, play_date)** = one play per device per day; `completed_at` set iff completed |
| `game_outcomes` | The server's decision | **Unique session_id** (exactly one outcome); append-only (no UPDATE/DELETE grant + trigger); prize name snapshot; `demo` forced true |

`app.resolve_qr_code(code)` (SECURITY DEFINER) maps a public code to `(qr_code_id, tenant_id)` only; everything else
is read under RLS afterwards (ADR 0013).

Tested in `apps/api/test/campaigns.int.test.ts`: replayed spins return the stored outcome, another device's session is
404, earlier-day sessions are refused, paused/ended campaigns refuse sessions, disabled codes stop resolving, and 12
parallel spins on the last unit of stock produce exactly one winner. The guardrail test covers RLS on every new table
and the append-only grants on `game_outcomes`.

## Planned tables by domain (plan §8)

| Domain | Tables | Phase |
| --- | --- | --- |
| Identity | customers, customer_identities, consent_events (roles/permissions are code, ADR-0008) | 1 |
| Builder | themes, assets, experiences, experience_versions, experience_nodes, transitions, templates | 1 |
| Campaign | campaigns, campaign_versions, eligibility_rules, campaign_channels, qr_links, participation_counters | 1 |
| Games | game_types (registry in code), game_configs, game_sessions, game_actions, game_outcomes, streak_checkins | 1–2 |
| Rewards | prize_pools, prizes, reward_inventory, budget_ledgers, reservations, issued_rewards, coupon_tokens, redemptions, reward_events | 1 |
| Loyalty | loyalty_programs, earning_rules, point_accounts, point_postings, stamp_events, tiers, customer_tiers, referrals | 2 |
| Feedback/forms | form_versions, submissions, form_answers, survey_versions, feedback_entries, support_cases | 1–2 |
| CRM/marketing | customer_tags, segments, segment_memberships, automation_versions, message_templates, message_jobs, deliveries, suppressions | 2–3 |
| Billing | plans, entitlements, subscriptions, invoices, provider_events, usage_counters | 1 (manual) / 3 |
| Integrations | connector_accounts, webhook_endpoints, webhook_events, integration_jobs | 3 |
| Observability | events (analytics), data_requests | 1–2 |

Hard invariants to enforce with constraints (plan §8): unique eligible play per rule/window; ≤ 1 authoritative outcome per
session; unique issuance per outcome/reward rule; reservations/issues/redemptions never exceed stock/budget; unique loyalty
posting per source event; unique webhook provider event; atomic consent history; only published versions publicly reachable.

## Migration workflow

1. Edit the schema in `packages/db/src/schema`.
2. `pnpm db:generate -- --name=<change>` → review the SQL. For RLS/grants/functions: `pnpm --filter @qbuzz/db exec drizzle-kit generate --custom --name=<change>`.
3. New tenant table? Add RLS + `tenant_isolation` policy in the same PR (the guardrail test fails otherwise).
4. Backward-compatible changes only (expand → migrate → contract across releases).
5. `pnpm test:integration` (clones a migrated template database per test file).
