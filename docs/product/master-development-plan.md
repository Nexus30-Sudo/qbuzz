# Customer Engagement OS — Master Development Plan

> **Source:** "Customer Engagement OS — Master Development Plan", version 1.0 (proposed baseline), dated 26 December 2026, supplied by the product owner as a 15-page PDF.
> This file is a faithful Markdown transcription for version control. Wording is unchanged except formatting.
>
> **Decisions recorded since this baseline** (see [decision log](../planning/decision-log.md)):
> - **D-001** — Product name is **QBUZZ** (resolves the "Brand name/identity" open decision; trademark/domain check still pending, see RAID R-01).
> - **D-002** — The product owner instructed implementation to begin with Phase 0 on 26 Dec 2026, treating this document as the baseline specification. Phases 0–4 in the brief correspond to releases R0–R4 below.
>
> Where this document and later approved decisions differ, the decision log wins. Do not edit the transcription itself; record changes as decisions.

**Product & engineering blueprint**
**Version:** 1.0 — proposed baseline | **Date:** 26 December 2026
**Status:** Product discovery and engineering planning; not yet approved for implementation.

| 20 | 18 | 5 | 5 |
| --- | --- | --- | --- |
| Functional modules | Game entries | Application interfaces | Development phases |

Multi-tenant B2B SaaS · QR-first customer engagement · No-code campaign creation

Scope, shared architecture, game requirements, rewards, security, testing, commercial roadmap and implementation readiness.

## Contents

1. Vision and product decisions
2. Interfaces and roles
3. Product module inventory and acceptance criteria
4. Complete game catalog and development requirements
5. Experience builder
6. Business features in depth
7. Proposed system architecture
8. Logical database design
9. API design and core flows
10. Security, privacy, abuse prevention and accessibility
11. Testing and quality gates
12. Roadmap, dependencies and initial backlog
13. Deployment, observability and incident operations
14. Commercial plan and open decisions
15. Approval checklist and next deliverable

## 1. Vision and product decisions

Build a multi-tenant B2B SaaS platform for QR-first, branded customer engagement, gamification, first-party feedback, forms, rewards, loyalty, customer management and marketing. Customers start by scanning, tapping a link or visiting a brand page without installing an app. Businesses configure and publish experiences through a no-code builder.

Success measures: published campaigns per active business, scan-to-start rate, start-to-completion rate, verified reward redemption, repeat visits, customer opt-in rate, merchant retention, and reward cost per incremental repeat visit. Establish baselines in pilots; never equate scans with unique people or claim incremental lift without a credible comparison.

Proposed assumptions: responsive web and optional installable PWA initially; business subscriptions, not paid game entry; India-first pilot with INR and configurable locale/timezone, English and Tamil-ready content; no wagering, cash-out, purchase-required random draws, or monetary-equivalent jackpots. Region-specific prize/contest, tax, privacy, marketing, and review rules require qualified review before launch. Chance games can be disabled by jurisdiction/tenant. The product name, vendors, regions, budget and exact dates remain unapproved.

## 2. Interfaces and roles

| Interface | Primary actors | Key screens |
| --- | --- | --- |
| Platform admin | Platform owner, support, finance, security | Tenants, subscription plans, usage, health, feature flags, disputes, audit, incident tools |
| Business dashboard | Owner, admin, marketer, analyst, finance | Overview, locations, experience builder, game studio, campaign calendar, QR, rewards, customers, loyalty, feedback inbox, forms, automations, analytics, settings |
| Customer web/PWA | Guest or verified customer | Campaign landing, game/form/feedback, result, claim, wallet, points history, offer catalog, profile, preferences, help |
| Staff portal | Branch manager, cashier | Scan/enter voucher, eligibility preview, confirmation, redemption history, restricted void request |
| Agency portal | Agency admin and delegated users | Client tenants, scoped access, templates, brand domains, aggregated usage, billing and export |

Permissions are server-enforced, deny by default. Owners manage memberships and billing; marketers manage drafts/publishing where granted; analysts read aggregated reports; finance can reconcile rewards; staff redeem only for authorized locations; agencies access explicitly delegated tenants. Support cannot impersonate by default; approved time-limited access is audited. Require MFA for privileged roles.

## 3. Product module inventory and acceptance criteria

