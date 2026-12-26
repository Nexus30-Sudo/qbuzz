/**
 * The route registry is the single source of truth for the HTTP API.
 *
 * - The API binds each NestJS handler to one entry (method + path come from here, so they cannot
 *   drift), validates params/query/body with these schemas and serialises responses through the
 *   response schema (unknown fields are stripped, so internal columns never leak).
 * - The OpenAPI document in docs/architecture/openapi.json is generated from this file.
 */
import { z } from 'zod';
import { AuditEvent, PlatformAuditEvent } from './audit.js';
import { LoginRequest, SessionResponse, type ClientApp } from './auth.js';
import type { PlatformPermission, TenantPermission } from './authz.js';
import { PageQuery, pageOf, TenantParams, Uuid } from './common.js';
import { HealthResponse } from './health.js';
import {
  CreateLocationRequest,
  Location,
  LocationParams,
  LocationStatus,
  UpdateLocationRequest,
} from './locations.js';
import {
  AcceptInvitationRequest,
  AcceptInvitationResponse,
  CreateInvitationRequest,
  Invitation,
  InvitationCreated,
  InvitationPreview,
  InvitationStatus,
  InvitationTokenParams,
  Member,
  UpdateMemberRequest,
} from './members.js';
import {
  CreateTenantRequest,
  CreateTenantResponse,
  Tenant,
  TenantListQuery,
  UpdateTenantStatusRequest,
} from './tenants.js';

export type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

/**
 * - public: no session required.
 * - session: any valid session for one of `clients`.
 * - platform: platform staff session (admin client) holding `permission`.
 * - tenant: active membership of the `{tenantId}` tenant holding `permission`.
 */
export type AuthMode = 'public' | 'session' | 'platform' | 'tenant';

export interface RouteDefinition {
  readonly id: string;
  readonly method: HttpMethod;
  /** OpenAPI-style path, e.g. /v1/tenants/{tenantId}/locations */
  readonly path: string;
  readonly summary: string;
  readonly description?: string;
  readonly tags: readonly string[];
  readonly auth: AuthMode;
  readonly clients?: readonly ClientApp[];
  readonly permission?: TenantPermission | PlatformPermission;
  /** State-changing routes that must carry an Idempotency-Key header. */
  readonly idempotency?: 'required';
  /** Optimistic concurrency: the request must send If-Match with the current version. */
  readonly ifMatch?: boolean;
  /** Per-IP limit applied in addition to the global limit. */
  readonly rateLimit?: { readonly limit: number; readonly ttlSeconds: number };
  readonly params?: z.ZodObject;
  readonly query?: z.ZodObject;
  readonly body?: z.ZodType;
  readonly successStatus: 200 | 201 | 204;
  /** Response body schema; null for 204 responses. */
  readonly response: z.ZodType | null;
  /** HTTP statuses (besides common ones) that this route may answer with problem details. */
  readonly errors: readonly number[];
}

function defineRoute<const T extends RouteDefinition>(route: T): T {
  return route;
}

type Out<T> = T extends z.ZodType ? z.output<T> : never;
export type RouteParams<T extends RouteDefinition> = Out<T['params']>;
export type RouteQuery<T extends RouteDefinition> = Out<T['query']>;
export type RouteBody<T extends RouteDefinition> = Out<T['body']>;
export type RouteResponse<T extends RouteDefinition> = T['response'] extends z.ZodType
  ? z.input<T['response']>
  : void;

const DASHBOARD = ['dashboard'] as const;
const DASHBOARD_AND_STAFF = ['dashboard', 'staff'] as const;
const ADMIN = ['admin'] as const;
const ANY_CLIENT = ['dashboard', 'admin', 'staff', 'agency'] as const;

const MemberParams = z.object({ tenantId: Uuid, membershipId: Uuid });
const InvitationParams = z.object({ tenantId: Uuid, invitationId: Uuid });

