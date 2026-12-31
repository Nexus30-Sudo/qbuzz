/**
 * Campaigns, QR codes and play (Phase 1, Sprint 1). Same rules as every tenant-owned table:
 * tenant_id on every row, RLS policy `tenant_isolation`, composite (tenant_id, id) foreign keys.
 *
 * Sprint 1 runs demo campaigns only: prizes have simulated stock and no real reward is issued
 * (`demo_mode` is forced true by a check constraint until the reward engine exists, QB-111).
 */
import {
  PRIZE_BUDGET_MAX_MINOR,
  PRIZE_BUDGET_MIN_MINOR,
  PRIZE_COST_MAX_MINOR,
  WHEEL_SHINES,
  WHEEL_STYLES,
} from '@qbuzz/contracts';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { bytea, createdAt, sqlList, tstz, updatedAt } from './columns.js';
import { tenants } from './platform.js';
import { locations } from './tenancy.js';

export const CAMPAIGN_STATUSES = ['draft', 'published', 'paused', 'ended'] as const;
export const GAME_TYPES = ['spin-win', 'scratch-win', 'mystery-box'] as const;
export const QR_CODE_STATUSES = ['active', 'disabled'] as const;
export const GAME_SESSION_STATUSES = ['started', 'completed'] as const;

export const campaigns = pgTable(
  'campaigns',
  {
    id: uuid('id').primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    locationId: uuid('location_id').notNull(),
    name: text('name').notNull(),
    gameType: text('game_type', { enum: GAME_TYPES }).notNull(),
    /** Game definition schemaVersion the config was validated against. */
    gameSchemaVersion: integer('game_schema_version').notNull(),
    /** Game config as stored by the game definition (prize ids point at campaign_prizes). */
    config: jsonb('config').notNull(),
    status: text('status', { enum: CAMPAIGN_STATUSES }).notNull().default('draft'),
    demoMode: boolean('demo_mode').notNull().default(true),
    /** Wheel style and celebration effects; presentation only, never part of the game config. */
    appearance: jsonb('appearance')
      .notNull()
      .default(
        sql`'{"style":"classic","effects":{"lights":true,"confetti":true,"sound":true,"vibration":true}}'::jsonb`,
      ),
    startsAt: tstz('starts_at'),
    endsAt: tstz('ends_at'),
    /** The most the prizes may cost in all, in minor units of the tenant's currency (QB-111). */
    prizeBudgetMinor: integer('prize_budget_minor'),
    publishedAt: tstz('published_at'),
    endedAt: tstz('ended_at'),
    version: integer('version').notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('campaigns_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'campaigns_location_fk',
      columns: [t.tenantId, t.locationId],
      foreignColumns: [locations.tenantId, locations.id],
    }).onDelete('restrict'),
    index('campaigns_location_idx').on(t.tenantId, t.locationId),
    check('campaigns_status_check', sql.raw(`status in (${sqlList(CAMPAIGN_STATUSES)})`)),
    check('campaigns_game_type_check', sql.raw(`game_type in (${sqlList(GAME_TYPES)})`)),
    check(
      'campaigns_window_check',
      sql.raw(`starts_at is null or ends_at is null or ends_at > starts_at`),
    ),
    check('campaigns_version_check', sql.raw(`version >= 1`)),
    check(
      'campaigns_prize_budget_check',
      sql.raw(
        `prize_budget_minor is null or prize_budget_minor between ${PRIZE_BUDGET_MIN_MINOR} and ${PRIZE_BUDGET_MAX_MINOR}`,
      ),
    ),
    check('campaigns_demo_only_check', sql.raw(`demo_mode`)),
    check(
      'campaigns_appearance_style_check',
      sql.raw(`appearance->>'style' in (${sqlList(WHEEL_STYLES)})`),
    ),
    check(
      'campaigns_appearance_shine_check',
      sql.raw(`appearance->>'shine' is null or appearance->>'shine' in (${sqlList(WHEEL_SHINES)})`),
    ),
    check(
      'campaigns_appearance_brand_check',
      sql.raw(`appearance->>'style' <> 'brand' or jsonb_typeof(appearance->'brand') = 'object'`),
    ),
  ],
);

/** Demo prize pool of a campaign. Stock is decremented under a row lock when a prize is won. */
export const campaignPrizes = pgTable(
  'campaign_prizes',
  {
    id: uuid('id').primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    campaignId: uuid('campaign_id').notNull(),
    name: text('name').notNull(),
    stockTotal: integer('stock_total').notNull(),
    stockRemaining: integer('stock_remaining').notNull(),
    /** What one costs the business, in minor units; counted against the campaign's budget. */
    unitCostMinor: integer('unit_cost_minor'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('campaign_prizes_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'campaign_prizes_campaign_fk',
      columns: [t.tenantId, t.campaignId],
      foreignColumns: [campaigns.tenantId, campaigns.id],
    }).onDelete('cascade'),
    index('campaign_prizes_campaign_idx').on(t.tenantId, t.campaignId),
    check(
      'campaign_prizes_stock_check',
      sql.raw(`stock_total >= 0 and stock_remaining >= 0 and stock_remaining <= stock_total`),
    ),
    check(
      'campaign_prizes_unit_cost_check',
      sql.raw(`unit_cost_minor is null or unit_cost_minor between 0 and ${PRIZE_COST_MAX_MINOR}`),
    ),
  ],
);