| ID | Module | Scope | Release and acceptance |
| --- | --- | --- | --- |
| M01 | Identity and tenancy | Tenant onboarding, invitations, RBAC, branch scope, verified OTP customers, guest access | R1: cross-tenant reads/writes blocked; invitations expire; role changes invalidate access |
| M02 | Brand and asset studio | Logo, color, font, language, reusable themes, responsive templates, media uploads | R1: preview matches published theme; assets validated and isolated |
| M03 | Experience builder | Visual step editor, templates, conditions, validation, draft/preview/publish, version history | R1 linear flows; R2 conditional branches; immutable versions and safe rollback |
| M04 | Campaign manager | Schedule, status, audience/location, quota, daily limits, terms, budgets, pause/stop, duplicate | R1: eligibility evaluated server-side; preview never consumes inventory; pauses block new starts |
| M05 | QR and channels | Dynamic short links, per-location/table/product codes, downloadable SVG/PNG, channel tags, redirect | R1: signed/opaque references map to correct experience; abuse controls; update live destination without reprinting |
| M06 | Game studio and runtime | 18 catalog entries, configuration, shared runtime, deterministic replay, analytics | R1–R3: each playable against approved template; outcome and score validated server-side |
| M07 | Prize/coupon engine | Eligibility, budget, weighted prize selection, stock, expiration, reservation, claim, reward catalog | R1: no negative stock or duplicate issuance under concurrency; reconcile every issue |
| M08 | Staff redemption | QR/manual code validation, atomic consume, branch and expiry constraints, audited reversals | R1: replay rejected; cashier cannot edit reward value; reconciliation export |
| M09 | Feedback and reviews | Private ratings, NPS/CSAT, comments, issue routing and public review links | R1: neutral public-review invitation independent of sentiment or reward; no review gating; R2 issue workflow |
| M10 | Form studio | Field types, validation, submissions, consent, exports, webhooks, conditional questions | R1 basics; R2 logic and automation; submissions snapshot schema and explicit consent |
| M11 | Customer CRM | Profiles, visits, tags, source, consent, activity, deduplication, segments, exports | R2: merge reversible/audited; separate tenant identity; opt-outs propagate |
| M12 | Loyalty and wallet | Points, stamp card, tiers, milestone, earn/redeem/expire, reward wallet, purchase verification | R2: append-only ledger, balances reconciled, duplicate events ignored, no cash-out |
| M13 | Referrals | Referral links, eligibility, verified milestone, caps, abuse detection | R2: prevent self-referrals and duplicate bonuses; credit after qualifying event |
| M14 | Marketing automation | Trigger/schedule rules, segments, templates, email/SMS/WhatsApp adapters, suppression, quiet hours | R3: opted-in recipients only; opt-out, delivery status, deduplication, retry/dead-letter |
| M15 | Analytics | Funnel, game outcomes, rewards, conversion, cohorts, location, CSV, attribution | R1 basics; R2 cohorts; R3 scheduled reports, privacy aggregation; counts deduplicated |
| M16 | SaaS billing | Plans, entitlements, trial, invoices, provider webhooks, quota, upgrade/downgrade | R1 manual pilot limits; R3 automated billing; idempotent webhooks; no payment card storage |
| M17 | Integrations | POS/ecommerce, verification webhooks, signed event API, CRM/export, Qdots signage | R3: per-tenant credentials, signature verification, sandbox, mapping, retry and reconciliation |
| M18 | AI studio | Generate campaign copy, quiz drafts, themes, private feedback summaries, suggested segments | R4: human approval, redacted data, tenant isolation, prompt injection controls, cost limits |
| M19 | Agency/white label | Agency hierarchy, delegated access, template sharing, brandable domain and emails | R4: authorization and domain ownership validation; no cross-client leakage |
| M20 | Operations/security | Audit, backups, recovery, monitoring, support, rate limits, data rights, localization | All releases; measured recovery drills and security gates |

## 4. Complete game catalog and development requirements

The platform ships original visual designs and mechanics. Every game supports theme, instructions, accessibility alternatives, session/version binding, eligibility, participation limit, reward policy, result page, events and preview mode. Prize allocation must never be decided by client animation. Skill games use server-issued challenge/seed, plausible action/timing validation and server-calculated score. No paid chance games, cash payouts or concealed odds. All game names below are working descriptions, not brands.

