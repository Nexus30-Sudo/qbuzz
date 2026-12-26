import { describe, expect, it } from 'vitest';
import {
  can,
  LOCATION_SCOPED_PERMISSIONS,
  PLATFORM_ROLE_PERMISSIONS,
  roleHasPermission,
  TENANT_PERMISSIONS,
  TENANT_ROLE_PERMISSIONS,
  TENANT_ROLES,
  type TenantPrincipal,
} from '../src/authz.js';

describe('tenant role matrix', () => {
  it('gives owners every tenant permission', () => {
    for (const permission of TENANT_PERMISSIONS) {
      expect(roleHasPermission('owner', permission)).toBe(true);
    }
  });

  it('keeps membership and billing management with owners only (plan §2)', () => {
    for (const role of TENANT_ROLES.filter((r) => r !== 'owner')) {
      expect(roleHasPermission(role, 'member.manage')).toBe(false);
      expect(roleHasPermission(role, 'billing.manage')).toBe(false);
    }
  });

  it('does not let marketers publish by default ("where granted")', () => {
    expect(roleHasPermission('marketer', 'campaign.edit')).toBe(true);
    expect(roleHasPermission('marketer', 'campaign.publish')).toBe(false);
    expect(roleHasPermission('marketer', 'experience.publish')).toBe(false);
  });

  it('keeps analysts read-only and away from customer PII exports', () => {
    const analyst = TENANT_ROLE_PERMISSIONS.analyst;
    for (const permission of analyst) {
      expect(
        permission.endsWith('.read') ||
          permission.endsWith('.access') ||
          permission === 'analytics.export',
      ).toBe(true);
    }
    expect(analyst.has('customer.export')).toBe(false);
    expect(analyst.has('customer.read')).toBe(false);
  });

  it('restricts cashiers to the staff portal and redemption', () => {
    expect([...TENANT_ROLE_PERMISSIONS.cashier].sort()).toEqual(
      [
        'location.read',
        'redemption.perform',
        'redemption.void.request',
        'staff_portal.access',
      ].sort(),
    );
    expect(roleHasPermission('cashier', 'dashboard.access')).toBe(false);
    expect(roleHasPermission('cashier', 'redemption.void.approve')).toBe(false);
  });

  it('only grants permissions that exist in the catalogue', () => {
    const catalogue = new Set<string>(TENANT_PERMISSIONS);
    for (const role of TENANT_ROLES) {
      for (const permission of TENANT_ROLE_PERMISSIONS[role]) {
        expect(catalogue.has(permission)).toBe(true);
      }
    }
  });

  it('gives super admins every platform permission and support agents read-only access', () => {
    expect(PLATFORM_ROLE_PERMISSIONS.super_admin.size).toBeGreaterThan(5);
    expect([...PLATFORM_ROLE_PERMISSIONS.support_agent]).toEqual(['platform.tenant.read']);
  });
});

describe('branch scope', () => {
  const cashierAtA: TenantPrincipal = {
    role: 'cashier',
    allLocations: false,
    locationIds: ['loc-a'],
  };
  const regional: TenantPrincipal = { role: 'branch_manager', allLocations: true, locationIds: [] };

  it('allows redemption only at assigned locations', () => {
    expect(can(cashierAtA, 'redemption.perform', { locationId: 'loc-a' })).toBe(true);
    expect(can(cashierAtA, 'redemption.perform', { locationId: 'loc-b' })).toBe(false);
  });

  it('treats allLocations as access to any branch', () => {
    expect(can(regional, 'redemption.perform', { locationId: 'loc-z' })).toBe(true);
  });

  it('denies permissions the role lacks even inside scope', () => {
    expect(can(cashierAtA, 'location.manage', { locationId: 'loc-a' })).toBe(false);
  });

  it('scopes only the declared permissions', () => {
    expect(LOCATION_SCOPED_PERMISSIONS.has('campaign.edit')).toBe(false);
    expect(LOCATION_SCOPED_PERMISSIONS.has('redemption.perform')).toBe(true);
  });
});
