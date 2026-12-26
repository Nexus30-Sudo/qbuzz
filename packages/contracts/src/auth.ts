import { z } from 'zod';
import { PlatformRole, TenantRole } from './authz.js';
import { Email, Slug, Timestamp, Uuid } from './common.js';

/**
 * Which web app a session belongs to. Sessions are bound to one client at sign-in and are only
 * accepted for that client's endpoints (a dashboard session cannot call platform-admin routes).
 */
export const CLIENT_APPS = ['dashboard', 'admin', 'staff', 'agency'] as const;
export const ClientApp = z.enum(CLIENT_APPS);
export type ClientApp = z.infer<typeof ClientApp>;

/** Header every authenticated browser request sends so the API reads the matching session cookie. */
export const CLIENT_HEADER = 'x-qbuzz-client';
/** Header carrying the CSRF token for state-changing requests. */
export const CSRF_HEADER = 'x-csrf-token';

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

export const LoginRequest = z
  .object({
    email: Email,
    password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
    client: ClientApp,
  })
  .meta({ id: 'LoginRequest' });
export type LoginRequest = z.infer<typeof LoginRequest>;

export const SessionUser = z
  .object({
    id: Uuid,
    email: z.string(),
    displayName: z.string(),
  })
  .meta({ id: 'SessionUser' });
export type SessionUser = z.infer<typeof SessionUser>;

export const MembershipSummary = z
  .object({
    membershipId: Uuid,
    tenantId: Uuid,
    tenantName: z.string(),
    tenantSlug: Slug,
    tenantStatus: z.enum(['active', 'suspended', 'archived']),
    role: TenantRole,
    allLocations: z.boolean(),
    locationIds: z.array(Uuid),
  })
  .meta({ id: 'MembershipSummary' });
export type MembershipSummary = z.infer<typeof MembershipSummary>;

export const SessionResponse = z
  .object({
    user: SessionUser,
    client: ClientApp,
    platformRole: PlatformRole.nullable(),
    memberships: z.array(MembershipSummary),
    csrfToken: z.string(),
    expiresAt: Timestamp,
  })
  .meta({ id: 'SessionResponse' });
export type SessionResponse = z.infer<typeof SessionResponse>;