| ID / release | Game | Interaction and configuration | Authoritative rule / distinctive tests |
| --- | --- | --- | --- |
| G01 R1 | Spin & Win | 4–12 slices; labels, art, weights, prize/no-prize, animation | Server chooses eligible outcome; wheel stops on assigned slice; reconnect/retry returns same result; test full stock and exhausted stock |
| G02 R1 | Scratch & Win | Scratch layer, artwork, reveal threshold, tap alternative | Server assigns hidden outcome once; UI reveal cannot change prize; accessible reveal and reload |
| G03 R2 | Memory Games | Match pairs; 4–12 pairs; custom image cards; moves/time/difficulty | Server validates matched card IDs and move sequence against seeded board; duplicate moves ignored; timeout |
| G04 R1 | Mystery Box | Select among 3–8 themed boxes; reveal animation | First valid choice finalizes server-assigned outcome; concurrent taps cannot issue multiple prizes |
| G05 R2 | Quiz Challenge | Question bank, randomized order, answer options, time, difficulty, passing score | Answers not exposed before submission; server grades; test duplicate/late answers and shuffle |
| G06 R2 | Daily Streaks | Configurable local day/timezone, milestones, grace rules | One check-in per day; timezone boundary, missed day, repeated calls and milestone idempotency |
| G07 R3 | Symbol Match (Slot-style) | Match symbols in a free promotional mini-game; optional no-prize | Server generates outcome and display symbols consistently; no wager or paid spins; release subject to brand/region review |
| G08 R3 | Tap Challenge | Tap targets with speed/accuracy/time modes | Validate challenge event sequence/rate; reject automation; keyboard alternative |
| G09 R3 | Jigsaw Puzzle | Assemble branded image pieces; adjustable grid | Validate final arrangement against challenge; no rewards for malformed/duplicate pieces |
| G10 R3 | Word Search | Word bank, grid size, direction settings, time | Validate selected coordinates/words; prevent reuse; multilingual word layout |
| G11 R3 | Treasure Hunt | Clue sequence and QR checkpoints, campaign-specific routes | Verify signed checkpoints and sequence; expiry; avoid unsafe physical locations |
| G12 R3 | Lucky Envelope | Pick one envelope, themed seasonal designs | First selection final; same result on retry; inventory caps |
| G13 R3 | Balloon Pop | Pop one or more balloons; capped attempts | Outcome computed server-side; each permitted pop counted once; accessible button equivalent |
| G14 R3 | Rock Paper Scissors | Best-of format, rounds, scoring | Server commits computer move before evaluating player submission; test ties and repeated rounds |
| G15 R3 | Guess the Product | Product photos or hints with answer options | Server grades answer; prevent answer leakage; provide text alternative |
| G16 R3 | Sliding Puzzle | 3×3/4×4 solvable shuffled tiles | Generate solvable board; validate legal move sequence and win state |
| G17 R3 | Reaction Challenge | Random signal delay, response timing, difficulty | Issue timed server challenge; reject impossible timing; treat network jitter fairly; alternative non-timed experience |
| G18 R3 | Tic-Tac-Toe | Player versus computer; easy/normal mode | Validate each move and board, terminal win/draw state; reject moves after completion |

Daily streaks are a repeat-engagement mechanic treated through the same catalog, not a conventional puzzle. Distinguish chance-based promotional outcomes from skill-based fixed rewards; dependent promotional rules must be reviewed before publication. Rewards can be points, discounts, free products or non-monetary perks; allow no-win where rules permit, and disclose participation limits and applicable terms.

### Game Studio configuration

1. Pick game template and edit mobile/desktop preview.
2. Configure appearance, difficulty or weights, instructions and accessibility.
3. Select reward pool, eligibility, limits, schedule and fallback.
4. Validate configuration (weights total 100%, required art, affordable budget, valid dates, reward caps, terms).
5. Test in isolated preview with simulated rewards, then save draft.
6. Publish immutable version, generate QR and monitor analytics.

### Shared engine contract and security

Registry: game type, schema version, config validator, renderer, server validator, allowed reward policy, events and migration. Frontend renderer loads versioned configuration; game modules never directly update wallet or coupons. Server creates session with opaque ID, verified campaign/version/tenant, nonce, eligibility and expiry. On completion, validate claim rules, challenge transcript/score or assigned result, then call reward allocation in a transaction. Resume session after disconnect; reject forged scope, expired token and altered score. Store outcomes for replay/appeals; encrypt and minimize customer details. For weighted choices use server-side cryptographic RNG and auditable integer weights; never silently reweight exhausted pools if odds promised—reserve stock or explicitly defined fallback. Distinguish configured odds from measured award distribution.

## 5. Experience builder

