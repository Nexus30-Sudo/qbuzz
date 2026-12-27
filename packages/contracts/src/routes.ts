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
import {
  Campaign,
  CampaignAppearanceInput,
  CampaignListQuery,
  CampaignParams,
  CampaignTransitionRequest,
  CreateCampaignRequest,
  CreateQrCodeRequest,
  QrCode,
  QrCodeParams,
  UpdateCampaignRequest,
  UpdateQrCodeRequest,
} from './campaigns.js';
import type { PlatformPermission, TenantPermission } from './authz.js';
import { PageQuery, pageOf, TenantParams, Uuid } from './common.js';
import { HealthResponse } from './health.js';
import {
  PlayCodeParams,
  PlayCompleteRequest,
  PlayOutcome,
  PlaySession,
  PlaySessionParams,
  PlayView,
} from './play.js';
import {
  CancelVoucherRequest,
  Redemption,
  RedemptionExportRow,
  RewardsExportRequest,
  RewardsReport,
  RewardsReportQuery,
  TenantVoucher,
  VoidDecisionRequest,
  VoidRedemptionRequest,
  VoidRequest,
  VoidRequestListQuery,
  VoucherCodeRequest,
  VoucherListQuery,
  VoucherPreview,
} from './vouchers.js';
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
  /**
   * required: the request must carry an Idempotency-Key header (the stored response is replayed).
   * natural: idempotent through a unique constraint in the data model, so repeating the call
   * returns the same resource; no header. Only allowed on public routes.
   */
  readonly idempotency?: 'required' | 'natural';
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
const STAFF = ['staff'] as const;
const ADMIN = ['admin'] as const;
const ANY_CLIENT = ['dashboard', 'admin', 'staff', 'agency'] as const;

