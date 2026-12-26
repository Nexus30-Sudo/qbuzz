# Security policy

QBUZZ is pre-release software in active development (Phase 0). It must not hold real customer data until the Phase 1
security gate is passed (MFA for privileged roles, independent review, monitoring).

## Reporting a vulnerability

E-mail the product owner privately (address to be published with the first public release). Include steps to reproduce
and the `X-Request-Id`/trace id if you have one. Never include real credentials or personal data. Do not open public
issues for vulnerabilities.

## Practices in this repository

- Secrets only through environment variables / secret managers; `.env` files are git-ignored; gitleaks runs in CI.
- Dependency audit (`pnpm audit --prod --audit-level high`) runs in CI; Dependabot keeps dependencies current.
- Threat model: [`docs/security/threat-model.md`](docs/security/threat-model.md).