Typed blocks: welcome/landing, text/media, game, form, survey, private feedback, neutral review link, login/OTP, consent, reward/offer, wallet, button/redirect, thank-you. A flow has immutable version, theme, channel and nodes with typed config plus allowed transitions. R1 supports linear reorder; R2 adds bounded conditions (completion, score threshold, verified identity, customer segment), validation of reachability and no unbounded cycles. Do not condition public-review invitation on rating or game/reward outcome. Field-specific data minimization; identity is optional until necessary to claim/track reward; consent to marketing is separate and optional.

Examples:

- Restaurant: QR → welcome → Spin → coupon → optional private feedback; neutral review invitation separately available.
- Retail: QR → sign in → earn verified purchase points → wallet.
- Event: QR → consented lead form → quiz → completion reward.
- Ecommerce: packaging QR → product registration → puzzle → offer.
- Salon: check-in → loyalty stamp → optional satisfaction survey.
- Qdots: signage playlist shows approved campaign QR → mobile experience; campaign/location attribution.

Campaign lifecycle: draft → scheduled/published → live → paused/ended → archived. Publish makes a new version; active sessions pin their existing version and honor an explicit pause/termination policy. Recommended pause: no new sessions, valid issued rewards honored; existing eligible sessions finish within fixed TTL unless security shutdown. Scheduled start/end enforced by request-time server clock even if background worker delayed. Audit publishing, settings, versions and emergency stops. Validate timezone and daylight-saving boundaries. Never use URL query parameters as reward entitlements.

## 6. Business features in depth

### Rewards, coupons and loyalty

- Reward definitions: discount amount/percent, free item, points, stamp, access benefit; currency/value, SKU, min purchase, eligible branches, valid period, stackability, max issuance, cost/budget, per-customer cap and redemption instructions.
- States: available stock → reserved → issued/claimed → redeemed, expired or revoked; reservations expire and release inventory; claims and redemptions are separate. An issued reward cannot be silently invalidated by editing a campaign. Explicit audited revocation and customer support policies.
- Use high-entropy opaque voucher tokens (not sequential); only show minimal validation preview to authorized staff. Online redemption required for pilot. Authorize and perform atomic redeem; repeats return prior operation only if same idempotency key, otherwise already redeemed. No double spend. Void only through restricted audited compensating operation; define whether a void restores entitlement.
- Append-only points ledger: earning, spend, expiry, reversal, manual adjustment with references and reason. Compute balance from postings or reconciled projection. Reject negative spend and race with expiry. Fixed integer units for points/currency minor units. Rule version and timezone are captured on earning. Purchase proof via verified POS/order integration or staff-approved receipt; not customer-entered amount alone.
- Stamps, tier thresholds, tier expiry, referral eligibility, birthday/anniversary offers (only voluntarily supplied data), wallet and transaction history, customer notifications. Allow separate brand wallets; no cross-tenant pooling by default.

### Feedback and forms

Private CSAT, single/multiple select, NPS, text, emoji/rating, optional contact preference and support cases. Dashboard filters by campaign/branch; issue status open/in progress/resolved, assign owner, notes, response SLA. Public review link available neutrally and independently, no incentives for submitting or changing a public review, no selective routing. Avoid claiming a public review was submitted unless an authorized integration actually verifies it.

Form fields: text, phone, email, number, date, dropdown, single/multi choice, rating, consent, hidden attribution (server-validated), optional file with malware scan in R2. Builder supports required/optional validation, conditional logic, versioned submissions, duplicate policy, spam controls, export and field retention. Avoid collecting sensitive information by default.

### CRM, automation and marketing

Tenant-scoped customer identity, profile, activity timeline, visits, consent evidence, source, segments, tags and suppression. Guest session pseudonym may be linked only on verified authentication. Customer access/export/delete request workflow, retention schedule and restricted PII exports. Distinguish service from marketing messages and honor channels separately.

Campaign automation: trigger on eligible reward issued/expiry, opt-in, completed visit, lapsed customer, tier change, birthday or scheduled campaign. Queue jobs, apply send caps, quiet hours, suppression and consent at send time. Template and variable validation, retry with backoff, provider delivery/failed states, dead-letter and replay safeguards. Never imply guaranteed delivery. Configure email/SMS/WhatsApp provider accounts and approval flows after vendor selection.

### Analytics and SaaS

Standard event names: landing_viewed, experience_started, step_completed, game_started, game_finished, outcome_assigned, reward_issued, reward_claimed, reward_redeemed, feedback_submitted, form_submitted, loyalty_posted, notification_sent. Unique event ID, schema version, UTC timestamp, tenant/campaign/version/location/channel, pseudonymous customer or session, trace ID. Separate transactional truth from analytics; exclude preview and bots; dedupe. Metric definitions: starts/eligible landing sessions; completions/starts; redeemed/issued eligible reward cohort; active customers/verified distinct in period; reward cost sum actual redemption cost. Funnel and cohort numerator/denominator visible; do not mix cohorts. CSV with role, date range, timezone, scoped data and export audit.

