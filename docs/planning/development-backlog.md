# Development backlog

Structure: **phase → epic (EPxx, from plan §12) → story (QB-xxx)**. Every story lists acceptance criteria before work
starts. Status: `todo` · `doing` · `done` (criteria met, tests pass) · `blocked`. Priority: P0 (gate), P1, P2.

Definition of done (plan §12): signed-off acceptance criteria; UI states incl. loading/empty/error/success; tenant
permissions; migrations and API docs; unit/integration/E2E as needed; accessibility; observability; security/privacy
check; feature flag/release plan where relevant; rollback considered; demo-able.

## Phase 0 — Foundations (EP01 + R0 deliverables)

| ID | Story | Pri | Status | Acceptance criteria (summary) | Evidence |
| --- | --- | --- | --- | --- | --- |
| QB-001 | Monorepo, tooling, governance docs | P0 | done | pnpm + Turborepo; strict TS; lint/format; README, AGENTS, CLAUDE, CONTRIBUTING, SECURITY | `pnpm check` passes |
| QB-002 | CI pipeline | P0 | done | Format, lint, typecheck, unit, build, OpenAPI drift, integration on PostgreSQL 16, dependency audit, secret scan | `.github/workflows/ci.yml` (runs on GitHub after push) |
| QB-003 | Architecture docs, ADRs, threat model, test strategy | P0 | done | Documents exist and match the code | `docs/architecture`, `docs/security`, `docs/testing` |
| QB-004 | Product and planning docs | P0 | done | PRD, module register, game catalogue, user flows, roadmap, backlog, RAID, decisions | `docs/product`, `docs/planning` |
| QB-005 | Database foundation with RLS | P0 | done | Given a tenant context, when querying tenant tables, then only that tenant's rows are visible; writes for another tenant fail; composite FKs block cross-tenant links; audit tables append-only; guardrail fails if a tenant table lacks RLS | `packages/db/test/*.int.test.ts` (17 tests) |
| QB-006 | Logging, trace ids, problem details, health | P0 | done | JSON logs with redaction; `X-Request-Id`; RFC 9457 errors; `/health/live` independent of DB, `/health/ready` checks DB | `auth.int.test.ts` (platform basics), telemetry tests |
| QB-007 | Staff authentication and sessions | P0 | done | Generic errors; lockout after 5 failures; HttpOnly/SameSite cookie per client app; CSRF + Origin on writes; idle/absolute expiry; logout revokes; tokens hashed | `auth.int.test.ts` |
| QB-008 | Platform tenant onboarding and suspension | P0 | done | Create tenant + owner invitation atomically and idempotently; duplicate slug 409; suspend/reactivate with reason; platform + tenant audit; support role read-only | `admin.int.test.ts` |
| QB-009 | Invitations | P0 | done | Single-use, 7-day expiry, revocable; masked preview; new user creates account; existing user must sign in; concurrent accepts → one success; cross-tenant locations rejected | `team.int.test.ts` |
| QB-010 | Member management | P0 | done | Role/scope/status changes apply next request; last owner protected; scope needs ≥ 1 active location | `team.int.test.ts`, `tenancy.int.test.ts` |
| QB-011 | Audit log and outbox events | P0 | done | Business change, audit event and outbox event commit atomically; audit metadata has no e-mail/PII | `locations.int.test.ts`, `team.int.test.ts` |
| QB-012 | Idempotency keys and optimistic concurrency | P0 | done | Missing key 400; retry replays same response with `Idempotent-Replayed`; reused key with other payload 422; concurrent duplicates create one record; failed attempts not stored; If-Match 428/412 | `locations.int.test.ts` |
| QB-013 | Outbox worker | P0 | done | SKIP LOCKED claims; retries with back-off; dead-letter after max attempts; parallel workers never double-process; stale locks reclaimed | `apps/worker/test` (5 tests) |
| QB-014 | Game SDK prototype + G01 rules | P0 | done | CSPRNG integer weights; declared fallback on exhausted stock, never re-roll; odds total 100 %; odds disclosed, prize ids hidden; registry rejects duplicates | `packages/game-sdk/test`, `packages/games/test` (18 tests) |
| QB-015 | Design system | P0 | done | Tokens with AA contrast enforced by tests; accessible components (axe clean); Tamil-capable font | `packages/ui/test` (28 tests) |
| QB-016 | Five web app shells | P0 | done | Dashboard (sign-in, tenant picker, overview, locations, team, invite), admin (tenants, detail, audit), staff (branches), customer (landing, PWA manifest), agency (Phase 4 notice); all build | `next build` ×5; screenshots in progress report |
| QB-017 | Local setup and dev seed | P1 | done | `compose.yaml`; `db:bootstrap`/`db:migrate`/`db:seed` idempotent; no committed passwords | Verified locally (Docker itself not available in build sandbox) |
| QB-018 | OpenAPI generation | P1 | done | Generated from contracts; CI fails if stale | `pnpm openapi:check` |
| QB-019 | Phase 0 gate review | P0 | todo | Owner approves scope, UX direction, architecture/test plan | — |
| QB-020 | Container images + environment plan | P1 | blocked | Dockerfiles for api/worker/web; staging/prod topology; blocked on hosting decision (DEP-02) | — |

