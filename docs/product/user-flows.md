# User flows

Flows marked **Built** run end to end today (Phase 0) and are covered by tests; **Design** flows guide Phase 1+ work and
follow the plan's transactional rules (§5, §9). Diagrams use Mermaid.

## F1 Tenant onboarding — Built

Platform staff create the business and its first owner invitation in one transaction; the owner accepts and lands in
the dashboard.

```mermaid
sequenceDiagram
  actor Admin as Platform admin
  participant AC as Admin console
  participant API
  participant DB as PostgreSQL
  actor Owner
  participant D as Business dashboard
  Admin->>AC: New tenant (name, slug, owner e-mail)
  AC->>API: POST /v1/admin/tenants + Idempotency-Key
  API->>DB: tenant + owner invitation + audit + outbox (one transaction)
  API-->>AC: tenant + one-time invitation token
  AC-->>Admin: Invitation link (shown once)
  Admin-->>Owner: shares link (e-mail delivery in Phase 1)
  Owner->>D: /invite/{token}
  D->>API: GET /v1/invitations/{token}
  API-->>D: business, role, masked e-mail
  Owner->>D: name + password
  D->>API: POST /v1/invitations/{token}/accept
  API->>DB: claim invitation, create user + membership, audit, session
  API-->>D: signed in (session cookie)
```

Edge cases (tested): duplicate slug → 409; retried request with same key → same tenant; expired/revoked/used token →
410; existing account must sign in first; concurrent accepts → exactly one succeeds.

## F2 Team and branch scope — Built

```mermaid
flowchart LR
  O[Owner: Team page] -->|Invite e-mail + role + locations| I[Invitation pending]
  I -->|Accept link| M[Membership]
  M -->|Cashier/Branch manager| S[Staff app: only assigned branches]
  M -->|Marketer/Analyst/Finance| B[Dashboard: role-limited]
  O -->|Change role/scope/status| M
  M -. next request .-> X[New permissions apply immediately]
```

Rules: owners manage the team; the last active owner cannot be demoted or suspended; branch-scoped roles need at least
one active location; locations from another tenant are rejected.

## F3 Location management — Built

Create (idempotent), list (branch-scoped), update/archive with `If-Match` (stale edits get 412 and the UI reloads).

## F4 Sign-in and session — Built

```mermaid
flowchart TD
  A[Sign-in form] --> B{Credentials valid?}
  B -- no --> C[Generic error; failure counted] --> D{5 failures?}
  D -- yes --> E[Account locked 1, 2, 4… min]
  B -- yes --> F{Allowed in this app?}
  F -- no --> G[403 no_access]
  F -- yes --> H[Session cookie for this app + CSRF token]
  H --> I[Every request: client header + cookie; writes also CSRF + Origin]
```

## F5 Create and publish a campaign — Design (Phase 1)

1. Marketer opens Experience builder → picks template (e.g. Restaurant: Welcome → Spin & Win → Coupon → optional private feedback).
2. Configures Spin & Win in Game Studio (slices, odds totalling 100 %, fallback slice, reward pool, limits, schedule).
3. Validation: weights = 100 %, required art, affordable budget, valid dates, reward caps, terms present, review link independent of outcome.
4. Preview with simulated rewards (no inventory use).
5. Publish (needs `campaign.publish`): immutable version; QR codes generated per location/table.
6. Pause/stop: no new sessions; issued rewards stay valid; emergency stop is audited.

## F6 Customer play → reward → claim — Design (Phase 1)

```mermaid
sequenceDiagram
  actor C as Customer
  participant P as Customer PWA
  participant API
  participant DB as PostgreSQL
  C->>P: Scan QR (/q/{code})
  P->>API: resolve code → live campaign, record view
  API->>API: eligibility (date, branch, limits, identity rule)
  opt reward needs verified identity
    P->>API: OTP request/verify
  end
  P->>API: POST /v1/public/sessions (pins campaign version)
  API->>DB: session + participation entitlement (locked)
  C->>P: Spin
  P->>API: POST /sessions/{id}/complete + Idempotency-Key
  API->>DB: one tx: unique outcome per session, CSPRNG draw, stock/budget check, issue reward or fallback, audit, outbox
  API-->>P: assigned slice (wheel animates to it), voucher
  Note over P,API: Retry returns the stored result — never a new draw
  C->>P: Claim into wallet (verified customer)
```

## F7 Staff redemption — Design (Phase 1)

Cashier scans/enters voucher → `validate` shows minimal preview (reward, validity, branch) only for authorised
locations → confirm → atomic `redeem` with Idempotency-Key (repeat with same key returns the original result; any other
attempt → "already redeemed") → outbox → reconciliation. Voids: cashier requests, manager/finance approves, compensating
audited operation.

## F8 Feedback with a neutral review link — Design (Phase 1)

Private rating/NPS/comments go to the business inbox. The public review link is always shown the same way to everyone,
regardless of rating or reward — no gating, no incentive. The builder rejects flows that condition the review link.

## F9 Loyalty earn and wallet — Design (Phase 2)

Verified customer → verified purchase (POS event or staff-approved receipt) → append-only ledger posting (unique per source
event) → balance projection → tier/stamp evaluation → wallet. Duplicate source events are ignored.

## F10 Agency client management — Design (Phase 4)

Agency admin → delegated access to client tenants only → templates → verified custom domain → aggregated usage/billing.
