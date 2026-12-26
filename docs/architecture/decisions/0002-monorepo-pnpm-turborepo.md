# ADR-0002: Monorepo with pnpm workspaces and Turborepo

- Status: Accepted · Date: 2026-12-26

## Context
Five web apps, an API, a worker and shared packages (contracts, UI, game SDK) must change together safely (plan §7).

## Decision
One repository with **pnpm workspaces** and **Turborepo** task orchestration. Versions of shared dependencies are pinned
once in the pnpm `catalog` (`pnpm-workspace.yaml`). Libraries consumed by Node (`contracts`, `db`, `auth`, `telemetry`,
`game-sdk`, `games`) compile to `dist/` with `tsc`; `@qbuzz/ui` is a source package transpiled by the Next.js apps.
Linting runs once from the root with a single flat ESLint config.

## Consequences
Atomic cross-package changes and one CI pipeline. Build order is enforced by Turborepo (`dependsOn: ["^build"]`).

## Alternatives
Nx (heavier, more opinionated); separate repositories (contract drift, harder refactors).
