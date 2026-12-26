/**
 * Small data builders shared by the dev seed and integration tests. They write through the app
 * role with the proper context, so they exercise the same RLS rules as the API.
 */
import { hashPassword } from '@qbuzz/auth';
import type { PlatformRole, TenantRole } from '@qbuzz/contracts';
import { newId, withContext, type Database } from '../client.js';
import {
  locations,
  membershipLocations,
  memberships,
  platformStaff,
  tenants,
  users,
} from '../schema/index.js';

export async function insertUser(
  db: Database,
  input: { email: string; displayName: string; password?: string; status?: 'active' | 'disabled' },
): Promise<{ id: string; email: string }> {
  const id = newId();
  const email = input.email.toLowerCase();
  await db.insert(users).values({
    id,
    email,
    displayName: input.displayName,
    passwordHash: input.password === undefined ? null : await hashPassword(input.password),
    status: input.status ?? 'active',
    emailVerifiedAt: new Date(),
  });
  return { id, email };
}

export async function insertPlatformStaff(
  db: Database,
  userId: string,
  role: PlatformRole,
): Promise<void> {
  await db.insert(platformStaff).values({ userId, role });
}

export async function insertTenant(
  db: Database,
  input: {
    slug: string;
    name: string;
    status?: 'active' | 'suspended' | 'archived';
    createdByUserId?: string;
  },
): Promise<{ id: string; slug: string }> {
  const id = newId();
  await db.insert(tenants).values({
    id,
    slug: input.slug,
    name: input.name,
    status: input.status ?? 'active',
    createdByUserId: input.createdByUserId ?? null,
  });
  return { id, slug: input.slug };
}

export async function insertLocation(
  db: Database,
  tenantId: string,
  input: { code: string; name: string; timezone?: string; city?: string },
): Promise<{ id: string }> {
  const id = newId();
  await withContext(db, { tenantId }, async (tx) => {
    await tx.insert(locations).values({
      id,
      tenantId,
      code: input.code,
      name: input.name,
      timezone: input.timezone ?? 'Asia/Kolkata',
      city: input.city ?? null,
      countryCode: 'IN',
    });
  });
  return { id };
}

export async function insertMembership(
  db: Database,
  tenantId: string,
  input: {
    userId: string;
    role: TenantRole;
    allLocations?: boolean;
    locationIds?: string[];
    status?: 'active' | 'suspended';
  },
): Promise<{ id: string }> {
  const id = newId();
  const locationIds = input.locationIds ?? [];
  await withContext(db, { tenantId }, async (tx) => {
    await tx.insert(memberships).values({
      id,
      tenantId,
      userId: input.userId,
      role: input.role,
      status: input.status ?? 'active',
      allLocations: input.allLocations ?? locationIds.length === 0,
    });
    if (locationIds.length > 0) {
      await tx
        .insert(membershipLocations)
        .values(locationIds.map((locationId) => ({ tenantId, membershipId: id, locationId })));
    }
  });
  return { id };
}
