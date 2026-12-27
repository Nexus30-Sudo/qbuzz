import { Injectable } from '@nestjs/common';
import {
  decodeCursor,
  encodeCursor,
  type CreateLocationRequest,
  type Location,
  type LocationStatus,
  type PageQuery,
  type UpdateLocationRequest,
} from '@qbuzz/contracts';
import { locations, newId } from '@qbuzz/db';
import { and, asc, eq, gt, inArray, sql, type SQL } from 'drizzle-orm';
import type { z } from 'zod';
import { toLocation, toPage } from '../../common/mappers.js';
import { isUniqueViolation } from '../../common/pg-errors.js';
import { problem } from '../../common/problem.js';
import { RequestContext } from '../../common/request-context.js';
import { AuditService } from '../../core/audit.service.js';

type LocationBody = z.input<typeof Location>;

const CODE_TAKEN = 'Another location already uses this code.';

@Injectable()
export class LocationsService {
  constructor(private readonly audit: AuditService) {}

  /** Branch scope: members limited to some locations only ever see those locations. */
  async list(
    query: PageQuery & { status?: LocationStatus | undefined },
  ): Promise<{ items: LocationBody[]; nextCursor: string | null }> {
    const tx = RequestContext.tx();
    const principal = RequestContext.tenant();
    const conditions: SQL[] = [eq(locations.tenantId, principal.tenantId)];
    if (!principal.allLocations) {
      if (principal.locationIds.length === 0) return { items: [], nextCursor: null };
      conditions.push(inArray(locations.id, principal.locationIds));
    }
    if (query.status !== undefined) conditions.push(eq(locations.status, query.status));
    if (query.cursor !== undefined) {
      const after = decodeCursor(query.cursor);
      if (after === null) throw problem.badRequest('invalid_cursor', 'The cursor is not valid.');
      conditions.push(gt(locations.id, after));
    }
    const rows = await tx
      .select()
      .from(locations)
      .where(and(...conditions))
      .orderBy(asc(locations.id))
      .limit(query.limit + 1);
    return toPage(rows, query.limit, toLocation, encodeCursor);
  }

  async get(locationId: string): Promise<LocationBody> {
    const { tenantId } = RequestContext.tenant();
    const row = (
      await RequestContext.tx()
        .select()
        .from(locations)
        .where(and(eq(locations.tenantId, tenantId), eq(locations.id, locationId)))
        .limit(1)
    )[0];
    if (row === undefined) throw problem.notFound('location');
    return toLocation(row);
  }

  async create(input: CreateLocationRequest): Promise<LocationBody> {
    const tx = RequestContext.tx();
    const { tenantId } = RequestContext.tenant();
    const taken = await tx
      .select({ id: locations.id })
      .from(locations)
      .where(and(eq(locations.tenantId, tenantId), eq(locations.code, input.code)))
      .limit(1);
    if (taken.length > 0) throw problem.conflict('location_code_taken', CODE_TAKEN);

    const id = newId();
    let row: typeof locations.$inferSelect | undefined;
    try {
      [row] = await tx
        .insert(locations)
        .values({
          id,
          tenantId,
          code: input.code,
          name: input.name,
          timezone: input.timezone,
          addressLine1: input.address?.line1 ?? null,
          addressLine2: input.address?.line2 ?? null,
          city: input.address?.city ?? null,
          region: input.address?.region ?? null,
          postalCode: input.address?.postalCode ?? null,
          countryCode: input.address?.countryCode ?? null,
          reviewUrl: input.reviewUrl ?? null,
        })
        .returning();
    } catch (error) {
      if (isUniqueViolation(error, 'locations_tenant_id_code_key'))
        throw problem.conflict('location_code_taken', CODE_TAKEN);
      throw error;
    }
    if (row === undefined) throw new Error('Location insert returned no row');

    await this.audit.tenantEvent(tenantId, {
      action: 'location.created',
      targetType: 'location',
      targetId: id,
      locationId: id,
      metadata: { code: input.code },
    });
    await this.audit.publish({
      type: 'location.created',
      tenantId,
      aggregateType: 'location',
      aggregateId: id,
      payload: { locationId: id },
    });
    return toLocation(row);
  }

  /** Optimistic concurrency: the update only applies if `expectedVersion` is still current. */
  async update(
    locationId: string,
    expectedVersion: number,
    input: UpdateLocationRequest,
  ): Promise<LocationBody> {
    const tx = RequestContext.tx();
    const { tenantId } = RequestContext.tenant();
    const changes: Partial<typeof locations.$inferInsert> = {};
    if (input.name !== undefined) changes.name = input.name;
    if (input.timezone !== undefined) changes.timezone = input.timezone;
    if (input.status !== undefined) changes.status = input.status;
    if (input.reviewUrl !== undefined) changes.reviewUrl = input.reviewUrl;
    if (input.address !== undefined) {
      const { line1, line2, city, region, postalCode, countryCode } = input.address;
      if (line1 !== undefined) changes.addressLine1 = line1;
      if (line2 !== undefined) changes.addressLine2 = line2;
      if (city !== undefined) changes.city = city;
      if (region !== undefined) changes.region = region;
      if (postalCode !== undefined) changes.postalCode = postalCode;
      if (countryCode !== undefined) changes.countryCode = countryCode;
    }

    const [row] = await tx
      .update(locations)
      .set({ ...changes, version: sql`${locations.version} + 1`, updatedAt: new Date() })
      .where(
        and(
          eq(locations.tenantId, tenantId),
          eq(locations.id, locationId),
          eq(locations.version, expectedVersion),
        ),
      )
      .returning();
    if (row === undefined) {
      const exists = await tx
        .select({ id: locations.id })
        .from(locations)
        .where(and(eq(locations.tenantId, tenantId), eq(locations.id, locationId)))
        .limit(1);
      throw exists.length === 0 ? problem.notFound('location') : problem.preconditionFailed();
    }

    await this.audit.tenantEvent(tenantId, {
      action: input.status === 'archived' ? 'location.archived' : 'location.updated',
      targetType: 'location',
      targetId: locationId,
      locationId,
      metadata: { fields: Object.keys(changes).sort(), version: row.version },
    });
    return toLocation(row);
  }
}
