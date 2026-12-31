/**
 * Vouchers and staff redemption (Sprint 2, QB-112/QB-113). Same rules as every tenant-owned table:
 * tenant_id on every row, RLS policy `tenant_isolation`, composite (tenant_id, id) foreign keys.
 *
 * Guarantees held by the database itself, not only by the API:
 * - one voucher per winning outcome (unique outcome_id);
 * - at most one live redemption per voucher (partial unique index), so a voucher cannot be spent twice;
 * - at most one open and one approved void request per redemption;
 * - the runtime role may update only the state columns (column-level grants in migration 0006), so the
 *   prize, code hash, expiry and branch of a voucher or redemption can never be edited, and it may
 *   delete none of these rows (revoked, plus a trigger).
 * - demo only, like outcomes: real-value vouchers wait for customer verification (GAP-01/02, R-14).
 * - a cancelled voucher records who cancelled it, when and why (migration 0007); it stays on file.
 */
import { PRIZE_COST_MAX_MINOR, VOUCHER_CANCEL_REASONS } from '@qbuzz/contracts';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { bytea, createdAt, sqlList, tstz, updatedAt } from './columns.js';
import { campaignPrizes, campaigns, gameOutcomes } from './engagement.js';
import { tenants, users } from './platform.js';
import { locations } from './tenancy.js';

/** "expired" is not stored: it is an issued voucher whose expires_at has passed. */
export const ISSUED_REWARD_STATUSES = ['issued', 'redeemed', 'cancelled'] as const;
export const REDEMPTION_STATUSES = ['completed', 'voided'] as const;
export const VOID_REQUEST_STATUSES = ['pending', 'approved', 'rejected'] as const;