Proposed plan packaging: Starter (limited campaigns, locations, basic games/forms), Growth (loyalty, more games, automation, integrations), Enterprise (agency/white label, multiple locations, support, SSO if required). Define quotas, overage policy, billing grace and data retention before pricing. Pilot manual entitlements; later payment-provider hosted checkout, signed idempotent webhooks, invoices, dunning and cancellation. Subscription status cannot erase existing customer rewards/history.

## 7. Proposed system architecture

Start with a modular monolith rather than microservices, with separate web and worker deployments. Recommended stack (not locked): TypeScript monorepo, React/Next.js for dashboard/customer/staff, Node.js API (NestJS or equivalent), PostgreSQL as authoritative store, Redis optionally for cache/rate limits/queue, S3-compatible private object storage and CDN for approved public assets, managed queue/worker, container deployment, managed secrets, telemetry and CI. HTML/CSS/Canvas as appropriate for original game UI with accessible DOM controls; avoid mandatory heavy game framework initially. Evaluate provider costs and team skills before commitment.

```
Customer mobile Web/PWA   Business/Admin Web    Staff/Agency Web
                |                 |                    |
                +-------- HTTPS API / gateway ---------+
                                  |
   Identity | Tenant | Experience | Campaign | Games | Rewards
   Loyalty  | CRM    | Forms      | Feedback | Billing | Integrations
                                  |
         PostgreSQL (transactions + outbox + audit)
           |                  |                   |
     private assets      job workers        analytics projection
                         providers          reports/monitoring
```

Suggested repository:

```
apps/{dashboard,customer,staff,api,worker}
packages/{ui,game-sdk,games,contracts,db,auth,telemetry,config}
docs/{product,architecture,adr,api,security,runbooks,testing}
infra/ ; tests/{integration,e2e,load,security}
```

Rules: strict TypeScript, schema-validated shared contracts, migration-only DB changes, reproducible tests, ADRs for important decisions, no secrets in Git, protected main branch, review-required PRs, separate dev/staging/prod, isolated test tenants, feature flags, backward-compatible API/data changes, forward fixes with rollback plans. Avoid premature microservices. Extract high-throughput analytics or games services only if metrics justify it.

## 8. Logical database design

All tenant-owned records carry tenant_id with composite FK/unique constraints where applicable. UUID/ULID identifiers, UTC timestamps, branch timezone separately, version, soft deletion only when retention policy permits. Use explicit scoping and defense-in-depth PostgreSQL row-level security where suitable; workers establish tenant context. Maintain global platform records separately. PII, tokens and secrets separated/encrypted.

| Domain | Tables/entities |
| --- | --- |
| Identity | tenants, locations, users, memberships, roles, permissions, invitations, customers, customer_identities, consent_events |
| Builder | themes, assets, experiences, experience_versions, experience_nodes, transitions, templates |
| Campaign | campaigns, campaign_versions, eligibility_rules, campaign_channels, qr_links, participation_counters |
| Games | game_types, game_configs, game_sessions, game_actions, game_outcomes, streak_checkins |
| Rewards | prize_pools, prizes, reward_inventory, budget_ledgers, reservations, issued_rewards, coupon_tokens, redemptions, reward_events |
| Loyalty | loyalty_programs, earning_rules, point_accounts, point_postings, stamp_events, tiers, customer_tiers, referrals |
| Feedback/forms | form_versions, submissions, form_answers, survey_versions, feedback_entries, support_cases |
| CRM/marketing | customer_tags, segments, segment_memberships, automation_versions, message_templates, message_jobs, deliveries, suppressions |
| Billing | plans, entitlements, subscriptions, invoices, provider_events, usage_counters |
| Integrations | connector_accounts, webhook_endpoints, webhook_events, integration_jobs |
| Observability | events, outbox, idempotency_records, audit_events, data_requests |

Hard invariants: unique session eligible play identity per rule/window; at most one authoritative outcome per session; unique reward issuance per outcome/reward rule; reservations/issue/redemptions must never exceed stock/budget; unique loyalty posting reference per source event; unique webhook provider event; atomic consent history; only published version accessible from public routes. Constraints and row locking/source event references, not frontend timers, enforce correctness. Use per-pool locking or conditional UPDATE and retry conflicts; consistent lock order. Keep an outbox event in same transaction as business writes, then asynchronously dispatch with idempotent consumers.

