# API contracts

- Machine-readable: [`openapi.json`](openapi.json) (OpenAPI 3.1, generated — do not edit; `pnpm openapi:generate`).
- Source of truth: [`packages/contracts/src/routes.ts`](../../packages/contracts/src/routes.ts).
- Served at `GET /openapi.json` outside production.
- Decision: [ADR-0009](decisions/0009-contract-first-rest-api.md).

## Conventions

| Topic | Rule |
| --- | --- |
| Base | JSON over HTTPS. Business routes under `/v1`; probes at `/health/*`. Browsers call `/api/v1/...` on their own app origin (proxied). |
| Auth | Session cookie per client app + `X-QBuzz-Client` header. Writes also send `X-CSRF-Token` (from the session response) and an allowed `Origin`. |
| Tenancy | Tenant routes are `/v1/tenants/{tenantId}/...`; the id selects a tenant, membership is checked server-side. Never trust `tenant_id`/`customer_id` from bodies. Non-members get 404. |
| Errors | `application/problem+json` (RFC 9457): `type`, `title`, `status`, `code`, `detail`, `traceId`, optional `errors[{path,message,code}]`. |
| Validation | 422 `validation_failed` with field paths like `body.email`. Malformed JSON → 400 `malformed_json`. Body limit 100 kB. |
| Pagination | `?limit=1..100&cursor=…`; response `{ items, nextCursor }`; cursors are opaque. |
| Idempotency | Creates require `Idempotency-Key` (1–255 chars `[A-Za-z0-9._:-]`). Replays return the original response with `Idempotent-Replayed: true`. Same key + different payload → 422 `idempotency_key_reused`. Keys live 24 h per user. |
| Concurrency | Editable resources return `ETag: "<version>"`; updates need `If-Match` (428 if missing, 412 `version_mismatch` if stale). |
| Rate limits | Global per-IP limit (default 300/min) plus per-route limits (login 10/min, invitation preview 30/min, accept 10/min). 429 `rate_limited` with `Retry-After`. |
| Tracing | Every response has `X-Request-Id`; errors include it as `traceId`. |
| Caching | `Cache-Control: no-store` on all API responses. |
| Responses | Serialised through the contract schema — undeclared fields are stripped. |

## Phase 0 endpoints

| Method | Path | Auth (clients) | Permission | Notes |
| --- | --- | --- | --- | --- |
| GET | `/health/live` | public | — | No dependencies |
| GET | `/health/ready` | public | — | Checks DB; 503 when not ready |
| POST | `/v1/auth/login` | public | — | Body: email, password, client. Sets cookie; returns session + CSRF token |
| GET | `/v1/auth/session` | session (all) | — | User, platform role (admin), memberships, CSRF token |
| POST | `/v1/auth/logout` | session (all) | — | 204; revokes session |
| GET | `/v1/invitations/{token}` | public | — | Preview: business, role, masked e-mail, expiry, accountExists |
| POST | `/v1/invitations/{token}/accept` | public (+ optional dashboard session) | — | New user: displayName + password. Existing user: must be signed in |
| GET | `/v1/admin/tenants` | platform (admin) | `platform.tenant.read` | Filters: status, q |
| POST | `/v1/admin/tenants` | platform (admin) | `platform.tenant.manage` | Idempotent; creates tenant + owner invitation |
| GET | `/v1/admin/tenants/{tenantId}` | platform (admin) | `platform.tenant.read` | |
| POST | `/v1/admin/tenants/{tenantId}/status` | platform (admin) | `platform.tenant.manage` | Suspend/reactivate with reason |
| GET | `/v1/admin/audit-events` | platform (admin) | `platform.audit.read` | Newest first |
| GET | `/v1/tenants/{tenantId}` | tenant (dashboard) | `tenant.read` | |
| GET | `/v1/tenants/{tenantId}/locations` | tenant (dashboard, staff) | `location.read` | Branch scope applied |
| POST | `/v1/tenants/{tenantId}/locations` | tenant (dashboard) | `location.manage` | Idempotent |
| GET | `/v1/tenants/{tenantId}/locations/{locationId}` | tenant (dashboard, staff) | `location.read` | 404 outside branch scope |
| PATCH | `/v1/tenants/{tenantId}/locations/{locationId}` | tenant (dashboard) | `location.manage` | If-Match |
| GET | `/v1/tenants/{tenantId}/members` | tenant (dashboard) | `member.read` | |
| PATCH | `/v1/tenants/{tenantId}/members/{membershipId}` | tenant (dashboard) | `member.manage` | Last-owner protection |
| GET | `/v1/tenants/{tenantId}/invitations` | tenant (dashboard) | `member.read` | Filter by status |
| POST | `/v1/tenants/{tenantId}/invitations` | tenant (dashboard) | `member.manage` | Idempotent; token returned once |
| POST | `/v1/tenants/{tenantId}/invitations/{invitationId}/revoke` | tenant (dashboard) | `member.manage` | |
| GET | `/v1/tenants/{tenantId}/audit-events` | tenant (dashboard) | `audit.read` | |

