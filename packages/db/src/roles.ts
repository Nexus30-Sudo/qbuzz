/**
 * Database roles. Names are part of the schema contract: migrations grant privileges to APP_ROLE.
 *
 * - OWNER_ROLE owns the database objects and runs migrations. Not subject to RLS (owner, no FORCE).
 * - APP_ROLE is what the API and worker connect as: no superuser, no BYPASSRLS, not an owner, so
 *   every tenant-owned query is filtered by row-level security.
 */
export const OWNER_ROLE = 'qbuzz_owner';
export const APP_ROLE = 'qbuzz_app';

/** Tables whose rows may never be updated or deleted by the application. */
export const APPEND_ONLY_TABLES = [
  'audit_events',
  'platform_audit_events',
  'game_outcomes',
] as const;

/** Local-only fallbacks so a fresh checkout works; refused when NODE_ENV=production. */
export const LOCAL_DEFAULT_PASSWORDS = {
  owner: 'localdev-owner',
  app: 'localdev-app',
} as const;
