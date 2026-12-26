# Current sprint

## Sprint 0 — Phase 0 foundations (26 Dec 2026 – 8 Jan 2027)

**Goal:** a reviewed foundation that every later module builds on: repository, docs, CI, database with tenant isolation,
authentication, RBAC with branch scope, invitations, audit, outbox, design system, app shells and the game-engine SDK.

| Story | Status | Notes |
| --- | --- | --- |
| QB-001 Monorepo, tooling, governance | done (local) | Push waits for the GitHub repo (I-01) |
| QB-002 CI pipeline | done (local) | First GitHub run after push |
| QB-003 Architecture, ADRs, threat model, test strategy | done | |
| QB-004 Product and planning docs | done | |
| QB-005 Database foundation with RLS | done | 17 DB integration tests |
| QB-006 Logging, trace ids, problem details, health | done | |
| QB-007 Staff authentication and sessions | done | MFA is Phase 1 (QB-119) |
| QB-008 Tenant onboarding and suspension | done | |
| QB-009 Invitations | done | Link shown once until e-mail provider exists |
| QB-010 Member management | done | |
| QB-011 Audit log and outbox events | done | |
| QB-012 Idempotency and optimistic concurrency | done | |
| QB-013 Outbox worker | done | |
| QB-014 Game SDK + G01 rules | done | Runtime/UI in Phase 1 |
| QB-015 Design system | done | |
| QB-016 Five app shells | done | |
| QB-017 Local setup and seed | done | Docker not runnable in build sandbox |
| QB-018 OpenAPI generation | done | |
| QB-019 Phase 0 gate review | **todo — owner** | Review PR, approve scope/UX/architecture |
| QB-020 Container images + environment plan | **blocked** | Needs hosting decision (DEP-02) |

**Blockers:** Claude GitHub App access to `Nexus30-Sudo/qbuzz` (I-01); hosting decision for QB-020.

## Next sprint (proposed) — Sprint 1, Phase 1 start

Goal from the plan: **tenant-scoped vertical skeleton and a demo Spin & Win campaign with simulated stock, no real reward
issuance.** Candidate stories: QB-102 experiences, QB-104 campaign lifecycle, QB-105 participation rules, QB-106 QR codes,
QB-107 customer identity/guest sessions, QB-108 game sessions, QB-109 outcome service with simulated stock, QB-110 Spin &
Win renderer, QB-123 Playwright E2E, QB-119 MFA. Confirm with the owner at the Phase 0 gate.
