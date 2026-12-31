# Threat model

Version 0.1 · 26 Dec 2026 · Method: STRIDE per component plus the plan's abuse cases (§10). Review at every phase gate
and before the pilot. An **independent** security review is required before real customer data (plan §10, §11).

## Assets

Tenant business data; customer personal data (Phase 1+: phone/e-mail, consent, visits); reward inventory, vouchers and
points (money-like value); staff accounts and sessions; platform staff accounts; audit logs; secrets (DB passwords,
CSRF secret, provider keys).

## Trust boundaries

```mermaid
flowchart LR
  subgraph Internet
    C[Customer browser]:::u
    S[Staff browser]:::u
    B[Business browser]:::u
    P[Platform staff browser]:::u
    X[Attacker]:::x
  end
  subgraph Edge
    W[Web apps ×5\nsame-origin /api proxy]
  end
  subgraph Core
    A[API]
    K[Worker]
  end
  subgraph Data
    D[(PostgreSQL\nRLS)]
  end
  C & S & B & P & X --> W --> A --> D
  K --> D
  K -.-> V[[Third-party providers]]
  classDef u fill:#eef;
  classDef x fill:#fee;
```

Boundaries: browser ↔ web app (TLS, CSP, cookies); web app ↔ API (proxy, Origin, client header); API ↔ database (app
role without BYPASSRLS); worker ↔ providers (signed requests, Phase 1+).

## STRIDE analysis (Phase 0 scope)

| Threat | Example | Controls in place | Status / remaining |
| --- | --- | --- | --- |
| **S**poofing — credential stuffing | Bots try leaked passwords | argon2id; generic errors; equal-time unknown-user path; per-account lockout with back-off; per-IP login limit (10/min) | ✅ tested. Remaining: breached-password check (QB-128), distributed rate limits (QB-121). MFA (QB-119) deferred by the owner: risk accepted (D-040, R-15) |
| Spoofing — session theft | Stolen cookie reused | HttpOnly, SameSite=Lax, Secure + `__Host-` (prod), 256-bit token hashed at rest, idle/absolute expiry, revocation, client binding | ✅ tested. Remaining: session list + "sign out everywhere" (Phase 1) |
| Spoofing — invitation token misuse | Forwarded link used by someone else | 256-bit single-use token, hashed, 7-day expiry, revocable, masked preview, existing accounts must sign in | ✅ tested. Remaining: e-mail delivery + e-mail verification (QB-120, QB-127) |
| **T**ampering — cross-tenant writes | Change another tenant's location by id | Membership check per request; RLS WITH CHECK; explicit tenant filters; composite FKs | ✅ tested at API and DB layers |
| Tampering — mass assignment / hidden fields | Send `tenantId`, `role` in bodies | Zod schemas whitelist inputs; tenant from path + membership; role changes owner-only | ✅ |
| Tampering — lost updates | Two editors overwrite | `If-Match` + version | ✅ tested |
| Tampering — audit log | Hide actions | Append-only: privileges revoked + trigger | ✅ tested |
| **R**epudiation | "I never suspended that tenant" | Tenant + platform audit with actor, IP, user agent, trace id, reason | ✅ |
| **I**nformation disclosure — tenant enumeration | Probe tenant ids | 404 for non-members; UUIDv7 ids are not secrets but access requires membership | ✅ |
| Information disclosure — over-broad responses | Password hash leaks in JSON | Response serialised through contract schema (unknown fields stripped) | ✅ tested |
| Information disclosure — logs | Tokens/e-mails in logs | pino redaction list (cookies, auth, CSRF, idempotency keys, passwords, tokens, e-mail, phone) | ✅ tested |
| Information disclosure — caching | Shared caches store responses | `Cache-Control: no-store` on API | ✅ |
| **D**enial of service | Flood login/preview | Per-IP limits; 100 kB body limit; statement timeout 15 s; pool limits | ✅ basic. Remaining: CDN/WAF, distributed limits |
| **E**levation — privilege escalation | Admin promotes self to owner | `member.manage` owner-only; last-owner protection; platform routes need platform role and admin-client session | ✅ tested |
| Elevation — client confusion | Dashboard session calls admin API | Sessions bound to client; per-client cookies | ✅ tested |
| Elevation — CSRF | Malicious site posts with victim cookie | SameSite=Lax + CSRF HMAC token + Origin allow-list | ✅ tested |
| Elevation — SQL injection | Crafted input | Parameterised queries (Drizzle); identifiers validated in bootstrap | ✅ |
| Elevation — XSS | Script in names | React escapes output; CSP; no `dangerouslySetInnerHTML` | ⚠ CSP allows inline scripts (TD-02 → nonce CSP, QB-122) |