## Sprint 1 endpoints (campaigns, QR codes, public play)

| Method | Path | Auth (clients) | Permission | Notes |
| --- | --- | --- | --- | --- |
| GET | `/v1/tenants/{tenantId}/campaigns` | tenant (dashboard) | `campaign.read` | Branch-limited members see their locations only |
| POST | `/v1/tenants/{tenantId}/campaigns` | tenant (dashboard) | `campaign.edit` | Idempotency-Key; wheel validated by the game definition (422 with field paths) |
| GET | `/v1/tenants/{tenantId}/campaigns/{campaignId}` | tenant (dashboard) | `campaign.read` | Includes demo stock and play counts; ETag |
| PATCH | `/v1/tenants/{tenantId}/campaigns/{campaignId}` | tenant (dashboard) | `campaign.edit` | Drafts only (409 `campaign_not_draft`); If-Match |
| POST | `/v1/tenants/{tenantId}/campaigns/{campaignId}/status` | tenant (dashboard) | `campaign.publish` | `publish/pause/resume/end`; If-Match; 409 `invalid_transition`; audited |
| GET | `/v1/tenants/{tenantId}/campaigns/{campaignId}/qr-codes` | tenant (dashboard) | `campaign.read` | |
| POST | `/v1/tenants/{tenantId}/campaigns/{campaignId}/qr-codes` | tenant (dashboard) | `qr.manage` | Idempotency-Key; placed at the campaign location |
| PATCH | `/v1/tenants/{tenantId}/campaigns/{campaignId}/qr-codes/{qrCodeId}` | tenant (dashboard) | `qr.manage` | Disable/enable; If-Match |
| GET | `/v1/public/q/{code}` | public | — | Wheel + disclosed odds + today's session; sets device cookie; 60/min per IP |
| POST | `/v1/public/q/{code}/sessions` | public | — | Natural idempotency (one per device per day); needs device cookie; 20/min per IP |
| POST | `/v1/public/q/{code}/sessions/{sessionId}/spin` | public | — | Natural idempotency (one outcome per session); 20/min per IP |

Public error codes: `qr_code_inactive` (410), `campaign_not_live` (409), `session_expired` (410),
`device_cookie_required` (400). See ADR 0013.

## Common error codes

`not_authenticated`, `invalid_credentials`, `forbidden`, `client_not_allowed`, `client_unavailable`, `no_access`,
`csrf_failed`, `origin_not_allowed`, `tenant_suspended`, `not_found`, `route_not_found`, `validation_failed`,
`malformed_json`, `payload_too_large`, `idempotency_key_required`, `invalid_idempotency_key`, `idempotency_key_reused`,
`idempotency_in_progress`, `if_match_required`, `version_mismatch`, `invalid_cursor`, `slug_taken`,
`location_code_taken`, `already_member`, `invitation_pending`, `invitation_not_pending`, `invitation_unavailable`,
`sign_in_required`, `wrong_account`, `last_owner`, `tenant_archived`, `rate_limited`, `unavailable`, `internal_error`.

## Planned (plan §9, Phase 1+)

Experiences (draft/publish with If-Match), campaign versions and schedules in the location time zone, reward claim, staff redemption validate/redeem, form submissions,
customer wallet, integration webhooks, analytics. Each is added to the registry with tests before implementation.
