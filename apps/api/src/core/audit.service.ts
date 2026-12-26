import { Injectable } from '@nestjs/common';
import { auditEvents, newId, outboxEvents, platformAuditEvents } from '@qbuzz/db';
import { RequestContext } from '../common/request-context.js';

export interface AuditInput {
  action: string;
  targetType?: string;
  targetId?: string;
  locationId?: string;
  /** Never put secrets or direct identifiers (e-mail, phone) here. */
  metadata?: Record<string, unknown>;
}

/**
 * Writes audit and outbox rows in the request's transaction, so they commit or roll back together
 * with the business change they describe.
 */
@Injectable()
export class AuditService {
  /** Tenant audit event; requires the transaction's tenant context to be `tenantId`. */
  async tenantEvent(tenantId: string, input: AuditInput): Promise<void> {
    const state = RequestContext.get();
    await RequestContext.tx()
      .insert(auditEvents)
      .values({
        id: newId(),
        tenantId,
        actorUserId: state.auth?.userId ?? null,
        actorType:
          state.platformRole !== undefined
            ? 'platform_staff'
            : state.auth !== undefined
              ? 'user'
              : 'system',
        action: input.action,
        targetType: input.targetType ?? null,
        targetId: input.targetId ?? null,
        locationId: input.locationId ?? null,
        metadata: input.metadata ?? {},
        ipAddress: state.ip,
        userAgent: state.userAgent,
        traceId: state.traceId,
      });
  }

  async platformEvent(input: AuditInput & { tenantId?: string }): Promise<void> {
    const state = RequestContext.get();
    await RequestContext.tx()
      .insert(platformAuditEvents)
      .values({
        id: newId(),
        actorUserId: state.auth?.userId ?? null,
        tenantId: input.tenantId ?? null,
        action: input.action,
        targetType: input.targetType ?? null,
        targetId: input.targetId ?? null,
        metadata: input.metadata ?? {},
        ipAddress: state.ip,
        userAgent: state.userAgent,
        traceId: state.traceId,
      });
  }

  /** Transactional outbox: dispatched later by the worker to idempotent handlers. */
  async publish(event: {
    type: string;
    tenantId: string | null;
    aggregateType: string;
    aggregateId: string;
    payload: Record<string, unknown>;
  }): Promise<void> {
    await RequestContext.tx().insert(outboxEvents).values({
      id: newId(),
      tenantId: event.tenantId,
      eventType: event.type,
      aggregateType: event.aggregateType,
      aggregateId: event.aggregateId,
      payload: event.payload,
      traceId: RequestContext.get().traceId,
    });
  }
}