## Public play (Sprint 1)

| Threat | Example | Controls in place | Status / remaining |
| --- | --- | --- | --- |
| Enumerating QR codes | Bots guess codes to find campaigns | 128-bit random codes; per-IP limits (60/min view, 20/min writes); unknown codes 404 | ✅ tested. Remaining: distributed limits (QB-121) |
| Cross-tenant access through public routes | Crafted ids reach another business | Code resolved by a definer function returning ids only; then RLS context; session must match campaign and device | ✅ tested |
| Replaying or forging a spin | Re-spin until a prize; spin another device's session | One outcome per session (unique), retries replay it; session bound to device hash; another device gets 404 | ✅ tested |
| Overselling prizes | Many phones spin for the last unit | Row locks on session and prize rows, conditional decrement, declared fallback, no re-roll | ✅ tested (100 parallel plays → 1 voucher) |
| Overspending the prize budget | Many phones win at once when little budget is left | The spend is read after the campaign's prize rows are locked; a prize it cannot pay for counts as out of stock; one append-only ledger entry per voucher, unique, in the same transaction (D-043) | ✅ tested (30 parallel plays with a budget for 3 → 3 vouchers, ledger = vouchers) |
| Playing outside the campaign's dates | A QR code scanned before the start or after the end; a phone whose clock is wrong; a background job running late | Start and end are checked with the server's clock at every request (view, start, play); the phone's clock is never used; no job has to flip the status on time; once the end passes, pause, resume, style and new QR codes are refused too (D-045) | ✅ tested (scheduled → live → ended with the status untouched; refused plays before and after) |
| Bypassing the daily limit | Clear cookies or use many browsers | Device cookie limit is soft; per-IP limits | ⚠️ Accepted for demo. Remaining: OTP-verified customers for valuable rewards (GAP-01/02) |
| Cross-site play | Another site posts to the play API | SameSite=Lax device cookie; Origin allowlist on writes | ✅ tested (foreign origin → 403) |
| Real prizes before controls exist | Demo campaign treated as real | `demo_mode` and the voucher `demo` flag forced by check constraints; every voucher screen says "practice only, not a real reward" (D-027) | ✅ until OTP-verified customers exist (GAP-01/02) |
| Guessing or stealing voucher codes | Bots or staff try codes; a database copy leaks | 60-bit codes from a keyed HMAC, only a second keyed hash stored; codes only in request bodies; staff-only check route with per-IP limit (60/min); codes never in events or logs | ✅ tested. Remaining: claim into a verified wallet (OTP) |
| Double spending a voucher | Two cashiers redeem the same code at once | Voucher row lock plus a partial unique index on live redemptions; Idempotency-Key replays | ✅ tested (8 parallel redeems → 1 success) |
| Staff abusing undo | Redeem, undo, redeem again | Undo needs an approver at that branch; cashier requests wait for approval; self-approved undos flagged; all audited; records never deleted or edited (column grants, triggers); finance downloads every redemption with undone ones marked | ✅ tested. Remaining: alerts on unusual undo counts |
| A voucher code shared online | A code posted on a coupon group is redeemed by others | Owner or admin finds it by its code and cancels it (final, audited, reason kept); the counter refuses it with 410; a database trigger keeps it cancelled | ✅ tested |
| Spreadsheet formula injection | A prize name or note typed as `=HYPERLINK(...)` runs when finance opens the CSV | Any cell that starts with `=`, `+`, `-`, `@`, tab or CR is prefixed with an apostrophe; quotes doubled | ✅ unit tested |
| Choosing the winning box | A script opens box after box, or many at once, hoping one holds a prize | The box is stored but never read by the draw; one outcome per session; the first valid call decides and later calls get the stored result | ✅ tested (8 taps at once on different boxes → one outcome, one voucher) |
| Reading the result before playing | A customer inspects the page to see what the card or a box holds | The play view carries odds and labels only, never prize ids or a result; the result exists only after `/complete` | ✅ tested |
| Review gating | Only happy customers are sent to the public review page | The link belongs to the branch, not to a rating or a prize; the play page carries it for every customer before and after playing; the feedback answer carries no link; no setting ties it to stars or results (D-041) | ✅ tested: the API gives the same link to a winner who gave 5 stars and a non-winner who gave 1, and the browser journey shows the same link on both phones (D-042) |
| Fake or flooded feedback | Bots fill the inbox, or write about someone else's visit | Only for a played session, from the phone that played it; one per session (unique, row lock); per-IP limit 20 a minute; comment up to 500 characters | ✅ tested. Remaining: as with the daily limit, the device cookie is soft (R-14) |
| Hiding complaints | Someone edits or deletes bad feedback | Append-only for the runtime role (no UPDATE, DELETE or TRUNCATE) plus triggers | ✅ tested |
| Feedback that identifies a customer | The inbox shows who said what | No name, phone or e-mail asked or stored; the inbox shows branch, campaign, game and time; members limited to some branches see only those | ✅ tested. Remaining: comments are free text, so a customer may type personal details; retention and deletion rules for feedback come with the privacy work before real customers (DEP-06) |
| Downloads leaking data | Someone exports reward data they should not see | Finance, owner and admin only; members limited to some branches get only those branches; never voucher codes; each download audited with its period | ✅ tested |

