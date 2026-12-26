# Cross-application test suites

Unit and integration tests live next to the code they test (`packages/*/test`, `apps/*/test`). This folder is for suites
that span applications, added in Phase 1:

- `tests/e2e` — Playwright browser journeys (QB-123)
- `tests/load` — k6 load scenarios (burst QR scans, last-stock contention)
- `tests/security` — scripted abuse cases and ZAP configuration

See [docs/testing/test-strategy.md](../docs/testing/test-strategy.md).
