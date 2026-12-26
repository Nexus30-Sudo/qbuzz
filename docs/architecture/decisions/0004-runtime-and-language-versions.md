# ADR-0004: Runtime and language versions

- Status: Accepted · Date: 2026-12-26

## Context
In December 2026 TypeScript 7 (native compiler) is current, but typescript-eslint and eslint-config-next support
TypeScript `< 6.1`. Node 24 is the active LTS; Node 22 is in maintenance until April 2027. The build sandbox ships Node 22.

## Decision
- **TypeScript 6.0.x** with `strict`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`, ES modules.
- **Node 22** (`engines: >=22.12 <25`, `.nvmrc` = 22) for now; upgrade to **Node 24 before production** (TD-01, QB-124).
- NestJS 12, Next.js 16, React 19.3, Vitest 5, Zod 4, ESLint 9 (ESLint 10 blocked by eslint-plugin-jsx-a11y, TD-04).

## Consequences
Toolchain works end to end today. Two scheduled upgrades are tracked as technical debt.
