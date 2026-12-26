# ADR-0009: Contract-first REST API

- Status: Accepted · Date: 2026-12-26

## Context
Plan §9: REST/JSON, versioned, OpenAPI, structured errors, pagination, rate limits, trace ids, idempotency keys, optimistic
concurrency. nestjs-zod does not yet support NestJS 12, and class-validator DTOs would duplicate the frontend schemas.

## Decision
- `packages/contracts/src/routes.ts` is the single registry: method, path, auth, clients, permission, idempotency,
  If-Match, rate limit, Zod schemas for params/query/body/response.
- The API's `@Route(contract)` decorator derives the Nest route from the registry (paths cannot drift); a global
  interceptor validates input (422 with field errors) and **serialises responses through the response schema**, so
  unknown fields (e.g. password hashes) can never leak.
- OpenAPI 3.1 is generated from the registry (Zod 4 native JSON Schema) into `docs/architecture/openapi.json`; CI fails if stale.
- Errors: RFC 9457 problem details with stable `code` and `traceId`.
- Pagination: opaque keyset cursors over UUIDv7 ids.
- Idempotency: `Idempotency-Key` required on creates; record written in the same transaction as the change; concurrent
  duplicates block on the unique index and then replay; reused key with a different payload → 422.
- Concurrency: `If-Match` with integer `version`; 428 if missing, 412 if stale.
- Versioning: `/v1` prefix; additive changes only within a version.

## Consequences
One source of truth for server validation, client types and documentation.