export const qrCodes = pgTable(
  'qr_codes',
  {
    id: uuid('id').primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    campaignId: uuid('campaign_id').notNull(),
    locationId: uuid('location_id').notNull(),
    /** Opaque 128-bit code used in the public URL; globally unique. */
    code: text('code').notNull(),
    label: text('label').notNull(),
    status: text('status', { enum: QR_CODE_STATUSES }).notNull().default('active'),
    version: integer('version').notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('qr_codes_tenant_id_id_key').on(t.tenantId, t.id),
    uniqueIndex('qr_codes_code_key').on(t.code),
    foreignKey({
      name: 'qr_codes_campaign_fk',
      columns: [t.tenantId, t.campaignId],
      foreignColumns: [campaigns.tenantId, campaigns.id],
    }).onDelete('restrict'),
    foreignKey({
      name: 'qr_codes_location_fk',
      columns: [t.tenantId, t.locationId],
      foreignColumns: [locations.tenantId, locations.id],
    }).onDelete('restrict'),
    index('qr_codes_campaign_idx').on(t.tenantId, t.campaignId),
    check('qr_codes_status_check', sql.raw(`status in (${sqlList(QR_CODE_STATUSES)})`)),
    check('qr_codes_version_check', sql.raw(`version >= 1`)),
  ],
);

/**
 * One play attempt by a device. The unique (campaign, device, local date) index is the
 * participation rule: one session per device per campaign per day (QB-105).
 */
export const gameSessions = pgTable(
  'game_sessions',
  {
    id: uuid('id').primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    campaignId: uuid('campaign_id').notNull(),
    qrCodeId: uuid('qr_code_id').notNull(),
    locationId: uuid('location_id').notNull(),
    /** SHA-256 of the device cookie; the raw value is never stored. */
    deviceHash: bytea('device_hash').notNull(),
    /** Calendar date in the location's time zone when the session started. */
    playDate: date('play_date', { mode: 'string' }).notNull(),
    status: text('status', { enum: GAME_SESSION_STATUSES }).notNull().default('started'),
    createdAt: createdAt(),
    completedAt: tstz('completed_at'),
  },
  (t) => [
    unique('game_sessions_tenant_id_id_key').on(t.tenantId, t.id),
    uniqueIndex('game_sessions_daily_limit_key').on(t.campaignId, t.deviceHash, t.playDate),
    foreignKey({
      name: 'game_sessions_campaign_fk',
      columns: [t.tenantId, t.campaignId],
      foreignColumns: [campaigns.tenantId, campaigns.id],
    }).onDelete('restrict'),
    foreignKey({
      name: 'game_sessions_qr_code_fk',
      columns: [t.tenantId, t.qrCodeId],
      foreignColumns: [qrCodes.tenantId, qrCodes.id],
    }).onDelete('restrict'),
    foreignKey({
      name: 'game_sessions_location_fk',
      columns: [t.tenantId, t.locationId],
      foreignColumns: [locations.tenantId, locations.id],
    }).onDelete('restrict'),
    index('game_sessions_campaign_idx').on(t.tenantId, t.campaignId),
    check('game_sessions_status_check', sql.raw(`status in (${sqlList(GAME_SESSION_STATUSES)})`)),
    check(
      'game_sessions_completed_check',
      sql.raw(`(status = 'completed') = (completed_at is not null)`),
    ),
  ],
);

/**
 * The server's decision for a session. Append-only (no UPDATE/DELETE for the runtime role, plus a
 * trigger), and exactly one per session (unique index), so a retry can only read the stored result.
 */
export const gameOutcomes = pgTable(
  'game_outcomes',
  {
    id: uuid('id').primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    sessionId: uuid('session_id').notNull(),
    campaignId: uuid('campaign_id').notNull(),
    /**
     * The result the server picked: a wheel slice, a scratch card's result or what is in the box
     * (named slice_* since Sprint 1, when Spin & Win was the only game), and its list position.
     */
    sliceId: text('slice_id').notNull(),
    sliceIndex: integer('slice_index').notNull(),
    /** Result drawn before the stock check; differs from slice_id when the fallback applied. */
    drawnSliceId: text('drawn_slice_id').notNull(),
    /** Mystery Box: the box the customer opened (0-based). It never changes the outcome. */
    choice: integer('choice'),
    fallbackApplied: boolean('fallback_applied').notNull(),
    prizeId: uuid('prize_id'),
    /** Prize name at the time of the outcome (null = no prize). */
    prizeName: text('prize_name'),
    demo: boolean('demo').notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    unique('game_outcomes_tenant_id_id_key').on(t.tenantId, t.id),
    uniqueIndex('game_outcomes_session_key').on(t.sessionId),
    foreignKey({
      name: 'game_outcomes_session_fk',
      columns: [t.tenantId, t.sessionId],
      foreignColumns: [gameSessions.tenantId, gameSessions.id],
    }).onDelete('restrict'),
    foreignKey({
      name: 'game_outcomes_campaign_fk',
      columns: [t.tenantId, t.campaignId],
      foreignColumns: [campaigns.tenantId, campaigns.id],
    }).onDelete('restrict'),
    foreignKey({
      name: 'game_outcomes_prize_fk',
      columns: [t.tenantId, t.prizeId],
      foreignColumns: [campaignPrizes.tenantId, campaignPrizes.id],
    }).onDelete('restrict'),
    index('game_outcomes_campaign_idx').on(t.tenantId, t.campaignId),
    check('game_outcomes_prize_check', sql.raw(`(prize_id is null) = (prize_name is null)`)),
    check('game_outcomes_choice_check', sql.raw(`choice is null or (choice >= 0 and choice < 8)`)),
    check('game_outcomes_demo_only_check', sql.raw(`demo`)),
  ],
);
