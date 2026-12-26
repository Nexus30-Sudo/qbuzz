# ADR-0008: Authorization — fixed role matrix with branch scope, deny by default

- Status: Accepted · Date: 2026-12-26

## Context
Plan §2: server-enforced, deny by default; owners manage memberships and billing; marketers publish only where granted;
analysts read aggregates; finance reconciles; staff redeem only at authorised locations.

## Decision
- Tenant roles: owner, admin, marketer, analyst, finance, branch_manager, cashier. Platform roles: super_admin,
  platform_admin, support_agent, finance_ops, security_officer.
- The permission catalogue and role → permission matrix live in `packages/contracts/src/authz.ts`, shared by API
  (enforcement) and web apps (UI hints only). Unit tests pin the plan's rules.
- Location-scoped permissions (`location.read`, `redemption.*`) also check the member's branch scope.
- Every route contract declares `auth`, allowed `clients` and one `permission`; the global guard fails closed if a
  handler has no contract.
- Non-members get 404 for a tenant; members without permission get 403.
- Per-member grants (e.g. marketer publishing, GAP-17) and custom roles are later extensions.

## Consequences
Simple, auditable rules; changes require a code review and tests. Admins cannot manage the team (as written in the plan; revisit after pilot).