## Abuse cases for later phases (plan §10)

| Abuse | Planned controls | Phase |
| --- | --- | --- |
| Repeated spins / bot farms | Participation limits enforced in DB transactions, OTP for value rewards, rate limits per session/IP/device hint, anomaly alerts | 1 |
| Forged scores / client-decided prizes | Server-assigned outcomes (SDK), seeded challenges, transcript validation, plausibility timing | 1–3 |
| Stolen/shared vouchers | High-entropy tokens, branch checks, online redemption only, idempotent redeem, audit | 1 |
| Staff abuse | Branch scope, cashier cannot edit value, void approval, audit, reconciliation exports | 1 |
| Self-referrals | Verified identity, caps, qualifying event | 2 |
| Forged purchase events / webhook replay | Signature verification, unique provider event ids, sandbox | 2–3 |
| Image/file uploads | Type/size validation, malware scan, private storage, CDN for approved assets only | 1–2 |
| Spam via forms | Rate limits, honeypot/bot checks, duplicate policy | 1 |
| Review gating | The review link is a branch setting shown to every customer alike; nothing can condition it (D-041) | 1 (server done) |
| Account takeover of owners | MFA, session management, new-device alerts | 1 |
| AI prompt injection / data leakage | Human approval, redaction, tenant isolation, output filtering | 4 |

## Security requirements checklist (ASVS-inspired, Phase 0)

- [x] Passwords hashed with argon2id; policy by length; lockout
- [x] Session tokens random, hashed, expiring, revocable; cookie flags
- [x] CSRF protection for cookie-authenticated writes
- [x] Authorisation on every route, deny by default, tested matrix
- [x] Tenant isolation in DB (RLS) and app
- [x] Input validation and output whitelisting
- [x] Security headers (helmet on API; CSP, frame denial, nosniff, referrer and permissions policies on web)
- [x] Secrets via environment only; `.env` ignored; gitleaks in CI; production refuses local default DB passwords
- [x] Dependency audit in CI (no known high/critical at time of writing)
- [ ] MFA for privileged roles (Phase 1, before real tenants)
- [ ] Nonce-based CSP (Phase 1)
- [ ] Centralised monitoring and alerting (with hosting)
- [ ] Independent penetration test before pilot
