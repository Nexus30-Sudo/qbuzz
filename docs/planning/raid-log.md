# RAID log — risks, assumptions, issues, dependencies

Updated: 27 Dec 2026. Probability/impact: H/M/L. Review at every phase gate.

## Risks

| ID | Risk | P | I | Mitigation | Owner | Status |
| --- | --- | --- | --- | --- | --- | --- |
| R-01 | **Name conflict:** "Qbuzz" is the name of an established Dutch public-transport operator (qbuzz.nl). Different industry, but trademark/domain/app-store conflicts are possible. | M | M | Trademark search in India (classes 9, 35, 42) and target markets; secure domains before public launch; keep the name configurable in UI code. | Product owner | Open |
| R-02 | **Scope vs capacity:** 20 modules, 18 games and 5 interfaces were sized for 5–7 people over ~44 weeks; delivery capacity is smaller. | H | H | Strict phase gates; vertical slices; shared engine so games are cheap to add; report honestly per phase. | Owner + eng lead | Open |
| R-03 | **Promotional-game legality** differs by state/region; slot-style G07 is the most sensitive. | M | H | Free-to-play only, no purchase requirement, per-jurisdiction kill switch, counsel review before launch. | Product + counsel | Open |
| R-04 | **Fraud and abuse:** bots, repeated plays, coupon sharing, forged scores, staff abuse. | H | H | Server-authoritative outcomes (built into SDK), per-customer caps, OTP for value rewards, rate limits, audited staff actions, anomaly alerts (Phase 1). | Eng lead | Partly mitigated (SDK, rate limits, audit) |
| R-05 | **Double issuance / double redemption** under concurrency. | M | H | DB constraints + row locks + idempotency keys (pattern proven in Phase 0 tests); dedicated concurrency tests in Phase 1. | Eng lead | Pattern in place |
| R-06 | **Cross-tenant data leakage.** | L | H | RLS on every tenant table, explicit tenant filters, composite FKs, guardrail test, 404 for non-members; independent security review before pilot. | Eng lead | Mitigated in Phase 0 (tests) |
| R-07 | **SMS/WhatsApp onboarding delays** (DLT, Meta approval) block OTP. | M | M | Start paperwork now; e-mail OTP first. | Product owner | Open |
| R-08 | **DPDP obligations** apply from May 2027, close to launch. | M | H | Consent/notice/retention built in Phases 1–2; counsel review. | Product + counsel | Open |
| R-09 | **Low-end phone performance** for animated games. | M | M | CSS/Canvas, no heavy game engine, performance budget, real-device tests. | Eng | Open |
| R-10 | **Single-agent continuity:** most code written by AI agents across sessions. | M | M | Handoff doc, AGENTS.md, ADRs, contract tests, PR reviews by owner. | Eng lead | Mitigated |
| R-11 | **Unreviewed code reaching main** (GitHub branch protection for private repos requires a paid plan: Pro, Team or Enterprise). | M | M | PR workflow by convention; owner reviews and merges; CI must pass. If the plan allows, the owner enables branch protection with the settings in `CONTRIBUTING.md` (Claude sessions cannot change it). | Owner | Open |
| R-12 | **Infrastructure cost overrun** once hosting is chosen. | L | M | No paid resources without approval; cost estimate per environment before provisioning. | Owner | Open |
| R-13 | **Dependency churn** (very new majors: Next 16, NestJS 12, Vitest 5, TS 6). | M | L | Pinned versions via pnpm catalog, Dependabot, CI on every PR. | Eng | Open |
| R-14 | **Daily play limit is per device cookie**, so clearing cookies gives another spin. | M | L (demo) / M (real prizes in open mode) | Per-IP limits now. The owner chose to allow real prizes in open mode for QR codes at the billing counter, where staff see who plays (D-034); a campaign can instead ask for a WhatsApp, SMS or e-mail code (one spin per number or address). Each voucher works once, only at the business's counters, and a shared code can be cancelled. Prize stock limits still apply. | Owner + Tech lead | Open (owner accepted for open mode) |
| R-15 | **Password-only sign-in** for owners, admins and finance (no authenticator codes): a stolen or guessed password gives full access to that business's dashboard. | L | H | 12-character minimum, argon2id, lockout with back-off, per-address limits, audit log of sign-ins and changes; revisit MFA (QB-119) before large or many real businesses. | Owner | Accepted (D-040) |

## Assumptions (to confirm)

| ID | Assumption | Confirm by |
| --- | --- | --- |
| A-01 | India-first pilot, INR, Asia/Kolkata defaults, English + Tamil-ready UI. | Phase 1 start |
| A-02 | Business subscriptions only; customers never pay to play. | Phase 1 start |
| A-03 | Web/PWA only until a Phase 2 review; no native apps. The counter installs from the browser (D-033). | Phase 2 review |
| A-04 | Online redemption only (no offline double-spend promise). | Phase 1 |
| A-05 | Pilot scale: ~50 tenants, ~300 locations, 30 scans/sec bursts (GAP-06). | Phase 1 load test |
| A-06 | Invitation links are delivered manually by the inviter until an e-mail provider is approved. | Phase 1 |
| A-07 | Owners only manage team membership (plan §2), admins do not. | After pilot feedback |

## Issues

| ID | Issue | Impact | Next step | Status |
| --- | --- | --- | --- | --- |
| I-01 | GitHub repository and push access. | Code could not be pushed; CI could not run on GitHub. | Owner created `Nexus30-Sudo/qbuzz` and gave the Claude GitHub App access (26 Dec 2026). Code pushed, PR #1 open, CI green. | Resolved |
| I-02 | Docker daemon is not available in the build sandbox. | `compose.yaml` validated with `docker compose config` but containers were not started here. | First run on a developer machine or in CI. | Open |
| I-03 | ESLint 9 is deprecated; eslint-plugin-jsx-a11y does not support ESLint 10 yet. | Tooling upgrade blocked. | Track as TD-04. | Open |
| I-04 | The database pool had no `error` listener, so a connection closed by the server (restart, failover) would have stopped the API or worker. Seen once as an uncaught error when tests dropped their databases. | A database restart in production would have taken the API down. | Fixed in PR #5: the pool always listens and the apps log a warning; a database test proves it. | Closed |

## Dependencies

See [gap analysis §2](../product/gap-analysis.md#2-external-dependencies) (DEP-01 … DEP-09).
