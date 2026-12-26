# Module register

All 20 modules from the [Master Development Plan](master-development-plan.md) §3. **No module may be removed or
deferred without owner approval.** Status: `not started` · `foundation` (shared groundwork exists) · `in progress` ·
`done` (acceptance criteria met and tested). Updated 26 Dec 2026.

| ID | Module | Release | Plan acceptance criteria | Code location (planned/actual) | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| M01 | Identity and tenancy | R1 | Cross-tenant reads/writes blocked; invitations expire; role changes invalidate access | `packages/db` (tenancy schema, RLS), `apps/api/src/core/auth.guard.ts`, `apps/api/src/modules/{admin,team,tenant}` | **in progress** — staff identity, tenants, memberships, branch scope, invitations done; customer OTP, guest access and MFA are Phase 1 | `packages/db/test/rls.int.test.ts`, `apps/api/test/{tenancy,team,admin,auth}.int.test.ts` |
| M02 | Brand and asset studio | R1 | Preview matches published theme; assets validated and isolated | `packages/ui` tokens (theming hooks); `apps/api/src/modules/brand` (Phase 1) | foundation (design tokens, theming via CSS variables) | `packages/ui/test/tokens.test.ts` |
| M03 | Experience builder | R1 / R2 | Linear flows (R1); conditional branches (R2); immutable versions and safe rollback | `apps/api/src/modules/experiences`, `apps/dashboard` builder (Phase 1) | not started | — |
| M04 | Campaign manager | R1 | Eligibility server-side; preview never consumes inventory; pauses block new starts | `apps/api/src/modules/campaigns` (Phase 1) | not started | — |
| M05 | QR and channels | R1 | Signed/opaque references map to correct experience; abuse controls; live destination update | `apps/api/src/modules/qr`, `apps/customer` `/q/{code}` (Phase 1) | not started | — |
| M06 | Game studio and runtime | R1–R3 | Each playable against approved template; outcome and score validated server-side | `packages/game-sdk`, `packages/games`, runtime module (Phase 1) | **foundation** — engine contract, registry, CSPRNG, fallback policy, G01 rules prototype | `packages/game-sdk/test`, `packages/games/test` |
| M07 | Prize/coupon engine | R1 | No negative stock or duplicate issuance under concurrency; reconcile every issue | `apps/api/src/modules/rewards` (Phase 1) | foundation (idempotency + transactional patterns proven) | `apps/api/test/locations.int.test.ts` (concurrency pattern) |
| M08 | Staff redemption | R1 | Replay rejected; cashier cannot edit value; reconciliation export | `apps/staff`, `apps/api/src/modules/redemptions` (Phase 1) | foundation (staff app, branch-scoped access) | `apps/api/test/tenancy.int.test.ts` (branch scope) |
| M09 | Feedback and reviews | R1 / R2 | Neutral review invitation independent of sentiment/reward; no gating; R2 issue workflow | `apps/api/src/modules/feedback` (Phase 1) | not started | — |
| M10 | Form studio | R1 / R2 | Basics R1; logic R2; submission schema snapshot and explicit consent | `apps/api/src/modules/forms` (Phase 1) | not started | — |
| M11 | Customer CRM | R2 | Reversible/audited merge; separate tenant identity; opt-outs propagate | (Phase 2) | not started | — |
| M12 | Loyalty and wallet | R2 | Append-only ledger; balances reconciled; duplicates ignored; no cash-out | (Phase 2) | not started | — |
| M13 | Referrals | R2 | No self-referrals or duplicate bonuses; credit after qualifying event | (Phase 2) | not started | — |
| M14 | Marketing automation | R3 | Opted-in only; opt-out; delivery status; dedupe; retry/dead-letter | `apps/worker` (outbox groundwork) | foundation (outbox dispatcher with retry/dead-letter) | `apps/worker/test/dispatcher.int.test.ts` |
| M15 | Analytics | R1–R3 | Basics R1; cohorts R2; reports and privacy aggregation R3; counts deduplicated | outbox events + projections (Phase 1) | foundation (outbox events emitted) | `apps/api/test/locations.int.test.ts` |
| M16 | SaaS billing | R1 / R3 | Manual pilot limits R1; automated R3; idempotent webhooks; no card storage | (Phase 1 manual) | not started | — |
| M17 | Integrations | R3 | Per-tenant credentials, signatures, sandbox, mapping, retry, reconciliation (incl. Qdots) | (Phase 3) | not started | — |
| M18 | AI studio | R4 | Human approval, redaction, isolation, prompt-injection controls, cost limits | (Phase 4) | not started | — |
| M19 | Agency/white label | R4 | Authorisation and domain-ownership validation; no cross-client leakage | `apps/agency` (placeholder page only) | not started | — |
| M20 | Operations/security | All | Measured recovery drills and security gates | `packages/telemetry`, audit tables, rate limits, CI security job, health probes | **in progress** — audit, logging/redaction, rate limits, health, CI scans done; backups, monitoring, support tooling pending | `packages/telemetry/test`, `apps/api/test/{rate-limit,auth}.int.test.ts`, `packages/db/test/guardrails.int.test.ts` |