export const issuedRewards = pgTable(
  'issued_rewards',
  {
    id: uuid('id').primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    campaignId: uuid('campaign_id').notNull(),
    outcomeId: uuid('outcome_id').notNull(),
    prizeId: uuid('prize_id').notNull(),
    /** Prize name when it was won: later campaign edits never change what the customer is owed. */
    prizeName: text('prize_name').notNull(),
    /** Branch whose QR code was scanned. */
    issuedLocationId: uuid('issued_location_id').notNull(),
    /** HMAC-SHA-256 of the code under a server key; the code itself is never stored. */
    codeHash: bytea('code_hash').notNull(),
    status: text('status', { enum: ISSUED_REWARD_STATUSES }).notNull().default('issued'),
    demo: boolean('demo').notNull(),
    /** First instant the voucher is no longer valid (midnight at the issuing branch). */
    expiresAt: tstz('expires_at').notNull(),
    redeemedAt: tstz('redeemed_at'),
    /** Set together when the business cancels an unused voucher; never cleared. */
    cancelledAt: tstz('cancelled_at'),
    cancelledByUserId: uuid('cancelled_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    cancelReason: text('cancel_reason', { enum: VOUCHER_CANCEL_REASONS }),
    cancelNote: text('cancel_note'),
    version: integer('version').notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('issued_rewards_tenant_id_id_key').on(t.tenantId, t.id),
    uniqueIndex('issued_rewards_outcome_key').on(t.outcomeId),
    uniqueIndex('issued_rewards_code_hash_key').on(t.tenantId, t.codeHash),
    foreignKey({
      name: 'issued_rewards_outcome_fk',
      columns: [t.tenantId, t.outcomeId],
      foreignColumns: [gameOutcomes.tenantId, gameOutcomes.id],
    }).onDelete('restrict'),
    foreignKey({
      name: 'issued_rewards_campaign_fk',
      columns: [t.tenantId, t.campaignId],
      foreignColumns: [campaigns.tenantId, campaigns.id],
    }).onDelete('restrict'),
    foreignKey({
      name: 'issued_rewards_prize_fk',
      columns: [t.tenantId, t.prizeId],
      foreignColumns: [campaignPrizes.tenantId, campaignPrizes.id],
    }).onDelete('restrict'),
    foreignKey({
      name: 'issued_rewards_location_fk',
      columns: [t.tenantId, t.issuedLocationId],
      foreignColumns: [locations.tenantId, locations.id],
    }).onDelete('restrict'),
    index('issued_rewards_campaign_idx').on(t.tenantId, t.campaignId),
    // Reports and lists read a branch's vouchers by the day they were won.
    index('issued_rewards_location_created_idx').on(t.tenantId, t.issuedLocationId, t.createdAt),
    check('issued_rewards_status_check', sql.raw(`status in (${sqlList(ISSUED_REWARD_STATUSES)})`)),
    check(
      'issued_rewards_redeemed_check',
      sql.raw(`(status = 'redeemed') = (redeemed_at is not null)`),
    ),
    check(
      'issued_rewards_cancelled_check',
      sql.raw(
        `(status = 'cancelled') = (cancelled_at is not null) and (status = 'cancelled') = (cancelled_by_user_id is not null) and (status = 'cancelled') = (cancel_reason is not null)`,
      ),
    ),
    check(
      'issued_rewards_cancel_reason_check',
      sql.raw(`cancel_reason is null or cancel_reason in (${sqlList(VOUCHER_CANCEL_REASONS)})`),
    ),
    check(
      'issued_rewards_cancel_note_check',
      sql.raw(
        `cancel_note is null or (cancel_reason is not null and char_length(cancel_note) between 1 and 300)`,
      ),
    ),
    check('issued_rewards_code_hash_check', sql.raw(`octet_length(code_hash) = 32`)),
    check('issued_rewards_expiry_check', sql.raw(`expires_at > created_at`)),
    check('issued_rewards_version_check', sql.raw(`version >= 1`)),
    check('issued_rewards_demo_only_check', sql.raw(`demo`)),
  ],
);

export const redemptions = pgTable(
  'redemptions',
  {
    id: uuid('id').primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    rewardId: uuid('reward_id').notNull(),
    /** Branch where it was redeemed. */
    locationId: uuid('location_id').notNull(),
    redeemedByUserId: uuid('redeemed_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    status: text('status', { enum: REDEMPTION_STATUSES }).notNull().default('completed'),
    demo: boolean('demo').notNull(),
    voidedAt: tstz('voided_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('redemptions_tenant_id_id_key').on(t.tenantId, t.id),
    // Lets void requests pin the redemption's branch with a foreign key.
    unique('redemptions_tenant_id_id_location_id_key').on(t.tenantId, t.id, t.locationId),
    // The last line against double spending: one live redemption per voucher.
    uniqueIndex('redemptions_one_live_per_reward_key')
      .on(t.tenantId, t.rewardId)
      .where(sql.raw(`status = 'completed'`)),
    foreignKey({
      name: 'redemptions_reward_fk',
      columns: [t.tenantId, t.rewardId],
      foreignColumns: [issuedRewards.tenantId, issuedRewards.id],
    }).onDelete('restrict'),
    foreignKey({
      name: 'redemptions_location_fk',
      columns: [t.tenantId, t.locationId],
      foreignColumns: [locations.tenantId, locations.id],
    }).onDelete('restrict'),
    index('redemptions_location_idx').on(t.tenantId, t.locationId, t.id),
    index('redemptions_location_created_idx').on(t.tenantId, t.locationId, t.createdAt),
    check('redemptions_status_check', sql.raw(`status in (${sqlList(REDEMPTION_STATUSES)})`)),
    check('redemptions_voided_check', sql.raw(`(status = 'voided') = (voided_at is not null)`)),
    check('redemptions_demo_only_check', sql.raw(`demo`)),
  ],
);

export const redemptionVoidRequests = pgTable(
  'redemption_void_requests',
  {
    id: uuid('id').primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    redemptionId: uuid('redemption_id').notNull(),
    /** The redemption's branch (pinned by the foreign key below); approvers are scoped by it. */
    locationId: uuid('location_id').notNull(),
    status: text('status', { enum: VOID_REQUEST_STATUSES }).notNull().default('pending'),
    reason: text('reason').notNull(),
    requestedByUserId: uuid('requested_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    decidedByUserId: uuid('decided_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    decidedAt: tstz('decided_at'),
    decisionNote: text('decision_note'),
    version: integer('version').notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('redemption_void_requests_tenant_id_id_key').on(t.tenantId, t.id),
    uniqueIndex('redemption_void_requests_one_pending_key')
      .on(t.tenantId, t.redemptionId)
      .where(sql.raw(`status = 'pending'`)),
    uniqueIndex('redemption_void_requests_one_approved_key')
      .on(t.tenantId, t.redemptionId)
      .where(sql.raw(`status = 'approved'`)),
    foreignKey({
      name: 'redemption_void_requests_redemption_fk',
      columns: [t.tenantId, t.redemptionId, t.locationId],
      foreignColumns: [redemptions.tenantId, redemptions.id, redemptions.locationId],
    }).onDelete('restrict'),
    index('redemption_void_requests_status_idx').on(t.tenantId, t.status, t.id),
    index('redemption_void_requests_redemption_idx').on(t.tenantId, t.redemptionId),
    check(
      'redemption_void_requests_status_check',
      sql.raw(`status in (${sqlList(VOID_REQUEST_STATUSES)})`),
    ),
    check(
      'redemption_void_requests_decision_check',
      sql.raw(
        `(status = 'pending') = (decided_by_user_id is null) and (status = 'pending') = (decided_at is null)`,
      ),
    ),
    check(
      'redemption_void_requests_reason_check',
      sql.raw(`char_length(reason) between 3 and 300`),
    ),
    check(
      'redemption_void_requests_note_check',
      sql.raw(`decision_note is null or char_length(decision_note) between 1 and 300`),
    ),
    check('redemption_void_requests_version_check', sql.raw(`version >= 1`)),
  ],
);

/**
 * The prize budget ledger (QB-111): one entry per voucher whose prize has a cost, written in the same
 * transaction as the voucher. A campaign's spend is the sum of its entries, so it always reconciles
 * with the vouchers; the play that would take it over the budget gets the "no prize" result instead.
 * Append-only for the runtime role (no UPDATE, DELETE or TRUNCATE; triggers too). A cancelled voucher
 * keeps its entry, as it keeps its stock.
 */
export const prizeBudgetEntries = pgTable(
  'prize_budget_entries',
  {
    id: uuid('id').primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    campaignId: uuid('campaign_id').notNull(),
    prizeId: uuid('prize_id').notNull(),
    issuedRewardId: uuid('issued_reward_id').notNull(),
    amountMinor: integer('amount_minor').notNull(),
    currency: text('currency').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique('prize_budget_entries_tenant_id_id_key').on(t.tenantId, t.id),
    // One entry per voucher, so a retry can never charge the budget twice.
    unique('prize_budget_entries_issued_reward_key').on(t.issuedRewardId),
    foreignKey({
      name: 'prize_budget_entries_campaign_fk',
      columns: [t.tenantId, t.campaignId],
      foreignColumns: [campaigns.tenantId, campaigns.id],
    }).onDelete('restrict'),
    foreignKey({
      name: 'prize_budget_entries_prize_fk',
      columns: [t.tenantId, t.prizeId],
      foreignColumns: [campaignPrizes.tenantId, campaignPrizes.id],
    }).onDelete('restrict'),
    foreignKey({
      name: 'prize_budget_entries_reward_fk',
      columns: [t.tenantId, t.issuedRewardId],
      foreignColumns: [issuedRewards.tenantId, issuedRewards.id],
    }).onDelete('restrict'),
    index('prize_budget_entries_campaign_idx').on(t.tenantId, t.campaignId),
    check(
      'prize_budget_entries_amount_check',
      sql.raw(`amount_minor between 0 and ${PRIZE_COST_MAX_MINOR}`),
    ),
    check('prize_budget_entries_currency_check', sql.raw(`currency ~ '^[A-Z]{3}$'`)),
  ],
);
