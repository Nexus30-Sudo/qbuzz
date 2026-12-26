# Deployment guide

> Production deployment and any paid infrastructure need the product owner's approval. Nothing has been deployed.

## 1. Local development

**Prerequisites:** Node 22 (`.nvmrc`), pnpm 10 (`corepack enable`), Docker (for PostgreSQL) — or a local PostgreSQL 16.

```bash
pnpm install
cp .env.example .env                     # then set CSRF_SECRET, VOUCHER_CODE_SECRET, SEED_DEFAULT_PASSWORD
docker compose up -d                     # PostgreSQL on 127.0.0.1:5432 (local-only password)
set -a; source .env; set +a              # load variables into your shell
pnpm build                               # compiles shared packages (needed by scripts)
pnpm db:bootstrap                        # roles qbuzz_owner/qbuzz_app + database "qbuzz"
pnpm db:migrate                          # applies SQL migrations as qbuzz_owner
pnpm db:seed                             # demo admin + two demo tenants (.test e-mails)
pnpm dev                                 # API :4000, customer :3000, dashboard :3001, staff :3002, admin :3003, agency :3004
```

Seeded accounts (password = your `SEED_DEFAULT_PASSWORD`): `admin@demo.qbuzz.test` (admin console),
`owner@demo-cafe.qbuzz.test`, `marketer@demo-cafe.qbuzz.test` (dashboard), `cashier@demo-cafe.qbuzz.test` (staff app),
`owner@demo-retail.qbuzz.test`.

Without Docker: point `DATABASE_ADMIN_URL`/`TEST_DATABASE_ADMIN_URL` at any PostgreSQL 16 superuser.

### Checks

```bash
pnpm check              # format, lint, typecheck, unit tests, builds
pnpm test:integration   # PostgreSQL-backed tests (needs TEST_DATABASE_ADMIN_URL)
pnpm openapi:check      # generated OpenAPI is current
```

## 2. Environments

| Environment | Purpose | Data | Notes |
| --- | --- | --- | --- |
| local | Development | Seeded demo data | `compose.yaml` |
| CI | Automated tests | Ephemeral databases per test file | GitHub Actions service container |
| staging | Release candidate, E2E, migration dry run, UAT | Synthetic + pilot test tenants | Same topology as production, smaller |
| production | Live | Real data | Separate accounts/keys; restricted access |

Separate databases, storage buckets and provider accounts per environment; never copy production data to lower
environments (plan §13).

## 3. Configuration and secrets

All configuration is environment variables (see `.env.example`). The API validates them at start-up and refuses insecure
production settings: `COOKIE_SECURE` must be true, `APP_ORIGINS` must be set, local default DB passwords are rejected,
and `CSRF_SECRET` and `VOUCHER_CODE_SECRET` must be ≥ 32 characters and different. Store secrets in the hosting provider's
secret manager; rotate on staff changes and incidents. To rotate `VOUCHER_CODE_SECRET`, move the old value to
`VOUCHER_CODE_SECRET_PREVIOUS` and keep it there for 30 days, so vouchers already won stay visible and redeemable. `TRUST_PROXY` must match the real proxy chain so client IPs (rate limits, audit) are correct.

## 4. Build artefacts (to finalise with the hosting decision — QB-020)

- API: `pnpm --filter @qbuzz/api build` → `apps/api/dist` (SWC); run `node dist/main.js`.
- Worker: `pnpm --filter @qbuzz/worker build` → `node dist/main.js`.
- Web apps: `next build` with `output: 'standalone'` → container per app.
- Dockerfiles are not yet written (no Docker daemon in the build environment; hosting undecided).

## 5. Release process (target)

1. PR → CI green → owner review → merge to `main`.
2. Build images once per commit; tag with git SHA.
3. Deploy to staging: run `pnpm db:migrate` (owner role) as a pre-deploy job; migrations must be backward compatible.
4. Staging E2E + smoke tests; manual UAT where needed.
5. Owner approves production release (go/no-go checklist in `docs/planning/roadmap.md` phase gates).
6. Rolling/canary deploy; watch error rate, latency, queue lag.
7. Rollback: redeploy previous image (schema is backward compatible); never roll back migrations destructively — fix forward.

## 6. Backups and disaster recovery (targets to validate)

Managed PostgreSQL with point-in-time recovery; RPO ≤ 15 minutes, RTO ≤ 4 hours; quarterly restore drill with evidence;
backups encrypted and retained 35 days (proposal, GAP-05).

## 7. Hosting options to decide (needs owner approval and cost estimate)

Criteria: India region (Mumbai/Hyderabad) for latency and data-residency comfort; managed PostgreSQL with PITR; container
hosting; on-demand TLS for future white-label domains (M19); budget. Candidates to compare: AWS (ap-south-1), Google Cloud
(asia-south1), Azure (Central India), DigitalOcean (Bangalore). A cost estimate per environment will be prepared before
anything is provisioned.
