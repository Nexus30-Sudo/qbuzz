# QBUZZ — Product Requirements Document (PRD)

| | |
| --- | --- |
| Version | 0.1 (Phase 0 draft) — 26 Dec 2026 |
| Baseline | [Master Development Plan v1.0](master-development-plan.md) |
| Owner | Product owner (IAP Ventures) |
| Status | Draft for owner review. Requirements are traced to plan sections; changes go through the [decision log](../planning/decision-log.md). |

## 1. Problem and product

Local businesses (cafés, restaurants, retail, salons, event organisers) want repeat visits, first-party customer data and
honest feedback, but app-based loyalty is costly and customers will not install another app. **QBUZZ** is a multi-tenant
B2B SaaS where a business builds branded, QR-first experiences — games, rewards, loyalty, forms and feedback — in a
no-code builder, and customers take part from their phone browser with no installation (plan §1).

## 2. Goals, success measures and non-goals

**Goals:** (1) a merchant publishes a working QR campaign in under 30 minutes without help; (2) customers play and claim
in under a minute on a low-end phone; (3) staff redeem in under 15 seconds with no double spend; (4) merchants see honest,
deduplicated results.

**Success measures** (plan §1; baselines set in the pilot): published campaigns per active business; scan-to-start rate;
start-to-completion rate; verified reward redemption; repeat visits; customer opt-in rate; merchant retention; reward
cost per incremental repeat visit. Never equate scans with unique people; never claim incremental lift without a credible
comparison.

**Non-goals:** paid game entry, wagering, cash-out, purchase-required random draws or monetary-equivalent jackpots; native
apps before a Phase 2 review; AI and white label before the transactional product is proven (Phase 4); offline redemption.

## 3. Users and roles

| Persona | Interface | Needs | Role(s) |
| --- | --- | --- | --- |
| Business owner | Business dashboard | Set up locations and team, approve campaigns, see results, control cost | `owner` |
| Business admin | Business dashboard | Run day-to-day setup except team and billing | `admin` |
| Marketer | Business dashboard | Build experiences/campaigns; publish only when granted | `marketer` |
| Analyst | Business dashboard | Aggregated reports and exports, no customer PII | `analyst` |
| Finance | Business dashboard | Reconcile rewards, approve voids | `finance` |
| Branch manager | Staff portal (+ dashboard) | Run branch redemption, approve voids, see branch feedback | `branch_manager` |
| Cashier | Staff portal | Validate and redeem vouchers quickly and safely | `cashier` |
| Customer | Customer web/PWA | Play, claim, keep rewards, give feedback, control consent | guest / verified customer |
| Platform staff | Platform admin | Onboard tenants, support, finance, security, incidents | `super_admin`, `platform_admin`, `support_agent`, `finance_ops`, `security_officer` |
| Agency/reseller | Agency portal (Phase 4) | Manage client tenants with delegated access | agency roles (Phase 4) |

The authoritative permission matrix is code: [`packages/contracts/src/authz.ts`](../../packages/contracts/src/authz.ts).

## 4. Scope by phase

| Phase (release) | Scope | Exit gate |
| --- | --- | --- |
| 0 (R0) Discovery & foundations | Docs, ADRs, threat model, schema, monorepo, CI, design system, game SDK prototype, rules review; EP01 identity/tenancy foundation | Scope and UX approved; demo prototype; architecture/test plan approved |
| 1 (R1) MVP/pilot | M01–M10 core, M15 basics, M16 manual entitlements, M20; G01, G02, G04; customer/staff/admin apps; QR, coupons, feedback/forms | End-to-end pilot; last-stock and redemption tests; branch scope; no review gating; support runbook |
| 2 (R2) Loyalty & skill games | M03 branching, M09–M13, M15 cohorts; G03, G05, G06; wallet/CRM, tiers/stamps/referrals | Ledger reconciles; verified purchase, opt-in and streak boundaries; 6 games |
| 3 (R3) Expansion & monetisation | G07–G18; M14, M16 automated billing, M17 incl. Qdots, M15 reporting; templates; regional controls | All 18 games playable; integrations sandbox; billing; opt-out; load/restore; regional approval |
| 4 (R4) Intelligence & enterprise | M18, M19, advanced analytics, custom domains, enterprise controls, more accessibility/localisation | Human review of AI; domain/tenant boundaries; security and operational readiness |

## 5. Functional requirements

IDs: `FR-<module>-<n>`. Release in brackets. Acceptance criteria per module are in the
[module register](module-register.md); story-level criteria (Given/When/Then) are in the
[backlog](../planning/development-backlog.md).

