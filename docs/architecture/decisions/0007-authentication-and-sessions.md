# ADR-0007: First-party authentication, per-app sessions and same-origin API access

- Status: Accepted · Date: 2026-12-26

## Context
Staff and platform users sign in to four web apps. The plan requires secure cookies, CSRF protection, token expiry and
revocation, and MFA for privileged roles. Tenancy and branch scope must integrate with authentication.

## Decision
- **Passwords:** argon2id (`@node-rs/argon2`, 19 MiB/2 passes); 12–128 code points; common-password and e-mail checks;
  generic errors; equal-time path for unknown accounts; lockout after 5 failures with exponential back-off (max 60 min).
- **Sessions:** 256-bit random opaque tokens stored as SHA-256 hashes in `sessions`; bound to one client app
  (`dashboard`, `admin`, `staff`, `agency`) with per-app absolute/idle lifetimes; revocable.
- **Cookies:** `qbz_<client>_session`, HttpOnly, SameSite=Lax, Secure and `__Host-` prefix in production.
- **Request binding:** every authenticated request sends `X-QBuzz-Client`; the API reads that client's cookie and rejects
  sessions of other clients (a dashboard session cannot call platform routes).
- **CSRF:** state-changing requests need `X-CSRF-Token` = HMAC(secret, session id) **and** an allowed `Origin` when present.
- **Same-origin API:** each web app proxies `/api/*` to the API, so cookies stay first-party and host-only; no CORS for browsers.
- **MFA (TOTP)** for owners, admins, finance and platform staff ships in Phase 1 (QB-119) — required before real tenants use the platform (TD-06).
- Customer OTP sign-in is a separate flow in Phase 1 (provider pending, GAP-01).

## Consequences
Full control of tenancy-aware auth, no vendor lock-in, small dependency surface. We own the security of this code, so it
is covered by integration tests and must be in the independent security review.

## Alternatives
Hosted identity (cost, lock-in, harder branch-scoped RBAC); Auth.js/Better Auth (own data models that clash with tenancy/RLS); JWT in localStorage (XSS exposure, no revocation).
