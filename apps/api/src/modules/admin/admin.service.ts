import { Injectable } from '@nestjs/common';
import {
  decodeCursor,
  encodeCursor,
  type CreateTenantRequest,
  type CreateTenantResponse,
  type PageQuery,
  type Tenant,
  type TenantListQuery,
  type UpdateTenantStatusRequest,
} from '@qbuzz/contracts';
import { applyContext, newId, platformAuditEvents, tenants } from '@qbuzz/db';
import { and, desc, eq, ilike, lt, or, type SQL } from 'drizzle-orm';
import type { z } from 'zod';
import { toPage, toPlatformAuditEvent, toTenant } from '../../common/mappers.js';
import { isUniqueViolation } from '../../common/pg-errors.js';
import { problem } from '../../common/problem.js';
import { RequestContext } from '../../common/request-context.js';
import { AuditService } from '../../core/audit.service.js';
import { InvitationsService } from '../team/invitations.service.js';

type TenantBody = z.input<typeof Tenant>;

function escapeLike(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_');
}

@Injectable()
export class AdminService {
  constructor(
    private readonly audit: AuditService,
    private readonly invitations: InvitationsService,
  ) {}

  async listTenants(
    query: TenantListQuery,
  ): Promise<{ items: TenantBody[]; nextCursor: string | null }> {
    const conditions: SQL[] = [];
    if (query.status !== undefined) conditions.push(eq(tenants.status, query.status));
    if (query.q !== undefined) {
      const pattern = `%${escapeLike(query.q)}%`;
      const match = or(ilike(tenants.name, pattern), ilike(tenants.slug, pattern));
      if (match !== undefined) conditions.push(match);
    }
    if (query.cursor !== undefined) {
      const before = decodeCursor(query.cursor);
      if (before === null) throw problem.badRequest('invalid_cursor', 'The cursor is not valid.');
      conditions.push(lt(tenants.id, before));
    }
    const rows = await RequestContext.tx()
      .select()
      .from(tenants)
      .where(and(...conditions))
      .orderBy(desc(tenants.id))
      .limit(query.limit + 1);
    return toPage(rows, query.limit, toTenant, encodeCursor);
  }

  async getTenant(tenantId: string): Promise<TenantBody> {
    const row = (
      await RequestContext.tx().select().from(tenants).where(eq(tenants.id, tenantId)).limit(1)
    )[0];
    if (row === undefined) throw problem.notFound('tenant');
    return toTenant(row);
  }

  /** Creates the tenant and its first owner invitation atomically. */
  async createTenant(input: CreateTenantRequest): Promise<z.input<typeof CreateTenantResponse>> {
    const tx = RequestContext.tx();
    const auth = RequestContext.auth();
    const taken = await tx
      .select({ id: tenants.id })
      .from(tenants)
      .where(eq(tenants.slug, input.slug))
      .limit(1);
    if (taken.length > 0)
      throw problem.conflict('slug_taken', 'Another business already uses this slug.');

    const tenantId = newId();
    let row: typeof tenants.$inferSelect | undefined;
    try {
      [row] = await tx
        .insert(tenants)
        .values({
          id: tenantId,
          slug: input.slug,
          name: input.name,
          countryCode: input.countryCode,
          defaultLocale: input.defaultLocale,
          defaultTimezone: input.defaultTimezone,
          currency: input.currency,
          createdByUserId: auth.userId,
        })
        .returning();
    } catch (error) {
      if (isUniqueViolation(error, 'tenants_slug_key')) {
        throw problem.conflict('slug_taken', 'Another business already uses this slug.');
      }
      throw error;
    }
    if (row === undefined) throw new Error('Tenant insert returned no row');

    // Switch the transaction into the new tenant so tenant-owned rows pass RLS.
    await applyContext(tx, { tenantId, userId: auth.userId });
    await this.audit.tenantEvent(tenantId, {
      action: 'tenant.created',
      targetType: 'tenant',
      targetId: tenantId,
    });
    const ownerInvitation = await this.invitations.create(
      tx,
      tenantId,
      { email: input.ownerEmail, role: 'owner', allLocations: true, locationIds: [] },
      auth.userId,
    );
    await this.audit.platformEvent({
      action: 'tenant.created',
      tenantId,
      targetType: 'tenant',
      targetId: tenantId,
      metadata: { slug: input.slug },
    });
    await this.audit.publish({
      type: 'tenant.created',
      tenantId,
      aggregateType: 'tenant',
      aggregateId: tenantId,
      payload: { tenantId },
    });
    return { tenant: toTenant(row), ownerInvitation };
  }

  async updateTenantStatus(
    tenantId: string,
    input: UpdateTenantStatusRequest,
  ): Promise<TenantBody> {
    const tx = RequestContext.tx();
    const current = (
      await tx.select().from(tenants).where(eq(tenants.id, tenantId)).for('update')
    )[0];
    if (current === undefined) throw problem.notFound('tenant');
    if (current.status === 'archived')
      throw problem.conflict('tenant_archived', 'Archived tenants cannot change status.');
    if (current.status === input.status) return toTenant(current);

    const [row] = await tx
      .update(tenants)
      .set({ status: input.status, updatedAt: new Date() })
      .where(eq(tenants.id, tenantId))
      .returning();
    if (row === undefined) throw problem.notFound('tenant');
    const action = input.status === 'suspended' ? 'tenant.suspended' : 'tenant.reactivated';
    await this.audit.platformEvent({
      action,
      tenantId,
      targetType: 'tenant',
      targetId: tenantId,
      metadata: { reason: input.reason, from: current.status, to: input.status },
    });
    await applyContext(tx, { tenantId, userId: RequestContext.auth().userId });
    await this.audit.tenantEvent(tenantId, {
      action,
      targetType: 'tenant',
      targetId: tenantId,
      metadata: { reason: input.reason },
    });
    return toTenant(row);
  }

  async platformAudit(query: PageQuery) {
    const conditions: SQL[] = [];
    if (query.cursor !== undefined) {
      const before = decodeCursor(query.cursor);
      if (before === null) throw problem.badRequest('invalid_cursor', 'The cursor is not valid.');
      conditions.push(lt(platformAuditEvents.id, before));
    }
    const rows = await RequestContext.tx()
      .select()
      .from(platformAuditEvents)
      .where(and(...conditions))
      .orderBy(desc(platformAuditEvents.id))
      .limit(query.limit + 1);
    return toPage(rows, query.limit, toPlatformAuditEvent, encodeCursor);
  }
}
