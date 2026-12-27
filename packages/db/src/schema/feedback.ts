/**
 * Private feedback (M09, QB-115). Same rules as every tenant-owned table: tenant_id on every row,
 * RLS policy `tenant_isolation`, composite (tenant_id, id) foreign keys.
 *
 * Guarantees held by the database itself, not only by the API:
 * - one entry per play session (unique session_id), so a phone rates a visit once;
 * - append-only for the runtime role (no UPDATE or DELETE, migration 0009): what a customer said
 *   is never edited by the business;
 * - nothing here identifies the customer: no name, number or address, only the session.
 */
import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  pgTable,
  smallint,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { createdAt } from './columns.js';
import { campaigns, gameSessions } from './engagement.js';
import { tenants } from './platform.js';
import { locations } from './tenancy.js';

/** Longest comment a customer can leave. */
export const FEEDBACK_COMMENT_MAX = 500;

export const feedbackEntries = pgTable(
  'feedback_entries',
  {
    id: uuid('id').primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    sessionId: uuid('session_id').notNull(),
    campaignId: uuid('campaign_id').notNull(),
    /** The branch where the customer played. */
    locationId: uuid('location_id').notNull(),
    /** 1 to 5 stars. */
    rating: smallint('rating').notNull(),
    /** "How likely are you to recommend us?" 0 to 10, when answered. */
    recommend: smallint('recommend'),
    comment: text('comment'),
    createdAt: createdAt(),
  },
  (t) => [
    unique('feedback_entries_tenant_id_id_key').on(t.tenantId, t.id),
    unique('feedback_entries_session_key').on(t.sessionId),
    foreignKey({
      name: 'feedback_entries_session_fk',
      columns: [t.tenantId, t.sessionId],
      foreignColumns: [gameSessions.tenantId, gameSessions.id],
    }).onDelete('restrict'),
    foreignKey({
      name: 'feedback_entries_campaign_fk',
      columns: [t.tenantId, t.campaignId],
      foreignColumns: [campaigns.tenantId, campaigns.id],
    }).onDelete('restrict'),
    foreignKey({
      name: 'feedback_entries_location_fk',
      columns: [t.tenantId, t.locationId],
      foreignColumns: [locations.tenantId, locations.id],
    }).onDelete('restrict'),
    index('feedback_entries_location_idx').on(t.tenantId, t.locationId, t.id),
    index('feedback_entries_campaign_idx').on(t.tenantId, t.campaignId, t.id),
    check('feedback_entries_rating_check', sql.raw('rating between 1 and 5')),
    check(
      'feedback_entries_recommend_check',
      sql.raw('recommend is null or recommend between 0 and 10'),
    ),
    check(
      'feedback_entries_comment_check',
      sql.raw(
        `comment is null or (char_length(comment) between 1 and ${String(FEEDBACK_COMMENT_MAX)})`,
      ),
    ),
  ],
);