## Phase 1 — MVP / pilot

First sprint goal (plan §12): **tenant-scoped vertical skeleton and a demo Spin & Win campaign with simulated stock, no
real reward issuance.** The next sprint hardens transactions and staff redemption before more games.

Sprint 1 status (PR #2): QB-104, QB-108, QB-109, QB-110 done in demo scope; QB-105, QB-106, QB-107, QB-111 partial;
details and what is missing are in `current-sprint.md`.

### EP02 Builder and brand
| ID | Story | Pri | Acceptance criteria |
| --- | --- | --- | --- |
| QB-101 | Themes and assets (M02) | P1 | Given a theme, when previewed and published, then renderings match; uploads are type/size-checked, private per tenant; colours failing AA are rejected or corrected |

QB-101 progress (PR #3): seven wheel styles, including merchant brand colours (corrected to stay readable), a shine
level, celebration effects, a style page and a phone preview that renders the same screen customers see (ADR 0014). Not
started: asset uploads.
| QB-102 | Experience drafts and versions (M03 linear) | P0 | Typed nodes with schema validation; `PATCH draft` needs `If-Match`; publish freezes an immutable version; rollback creates a new version from an old one |
| QB-103 | Review-link independence rule | P0 | Given a flow, when a condition references rating/game/reward before a review-link node, then publish fails with a clear error |

### EP03 Campaign and QR
| ID | Story | Pri | Acceptance criteria |
| --- | --- | --- | --- |
| QB-104 | Campaign lifecycle and schedule (M04) | P0 | States draft→scheduled/published→live→paused/ended→archived; start/end enforced at request time in the location time zone (DST-safe); pause blocks new sessions; emergency stop audited. Phase (scheduled/live/ended by the server clock) and the end-time rules done on the server (D-045); date screens wait for mockup approval; archive, versions and rollback still to come |
| QB-105 | Participation rules | P0 | Per customer/device/day limits enforced in the session transaction with unique constraints |
| QB-106 | QR codes and resolver (M05) | P0 | Opaque high-entropy codes per location/table; `/q/{code}` resolves via a narrow definer function; destination changeable; SVG/PNG export; disabled codes show a friendly page |

### EP04 Engine
| ID | Story | Pri | Acceptance criteria |
| --- | --- | --- | --- |
| QB-107 | Customer identity and guest sessions (M01) | P0 | Tenant-scoped customers; guest pseudonym linked only after verification; consent events append-only |
| QB-108 | Game sessions | P0 | Server-created opaque session pinned to campaign version; resume after reload; expiry; forged scope rejected |
| QB-109 | Outcome service + simulated stock (G01 demo) | P0 | Completion is idempotent (same key → same result); exactly one outcome per session (unique constraint); demo mode never issues real rewards |
| QB-110 | Spin & Win renderer | P0 | Wheel animates to the server's slice; keyboard/screen-reader accessible; reduced motion; odds visible in terms |

### EP05 Rewards and staff
| ID | Story | Pri | Acceptance criteria |
| --- | --- | --- | --- |
| QB-111 | Reward engine (M07) | P0 | Prize pools, inventory, budget ledger; conditional UPDATE/row locks; 100 parallel completions on the last unit issue exactly one; reservations expire and release stock. Budget ledger and the 100-play test done on the server (D-043); the budget screens are approved and built (D-044); reservations come with the claim step (QB-129/QB-130) |
| QB-112 | Vouchers and claim | P0 | High-entropy opaque voucher tokens; claim into verified wallet where required. *Done in demo scope (PR #4, ADR 0015): issue, show, cancel (D-032). Claim waits for the join options (QB-129)* |
| QB-113 | Staff redemption (M08) | P0 | Validate shows minimal preview at authorised branches only; redeem atomic with idempotency; replay → "already redeemed"; cashier cannot change value; void requires approval and is audited; reconciliation export. *Done (PR #4): check, redeem, approved undos (counter and dashboard), cancel, rewards report and audited downloads for finance (D-031, D-032). Not yet: alerts on unusual undo counts* |
| QB-114 | G02 Scratch & Win and G04 Mystery Box | P1 | Same engine, no new reward code; plan's distinctive tests pass. *Done in demo scope (PR #5, D-037 to D-039): rules, settings checks, play, vouchers and stock for both games; the customer screens, the game picker and each game's settings built from the approved mockups* |

### EP06 Feedback and forms
| ID | Story | Pri | Acceptance criteria |
| --- | --- | --- | --- |
| QB-115 | Private feedback inbox (M09) | P1 | Ratings/NPS/comments by campaign/branch; neutral review link shown identically to all. Done (D-041, D-042), in PR #6 |
| QB-116 | Form studio basics (M10) | P1 | Field types, validation, versioned submissions with schema snapshot, explicit separate consent, export, spam controls |

### EP07 Analytics and pilot
| ID | Story | Pri | Acceptance criteria |
| --- | --- | --- | --- |
| QB-117 | Event schema + funnel (M15) | P1 | Standard events with unique id/schema version/trace id; preview and bots excluded; deduplicated counts; numerator/denominator visible |
| QB-118 | Manual entitlements (M16 R1) | P1 | Platform admin sets plan limits; limits enforced on create; status never erases customer rewards |

### Security and platform hardening (Phase 1 gate items)
| ID | Story | Pri | Acceptance criteria |
| --- | --- | --- | --- |
| QB-119 | MFA (TOTP) for owners/admins/finance/platform staff | P0 | Enrolment with recovery codes; step-up on sign-in; sessions record `mfa_verified_at`; privileged routes require it *Not now: the owner chose password-only sign-in (D-040).* |
| QB-120 | E-mail adapter + invitation e-mails | P1 | Provider-agnostic SMTP adapter via outbox; Mailpit locally; provider chosen by owner |
| QB-121 | Distributed rate limiting (Redis) before public endpoints | P0 | Limits shared across instances; per-IP and per-session buckets on public routes |
| QB-122 | Nonce-based CSP for web apps | P1 | No `'unsafe-inline'` scripts in production |
| QB-123 | Playwright E2E in CI | P0 | Critical journeys automated in CI |
| QB-124 | Node 24 LTS upgrade | P1 | CI and runtime on Node 24; all tests green |
| QB-125 | Support access grants (GAP-11) | P1 | Owner grants time-boxed support access; every read audited |
| QB-126 | Backups/PITR, restore drill, monitoring, alerts | P0 | Restore drill evidence meets RPO/RTO targets (after hosting decision) |
| QB-127 | Password reset and e-mail verification | P1 | Single-use expiring tokens; no account enumeration |
| QB-128 | Breached-password screening | P2 | k-anonymity or bundled list check at password set |
| QB-129 | How customers join a campaign (D-034) | P0 | Each campaign chooses: open (no details), WhatsApp code, SMS code or e-mail code; code options limit one spin per number or address per day; open stays one spin per phone per day. *Owner decision 27 Dec; mockup sent for approval; code options need providers (WhatsApp Business account, DLT registration for SMS, an e-mail service)* *Set aside by the owner on 27 Dec (D-036).* |
| QB-130 | Real prizes (go live) | P0 | A campaign can switch from practice (demo) to real prizes, in open mode or with a code option; vouchers say nothing about practice; prize stock and the report count real handovers; safeguards shown before going live. *Waits for the QB-129 screens' approval* *Set aside by the owner on 27 Dec (D-036).* |

## Phase 2 — Loyalty, CRM, skill games (EP08)

QB-2xx stories to be detailed at the Phase 1 gate: CRM profiles/timeline/segments/merge (M11), ledger and wallet (M12),
referrals (M13), cohorts (M15), conditional experiences (M03 R2), feedback issue workflow (M09 R2), form logic/webhooks
(M10 R2), games G03 Memory, G05 Quiz, G06 Daily Streaks.

## Phase 3 — Expansion and monetisation (EP09, EP10)

Games G07–G18 in batches (promotional G07/G12/G13 subject to approval; puzzles G09/G10/G16; skill G08/G11/G14/G15/G17/G18);
marketing automation (M14); automated billing (M16); integrations incl. Qdots (M17); scheduled reports (M15); templates;
regional controls.

## Phase 4 — Intelligence and enterprise (EP11)

AI studio (M18), agency and white label (M19), custom domains, advanced analytics, enterprise controls, localisation.

## Technical debt register

| ID | Item | Why it exists | Plan |
| --- | --- | --- | --- |
| TD-01 | Node 22 runtime (maintenance ends Apr 2027) | Build environment ships Node 22 | QB-124 before production |
| TD-02 | `'unsafe-inline'` scripts in web CSP | Next.js hydration without nonces | QB-122 |
| TD-03 | In-memory rate limiting (per instance) | No Redis in Phase 0 | QB-121 before public endpoints |
| TD-04 | ESLint 9 (deprecated) | jsx-a11y plugin not yet on ESLint 10 | Upgrade when supported |
| TD-05 | GitHub Actions pinned by tag, not SHA | SHAs not resolvable offline | Pin SHAs once repo exists (Dependabot keeps them fresh) |
| TD-06 | No MFA yet for privileged roles | The owner chose password-only sign-in for now (D-040) | QB-119, when the owner asks for it; risk accepted (R-15) |
| TD-07 | Client-rendered dashboard pages | Fast to build; fine for authenticated SaaS | Revisit for performance budgets in Phase 1 |
| TD-08 | Docker images not yet written/tested | No Docker daemon in the build sandbox; hosting undecided | QB-020 |