### M01 Identity and tenancy
- FR-M01-1 [R0✓] Platform staff create a tenant (name, slug, country, locale, time zone, currency) and invite its first owner atomically.
- FR-M01-2 [R0✓] Members belong to tenants through memberships with one role and a branch scope (all locations or a set).
- FR-M01-3 [R0✓] Owners invite members by e-mail with role and scope; invitations are single-use, expire (7 days) and can be revoked.
- FR-M01-4 [R0✓] Role, scope and status changes take effect on the member's next request; the last active owner cannot be removed.
- FR-M01-5 [R0✓] Cross-tenant reads and writes are impossible through the API and at the database layer.
- FR-M01-6 [R1] Customers can verify identity with OTP; guests can take part where the campaign allows.
- FR-M01-7 [R1] MFA (TOTP) for owners, admins, finance and all platform staff.
- FR-M01-8 [R1] Password reset and e-mail verification (needs e-mail provider).

### M02 Brand and asset studio [R1]
- FR-M02-1 Logo, colours, font choice, language and reusable themes per tenant; preview equals published rendering.
- FR-M02-2 Media uploads validated by type/size, scanned, stored privately and isolated per tenant.
- FR-M02-3 Tenant colours are checked for WCAG AA contrast; accessible text colours are derived automatically.

### M03 Experience builder [R1 linear, R2 conditional]
- FR-M03-1 Typed blocks (welcome, text/media, game, form, survey, private feedback, neutral review link, login/OTP, consent, reward, wallet, button/redirect, thank-you).
- FR-M03-2 Draft → preview → publish creates an immutable version; rollback to a previous version.
- FR-M03-3 [R2] Bounded conditions (completion, score, verified identity, segment) with reachability validation and no unbounded cycles.
- FR-M03-4 The public review link can never depend on rating, game or reward outcome (validator rule).

### M04 Campaign manager [R1]
- FR-M04-1 Schedule (time-zone aware), status lifecycle (draft → scheduled/published → live → paused/ended → archived), audience/location, quotas, daily limits, terms, budgets, duplicate.
- FR-M04-2 Eligibility is evaluated server-side; preview never consumes inventory; pause blocks new sessions while honouring issued rewards.
- FR-M04-3 Emergency stop per campaign and per game, audited.

### M05 QR and channels [R1]
- FR-M05-1 Dynamic short links per location/table/product with opaque references; SVG/PNG download; channel tags.
- FR-M05-2 Destination can change without reprinting; abuse controls (rate limits, disabled codes).

### M06 Game studio and runtime [R1–R3]
- FR-M06-1 18 catalogue games built on one engine contract (see [game catalog](game-catalog.md)).
- FR-M06-2 Sessions are server-created with opaque id, pinned campaign version, nonce, eligibility and expiry; resumable after disconnect.
- FR-M06-3 Outcomes and scores are validated server-side; chance outcomes use a CSPRNG and declared fallback; results are stored for replay/appeals.

### M07 Prize/coupon engine [R1]
- FR-M07-1 Reward definitions (discount, free item, points, stamp, access benefit) with value, SKU, min purchase, branches, validity, stackability, caps and budget.
- FR-M07-2 State machine: available → reserved → issued/claimed → redeemed / expired / revoked; reservations expire.
- FR-M07-3 No negative stock or duplicate issuance under concurrency; every issue reconciles.

### M08 Staff redemption [R1]
- FR-M08-1 Validate a voucher by QR or manual code with a minimal preview, only at authorised locations.
- FR-M08-2 Redeem atomically with an idempotency key; replays rejected; cashiers cannot edit value.
- FR-M08-3 Voids only by restricted, audited compensating operation; reconciliation export.

### M09 Feedback and reviews [R1, R2 workflow]
- FR-M09-1 Private ratings, NPS/CSAT, comments; inbox filtered by campaign/branch.
- FR-M09-2 Neutral public-review invitation independent of sentiment or reward; no review gating.
- FR-M09-3 [R2] Issue workflow: status, owner, notes, SLA.

### M10 Form studio [R1 basics, R2 logic]
- FR-M10-1 Field types, validation, versioned submissions with schema snapshot, explicit consent, export, duplicate and spam controls.
- FR-M10-2 [R2] Conditional questions, webhooks, file uploads with malware scan.

### M11 Customer CRM [R2]
- FR-M11-1 Tenant-scoped profiles, visits, tags, source, consent evidence, timeline, segments, exports (restricted).
- FR-M11-2 Reversible, audited merge; opt-outs propagate; access/export/delete request workflow.

### M12 Loyalty and wallet [R2]
- FR-M12-1 Points, stamps, tiers, milestones; append-only ledger in integer units; balances reconcile; duplicate source events ignored; no cash-out.
- FR-M12-2 Purchase verification through POS/order integration or staff-approved receipt.

### M13 Referrals [R2]
- FR-M13-1 Referral links with eligibility and caps; credit after a qualifying event; self-referral and duplicate prevention.

### M14 Marketing automation [R3]
- FR-M14-1 Triggers/schedules, segments, templates, e-mail/SMS/WhatsApp adapters, consent at send time, quiet hours, suppression, retries, dead-letter, delivery status.

### M15 Analytics [R1 basics, R2 cohorts, R3 reports]
- FR-M15-1 Standard event schema (plan §6) with dedupe, preview/bot exclusion; funnels and visible numerators/denominators; CSV exports audited.