export const routes = {
  // ── Health (unversioned, used by load balancers and orchestrators) ─────────────────────────
  healthLive: defineRoute({
    id: 'health.live',
    method: 'GET',
    path: '/health/live',
    summary: 'Liveness probe',
    tags: ['Health'],
    auth: 'public',
    successStatus: 200,
    response: HealthResponse,
    errors: [],
  }),
  healthReady: defineRoute({
    id: 'health.ready',
    method: 'GET',
    path: '/health/ready',
    summary: 'Readiness probe (checks the database)',
    tags: ['Health'],
    auth: 'public',
    successStatus: 200,
    response: HealthResponse,
    errors: [503],
  }),

  // ── Authentication ───────────────────────────────────────────────────────────────────────────
  authLogin: defineRoute({
    id: 'auth.login',
    method: 'POST',
    path: '/v1/auth/login',
    summary: 'Sign in to one web app and receive a session cookie',
    description:
      'Sets an HttpOnly session cookie scoped to the requesting client app. The response carries the CSRF token that must be sent as X-CSRF-Token on state-changing requests. Errors are deliberately generic to prevent account enumeration.',
    tags: ['Auth'],
    auth: 'public',
    rateLimit: { limit: 10, ttlSeconds: 60 },
    body: LoginRequest,
    successStatus: 200,
    response: SessionResponse,
    errors: [401, 403, 429],
  }),
  authLogout: defineRoute({
    id: 'auth.logout',
    method: 'POST',
    path: '/v1/auth/logout',
    summary: 'Revoke the current session',
    tags: ['Auth'],
    auth: 'session',
    clients: ANY_CLIENT,
    successStatus: 204,
    response: null,
    errors: [401, 403],
  }),
  authSession: defineRoute({
    id: 'auth.session',
    method: 'GET',
    path: '/v1/auth/session',
    summary: 'Current session, memberships and CSRF token',
    tags: ['Auth'],
    auth: 'session',
    clients: ANY_CLIENT,
    successStatus: 200,
    response: SessionResponse,
    errors: [401],
  }),

  // ── Invitations (public acceptance) ─────────────────────────────────────────────────────────
  invitationPreview: defineRoute({
    id: 'invitations.preview',
    method: 'GET',
    path: '/v1/invitations/{token}',
    summary: 'Preview an invitation before accepting it',
    tags: ['Invitations'],
    auth: 'public',
    rateLimit: { limit: 30, ttlSeconds: 60 },
    params: InvitationTokenParams,
    successStatus: 200,
    response: InvitationPreview,
    errors: [404, 410, 429],
  }),
  invitationAccept: defineRoute({
    id: 'invitations.accept',
    method: 'POST',
    path: '/v1/invitations/{token}/accept',
    summary: 'Accept an invitation (creates the account if needed)',
    description:
      'New users supply displayName and password and are signed in to the dashboard. Existing users must already be signed in to the dashboard as the invited e-mail address.',
    tags: ['Invitations'],
    auth: 'public',
    rateLimit: { limit: 10, ttlSeconds: 60 },
    params: InvitationTokenParams,
    body: AcceptInvitationRequest,
    successStatus: 200,
    response: AcceptInvitationResponse,
    errors: [404, 409, 410, 422, 429],
  }),

  // ── Platform administration ─────────────────────────────────────────────────────────────────
  adminTenantsList: defineRoute({
    id: 'admin.tenants.list',
    method: 'GET',
    path: '/v1/admin/tenants',
    summary: 'List tenants',
    tags: ['Platform admin'],
    auth: 'platform',
    clients: ADMIN,
    permission: 'platform.tenant.read',
    query: TenantListQuery,
    successStatus: 200,
    response: pageOf(Tenant),
    errors: [401, 403],
  }),
  adminTenantsCreate: defineRoute({
    id: 'admin.tenants.create',
    method: 'POST',
    path: '/v1/admin/tenants',
    summary: 'Create a tenant and invite its first owner',
    tags: ['Platform admin'],
    auth: 'platform',
    clients: ADMIN,
    permission: 'platform.tenant.manage',
    idempotency: 'required',
    body: CreateTenantRequest,
    successStatus: 201,
    response: CreateTenantResponse,
    errors: [401, 403, 409, 422],
  }),
  adminTenantsGet: defineRoute({
    id: 'admin.tenants.get',
    method: 'GET',
    path: '/v1/admin/tenants/{tenantId}',
    summary: 'Get a tenant',
    tags: ['Platform admin'],
    auth: 'platform',
    clients: ADMIN,
    permission: 'platform.tenant.read',
    params: TenantParams,
    successStatus: 200,
    response: Tenant,
    errors: [401, 403, 404],
  }),
  adminTenantsUpdateStatus: defineRoute({
    id: 'admin.tenants.updateStatus',
    method: 'POST',
    path: '/v1/admin/tenants/{tenantId}/status',
    summary: 'Suspend or reactivate a tenant',
    tags: ['Platform admin'],
    auth: 'platform',
    clients: ADMIN,
    permission: 'platform.tenant.manage',
    params: TenantParams,
    body: UpdateTenantStatusRequest,
    successStatus: 200,
    response: Tenant,
    errors: [401, 403, 404, 409],
  }),
  adminAuditList: defineRoute({
    id: 'admin.audit.list',
    method: 'GET',
    path: '/v1/admin/audit-events',
    summary: 'Platform audit log',
    tags: ['Platform admin'],
    auth: 'platform',
    clients: ADMIN,
    permission: 'platform.audit.read',
    query: PageQuery,
    successStatus: 200,
    response: pageOf(PlatformAuditEvent),
    errors: [401, 403],
  }),

  // ── Tenant workspace ────────────────────────────────────────────────────────────────────────
  tenantGet: defineRoute({
    id: 'tenant.get',
    method: 'GET',
    path: '/v1/tenants/{tenantId}',
    summary: 'Get the tenant profile',
    tags: ['Tenant'],
    auth: 'tenant',
    clients: DASHBOARD,
    permission: 'tenant.read',
    params: TenantParams,
    successStatus: 200,
    response: Tenant,
    errors: [401, 403, 404],
  }),
  locationsList: defineRoute({
    id: 'locations.list',
    method: 'GET',
    path: '/v1/tenants/{tenantId}/locations',
    summary: 'List locations visible to the member (branch scope applied)',
    tags: ['Locations'],
    auth: 'tenant',
    clients: DASHBOARD_AND_STAFF,
    permission: 'location.read',
    params: TenantParams,
    query: PageQuery.extend({ status: LocationStatus.optional() }),
    successStatus: 200,
    response: pageOf(Location),
    errors: [401, 403, 404],
  }),
  locationsCreate: defineRoute({
    id: 'locations.create',
    method: 'POST',
    path: '/v1/tenants/{tenantId}/locations',
    summary: 'Create a location',
    tags: ['Locations'],
    auth: 'tenant',
    clients: DASHBOARD,
    permission: 'location.manage',
    idempotency: 'required',
    params: TenantParams,
    body: CreateLocationRequest,
    successStatus: 201,
    response: Location,
    errors: [401, 403, 404, 409, 422],
  }),
  locationsGet: defineRoute({
    id: 'locations.get',
    method: 'GET',
    path: '/v1/tenants/{tenantId}/locations/{locationId}',
    summary: 'Get a location',
    tags: ['Locations'],
    auth: 'tenant',
    clients: DASHBOARD_AND_STAFF,
    permission: 'location.read',
    params: LocationParams,
    successStatus: 200,
    response: Location,
    errors: [401, 403, 404],
  }),
  locationsUpdate: defineRoute({
    id: 'locations.update',
    method: 'PATCH',
    path: '/v1/tenants/{tenantId}/locations/{locationId}',
    summary: 'Update or archive a location (optimistic concurrency)',
    tags: ['Locations'],
    auth: 'tenant',
    clients: DASHBOARD,
    permission: 'location.manage',
    ifMatch: true,
    params: LocationParams,
    body: UpdateLocationRequest,
    successStatus: 200,
    response: Location,
    errors: [401, 403, 404, 412, 422, 428],
  }),
  membersList: defineRoute({
    id: 'members.list',
    method: 'GET',
    path: '/v1/tenants/{tenantId}/members',
    summary: 'List team members',
    tags: ['Team'],
    auth: 'tenant',
    clients: DASHBOARD,
    permission: 'member.read',
    params: TenantParams,
    query: PageQuery,
    successStatus: 200,
    response: pageOf(Member),
    errors: [401, 403, 404],
  }),
  membersUpdate: defineRoute({
    id: 'members.update',
    method: 'PATCH',
    path: '/v1/tenants/{tenantId}/members/{membershipId}',
    summary: "Change a member's role, branch scope or status",
    description:
      'Changes take effect on the member’s next request. The last active owner cannot be demoted or suspended.',
    tags: ['Team'],
    auth: 'tenant',
    clients: DASHBOARD,
    permission: 'member.manage',
    params: MemberParams,
    body: UpdateMemberRequest,
    successStatus: 200,
    response: Member,
    errors: [401, 403, 404, 409, 422],
  }),
  invitationsList: defineRoute({
    id: 'invitations.list',
    method: 'GET',
    path: '/v1/tenants/{tenantId}/invitations',
    summary: 'List invitations',
    tags: ['Team'],
    auth: 'tenant',
    clients: DASHBOARD,
    permission: 'member.read',
    params: TenantParams,
    query: PageQuery.extend({ status: InvitationStatus.optional() }),
    successStatus: 200,
    response: pageOf(Invitation),
    errors: [401, 403, 404],
  }),
  invitationsCreate: defineRoute({
    id: 'invitations.create',
    method: 'POST',
    path: '/v1/tenants/{tenantId}/invitations',
    summary: 'Invite a team member',
    tags: ['Team'],
    auth: 'tenant',
    clients: DASHBOARD,
    permission: 'member.manage',
    idempotency: 'required',
    params: TenantParams,
    body: CreateInvitationRequest,
    successStatus: 201,
    response: InvitationCreated,
    errors: [401, 403, 404, 409, 422],
  }),
  invitationsRevoke: defineRoute({
    id: 'invitations.revoke',
    method: 'POST',
    path: '/v1/tenants/{tenantId}/invitations/{invitationId}/revoke',
    summary: 'Revoke a pending invitation',
    tags: ['Team'],
    auth: 'tenant',
    clients: DASHBOARD,
    permission: 'member.manage',
    params: InvitationParams,
    successStatus: 200,
    response: Invitation,
    errors: [401, 403, 404, 409],
  }),
  auditList: defineRoute({
    id: 'audit.list',
    method: 'GET',
    path: '/v1/tenants/{tenantId}/audit-events',
    summary: 'Tenant audit log',
    tags: ['Audit'],
    auth: 'tenant',
    clients: DASHBOARD,
    permission: 'audit.read',
    params: TenantParams,
    query: PageQuery,
    successStatus: 200,
    response: pageOf(AuditEvent),
    errors: [401, 403, 404],
  }),
} as const satisfies Record<string, RouteDefinition>;

export type RouteKey = keyof typeof routes;
export const allRoutes: readonly RouteDefinition[] = Object.values(routes);
