/**
 * Platform-level tables. These are NOT tenant-owned and have no tenant row-level security:
 * identities (users), platform staff, sessions, tenants themselves, the platform audit log and
 * infrastructure tables (idempotency records, outbox). Access is controlled in the API.
 */
import { CLIENT_APPS, PLATFORM_ROLES } from '@qbuzz/contracts';
import { sql } from 'drizzle-orm';
import {
  check,
  index,
  inet,
  integer,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { bytea, createdAt, sqlList, tstz, updatedAt } from './columns.js';

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey(),
    email: text('email').notNull(),
    displayName: text('display_name').notNull(),
    passwordHash: text('password_hash'),
    status: text('status', { enum: ['active', 'disabled'] })
      .notNull()
      .default('active'),
    emailVerifiedAt: tstz('email_verified_at'),
    failedLoginCount: integer('failed_login_count').notNull().default(0),
    lockedUntil: tstz('locked_until'),
    lastLoginAt: tstz('last_login_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('users_email_key').on(t.email),
    check('users_email_lowercase', sql.raw(`email = lower(email)`)),
    check('users_status_check', sql.raw(`status in ('active', 'disabled')`)),
    check('users_failed_login_count_check', sql.raw(`failed_login_count >= 0`)),
  ],
);

export const platformStaff = pgTable(
  'platform_staff',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role', { enum: PLATFORM_ROLES }).notNull(),
    createdAt: createdAt(),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
  },
  (t) => [
    check('platform_staff_role_check', sql.raw(`role in (${sqlList(PLATFORM_ROLES)})`)),
    index('platform_staff_created_by_idx').on(t.createdByUserId),
  ],
);

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: bytea('token_hash').notNull(),
    client: text('client', { enum: CLIENT_APPS }).notNull(),
    createdAt: createdAt(),
    lastSeenAt: tstz('last_seen_at').notNull().defaultNow(),
    expiresAt: tstz('expires_at').notNull(),
    idleExpiresAt: tstz('idle_expires_at').notNull(),
    revokedAt: tstz('revoked_at'),
    revokeReason: text('revoke_reason'),
    ipAddress: inet('ip_address'),
    userAgent: text('user_agent'),
    mfaVerifiedAt: tstz('mfa_verified_at'),
  },
  (t) => [
    uniqueIndex('sessions_token_hash_key').on(t.tokenHash),
    index('sessions_user_id_idx').on(t.userId),
    index('sessions_expires_at_idx').on(t.expiresAt),
    check('sessions_client_check', sql.raw(`client in (${sqlList(CLIENT_APPS)})`)),
  ],
);

export const tenants = pgTable(
  'tenants',
  {
    id: uuid('id').primaryKey(),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    status: text('status', { enum: ['active', 'suspended', 'archived'] })
      .notNull()
      .default('active'),
    countryCode: text('country_code').notNull().default('IN'),
    defaultLocale: text('default_locale').notNull().default('en-IN'),
    defaultTimezone: text('default_timezone').notNull().default('Asia/Kolkata'),
    currency: text('currency').notNull().default('INR'),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('tenants_slug_key').on(t.slug),
    index('tenants_created_by_idx').on(t.createdByUserId),
    check('tenants_status_check', sql.raw(`status in ('active', 'suspended', 'archived')`)),
    check('tenants_slug_format', sql.raw(`slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`)),
    check('tenants_country_code_format', sql.raw(`country_code ~ '^[A-Z]{2}$'`)),
    check('tenants_currency_format', sql.raw(`currency ~ '^[A-Z]{3}$'`)),
  ],
);

/** Append-only (UPDATE/DELETE revoked from the app role and blocked by trigger). */
export const platformAuditEvents = pgTable('platform_audit_events', {
  id: uuid('id').primaryKey(),
  actorUserId: uuid('actor_user_id'),
  tenantId: uuid('tenant_id'),
  action: text('action').notNull(),
  targetType: text('target_type'),
  targetId: text('target_id'),
  metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
  ipAddress: inet('ip_address'),
  userAgent: text('user_agent'),
  traceId: text('trace_id'),
  createdAt: createdAt(),
});

/**
 * Stored responses for Idempotency-Key requests. Written in the same transaction as the business
 * change, so a committed operation always has its replayable response and vice versa.
 */
export const idempotencyRecords = pgTable(
  'idempotency_records',
  {
    id: uuid('id').primaryKey(),
    scope: text('scope').notNull(),
    idempotencyKey: text('idempotency_key').notNull(),
    requestHash: text('request_hash').notNull(),
    method: text('method').notNull(),
    path: text('path').notNull(),
    responseStatus: integer('response_status'),
    responseBody: jsonb('response_body'),
    createdAt: createdAt(),
    completedAt: tstz('completed_at'),
    expiresAt: tstz('expires_at').notNull(),
  },
  (t) => [
    uniqueIndex('idempotency_records_scope_key').on(t.scope, t.idempotencyKey),
    index('idempotency_records_expires_at_idx').on(t.expiresAt),
  ],
);

/**
 * Transactional outbox: events are inserted in the same transaction as the business write and
 * dispatched asynchronously by the worker with at-least-once delivery to idempotent handlers.
 */
export const outboxEvents = pgTable(
  'outbox_events',
  {
    id: uuid('id').primaryKey(),
    tenantId: uuid('tenant_id'),
    eventType: text('event_type').notNull(),
    aggregateType: text('aggregate_type').notNull(),
    aggregateId: text('aggregate_id').notNull(),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
    traceId: text('trace_id'),
    occurredAt: tstz('occurred_at').notNull().defaultNow(),
    availableAt: tstz('available_at').notNull().defaultNow(),
    attempts: integer('attempts').notNull().default(0),
    lastError: text('last_error'),
    lockedBy: text('locked_by'),
    lockedUntil: tstz('locked_until'),
    processedAt: tstz('processed_at'),
    deadLetteredAt: tstz('dead_lettered_at'),
  },
  (t) => [
    index('outbox_events_pending_idx')
      .on(t.availableAt)
      .where(sql.raw(`processed_at is null and dead_lettered_at is null`)),
    check('outbox_events_attempts_check', sql.raw(`attempts >= 0`)),
  ],
);
