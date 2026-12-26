# ADR-0012: Design system and frontend stack

- Status: Accepted · Date: 2026-12-26

## Context
The brief asks for an original, premium, accessible design system with per-business theming, five apps and mobile-first
customer experiences, without copying proprietary designs.

## Decision
- Next.js 16 App Router for all five apps; client-rendered authenticated pages calling the same-origin `/api`.
- `@qbuzz/ui`: CSS-variable design tokens (Buzz Violet primary, Honey accent, violet-tinted neutrals), Tailwind CSS v4
  theme mapping, accessible React components, the browser API client and session provider.
- Tenant theming overrides `--qb-brand-*` variables at runtime (with server-side contrast validation in Phase 1).
- Typography: Plus Jakarta Sans (variable) with Noto Sans Tamil fallback, self-hosted via Fontsource.
- WCAG 2.2 AA: contrast of every text token pair is unit-tested; components are checked with axe-core.
- Original QBUZZ mark drawn in code.

## Consequences
Consistent look across apps, theming without rebuilds, accessibility regressions caught in CI.

## Alternatives
Component kits with recognisable look (risk of generic or copied design); CSS-in-JS runtime (slower, React 19 server-component friction).
