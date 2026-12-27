# Architecture decision records

| ADR | Title | Status |
| --- | --- | --- |
| [0001](0001-record-architecture-decisions.md) | Record architecture decisions | Accepted |
| [0002](0002-monorepo-pnpm-turborepo.md) | Monorepo with pnpm workspaces and Turborepo | Accepted |
| [0003](0003-modular-monolith.md) | Modular monolith — one API, one worker, five web apps | Accepted |
| [0004](0004-runtime-and-language-versions.md) | Runtime and language versions | Accepted |
| [0005](0005-postgresql-drizzle-migrations.md) | PostgreSQL with Drizzle ORM and committed SQL migrations | Accepted |
| [0006](0006-multi-tenancy-row-level-security.md) | Shared-schema multi-tenancy with row-level security as defense in depth | Accepted |
| [0007](0007-authentication-and-sessions.md) | First-party authentication, per-app sessions and same-origin API access | Accepted |
| [0008](0008-authorization-model.md) | Authorization — fixed role matrix with branch scope, deny by default | Accepted |
| [0009](0009-contract-first-rest-api.md) | Contract-first REST API | Accepted |
| [0010](0010-transactional-outbox-and-worker.md) | Transactional outbox in PostgreSQL, dispatched by a worker | Accepted |
| [0011](0011-game-engine-and-chance-outcomes.md) | Shared game engine contract and chance-outcome policy | Accepted |
| [0012](0012-design-system-and-frontend.md) | Design system and frontend stack | Accepted |
| [0013](0013-public-play-and-stock-locking.md) | Public play: QR resolver, device cookie, natural idempotency and stock locking | Accepted |
| [0014](0014-campaign-appearance.md) | Campaign appearance: wheel styles kept apart from the game | Accepted |
| [0015](0015-vouchers-and-staff-redemption.md) | Vouchers and staff redemption | Accepted |

Template: copy the shortest ADR, increment the number, keep sections Context / Decision / Consequences / Alternatives.