## 9. API design and core flows

REST/JSON versioned API with OpenAPI spec, structured errors, pagination, rate limits, trace ID and idempotency key for state changes. Example routes (illustrative; final contracts generated during technical design):

| API | Purpose/access |
| --- | --- |
| POST /v1/admin/tenants/:id/memberships | Owner/admin scoped invitation |
| POST /v1/experiences, PATCH /v1/experiences/:id/draft | Authorized draft edits with optimistic concurrency |
| POST /v1/experiences/:id/publish | Validate and freeze version with If-Match |
| POST /v1/campaigns/:id/publish, /pause | Authorized lifecycle transition and audit |
| GET /q/:publicCode | Resolve opaque QR to permitted active experience |
| POST /v1/public/sessions | Resolve public token; verify eligibility and create session |
| GET /v1/public/sessions/:id | Resume scoped session with signed/opaque credential |
| POST /v1/public/sessions/:id/actions | Validate answer/move or progress; idempotency |
| POST /v1/public/sessions/:id/complete | Authoritative outcome and transactional reward issuance |
| POST /v1/public/rewards/:id/claim | Verify customer and claim scoped reward |
| POST /v1/staff/redemptions/validate | Staff permission + eligible location preview |
| POST /v1/staff/redemptions | Atomic redemption with idempotency |
| POST /v1/public/forms/:id/submissions | Validate schema/version and consent |
| GET /v1/customer/wallet | Verified customer/tenant scoped rewards and ledger |
| POST /v1/integrations/:provider/webhooks | Signature, event id, mapping and dedupe |
| GET /v1/analytics/campaigns/:id | Role-scoped metrics and ranges |

Use session cookie/token securely; never trust tenant_id/customer_id from arbitrary request body. CSRF for browser session writes, CORS allowlist, secure cookies, token expiry and revocation. Public endpoints expose only published content and minimal data. Tokenized links expire or rotate; QR references never contain phone, email or coupon plaintext.

### End-to-end transactional flow

1. Resolve QR to eligible live campaign, record view.
2. Evaluate identity/device/customer/date/branch constraints; if identity is required, verify first; allow guest only where safe.
3. Pin active version and create bounded session; lock/consume participation entitlement according to campaign rule.
4. Submit game actions or complete. Server validates challenge; chance outcome derived using eligible pool and cryptographic RNG.
5. In one transaction enforce per-session uniqueness, cap and budget, issue/reserve reward, write audit/outbox. If stock exhausted use declared fallback, otherwise no reward. Retry returns prior result; no new random draw.
6. Claim in verified wallet where required; customer displays voucher.
7. Cashier validates token/branch and confirms redeem; one ACID transaction; write outbox.
8. Analytics and delivery workers consume events idempotently. Customer can contact support with session/reference; never expose RNG secrets or other customers' data.

## 10. Security, privacy, abuse prevention and accessibility

Threat model: cross-tenant data leakage, stolen vouchers, coupon sharing, repeated spins, forged scores, bot farms, self-referrals, forged purchase events, privilege escalation, webhook replays, image uploads, XSS/CSRF, spam, account takeover, abuse by staff and AI prompt injection. Controls: strict authorization, OTP retry/attempt limits, MFA for staff/admin, validated sessions and signed event source, secure tokens, rate limits, per-customer rules, optional fraud step-up, transaction caps, suspicious event monitoring, audit events, least privilege, encrypted storage/transit, CSP, asset type/size scanning, secret rotation, independent security review and dependency scans. Device signals are abuse hints, not definitive identities; collect minimised data, avoid intrusive fingerprinting. Staff redemption requires network and access; no offline double-spend promise.

Privacy: purpose limitation, clear separate consents, data inventory/retention/deletion, export requests, consent logs, deletion workflow preserving legally necessary anonymised ledger/audit where appropriate, opt-out and suppression. Avoid children-targeted data collection until specifically designed/reviewed. Do not promise regulatory compliance before qualified review. Launch review of local promotional, review-platform and communication requirements; age/region restrictions as needed.

Accessibility: target WCAG 2.2 AA, keyboard labels and focus, reduced motion, tap alternatives to scratch/swipe, no color-only outcomes, contrast, text scaling, screen-reader announcements, playable on low-end phones and weak networks, localizable content incl. Tamil; test actual Android and iOS browsers.

## 11. Testing and quality gates