### M16 SaaS billing [R1 manual, R3 automated]
- FR-M16-1 Plans and entitlements with manual pilot limits; later hosted checkout, idempotent webhooks, invoices, dunning; no card storage; subscription status never erases customer rewards.

### M17 Integrations [R3]
- FR-M17-1 POS/e-commerce, verification webhooks, signed event API, CRM export, Qdots signage; per-tenant credentials, signatures, sandbox, retry, reconciliation.

### M18 AI studio [R4]
- FR-M18-1 Draft copy, quizzes, themes, feedback summaries, segment suggestions with human approval, redaction, tenant isolation, prompt-injection controls and cost limits.

### M19 Agency/white label [R4]
- FR-M19-1 Agency hierarchy, delegated access, template sharing, verified custom domains and e-mail sender; no cross-client leakage.

### M20 Operations/security [all releases]
- FR-M20-1 [R0✓] Append-only tenant and platform audit logs with actor, IP, user agent and trace id.
- FR-M20-2 [R0✓] Rate limits, structured logs with secret/PII redaction, health/readiness probes.
- FR-M20-3 [R1] Backups with PITR and restore drills, monitoring and alerting, support tooling with audited time-limited access, data-rights workflows, localisation.

## 6. Non-functional requirements

| ID | Requirement | Target / rule | Verified by |
| --- | --- | --- | --- |
| NFR-SEC-1 | Deny-by-default authorisation on every route | Contract declares auth, clients, permission; guard fails closed | Contract tests, API RBAC tests |
| NFR-SEC-2 | Tenant isolation | RLS + explicit filters + composite FKs | DB guardrail + RLS tests, API isolation tests |
| NFR-SEC-3 | Secure sessions | HttpOnly, SameSite=Lax, Secure + `__Host-` in prod, CSRF token, Origin check, hashed tokens | API auth tests |
| NFR-SEC-4 | No secrets in Git | gitleaks in CI; `.env` ignored | CI |
| NFR-SEC-5 | Zero known critical/high exploitable defects at release | Dependency audit + independent review | CI + release gate |
| NFR-PRIV-1 | Data minimisation, separate optional marketing consent, retention and deletion | DPDP-aligned (counsel review) | Phase 1–2 tests |
| NFR-A11Y-1 | WCAG 2.2 AA | Token contrast tests, axe checks, keyboard/screen-reader tests, real devices | UI tests, audits |
| NFR-PERF-1 | API latency | p95 < 500 ms for normal requests (to validate) | Load tests (Phase 1) |
| NFR-PERF-2 | Customer first usable view | < 3 s on representative mobile network (to validate) | Lighthouse/real devices (Phase 1) |
| NFR-PERF-3 | Burst correctness | 100 concurrent play completions with no double issue | Concurrency/load tests (Phase 1) |
| NFR-AVL-1 | Availability | 99.9 % monthly API (to validate) | Monitoring |
| NFR-DR-1 | Recovery | RPO ≤ 15 min, RTO ≤ 4 h (depends on hosting) | Restore drills |
| NFR-L10N-1 | Localisation | en-IN default, Tamil-ready fonts/layout, tenant locale & time zone | UI tests |
| NFR-OBS-1 | Observability | Structured JSON logs with trace id; metrics/tracing (Phase 1) | Log tests |
| NFR-MNT-1 | Maintainability | Strict TypeScript, lint, migrations only, ADRs, ≥ 80 % coverage on domain logic (target) | CI |

## 7. Constraints and assumptions

See [RAID log](../planning/raid-log.md) (assumptions A-01…A-07) and [gap analysis](gap-analysis.md). Key constraints:
no paid infrastructure or production deployment without owner approval; no scope reduction without approval; legal
review required before launch of chance games and before handling real customer data.

## 8. Traceability

| Requirement | Backlog | Code | Tests |
| --- | --- | --- | --- |
| FR-M01-1 | QB-008 | `apps/api/src/modules/admin` | `apps/api/test/admin.int.test.ts` |
| FR-M01-2/4 | QB-007, QB-010 | `apps/api/src/core/auth.guard.ts`, `modules/team` | `tenancy.int.test.ts`, `team.int.test.ts` |
| FR-M01-3 | QB-009 | `modules/team/invitations*.ts` | `team.int.test.ts` |
| FR-M01-5 | QB-005, QB-007 | `packages/db/migrations/0001_*`, guard | `packages/db/test/*.int.test.ts`, `tenancy.int.test.ts` |
| FR-M20-1/2 | QB-011, QB-012 | `core/audit.service.ts`, `packages/telemetry` | `locations.int.test.ts`, `admin.int.test.ts`, telemetry tests |
| FR-M06-3 (SDK) | QB-014 | `packages/game-sdk`, `packages/games/src/spin-win` | `packages/game-sdk/test`, `packages/games/test` |

The full matrix grows with each phase in the [module register](module-register.md).
