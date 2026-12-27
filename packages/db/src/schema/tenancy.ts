/**
 * Tenant-owned tables. Every row carries tenant_id, is protected by PostgreSQL row-level security
 * (policy: tenant_id = app.current_tenant_id()), and references other tenant-owned rows through
 * composite (tenant_id, id) foreign keys so a row can never point into another tenant.
 */
import { TENANT_ROLES } from '@qbuzz/contracts';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  inet,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { bytea, createdAt, sqlList, tstz, updatedAt } from './columns.js';
import { tenants, users } from './platform.js';

export const locations = pgTable(
  'locations',
  {
    id: uuid('id').primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    timezone: text('timezone').notNull(),
    addressLine1: text('address_line1'),
    addressLine2: text('address_line2'),
    city: text('city'),
    region: text('region'),
    postalCode: text('postal_code'),
    countryCode: text('country_code'),
    /** The branch's public review page (e.g. its Google review link), shown alike to every customer. */
    reviewUrl: text('review_url'),
    status: text('status', { enum: ['active', 'archived'] })
      .notNull()
      .default('active'),
    version: integer('version').notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('locations_tenant_id_id_key').on(t.tenantId, t.id),
    unique('locations_tenant_id_code_key').on(t.tenantId, t.code),
    check('locations_status_check', sql.raw(`status in ('active', 'archived')`)),
    check('locations_version_check', sql.raw(`version >= 1`)),
    check(
      'locations_review_url_check',
      sql.raw(
        `review_url is null or (review_url like 'https://%' and char_length(review_url) <= 500)`,
      ),
    ),
  ],
);

export const memberships = pgTable(
  'memberships',
  {
    id: uuid('id').primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role', { enum: TENANT_ROLES }).notNull(),
    status: text('status', { enum: ['active', 'suspended'] })
      .notNull()
      .default('active'),
    allLocations: boolean('all_locations').notNull().default(false),
    version: integer('version').notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('memberships_tenant_id_id_key').on(t.tenantId, t.id),
    unique('memberships_tenant_id_user_id_key').on(t.tenantId, t.userId),
    index('memberships_user_id_idx').on(t.userId),
    check('memberships_role_check', sql.raw(`role in (${sqlList(TENANT_ROLES)})`)),
    check('memberships_status_check', sql.raw(`status in ('active', 'suspended')`)),
  ],
);

export const membershipLocations = pgTable(
  'membership_locations',
  {
    tenantId: uuid('tenant_id').notNull(),
    membershipId: uuid('membership_id').notNull(),
    locationId: uuid('location_id').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ name: 'membership_locations_pkey', columns: [t.membershipId, t.locationId] }),
    foreignKey({
      name: 'membership_locations_membership_fk',
      columns: [t.tenantId, t.membershipId],
      foreignColumns: [memberships.tenantId, memberships.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'membership_locations_location_fk',
      columns: [t.tenantId, t.locationId],
      foreignColumns: [locations.tenantId, locations.id],
    }).onDelete('restrict'),
    index('membership_locations_location_idx').on(t.tenantId, t.locationId),
  ],
);

export const invitations = pgTable(
  'invitations',
  {
    id: uuid('id').primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    email: text('email').notNull(),
    role: text('role', { enum: TENANT_ROLES }).notNull(),
    allLocations: boolean('all_locations').notNull().default(false),
    tokenHash: bytea('token_hash').notNull(),
    invitedByUserId: uuid('invited_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    expiresAt: tstz('expires_at').notNull(),
    acceptedAt: tstz('accepted_at'),
    acceptedByUserId: uuid('accepted_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    revokedAt: tstz('revoked_at'),
    revokedByUserId: uuid('revoked_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: createdAt(),
  },
  (t) => [
    unique('invitations_tenant_id_id_key').on(t.tenantId, t.id),
    uniqueIndex('invitations_token_hash_key').on(t.tokenHash),
    uniqueIndex('invitations_pending_email_key')
      .on(t.tenantId, t.email)
      .where(sql.raw(`accepted_at is null and revoked_at is null`)),
    index('invitations_invited_by_idx').on(t.invitedByUserId),
    index('invitations_accepted_by_idx').on(t.acceptedByUserId),
    index('invitations_revoked_by_idx').on(t.revokedByUserId),
    check('invitations_email_lowercase', sql.raw(`email = lower(email)`)),
    check('invitations_role_check', sql.raw(`role in (${sqlList(TENANT_ROLES)})`)),
    check(
      'invitations_single_outcome',
      sql.raw(`not (accepted_at is not null and revoked_at is not null)`),
    ),
  ],
);

export const invitationLocations = pgTable(
  'invitation_locations',
  {
    tenantId: uuid('tenant_id').notNull(),
    invitationId: uuid('invitation_id').notNull(),
    locationId: uuid('location_id').notNull(),
  },
  (t) => [
    primaryKey({ name: 'invitation_locations_pkey', columns: [t.invitationId, t.locationId] }),
    foreignKey({
      name: 'invitation_locations_invitation_fk',
      columns: [t.tenantId, t.invitationId],
      foreignColumns: [invitations.tenantId, invitations.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'invitation_locations_location_fk',
      columns: [t.tenantId, t.locationId],
      foreignColumns: [locations.tenantId, locations.id],
    }).onDelete('restrict'),
    index('invitation_locations_location_idx').on(t.tenantId, t.locationId),
  ],
);

/** Tenant audit log. Append-only (UPDATE/DELETE revoked from the app role and blocked by trigger). */
export const auditEvents = pgTable(
  'audit_events',
  {
    id: uuid('id').primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    actorUserId: uuid('actor_user_id'),
    actorType: text('actor_type', { enum: ['user', 'platform_staff', 'system'] }).notNull(),
    action: text('action').notNull(),
    targetType: text('target_type'),
    targetId: text('target_id'),
    locationId: uuid('location_id'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    ipAddress: inet('ip_address'),
    userAgent: text('user_agent'),
    traceId: text('trace_id'),
    createdAt: createdAt(),
  },
  (t) => [
    index('audit_events_tenant_id_id_idx').on(t.tenantId, t.id),
    check(
      'audit_events_actor_type_check',
      sql.raw(`actor_type in ('user', 'platform_staff', 'system')`),
    ),
  ],
);
