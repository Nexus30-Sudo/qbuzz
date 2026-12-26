# Roadmap

Phases 0–4 map to the plan's releases R0–R4. Weeks are relative to kickoff (26 Dec 2026) and are **not committed dates**;
the plan's windows assumed 5–7 contributors (RAID R-02). Release gates are sequential; workstreams may overlap.

## Phase 0 — Discovery and technical foundations (R0, weeks 1–3)

**Deliverables**
- Product: PRD, module register, game catalogue, user flows, gap analysis, RAID and decision logs. ✅
- Architecture: system architecture, database schema, API contracts + generated OpenAPI, ADRs, threat model. ✅
- Engineering: monorepo, CI, migrations, roles + RLS, structured logging, auth, tenancy/RBAC, invitations, audit, outbox worker, idempotency, seed tenants (EP01). ✅
- Design system and five app shells; dashboard/admin/staff wired to the API. ✅
- Game SDK prototype with G01 Spin & Win rules. ✅
- Pending: owner approvals (scope, UX direction, architecture/test plan); journeys in Figma (not in scope for code agents — screenshots and live screens are provided instead); hosting decision; rules review by counsel.

**Testing requirements**: unit tests for contracts/auth/telemetry/SDK/UI; database RLS + guardrail tests; API integration
tests for auth, isolation, RBAC, invitations, idempotency, concurrency; worker reliability tests; accessibility checks
on components; all green in CI.

**Completion gate**: all deliverables merged to `main` through a reviewed PR; CI green; owner approves scope, UX and
architecture/test plan; open decisions logged with owners.

## Phase 1 — MVP / pilot (R1, weeks 4–12)

**Deliverables**: M01 (customer OTP, guest access, MFA), M02, M03 (linear), M04, M05, M06 runtime, M07, M08, M09,
M10 (basics), M15 basics, M16 manual entitlements, M20 (backups, monitoring, support access); games G01, G02, G04;
customer PWA, staff redemption, admin console features; pilot with 3–5 merchants.

**Testing requirements**: last-stock and budget races; double redemption; idempotent completion/redeem; branch-scope
matrix; review-gating prevention; E2E (merchant create → publish → QR → play → reward → claim → redeem → analytics);
load test (burst scans, 100 concurrent completions); accessibility on real Android/iOS; backup restore drill.

**Completion gate**: end-to-end pilot running; invariants demonstrated; no review gating; support runbook; zero known
critical/high security defects; owner + engineering sign-off; legal review of promotional games and privacy notice.

## Phase 2 — Loyalty, CRM and skill games (R2, weeks 13–20)

**Deliverables**: M03 conditional branches, M09 issue workflow, M10 logic, M11 CRM, M12 loyalty/wallet, M13 referrals,
M15 cohorts; games G03, G05, G06.

**Testing requirements**: ledger reconciliation and property tests; verified-purchase flows; opt-in/opt-out propagation;
streak time-zone/DST boundaries; merge reversibility; referral abuse cases.

**Completion gate**: ledger reconciles; 6 catalogue games playable; privacy workflows (export/delete) working.

## Phase 3 — Remaining games, automation, billing, integrations (R3, weeks 21–34)

**Deliverables**: G07–G18 (G07 subject to approval); M14 automation; M16 automated billing; M17 integrations incl. Qdots;
M15 scheduled reports; template library; regional controls.

**Testing requirements**: per-game distinctive tests; messaging consent/suppression/dead-letter; idempotent billing
webhooks; integration sandbox; load and restore.

**Completion gate**: all 18 games playable; integrations validated in sandbox; billing, opt-out and regional approvals.

## Phase 4 — AI, agency, white label, enterprise (R4, weeks 35–44)

**Deliverables**: M18 AI studio, M19 agency/white label, custom domains, advanced analytics, enterprise controls,
additional accessibility/localisation.

**Testing requirements**: AI human-review flows, prompt-injection and data-redaction tests, cross-client isolation,
domain-ownership verification.

**Completion gate**: security and operational readiness review; human review of AI outputs; domain/tenant boundaries proven.

## Milestones

| Milestone | Target (relative) | Status |
| --- | --- | --- |
| M0.1 Repository + foundations PR | Week 1 | PR #1 open, CI green; waiting for owner review (QB-019) |
| M0.2 Phase 0 gate review with owner | Week 2–3 | Pending |
| M1.1 First demo: Spin & Win with simulated stock (plan "first sprint goal") | Week 5 | Planned |
| M1.2 Transactional rewards + staff redemption hardened | Week 7 | Planned |
| M1.3 Pilot start | Week 10–12 | Planned |