| Test layer | Coverage |
| --- | --- |
| Unit/property | Weight totals, game rules, seeded puzzles, deterministic scores, all state transitions, date caps, reward policy, ledger arithmetic |
| Database integration | Constraints, concurrency with last prize, budget race, valid/invalid void, double redemption, duplicate reward credit, tenant composite constraints |
| API/contract | Auth, RBAC/branch matrix, tenant isolation, expired/forged tokens, optimistic publish, schema validation, idempotency and retries, signed webhooks |
| Browser E2E | Merchant create → preview → publish → QR → play → reward → claim → staff redeem → analytics; all 18 catalog interactions; keyboard/reduced motion and reload |
| Game-specific | Each G01–G18 test listed in catalog; boundary, invalid input, replay, abandoned session, difficulty and mobile layout |
| Abuse/security | Bot/rate limit, OTP abuse, score tampering, copied tokens, cross-tenant reads/exports, XSS from form/assets, review gate prevention, replay and upload attacks |
| Load | Burst QR scans, last-stock contention, reward/ledger reconciliation, peak campaign start, notification backlog, graceful throttling |
| Reliability | Worker/idempotency after crash, outbox replay, provider outage, backup restore, deployment rollback, expired reservations |
| UAT | Merchants and customers test real pilot campaigns, staff redemption, accessibility, Tamil-ready layout, data export and support |

CI runs lint/typecheck/unit/integration and build; staging E2E and migration dry run before release; security scans and manual exploratory UAT. Target initial SLO assumptions to validate: 99.9% monthly API availability, p95 API under 500 ms for normal non-provider-dependent requests, customer initial usable experience under 3 seconds on representative mobile network, 100 concurrent play completions in a pilot burst with no double issue, RPO ≤ 15 minutes/RTO ≤ 4 hours subject to chosen infrastructure. Do not treat estimates as measured results. Readiness: zero known critical/high exploitable security defects, no P0/P1 product issues, demonstrated invariants, backup restore test, monitor and runbook, approval by product and engineering.

## 12. Roadmap, dependencies and initial backlog

All 18 games are in the master scope. Time estimates are illustrative planning ranges for 5–7 contributors (product/design, 2–3 full-stack engineers, QA, part-time DevOps/security); actual duration depends on scope, experience, vendors, asset production and pilot feedback. Weeks are relative to kickoff, not committed dates. Workstreams can overlap but release gates are sequential.

| Release | Indicative window | Modules and deliverables | Exit gates |
| --- | --- | --- | --- |
| R0 Discovery & foundations | Weeks 1–3 | Validate target segments; journeys/Figma; architecture ADRs, threat model, schema, monorepo, CI, design system, game SDK prototype, rules review | Scope and UX approved; demo prototype; architecture/test plan approved |
| R1 MVP/pilot | Weeks 4–12 | M01–M10 core, M15 basics, M16 manual pilot entitlements, M20; G01 Spin, G02 Scratch, G04 Mystery Box; customer/staff/admin; QR, coupons, basic feedback/forms | End-to-end pilot; last-stock/redemption tests; branch scope; no review gating; support runbook |
| R2 Loyalty & skill games | Weeks 13–20 | M03 branch logic, M09–M13, M15 cohorts, G03 Memory, G05 Quiz, G06 Streaks; wallet/CRM, tiers/stamps/referrals | Ledger reconciles; verified purchase, opt-in and streak boundaries; 6 catalog entries |
| R3 Expansion & monetization | Weeks 21–34 | G07–G18; M14, M16 automated billing, M17 connectors including Qdots option, M15 reporting; template library, regional controls | All 18 playable; integrations sandbox validated; billing, opt-out, load/restore and regional game approval |
| R4 Intelligence & enterprise | Weeks 35–44 | M18/M19, advanced analytics, agency and custom domains, enterprise controls, additional accessibility/localization | Human review of AI, domain/tenant boundaries, security and operational readiness |

Parallel tracks: UX and original artwork, shared API/data model, customer runtime, merchant/staff dashboards, QA, infrastructure and property/security tests. Assign explicit component ownership; avoid divergent reward implementations.

Initial work packages (implement in dependency order):

