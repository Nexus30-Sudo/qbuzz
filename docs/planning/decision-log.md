# Decision log

Every product or engineering decision, with its reason and who made it. Architecture-level decisions also have an ADR in
[`docs/architecture/decisions/`](../architecture/decisions/README.md). Newest last. Status: **Approved** (by the product
owner), **Taken** (by engineering, reversible, within delegated authority), **Proposed** (needs owner approval).

| ID | Date | Decision | Reason / assumption | By | Status |
| --- | --- | --- | --- | --- | --- |
| D-001 | 2026-12-26 | Product name is **QBUZZ**. | Product owner instruction. Trademark/domain check pending (R-01). | Owner | Approved |
| D-002 | 2026-12-26 | Treat Master Development Plan v1.0 as the baseline spec and start Phase 0. Phases 0–4 = releases R0–R4. | Owner brief. | Owner | Approved |
| D-003 | 2026-12-26 | Monorepo with pnpm workspaces + Turborepo; package scope `@qbuzz/*`. | Plan §7; ADR-0002. | Eng | Taken |
| D-004 | 2026-12-26 | Modular monolith: one NestJS API + one worker; five Next.js apps. | Plan §7; ADR-0003. | Eng | Taken |
| D-005 | 2026-12-26 | TypeScript 6.0 (not 7); Node 22 now, Node 24 before production. | Tooling compatibility; Node 22 EOL Apr 2027. ADR-0004. | Eng | Taken |
| D-006 | 2026-12-26 | PostgreSQL 16+ with Drizzle ORM and committed SQL migrations. | No native binaries, SQL-first. ADR-0005. | Eng | Taken |
| D-007 | 2026-12-26 | Shared-schema multi-tenancy: `tenant_id` everywhere, RLS on every tenant table, explicit filters, composite FKs, separate owner/app DB roles. | Plan §8 defense in depth. ADR-0006. | Eng | Taken |
| D-008 | 2026-12-26 | First-party auth: argon2id, opaque hashed session tokens in HttpOnly cookies per client app, CSRF token + Origin check, account lockout. | Control, tenancy integration, no lock-in. ADR-0007. | Eng | Taken |
| D-009 | 2026-12-26 | Fixed RBAC role matrix in code with branch (location) scope; deny by default; owners only manage team and billing; marketers cannot publish by default. | Plan §2 wording. ADR-0008. | Eng | Taken |
| D-010 | 2026-12-26 | Contract-first REST API: Zod route registry drives validation, response whitelisting and the generated OpenAPI 3.1 document; RFC 9457 problem details; cursor pagination; Idempotency-Key; If-Match. | Plan §9. ADR-0009. | Eng | Taken |
| D-011 | 2026-12-26 | Transactional outbox in PostgreSQL dispatched by the worker (SKIP LOCKED); no Redis in Phase 0. | Consistency; fewer moving parts. ADR-0010. | Eng | Taken |
| D-012 | 2026-12-26 | Chance outcomes: server CSPRNG, integer basis-point weights summing to 100%, declared no-prize fallback when stock runs out, never re-roll; odds disclosed. | Plan §4. ADR-0011. | Eng | Taken |
| D-013 | 2026-12-26 | Design system: Tailwind v4 + CSS-variable tokens ("Buzz Violet" + "Honey"), Plus Jakarta Sans with Noto Sans Tamil fallback; AA contrast enforced by tests. | Original premium identity; Tamil-ready. ADR-0012. | Eng | Taken |
| D-014 | 2026-12-26 | Web apps call the API through a same-origin `/api` rewrite (cookies stay host-only per app). | Simpler, safer cookies; no CORS. ADR-0007. | Eng | Taken |
| D-015 | 2026-12-26 | Non-members get **404** for a tenant (no tenant enumeration); members lacking permission get 403. | Privacy. | Eng | Taken |
| D-016 | 2026-12-26 | Invitation links are shown once to the inviter (no e-mail provider yet); tokens stored hashed; 7-day expiry. | No provider approved (DEP-03). | Eng | Taken |
| D-017 | 2026-12-26 | Password policy: 12–128 characters (code points), common-password and e-mail checks; lockout after 5 failures with exponential back-off up to 60 min. | NIST 800-63B style. | Eng | Taken |
| D-018 | 2026-12-26 | Session lifetimes: admin 8 h / 30 min idle; dashboard & agency 7 d / 12 h idle; staff 14 h / 4 h idle. | Risk-based per app. | Eng | Taken (review with owner) |
| D-019 | 2026-12-26 | CI runs on every PR and push to main (GitHub Actions free minutes for private repos); can be switched to manual if minutes become a concern. | Brief requires CI; cost is within free tier for this volume. | Eng | Proposed |
| D-020 | 2026-12-26 | Repository name is **`qbuzz`** (private repo `Nexus30-Sudo/qbuzz`, created by the owner). | Matches the product name; owner's choice. | Owner | Approved |
| D-021 | 2026-12-26 | Six built-in wheel styles (Royal Gold, Neon Carnival, Festive Marigold, Cosmic Aurora, Midnight Luxe, QBUZZ Classic) with optional lights, confetti, sound and vibration, as shown in the design canvas. UI is mocked up and approved before it is built. | Owner asked for themed wheels and a surreal customer experience. | Owner | Approved |
| D-022 | 2026-12-26 | A campaign's look is stored apart from its game config and can change until the campaign ends; odds and prizes cannot change through it (ADR 0014). | Cosmetics must never touch fairness-critical data. | Eng | Taken |
| D-023 | 2026-12-26 | Merchant brand-colours style ("Your brand colours"): three colours chosen by the business, as designed in the canvas. | Some businesses want their brand colours; owner approved the design on 26 Dec. | Owner | Approved |
| D-024 | 2026-12-26 | Readability fixes to the approved styles: light wheel labels get a thin outline in a deep shade of their slice where the shine could drop them below 4.5:1; when the last slice would share the first slice's colour, it takes another (Royal Gold gets a wine closing slice). | Measured: the shine took some resting labels to about 3:1; odd slice counts put two same-coloured slices side by side. | Owner | Approved (owner chose the outline over a softer shine, 26 Dec) |
| D-025 | 2026-12-26 | Businesses choose the wheel's shine: Glossy (default), Soft or Flat, as in the approved canvas mockup. Outlines stay automatic, only where words need them. | Owner asked for the shine to be customisable by the merchant. | Owner | Approved |
