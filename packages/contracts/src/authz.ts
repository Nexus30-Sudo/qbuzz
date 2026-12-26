/**
 * Authorization model shared by the API (enforcement) and the web apps (UI gating only).
 *
 * Rules (Master Development Plan §2): permissions are server-enforced and deny by default.
 * Owners manage memberships and billing; marketers manage drafts (publishing only where granted);
 * analysts read aggregated reports; finance reconciles rewards; staff redeem only for authorised
 * locations; agencies access only explicitly delegated tenants (Phase 4).
 *
 * The UI must never be the only check — the API re-evaluates every request.
 */
import { z } from 'zod';

export const TENANT_ROLES = [
  'owner',
  'admin',
  'marketer',
  'analyst',
  'finance',
  'branch_manager',
  'cashier',
] as const;
export const TenantRole = z.enum(TENANT_ROLES);
export type TenantRole = z.infer<typeof TenantRole>;

export const PLATFORM_ROLES = [
  'super_admin',
  'platform_admin',
  'support_agent',
  'finance_ops',
  'security_officer',
] as const;
export const PlatformRole = z.enum(PLATFORM_ROLES);
export type PlatformRole = z.infer<typeof PlatformRole>;

/** Every tenant-level permission, including those used by later phases, so roles stay stable. */
export const TENANT_PERMISSIONS = [
  'dashboard.access',
  'staff_portal.access',
  'tenant.read',
  'tenant.update',
  'billing.manage',
  'member.read',
  'member.manage',
  'location.read',
  'location.manage',
  'brand.manage',
  'experience.read',
  'experience.edit',
  'experience.publish',
  'campaign.read',
  'campaign.edit',
  'campaign.publish',
  'qr.manage',
  'game.configure',
  'reward.read',
  'reward.manage',
  'reward.reconcile',
  'redemption.perform',
  'redemption.void.request',
  'redemption.void.approve',
  'feedback.read',
  'feedback.manage',
  'form.manage',
  'form.submissions.read',
  'customer.read',
  'customer.manage',
  'customer.export',
  'loyalty.manage',
  'loyalty.adjust',
  'referral.manage',
  'automation.manage',
  'analytics.read',
  'analytics.export',
  'integration.manage',
  'ai.use',
  'audit.read',
] as const;
export const TenantPermission = z.enum(TENANT_PERMISSIONS);
export type TenantPermission = z.infer<typeof TenantPermission>;

export const PLATFORM_PERMISSIONS = [
  'platform.tenant.read',
  'platform.tenant.manage',
  'platform.audit.read',
  'platform.staff.manage',
  'platform.billing.read',
  'platform.billing.manage',
  'platform.security.manage',
] as const;
export const PlatformPermission = z.enum(PLATFORM_PERMISSIONS);
export type PlatformPermission = z.infer<typeof PlatformPermission>;

/**
 * Permissions that are further restricted to the member's assigned locations (branch scope).
 * A member with `allLocations = true` passes the scope check for any location of the tenant.
 */
export const LOCATION_SCOPED_PERMISSIONS: ReadonlySet<TenantPermission> = new Set<TenantPermission>(
  ['location.read', 'redemption.perform', 'redemption.void.request', 'redemption.void.approve'],
);

const ALL_TENANT: readonly TenantPermission[] = TENANT_PERMISSIONS;

export const TENANT_ROLE_PERMISSIONS: Readonly<Record<TenantRole, ReadonlySet<TenantPermission>>> =
  {
    owner: new Set(ALL_TENANT),
    admin: new Set(
      ALL_TENANT.filter(
        (permission) => permission !== 'billing.manage' && permission !== 'member.manage',
      ),
    ),
    marketer: new Set<TenantPermission>([
      'dashboard.access',
      'tenant.read',
      'location.read',
      'brand.manage',
      'experience.read',
      'experience.edit',
      'campaign.read',
      'campaign.edit',
      'qr.manage',
      'game.configure',
      'reward.read',
      'form.manage',
      'feedback.read',
      'automation.manage',
      'analytics.read',
    ]),
    analyst: new Set<TenantPermission>([
      'dashboard.access',
      'tenant.read',
      'location.read',
      'experience.read',
      'campaign.read',
      'reward.read',
      'feedback.read',
      'analytics.read',
      'analytics.export',
    ]),
    finance: new Set<TenantPermission>([
      'dashboard.access',
      'tenant.read',
      'location.read',
      'reward.read',
      'reward.reconcile',
      'redemption.void.approve',
      'analytics.read',
      'analytics.export',
      'audit.read',
    ]),
    branch_manager: new Set<TenantPermission>([
      'dashboard.access',
      'staff_portal.access',
      'tenant.read',
      'location.read',
      'reward.read',
      'redemption.perform',
      'redemption.void.request',
      'redemption.void.approve',
      'feedback.read',
    ]),
    cashier: new Set<TenantPermission>([
      'staff_portal.access',
      'location.read',
      'redemption.perform',
      'redemption.void.request',
    ]),
  };

export const PLATFORM_ROLE_PERMISSIONS: Readonly<
  Record<PlatformRole, ReadonlySet<PlatformPermission>>
> = {
  super_admin: new Set(PLATFORM_PERMISSIONS),
  platform_admin: new Set<PlatformPermission>([
    'platform.tenant.read',
    'platform.tenant.manage',
    'platform.audit.read',
  ]),
  support_agent: new Set<PlatformPermission>(['platform.tenant.read']),
  finance_ops: new Set<PlatformPermission>([
    'platform.tenant.read',
    'platform.billing.read',
    'platform.billing.manage',
  ]),
  security_officer: new Set<PlatformPermission>([
    'platform.tenant.read',
    'platform.audit.read',
    'platform.security.manage',
  ]),
};

/** Roles that must use MFA once it ships (Phase 1). Platform staff always require MFA. */
export const MFA_REQUIRED_TENANT_ROLES: ReadonlySet<TenantRole> = new Set<TenantRole>([
  'owner',
  'admin',
  'finance',
]);

/** A member's effective access within one tenant. */
export interface TenantPrincipal {
  role: TenantRole;
  allLocations: boolean;
  locationIds: readonly string[];
}

export function roleHasPermission(role: TenantRole, permission: TenantPermission): boolean {
  return TENANT_ROLE_PERMISSIONS[role].has(permission);
}

export function platformRoleHasPermission(
  role: PlatformRole,
  permission: PlatformPermission,
): boolean {
  return PLATFORM_ROLE_PERMISSIONS[role].has(permission);
}

/**
 * Deny-by-default check. For location-scoped permissions a `locationId` must be supplied and must
 * be inside the member's scope. Omitting `locationId` for a scoped permission only asks
 * "may this member do this anywhere?" and must be followed by a per-location check or filter.
 */
export function can(
  principal: TenantPrincipal,
  permission: TenantPermission,
  scope?: { locationId?: string },
): boolean {
  if (!roleHasPermission(principal.role, permission)) return false;
  if (!LOCATION_SCOPED_PERMISSIONS.has(permission)) return true;
  if (scope?.locationId === undefined) return true;
  return principal.allLocations || principal.locationIds.includes(scope.locationId);
}

/** Roles that are tied to specific branches by default. */
export const BRANCH_ROLES: ReadonlySet<TenantRole> = new Set<TenantRole>([
  'branch_manager',
  'cashier',
]);
