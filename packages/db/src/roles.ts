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
  'feedback_entries',
  'prize_budget_entries',
] as const;

/**
 * Reward records: never deleted, and the runtime role may update only the listed state columns, so
 * what a voucher is worth, where it was won and who redeemed it can never be edited.
 */
export const KEPT_TABLE_UPDATABLE_COLUMNS = {
  issued_rewards: [
    'cancel_note',
    'cancel_reason',
    'cancelled_at',
    'cancelled_by_user_id',
    'redeemed_at',
    'status',
    'updated_at',
    'version',
  ],
  redemptions: ['status', 'updated_at', 'voided_at'],
  redemption_void_requests: [
    'decided_at',
    'decided_by_user_id',
    'decision_note',
    'status',
    'updated_at',
    'version',
  ],
} as const satisfies Record<string, readonly string[]>;

/** Local-only fallbacks so a fresh checkout works; refused when NODE_ENV=production. */
export const LOCAL_DEFAULT_PASSWORDS = {
  owner: 'localdev-owner',
  app: 'localdev-app',
} as const;
