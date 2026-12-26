# System architecture

Status: Phase 0 (implemented parts marked ✅). Decisions: [ADRs](decisions/README.md).

## 1. Context

```mermaid
flowchart LR
  Customer((Customer\nphone browser)) -->|QR / link| CApp[Customer PWA]
  Staff((Cashier /\nbranch manager)) --> SApp[Staff portal]
  Biz((Owner, marketer,\nanalyst, finance)) --> DApp[Business dashboard]
  Ops((Platform staff)) --> AApp[Platform admin]
  Agency((Agency)) --> GApp[Agency portal]
  CApp & SApp & DApp & AApp & GApp -->|HTTPS, same-origin /api| API[QBUZZ API]
  API --> PG[(PostgreSQL)]
  Worker[Worker] --> PG
  Worker -.Phase 1+.-> Providers[[E-mail / SMS / WhatsApp,\nPOS, payments, Qdots]]
  API -.Phase 1+.-> S3[(Object storage + CDN)]
```

## 2. Containers

| Container | Tech | Responsibility | Status |
| --- | --- | --- | --- |
| `apps/api` | NestJS 12 (Express 5), Node 22 | REST `/v1` API, authN/Z, tenancy, business modules, audit, outbox writes | ✅ foundation |
| `apps/worker` | Node 22 | Outbox dispatcher (SKIP LOCKED, retry, dead-letter); later jobs/notifications/projections | ✅ dispatcher |
| `apps/dashboard` | Next.js 16 | Business dashboard | ✅ sign-in, tenants, overview, locations, team, invitations |
| `apps/admin` | Next.js 16 | Platform super admin | ✅ sign-in, tenants, suspension, audit |
| `apps/staff` | Next.js 16 | Staff & redemption portal (mobile-first) | ✅ sign-in, branches (redemption in Phase 1) |
| `apps/customer` | Next.js 16 | Customer web app / PWA | ✅ landing + manifest (campaigns in Phase 1) |
| `apps/agency` | Next.js 16 | Agency & reseller portal | Phase 4 notice page |
| PostgreSQL 16 | — | Authoritative store, RLS, outbox, audit, idempotency | ✅ |
| Redis | — | Distributed rate limits/cache (when justified) | Phase 1 |
| Object storage + CDN | S3-compatible | Brand assets, exports | Phase 1 |

## 3. Shared packages

| Package | Purpose |
| --- | --- |
| `@qbuzz/contracts` | Zod schemas, route registry, permission matrix, cursors, OpenAPI generator (browser-safe) |
| `@qbuzz/db` | Drizzle schema, SQL migrations, roles, RLS context helpers, bootstrap/migrate/seed, test helpers |
| `@qbuzz/auth` | argon2id hashing, password policy, opaque tokens, CSRF tokens (server-only) |
| `@qbuzz/telemetry` | pino logger with redaction, trace ids |
| `@qbuzz/game-sdk` | Game definition contract, registry, CSPRNG/seeded RNG, weighted draw, chance-outcome policy |
| `@qbuzz/games` | Game modules (G01 rules) and the 18-entry catalogue |
| `@qbuzz/ui` | Design tokens, Tailwind v4 theme, components, browser API client, session provider |
| `@qbuzz/config` | Shared tsconfig presets |

## 4. Request lifecycle (API)

```mermaid
sequenceDiagram
  participant B as Browser (app origin)
  participant N as Next.js app
  participant A as API
  participant G as AuthGuard
  participant I as ApiInterceptor
  participant DB as PostgreSQL
  B->>N: /api/v1/... (cookie, X-QBuzz-Client, X-CSRF-Token)
  N->>A: proxy (rewrite)
  A->>A: trace id, helmet, cookie parser, JSON limit 100 kB
  A->>A: ThrottlerGuard (per-IP limits)
  A->>G: contract → client → session → Origin/CSRF → platform/tenant permission → branch scope
  G->>DB: session + membership lookups (user context)
  A->>I: validate params/query/body (422)
  I->>DB: BEGIN; set_config(app.tenant_id, app.user_id)
  I->>DB: idempotency claim (if required)
  I->>A: handler (services use RequestContext.tx())
  A->>DB: business writes + audit + outbox
  I->>I: serialise through response schema
  I->>DB: store idempotent response; COMMIT
  A-->>B: JSON or problem+json (with traceId)
```

Key properties: deny by default (no contract → 403); one transaction per request; read-only transactions for GET;
response whitelisting; trace id in logs, audit rows and error bodies.

## 5. Module map (API)

| Module (code) | Plan module | Phase 0 scope |
| --- | --- | --- |
| `modules/auth` | M01 | Login, session, logout |
| `modules/admin` | M01, M20 | Tenant onboarding, suspension, platform audit |
| `modules/tenant` | M01 | Tenant profile, locations, tenant audit |
| `modules/team` | M01 | Members, invitations, acceptance |
| `core/*` | M20 | Guard, interceptor, sessions, idempotency, audit/outbox |
| `modules/health`, `openapi` | M20 | Probes, generated docs |
| Phase 1+ | M02–M19 | brand, experiences, campaigns, qr, games, rewards, redemptions, feedback, forms, analytics, billing … |

## 6. Cross-cutting concerns

- **Tenancy:** [ADR-0006](decisions/0006-multi-tenancy-row-level-security.md) — RLS + explicit filters + composite FKs.
- **Security:** [threat model](../security/threat-model.md); sessions/CSRF ([ADR-0007](decisions/0007-authentication-and-sessions.md)); helmet; `Cache-Control: no-store`; web CSP and frame denial.
- **Consistency:** unit of work per request; idempotency keys; `If-Match`; DB constraints for invariants; outbox for side effects.
- **Observability:** JSON logs (pino) with redaction and trace ids; health/readiness probes. Metrics, tracing (OpenTelemetry) and alerting arrive with hosting (Phase 1).
- **Configuration:** environment variables validated with Zod at start-up; production refuses insecure settings (e.g. `COOKIE_SECURE=false`, missing `APP_ORIGINS`, local default DB passwords).
- **Accessibility & localisation:** design tokens with tested contrast; Tamil-capable fonts; tenant locale and time zone.

## 7. Deployment topology (proposed, pending hosting decision)

```mermaid
flowchart TB
  CDN[CDN / WAF] --> LB[Load balancer, TLS]
  LB --> Web[Web apps ×5\n(Next.js standalone containers)]
  LB --> APIc[API containers ×N]
  Web -->|/api| APIc
  APIc --> PGm[(Managed PostgreSQL\nPITR, read replica later)]
  Wk[Worker containers ×M] --> PGm
  APIc -.-> R[(Redis, Phase 1)]
  APIc -.-> OS[(Object storage)]
```

Separate dev/staging/production with separate databases, storage and provider accounts (plan §13). The admin app should
be reachable only through an allow-listed network path or SSO proxy. See [deployment guide](../deployment/deployment-guide.md).

## 8. Stack evaluation

See [gap analysis §4](../product/gap-analysis.md#4-technical-stack-evaluation-summary): the proposed stack is kept, with
documented refinements (TypeScript 6, Drizzle, Zod contracts, PostgreSQL outbox, Node 24 upgrade before production).
