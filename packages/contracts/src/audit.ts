import { z } from 'zod';
import { Timestamp, Uuid } from './common.js';

export const AuditEvent = z
  .object({
    id: Uuid,
    action: z.string(),
    actorUserId: Uuid.nullable(),
    actorType: z.enum(['user', 'platform_staff', 'system']),
    targetType: z.string().nullable(),
    targetId: z.string().nullable(),
    locationId: Uuid.nullable(),
    metadata: z.record(z.string(), z.unknown()),
    traceId: z.string().nullable(),
    createdAt: Timestamp,
  })
  .meta({ id: 'AuditEvent' });
export type AuditEvent = z.infer<typeof AuditEvent>;

export const PlatformAuditEvent = z
  .object({
    id: Uuid,
    action: z.string(),
    actorUserId: Uuid.nullable(),
    tenantId: Uuid.nullable(),
    targetType: z.string().nullable(),
    targetId: z.string().nullable(),
    metadata: z.record(z.string(), z.unknown()),
    traceId: z.string().nullable(),
    createdAt: Timestamp,
  })
  .meta({ id: 'PlatformAuditEvent' });
export type PlatformAuditEvent = z.infer<typeof PlatformAuditEvent>;
