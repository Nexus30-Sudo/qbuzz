# Progress log

Newest first. Every entry states what was verified and how.

## 2026-12-26 — Phase 0 foundations built (Sprint 0)

**Summary:** Phase 0 / EP01 foundations are implemented and pass all checks locally. Not yet on GitHub: the repository
does not exist yet (I-01); the owner has been asked to create it.

### Delivered

- Product and planning docs: master plan transcription, PRD, module register (20), game catalogue (18), user flows, gap
  analysis (18 gaps, 9 dependencies), roadmap with phase gates, backlog (Phase 0 done/blocked; Phase 1 stories with
  acceptance criteria), RAID and decision logs.
- Architecture: system architecture, database schema, API contracts + generated OpenAPI (19 paths, 23 operations),
  12 ADRs, threat model, test strategy, deployment guide, hand-off notes.
- Code: see [CHANGELOG](../../CHANGELOG.md) — 13 workspace packages (7 apps, 6 libraries + shared config).

### Verification (automated runs on 26 Dec 2026, Node 22.24, PostgreSQL 16.16)

| Check | Result |
| --- | --- |
| `pnpm format:check` | pass |
| `pnpm lint` (type-aware, whole monorepo) | pass, 0 warnings |
| `turbo run typecheck test build` (13 packages, 36 tasks) | pass |
| Unit tests | **80 passed**: contracts 22, auth 10, telemetry 2, game-sdk 9, games 9, ui 28 |
| Integration tests (real PostgreSQL) | **71 passed**: db 17, worker 5, api 49 |
| `pnpm openapi:check` | up to date |
| `pnpm audit --prod --audit-level high` | no known vulnerabilities |
| `next build` ×5 apps | pass |
| API smoke run (built `dist/main.js`, seeded DB) | health, login, tenant-scoped locations OK |
| `pnpm dev` smoke run | API + 5 web apps respond |
| Browser walkthrough (headless Chrome, desktop + mobile) | sign-in (incl. error), overview, add location, invite cashier, accept invitation as new user, staff portal shows only assigned branch, admin creates tenant, audit log, customer landing — screenshots in `docs/design/phase-0/` |

Found and fixed during verification: a role dropdown whose accessible name included every option (now `aria-label`);
test-only RLS context mistake; Next.js Turbopack needing extensionless imports in the UI package; React effect rules.

### Not done / not verified

- Push to GitHub, GitHub-hosted CI run, PR, branch protection — waiting for the repository (I-01).
- Docker containers not started (no Docker daemon in the build sandbox); `compose.yaml` syntax validated only.
- No Dockerfiles, staging or production (needs hosting decision and approval).
- MFA, customer OTP, e-mail delivery — Phase 1.
- No independent security review or load test yet (Phase 1 gate items).

### Next

Owner: create the repo and review the Phase 0 PR (gate QB-019). Engineering: push, run CI on GitHub, then Sprint 1
(Spin & Win demo campaign with simulated stock).
