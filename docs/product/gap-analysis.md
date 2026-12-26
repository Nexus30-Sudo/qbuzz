# Gap analysis — Master Development Plan v1.0

**Date:** 26 Dec 2026 · **Author:** engineering lead (Claude, acting) · **Status:** for product-owner review

The plan is a strong baseline: it fixes the scope (20 modules, 18 games, 5 interfaces), the hard invariants and the
quality gates. This review lists what is **missing, ambiguous or dependent on outside parties**, so nothing is decided
silently. Items are tracked in the [RAID log](../planning/raid-log.md); decisions taken are in the
[decision log](../planning/decision-log.md).

Legend — **Blocks:** the earliest phase that cannot finish without an answer.

## 1. Missing or under-specified requirements

| ID | Gap | Why it matters | Proposed handling | Owner | Blocks |
| --- | --- | --- | --- | --- | --- |
| GAP-01 | **Customer OTP channel not chosen** (SMS, WhatsApp or e-mail). | M01 requires verified OTP customers for value-bearing rewards in R1. In India, transactional SMS needs TRAI DLT registration (sender ID + templates), which takes time. WhatsApp needs a Meta Business account and approved templates. | Start DLT/WhatsApp paperwork now; build an OTP adapter interface with an e-mail implementation first. Pick the provider by Phase 1 week 2. | Product owner | Phase 1 |
| GAP-02 | **Which rewards require verified identity** is not defined (guest play is allowed "where safe"). | Determines fraud exposure and UX friction. Guest caps based on cookies/devices are bypassable. | Default rule proposal: rewards with redeemable value above a tenant-set threshold require OTP; guest play allowed for no-value or low-value rewards with per-device and per-campaign caps. Needs approval. | Product + security | Phase 1 |
| GAP-03 | **Staff device model** (shared tablets, PIN switching, personal phones) is unspecified. | Affects staff authentication, session length and audit attribution ("abuse by staff" threat). | Phase 0 ships personal staff accounts with 14-hour sessions. Propose shared-device PIN mode as a Phase 1 option after pilot interviews. | Product | Phase 1 |
| GAP-04 | **Void/refund policy**: who approves, whether a void restores the entitlement, time limits. | M08 requires audited reversals; the plan says "define whether a void restores entitlement". | Proposal: cashier requests, branch manager/finance approves, within 24 h by default; void restores entitlement only if the campaign allows re-play. Needs approval. | Product + finance | Phase 1 |
| GAP-05 | **Data retention periods** (customers, submissions, audit, logs, backups) are not set. | Required for DPDP notices, deletion workflow and storage cost. | Proposal: audit 7 years (accounting), submissions 24 months, inactive customers 24 months, logs 90 days, backups 35 days. Needs legal review. | Product + counsel | Phase 1 (notice), Phase 2 (deletion) |
| GAP-06 | **Scale targets beyond the pilot** (tenants, scans per minute at peak, data volume). | Needed for capacity planning, load tests and hosting cost. | Assume for R1: 50 tenants, 300 locations, 30 scans/sec burst, 100 concurrent completions (plan figure). Revisit after pilot. | Engineering + product | Phase 1 load test |
| GAP-07 | **Browser/device support matrix** for low-end phones. | Plan requires "playable on low-end phones and weak networks"; testing needs a concrete list. | Proposal: Android 9+ Chrome, iOS 15+ Safari, 2 GB RAM devices, 3G-class network; desktop: last 2 versions of Chrome/Edge/Safari/Firefox. | Product | Phase 1 |
| GAP-08 | **Languages**: English and "Tamil-ready" are named; Hindi and others are not. | Affects font loading, text expansion, translation workflow and game layouts (word search). | Phase 0 loads a Tamil-capable font and uses a `default_locale` per tenant. Translation workflow (message catalogue) arrives with the first customer-facing screens in Phase 1. | Product | Phase 1 |
| GAP-09 | **Game artwork production** for 18 games is not owned. | Original artwork is a parallel track in the plan; without it, games ship with placeholder visuals. | Use a coded, themeable visual system for G01/G02/G04 (no bitmap art needed); commission illustrations for later games. | Product / design | Phase 1 |
| GAP-10 | **Tenant theme contrast policy**: tenants pick brand colours, but WCAG AA must hold. | Plan targets WCAG 2.2 AA; arbitrary brand colours can break contrast. | Validate tenant colours server-side and derive accessible text colours automatically (same contrast maths as `packages/ui/test/tokens.test.ts`). | Engineering | Phase 1 (M02) |
| GAP-11 | **Support access** ("approved time-limited access is audited") has no approval flow defined. | Support needs to diagnose tenant issues without impersonation. | Proposal: tenant owner grants a time-boxed support grant; every read is audited. Build in Phase 1 with the admin console. | Product + security | Phase 1 |
| GAP-12 | **Legal documents**: Terms of Service, privacy notice, merchant data-processing agreement, campaign official-rules template. | Needed before any pilot with real customers. | Draft with counsel during Phase 1; the product will hold versioned terms per campaign. | Product owner + counsel | Phase 1 exit |
| GAP-13 | **Billing details**: GST invoicing, payment provider, plan limits. | M16 R1 needs manual entitlements; R3 needs automated billing with Indian tax rules. | Phase 1: manual entitlements only (no payment code). Provider choice before Phase 3. | Product + finance | Phase 3 |
| GAP-14 | **Qdots integration contract** (M17) is "stable links/API" only. | The product owner also owns Qdots CMS, so this is in-house but still needs an agreed interface. | Phase 1 builds stable campaign links usable by Qdots playlists; a signed API contract is specified in Phase 3. | Product owner | Phase 3 |
| GAP-15 | **AI provider and data processing** (M18). | Vendor DPA, data residency and cost limits. | Deferred to Phase 4 per plan; keep data model ready for redaction. | Product | Phase 4 |
| GAP-16 | **White-label custom domains**: TLS automation approach. | Hosting choice now should not block custom domains later. | Pick hosting that supports on-demand TLS for customer domains (see ADR-0009 open questions). | Engineering | Hosting decision (Phase 1) |
| GAP-17 | **Marketer publishing "where granted"** — the grant mechanism is not specified. | RBAC: marketers edit drafts; publishing needs a per-member grant. | Phase 1: optional per-membership grant `campaign.publish` that owners can toggle (schema change, audited). | Product | Phase 1 |
| GAP-18 | **Admin role cannot manage team** (plan says owners manage memberships). | Larger businesses may want admins to invite staff. | Implemented as written (owners only). Reconsider after pilot feedback. | Product | — |

