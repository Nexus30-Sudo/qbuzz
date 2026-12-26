# ADR-0003: Modular monolith — one API, one worker, five web apps

- Status: Accepted · Date: 2026-12-26

## Context
The plan recommends a modular monolith with separate web and worker deployments and warns against premature microservices.
The brief requires five interconnected interfaces.

## Decision
- `apps/api`: NestJS modular monolith. Feature modules follow the module register (M01…M20). Modules talk through
  services in-process; cross-module side effects go through the outbox.
- `apps/worker`: background process (outbox dispatcher now; jobs, notifications and projections later).
- Five Next.js apps: `admin` (platform super admin), `dashboard` (business), `customer` (PWA), `staff` (redemption),
  `agency` (Phase 4). Separate deployables let the admin console be locked down (network policy, stricter sessions) and
  keep the customer bundle small.

## Consequences
One database transaction can cover a whole use case (reward issuance + audit + outbox). Services can be extracted later
only if metrics justify it (plan §7).

## Alternatives
Microservices (operational cost, distributed transactions); a single Next.js app for all interfaces (weaker isolation of
the admin surface, larger bundles).
