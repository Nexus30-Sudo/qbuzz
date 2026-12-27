import type {
  AuditEvent,
  Invitation,
  Location,
  PlatformAuditEvent,
  Tenant,
} from '@qbuzz/contracts';
import type { auditEvents, invitations, locations, platformAuditEvents, tenants } from '@qbuzz/db';
import type { z } from 'zod';

type In<T extends z.ZodType> = z.input<T>;

export function toTenant(row: typeof tenants.$inferSelect): In<typeof Tenant> {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    status: row.status,
    countryCode: row.countryCode,
    defaultLocale: row.defaultLocale,
    defaultTimezone: row.defaultTimezone,
    currency: row.currency,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toLocation(row: typeof locations.$inferSelect): In<typeof Location> {
  return {
    id: row.id,
    tenantId: row.tenantId,
    code: row.code,
    name: row.name,
    timezone: row.timezone,
    address: {
      line1: row.addressLine1,
      line2: row.addressLine2,
      city: row.city,
      region: row.region,
      postalCode: row.postalCode,
      countryCode: row.countryCode,
    },
    reviewUrl: row.reviewUrl,
    status: row.status,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function invitationStatus(
  row: Pick<typeof invitations.$inferSelect, 'acceptedAt' | 'revokedAt' | 'expiresAt'>,
  now = new Date(),
): In<typeof Invitation>['status'] {
  if (row.revokedAt !== null) return 'revoked';
  if (row.acceptedAt !== null) return 'accepted';
  return row.expiresAt <= now ? 'expired' : 'pending';
}

export function toInvitation(
  row: typeof invitations.$inferSelect,
  locationIds: string[],
): In<typeof Invitation> {
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    allLocations: row.allLocations,
    locationIds,
    status: invitationStatus(row),
    expiresAt: row.expiresAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    invitedByUserId: row.invitedByUserId,
  };
}

export function toAuditEvent(row: typeof auditEvents.$inferSelect): In<typeof AuditEvent> {
  return {
    id: row.id,
    action: row.action,
    actorUserId: row.actorUserId,
    actorType: row.actorType,
    targetType: row.targetType,
    targetId: row.targetId,
    locationId: row.locationId,
    metadata: row.metadata,
    traceId: row.traceId,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toPlatformAuditEvent(
  row: typeof platformAuditEvents.$inferSelect,
): In<typeof PlatformAuditEvent> {
  return {
    id: row.id,
    action: row.action,
    actorUserId: row.actorUserId,
    tenantId: row.tenantId,
    targetType: row.targetType,
    targetId: row.targetId,
    metadata: row.metadata,
    traceId: row.traceId,
    createdAt: row.createdAt.toISOString(),
  };
}

/** Turns `limit + 1` fetched rows into a page and the next cursor. */
export function toPage<Row extends { id: string }, Item>(
  rows: Row[],
  limit: number,
  mapItem: (row: Row) => Item,
  encode: (id: string) => string,
): { items: Item[]; nextCursor: string | null } {
  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const last = pageRows.at(-1);
  return {
    items: pageRows.map(mapItem),
    nextCursor: hasMore && last !== undefined ? encode(last.id) : null,
  };
}
