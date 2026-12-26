# Contributing

## Workflow

1. Pick a backlog item (`docs/planning/development-backlog.md`); make sure it has acceptance criteria.
2. Branch from `main`: `feat/QB-123-short-name`, `fix/…`, `docs/…`, `chore/…`.
3. Commit in small, meaningful steps using [Conventional Commits](https://www.conventionalcommits.org/):
   `feat(api): add campaign publish endpoint`, `fix(db): …`, `docs: …`, `test: …`, `chore: …`.
4. Open a pull request using the template; link the backlog item; list how you tested.
5. CI must be green. The product owner reviews and merges. `main` stays releasable.

## Code standards

- See [AGENTS.md](AGENTS.md) (applies to humans too): contract-first routes, RLS for tenant tables, idempotency and
  If-Match for state changes, outbox for side effects, server-authoritative games, accessible UI.
- Formatting: Prettier (`pnpm format`). Linting: ESLint flat config with type-aware rules (`pnpm lint`).
- Tests: Vitest. Integration tests need PostgreSQL (`pnpm test:integration`).
- Database: migrations only. Never edit an applied migration; add a new one.
- Docs: update the docs your change affects and add an ADR when you change an architectural decision.

## Reporting security issues

See [SECURITY.md](SECURITY.md). Do not open public issues for vulnerabilities.