- EP01 foundation: repo and ADR, CI, migrations, structured logging, environments, auth, tenant/RBAC, seed tenants.
- EP02 builder and brand: design tokens, typed nodes, themes/assets, draft CRUD, preview, version/publish, rollback.
- EP03 campaign/QR: lifecycle/schedules, participation policy, link generation, short resolver, export QR, scan events.
- EP04 engine: SDK, session lifecycle, idempotency, outcome service, stock/budget, atomic prize issuance, fraud hooks; build G01 first as vertical slice.
- EP05 rewards/staff: claim, wallet-lite, voucher, validate/redeem, reversals, audit. Ship G02/G04 using same engine.
- EP06 feedback/forms: schema and version, renderer, submission, support workflow, independent public review links, export.
- EP07 analytics/pilot: outbox, event schema, funnels, reconcile metrics, merchant pilot, accessibility and load testing.
- EP08 loyalty/CRM: verified identity, customer timeline, consent, ledger, tiers/stamps, referrals, G03/G05/G06.
- EP09 games expansion: batches of promotional G07/G12/G13 (subject to approval); puzzle G09/G10/G16; knowledge/skill G08/G11/G14/G15/G17/G18; each with config editor, renderer, validator, tests, accessibility and rollout flag.
- EP10 growth: segmentation, automation/jobs, messaging and verified purchase adapters, Qdots integration option, SaaS plans/billing.
- EP11 AI/agency: reviewed generation, policy/data controls, agency scopes, templates, white label and domain verification.

Definition of done per story: signed-off acceptance criteria; UI states incl. error/loading/empty; tenant permissions; migrations and API docs; unit/integration/E2E as needed; accessibility; observability; security/privacy check; feature flag/release plan; tested rollback; stakeholder demo. First sprint goal: build tenant-scoped vertical skeleton and a demo spin campaign with simulated stock, no real reward issuance. Next sprint hardens transaction and staff redemption before additional game modules.

## 13. Deployment, observability and incident operations

Development, staging, production isolated; separate DBs/storage/providers, no production secrets or customer data in development. Automated deploy with migrations preflight, backwards-compatible schema, feature flags, canary/rolling deploy and rollback. CDN/caching for public static assets only; never cache customer wallet or session responses publicly. Database backup/PITR, restore drills, log/metric retention, alerts for error rates, latency, OTP failures, suspicious attempts, queue lag, stock mismatches, duplicate redemption and provider outages. Alert owner and incident escalation defined. Operational dashboards by tenant-safe aggregates; audit access to support console. Emergency stop for campaigns and individual games, keep existing issued voucher obligations visible. Runbooks for exhaustion, provider outage, account compromise, payment mismatch, redemption disputes and data requests.

## 14. Commercial plan and open decisions

A limited merchant pilot across 3–5 willing businesses (restaurant, retail and service examples) should validate onboarding, actual staff use, customer completion, repeat purchase measurement and merchant willingness to pay. Use measurable feedback rather than assuming uptake. Pilot contributions and budget are not yet secured.

| Decision | Recommended starting point | Owner/when |
| --- | --- | --- |
| Brand name/identity | Neutral working name; distinct from existing brands; verify domain/trademark | Product owner, R0 |
| First use case | QR campaigns, rewards, forms and feedback for local merchants | Product owner, R0 |
| Launch region/prizes | India-first assumption; free promotional games, no wagering/cash-out; legal/prize review | Product + qualified counsel, R0 |
| Team/budget/hosting | Confirm team/skills, vendor costs, service limits and security requirements | Engineering lead/owner, R0 |
| Identity/contact | Guest interaction, OTP for value-bearing rewards; consent and retention policy | Product/security, R0 |
| Monetization | Monthly tiered B2B SaaS; transparent quotas; price after pilot | Product/finance, R1–R3 |
| POS/commerce providers | Choose pilot merchant system; Qdots connection via stable links/API | Integration lead, R1–R3 |
| Native apps | Defer; mobile browser/PWA first | Product, R2 review |
| AI and white label | Defer until transactional product proven | Product, R3 review |
| Technical stack | Validate proposed stack with team, choose hosting and messaging providers | Engineering lead, R0 |

## 15. Approval checklist and next deliverable

- ☐ Approve product positioning and multi-tenant web-first architecture.
- ☐ Confirm all 18 game modules and release priority, especially slot-style branding.
- ☐ Select first merchant types and pilot locations.
- ☐ Confirm development team, budget, target timeline and vendor constraints.
- ☐ Approve identity, prize/points rules and regional policy review.
- ☐ Decide product name and design direction.
- ☐ Convert this baseline into detailed PRD, wireframes, API/schema ADRs and ticket-level sprint backlog before production coding.

This is a proposed master plan, not implementation, a legally verified compliance assessment, committed schedule, finalized architecture or production-ready specification. Validate decisions in R0 and maintain version history as the project evolves.