const MemberParams = z.object({ tenantId: Uuid, membershipId: Uuid });
const InvitationParams = z.object({ tenantId: Uuid, invitationId: Uuid });
/** Counter routes carry the branch in the path, so the branch-scope check runs before the handler. */
const BranchParams = z.object({ tenantId: Uuid, locationId: Uuid });
const BranchRedemptionParams = z.object({ tenantId: Uuid, locationId: Uuid, redemptionId: Uuid });
const BranchVoidRequestParams = z.object({
  tenantId: Uuid,
  locationId: Uuid,
  voidRequestId: Uuid,
});
const VoucherParams = z.object({ tenantId: Uuid, voucherId: Uuid });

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

  // ── Campaigns (Phase 1, demo Spin & Win) ─────────────────────────────────────────────────────
  campaignsList: defineRoute({
    id: 'campaigns.list',
    method: 'GET',
    path: '/v1/tenants/{tenantId}/campaigns',
    summary: 'List campaigns (branch-limited members see their locations only)',
    tags: ['Campaigns'],
    auth: 'tenant',
    clients: DASHBOARD,
    permission: 'campaign.read',
    params: TenantParams,
    query: CampaignListQuery,
    successStatus: 200,
    response: pageOf(Campaign),
    errors: [401, 403, 404],
  }),
  campaignsCreate: defineRoute({
    id: 'campaigns.create',
    method: 'POST',
    path: '/v1/tenants/{tenantId}/campaigns',
    summary: 'Create a draft Spin & Win campaign with demo prizes',
    description:
      'The wheel is validated by the game definition: odds must total 100%, the fallback slice must be a no-prize slice and at least one prize must be winnable.',
    tags: ['Campaigns'],
    auth: 'tenant',
    clients: DASHBOARD,
    permission: 'campaign.edit',
    idempotency: 'required',
    params: TenantParams,
    body: CreateCampaignRequest,
    successStatus: 201,
    response: Campaign,
    errors: [401, 403, 404, 422],
  }),
  campaignsGet: defineRoute({
    id: 'campaigns.get',
    method: 'GET',
    path: '/v1/tenants/{tenantId}/campaigns/{campaignId}',
    summary: 'Get a campaign with prize stock and play counts',
    tags: ['Campaigns'],
    auth: 'tenant',
    clients: DASHBOARD,
    permission: 'campaign.read',
    params: CampaignParams,
    successStatus: 200,
    response: Campaign,
    errors: [401, 403, 404],
  }),
  campaignsUpdate: defineRoute({
    id: 'campaigns.update',
    method: 'PATCH',
    path: '/v1/tenants/{tenantId}/campaigns/{campaignId}',
    summary: 'Edit a draft campaign (optimistic concurrency)',
    tags: ['Campaigns'],
    auth: 'tenant',
    clients: DASHBOARD,
    permission: 'campaign.edit',
    ifMatch: true,
    params: CampaignParams,
    body: UpdateCampaignRequest,
    successStatus: 200,
    response: Campaign,
    errors: [401, 403, 404, 409, 412, 422, 428],
  }),
  campaignsTransition: defineRoute({
    id: 'campaigns.transition',
    method: 'POST',
    path: '/v1/tenants/{tenantId}/campaigns/{campaignId}/status',
    summary: 'Publish, pause, resume or end a campaign',
    description:
      'draft → published (publish); published → paused (pause); paused → published (resume); published or paused → ended (end). Every change is audited.',
    tags: ['Campaigns'],
    auth: 'tenant',
    clients: DASHBOARD,
    permission: 'campaign.publish',
    ifMatch: true,
    params: CampaignParams,
    body: CampaignTransitionRequest,
    successStatus: 200,
    response: Campaign,
    errors: [401, 403, 404, 409, 412, 422, 428],
  }),
  campaignsAppearance: defineRoute({
    id: 'campaigns.appearance',
    method: 'PUT',
    path: '/v1/tenants/{tenantId}/campaigns/{campaignId}/appearance',
    summary: 'Change the wheel style and celebration effects',
    description:
      'Allowed until the campaign ends, including while it is live: the look never changes odds, prizes or stock. Audited.',
    tags: ['Campaigns'],
    auth: 'tenant',
    clients: DASHBOARD,
    permission: 'campaign.edit',
    ifMatch: true,
    params: CampaignParams,
    body: CampaignAppearanceInput,
    successStatus: 200,
    response: Campaign,
    errors: [401, 403, 404, 409, 412, 422, 428],
  }),
  qrCodesList: defineRoute({
    id: 'qr-codes.list',
    method: 'GET',
    path: '/v1/tenants/{tenantId}/campaigns/{campaignId}/qr-codes',
    summary: "List a campaign's QR codes",
    tags: ['QR codes'],
    auth: 'tenant',
    clients: DASHBOARD,
    permission: 'campaign.read',
    params: CampaignParams,
    successStatus: 200,
    response: z.object({ items: z.array(QrCode) }),
    errors: [401, 403, 404],
  }),
  qrCodesCreate: defineRoute({
    id: 'qr-codes.create',
    method: 'POST',
    path: '/v1/tenants/{tenantId}/campaigns/{campaignId}/qr-codes',
    summary: 'Create a QR code for a campaign (placed at the campaign location)',
    tags: ['QR codes'],
    auth: 'tenant',
    clients: DASHBOARD,
    permission: 'qr.manage',
    idempotency: 'required',
    params: CampaignParams,
    body: CreateQrCodeRequest,
    successStatus: 201,
    response: QrCode,
    errors: [401, 403, 404, 409, 422],
  }),
  qrCodesUpdate: defineRoute({
    id: 'qr-codes.update',
    method: 'PATCH',
    path: '/v1/tenants/{tenantId}/campaigns/{campaignId}/qr-codes/{qrCodeId}',
    summary: 'Disable or re-enable a QR code (optimistic concurrency)',
    tags: ['QR codes'],
    auth: 'tenant',
    clients: DASHBOARD,
    permission: 'qr.manage',
    ifMatch: true,
    params: QrCodeParams,
    body: UpdateQrCodeRequest,
    successStatus: 200,
    response: QrCode,
    errors: [401, 403, 404, 412, 422, 428],
  }),

  // ── Public play (customer web app, no sign-in) ───────────────────────────────────────────────
  playView: defineRoute({
    id: 'play.view',
    method: 'GET',
    path: '/v1/public/q/{code}',
    summary: 'Resolve a QR code to its campaign, wheel and disclosed odds',
    description:
      "Sets the http-only device cookie if missing. Includes today's session for this device so the page can resume.",
    tags: ['Public play'],
    auth: 'public',
    rateLimit: { limit: 60, ttlSeconds: 60 },
    params: PlayCodeParams,
    successStatus: 200,
    response: PlayView,
    errors: [404, 410, 429],
  }),
  playStart: defineRoute({
    id: 'play.start',
    method: 'POST',
    path: '/v1/public/q/{code}/sessions',
    summary: "Start (or resume) this device's session for today",
    description:
      'Naturally idempotent: one session per device per campaign per local day (unique constraint), so repeating the call returns the same session. Requires the device cookie set by the view call.',
    tags: ['Public play'],
    auth: 'public',
    idempotency: 'natural',
    rateLimit: { limit: 20, ttlSeconds: 60 },
    params: PlayCodeParams,
    successStatus: 201,
    response: PlaySession,
    errors: [400, 404, 409, 410, 429],
  }),
  playComplete: defineRoute({
    id: 'play.complete',
    method: 'POST',
    path: '/v1/public/q/{code}/sessions/{sessionId}/complete',
    summary: 'Play: the server decides the outcome once and stores it',
    description:
      'Spin the wheel, start revealing the scratch card, or open a box. Send `{}` for games without a pick. Naturally idempotent: exactly one outcome per session (unique constraint), so a retry returns the stored outcome and never re-rolls. Mystery Box needs `choice`, the box opened (422 choice_required or choice_out_of_range); other games refuse one (422 choice_not_allowed). The first valid call decides: a later call with another box gets the stored outcome and its box. Demo campaigns decrement simulated stock only.',
    tags: ['Public play'],
    auth: 'public',
    idempotency: 'natural',
    rateLimit: { limit: 20, ttlSeconds: 60 },
    params: PlaySessionParams,
    body: PlayCompleteRequest,
    successStatus: 200,
    response: PlayOutcome,
    errors: [400, 404, 409, 410, 422, 429],
  }),

  // ── Staff redemption (staff app at the counter; approvals also from the dashboard) ───────────
  redemptionsValidate: defineRoute({
    id: 'redemptions.validate',
    method: 'POST',
    path: '/v1/tenants/{tenantId}/locations/{locationId}/redemptions/validate',
    summary: 'Check a voucher before redeeming it',
    description:
      'Minimal preview for staff at a branch they work at: prize, campaign, expiry and whether it was already redeemed. Changes nothing. The code travels in the body so it never appears in URLs or logs.',
    tags: ['Redemptions'],
    auth: 'tenant',
    clients: STAFF,
    permission: 'redemption.perform',
    rateLimit: { limit: 60, ttlSeconds: 60 },
    params: BranchParams,
    body: VoucherCodeRequest,
    successStatus: 200,
    response: VoucherPreview,
    errors: [401, 403, 404, 409, 422, 429],
  }),
  redemptionsCreate: defineRoute({
    id: 'redemptions.create',
    method: 'POST',
    path: '/v1/tenants/{tenantId}/locations/{locationId}/redemptions',
    summary: 'Redeem a voucher',
    description:
      'Atomic, exactly once. A retry with the same Idempotency-Key returns the first answer; any other attempt on a redeemed voucher gets 409 already_redeemed, an expired one 410 voucher_expired and a cancelled one 410 voucher_cancelled. Any active branch of the business may redeem (409 location_archived otherwise). Staff cannot change what the voucher is worth. Audited.',
    tags: ['Redemptions'],
    auth: 'tenant',
    clients: STAFF,
    permission: 'redemption.perform',
    idempotency: 'required',
    rateLimit: { limit: 60, ttlSeconds: 60 },
    params: BranchParams,
    body: VoucherCodeRequest,
    successStatus: 201,
    response: Redemption,
    errors: [401, 403, 404, 409, 410, 422, 429],
  }),
  redemptionsList: defineRoute({
    id: 'redemptions.list',
    method: 'GET',
    path: '/v1/tenants/{tenantId}/locations/{locationId}/redemptions',
    summary: "List a branch's redemptions, newest first",
    tags: ['Redemptions'],
    auth: 'tenant',
    clients: DASHBOARD_AND_STAFF,
    permission: 'redemption.perform',
    params: BranchParams,
    query: PageQuery,
    successStatus: 200,
    response: pageOf(Redemption),
    errors: [401, 403, 404],
  }),
  voidRequestsCreate: defineRoute({
    id: 'voidRequests.create',
    method: 'POST',
    path: '/v1/tenants/{tenantId}/locations/{locationId}/redemptions/{redemptionId}/void-requests',
    summary: 'Ask to void (reverse) a redemption',
    description:
      'Voids need someone who can approve voids at this branch. When that person asks, the void takes effect at once and is recorded as self-approved; otherwise the request waits for an approver. An approved void gives the voucher back to the customer until it expires. Audited.',
    tags: ['Redemptions'],
    auth: 'tenant',
    clients: DASHBOARD_AND_STAFF,
    permission: 'redemption.void.request',
    idempotency: 'required',
    params: BranchRedemptionParams,
    body: VoidRedemptionRequest,
    successStatus: 201,
    response: VoidRequest,
    errors: [401, 403, 404, 409, 422],
  }),
  voidRequestsList: defineRoute({
    id: 'voidRequests.list',
    method: 'GET',
    path: '/v1/tenants/{tenantId}/void-requests',
    summary: 'List void requests at the branches you approve for, newest first',
    description:
      'Pending requests by default; status=decided gives approved and rejected ones. Pass locationId for one branch; a branch you do not approve for answers 404.',
    tags: ['Redemptions'],
    auth: 'tenant',
    clients: DASHBOARD_AND_STAFF,
    permission: 'redemption.void.approve',
    params: TenantParams,
    query: VoidRequestListQuery,
    successStatus: 200,
    response: pageOf(VoidRequest),
    errors: [401, 403, 404],
  }),
  voidRequestsApprove: defineRoute({
    id: 'voidRequests.approve',
    method: 'POST',
    path: '/v1/tenants/{tenantId}/locations/{locationId}/void-requests/{voidRequestId}/approve',
    summary: 'Approve a void request: the redemption is reversed',
    description:
      'The voucher goes back to the customer until it expires. Only pending requests; send If-Match with the version you saw. Audited.',
    tags: ['Redemptions'],
    auth: 'tenant',
    clients: DASHBOARD_AND_STAFF,
    permission: 'redemption.void.approve',
    ifMatch: true,
    params: BranchVoidRequestParams,
    body: VoidDecisionRequest,
    successStatus: 200,
    response: VoidRequest,
    errors: [401, 403, 404, 409, 412, 422, 428],
  }),
  voidRequestsReject: defineRoute({
    id: 'voidRequests.reject',
    method: 'POST',
    path: '/v1/tenants/{tenantId}/locations/{locationId}/void-requests/{voidRequestId}/reject',
    summary: 'Reject a void request: the redemption stands',
    description: 'Only pending requests; send If-Match with the version you saw. Audited.',
    tags: ['Redemptions'],
    auth: 'tenant',
    clients: DASHBOARD_AND_STAFF,
    permission: 'redemption.void.approve',
    ifMatch: true,
    params: BranchVoidRequestParams,
    body: VoidDecisionRequest,
    successStatus: 200,
    response: VoidRequest,
    errors: [401, 403, 404, 409, 412, 422, 428],
  }),

  // ── Rewards in the dashboard: vouchers, cancelling, report and downloads ──────────────────────
  vouchersList: defineRoute({
    id: 'vouchers.list',
    method: 'GET',
    path: '/v1/tenants/{tenantId}/vouchers',
    summary: 'List vouchers won, newest first',
    description:
      'Filter by status (open, redeemed, expired, cancelled), campaign or branch. Members limited to some branches see the vouchers won at those branches only. Codes are never listed.',
    tags: ['Rewards'],
    auth: 'tenant',
    clients: DASHBOARD,
    permission: 'reward.read',
    params: TenantParams,
    query: VoucherListQuery,
    successStatus: 200,
    response: pageOf(TenantVoucher),
    errors: [401, 403, 404],
  }),
  vouchersFind: defineRoute({
    id: 'vouchers.find',
    method: 'POST',
    path: '/v1/tenants/{tenantId}/vouchers/find',
    summary: 'Find one voucher by its code',
    description:
      'For a customer at the desk or a code seen online. Changes nothing. The code travels in the body so it never appears in URLs or logs; 404 voucher_not_found when no voucher the caller can see matches.',
    tags: ['Rewards'],
    auth: 'tenant',
    clients: DASHBOARD,
    permission: 'reward.read',
    rateLimit: { limit: 30, ttlSeconds: 60 },
    params: TenantParams,
    body: VoucherCodeRequest,
    successStatus: 200,
    response: TenantVoucher,
    errors: [401, 403, 404, 422, 429],
  }),
  vouchersCancel: defineRoute({
    id: 'vouchers.cancel',
    method: 'POST',
    path: '/v1/tenants/{tenantId}/vouchers/{voucherId}/cancel',
    summary: 'Cancel an unused voucher',
    description:
      "Final: the customer sees it as cancelled and no counter can redeem it. Only unused vouchers that have not expired (409 voucher_redeemed, voucher_cancelled or voucher_expired otherwise); a redeemed one needs an undo instead. Send If-Match with the version you saw. The reason stays in the business's records. Audited.",
    tags: ['Rewards'],
    auth: 'tenant',
    clients: DASHBOARD,
    permission: 'reward.manage',
    ifMatch: true,
    params: VoucherParams,
    body: CancelVoucherRequest,
    successStatus: 200,
    response: TenantVoucher,
    errors: [401, 403, 404, 409, 412, 422, 428],
  }),
  rewardsReport: defineRoute({
    id: 'reports.rewards',
    method: 'GET',
    path: '/v1/tenants/{tenantId}/reports/rewards',
    summary: 'Rewards report: vouchers won in a period and what happened to them',
    description:
      'Counts the vouchers won from the first day to the last (each branch counts its own days in its own time zone), as they stand now, in total and by the branch where they were won. At most 366 days. Members limited to some branches see those branches only.',
    tags: ['Rewards'],
    auth: 'tenant',
    clients: DASHBOARD,
    permission: 'reward.read',
    params: TenantParams,
    query: RewardsReportQuery,
    successStatus: 200,
    response: RewardsReport,
    errors: [401, 403, 404],
  }),
  rewardsExportRedemptions: defineRoute({
    id: 'reports.rewards.redemptions.export',
    method: 'POST',
    path: '/v1/tenants/{tenantId}/reports/rewards/redemptions/export',
    summary: 'Download: every redemption made in a period, oldest first',
    description:
      'For the accounts: redemptions made from the first day to the last at each branch, in its own time zone, including undone ones (marked, with who approved the undo). Up to 500 rows a page; pass the cursor for the next. A POST because the first page of each download is recorded in the audit log.',
    tags: ['Rewards'],
    auth: 'tenant',
    clients: DASHBOARD,
    permission: 'reward.reconcile',
    params: TenantParams,
    body: RewardsExportRequest,
    successStatus: 200,
    response: pageOf(RedemptionExportRow),
    errors: [401, 403, 404, 422],
  }),
  rewardsExportVouchers: defineRoute({
    id: 'reports.rewards.vouchers.export',
    method: 'POST',
    path: '/v1/tenants/{tenantId}/reports/rewards/vouchers/export',
    summary: 'Download: every voucher won in a period and what happened to it, oldest first',
    description:
      'Vouchers won from the first day to the last at each branch, in its own time zone, with their status now. Never the codes. Up to 500 rows a page; pass the cursor for the next. A POST because the first page of each download is recorded in the audit log.',
    tags: ['Rewards'],
    auth: 'tenant',
    clients: DASHBOARD,
    permission: 'reward.reconcile',
    params: TenantParams,
    body: RewardsExportRequest,
    successStatus: 200,
    response: pageOf(TenantVoucher),
    errors: [401, 403, 404, 422],
  }),
} as const satisfies Record<string, RouteDefinition>;

export type RouteKey = keyof typeof routes;
export const allRoutes: readonly RouteDefinition[] = Object.values(routes);