## 2. External dependencies

| ID | Dependency | Needed for | Status |
| --- | --- | --- | --- |
| DEP-01 | GitHub repository created by the owner and shared with Claude's GitHub app | Pushing code, CI, PRs | **Waiting on owner** (Claude cannot create repos in this setup) |
| DEP-02 | Hosting and region decision (cost approval) | Staging, production, backups, custom domains | Not started — needs budget approval |
| DEP-03 | SMS (with DLT) / WhatsApp / e-mail providers | OTP, invitations, notifications | Not started |
| DEP-04 | Object storage + CDN provider | Brand assets (M02), exports | Not started |
| DEP-05 | Observability stack (error tracking, metrics, logs) | Production readiness | Not started |
| DEP-06 | Qualified legal review: promotional games, privacy (DPDP), consumer protection, advertising | Phase 1 pilot launch gate | Not started |
| DEP-07 | Pilot merchants (3–5) and their POS systems | Phase 1 UAT, Phase 2 verified purchases | Not started |
| DEP-08 | Trademark and domain check for "QBUZZ" | Branding, domains, app listings | Not started (see R-01) |
| DEP-09 | Design partner / illustrator for game art | Phase 1+ games | Not started |

## 3. Notable regulatory context (to be confirmed by counsel — not legal advice)

- **India DPDP Act 2023 and DPDP Rules 2025.** The Rules were notified on 13–14 November 2025 with phased timelines; most
  data-fiduciary obligations (notice, consent, safeguards, breach reporting, data-principal rights) are scheduled to apply
  from **13 May 2027**, which is likely around the QBUZZ pilot/launch. Consent records, notices, retention and deletion
  must therefore be built in Phases 1–2, not after launch.
- **Promotional games.** Chance-based mechanics (G01, G02, G04, G07, G12, G13, and partly G14) must stay free, with no
  purchase requirement, wager or cash-out, and are configurable per jurisdiction/tenant. State-level rules on prize
  competitions/lotteries and India's 2025 online-gaming legislation should be reviewed before any public launch;
  slot-style G07 needs specific brand/region review (the plan already flags this).
- **Review platforms.** Incentivised or gated reviews are prohibited by major platforms. The design keeps the public review
  link independent of rating and reward (plan §5/§6), enforced in the experience-builder validator (Phase 1).
- **Messaging.** Marketing messages require consent and suppression handling (M14), plus DLT templates for SMS.

## 4. Technical stack evaluation (summary)

The proposed stack is sound for this product. Changes and refinements adopted (details in ADRs):

| Area | Plan | Adopted | Why |
| --- | --- | --- | --- |
| Runtime | Node.js | Node 22 LTS now; move to Node 24 LTS before production (Node 22 maintenance ends Apr 2027) | Matches the build environment; upgrade tracked as TD-01 |
| Language | TypeScript strict | TypeScript **6.0** (not 7) | TS 7 (native compiler) is not yet supported by typescript-eslint/Next lint tooling |
| API | NestJS | NestJS 12 on Express 5, **Zod contracts** instead of class-validator/nestjs-zod | nestjs-zod does not support NestJS 12 yet; Zod 4 generates JSON Schema natively, giving one source for validation + OpenAPI |
| ORM | — | **Drizzle ORM** + SQL migrations | No native engine binaries, SQL-first (row locks, SKIP LOCKED, RLS), first-class PostgreSQL |
| Tenancy | RLS "where suitable" | RLS on every tenant-owned table **plus** explicit `tenant_id` filters, composite FKs and a guardrail test | Defense in depth, as the plan recommends |
| Queue | Managed queue / Redis optional | **PostgreSQL outbox + worker** (SKIP LOCKED); Redis only when justified | Transactional consistency with business writes; one less moving part in Phase 0 |
| Frontend | React/Next.js | Next.js 16 (App Router) ×5 apps + shared `@qbuzz/ui` (Tailwind v4 tokens) | Five interfaces as separate deployables; consistent design system |
| Tests | — | Vitest (unit/integration), fast-check (property), axe-core (a11y); Playwright for E2E in Phase 1 | One runner across the monorepo |
