## What and why

<!-- One or two sentences. Link the backlog item(s), e.g. QB-012, and module/game ids (M01, G01). -->

## Acceptance criteria

<!-- Copy the criteria from docs/planning/development-backlog.md and tick what this PR meets. -->

- [ ]

## How it was tested

<!-- Commands you ran and their result. Say what was NOT tested. -->

- [ ] `pnpm lint` and `pnpm format:check`
- [ ] `pnpm turbo run typecheck test build`
- [ ] `pnpm test:integration` (needs PostgreSQL)

## Checklist

- [ ] Tenant isolation: every new tenant-owned table has `tenant_id`, RLS policy and composite keys (guardrail test passes)
- [ ] Authorisation: new routes declare `auth`, `clients` and `permission` in `packages/contracts/src/routes.ts`
- [ ] State-changing creates use `idempotency: 'required'`; edits of shared records use `ifMatch`
- [ ] No secrets, credentials or personal data in code, logs, fixtures or audit metadata
- [ ] UI states covered: loading, empty, error, success; keyboard and screen-reader checked
- [ ] Docs updated (backlog/progress/handoff, ADR if a decision changed, CHANGELOG)
- [ ] `pnpm openapi:generate` run if routes changed

## Risks and follow-ups

<!-- Technical debt, open decisions, anything reviewers should look at closely. -->
