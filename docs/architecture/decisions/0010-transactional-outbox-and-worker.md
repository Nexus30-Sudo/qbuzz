# ADR-0010: Transactional outbox in PostgreSQL, dispatched by a worker

- Status: Accepted · Date: 2026-12-26

## Context
Plan §8: keep an outbox event in the same transaction as business writes, dispatch asynchronously to idempotent consumers.
The plan lists Redis/managed queues as optional.

## Decision
- `outbox_events` table written via `AuditService.publish()` inside the request transaction.
- `apps/worker` claims due events with `UPDATE … WHERE id IN (SELECT … FOR UPDATE SKIP LOCKED)`, locks them for 60 s,
  dispatches by event type, marks processed, retries with exponential back-off + jitter, dead-letters after max attempts.
- Delivery is at-least-once; consumers must be idempotent (dedupe by event id).
- Redis is introduced only when justified (distributed rate limiting before public endpoints, caching).

## Consequences
No dual-write problem; no extra infrastructure in Phase 0. Throughput is bounded by PostgreSQL, which is ample for the
pilot; a broker can be added behind the dispatcher later.
