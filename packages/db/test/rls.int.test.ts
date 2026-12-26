/**
 * Proves tenant isolation at the database layer (defense in depth beneath the API checks).
 * Covers M01 acceptance "cross-tenant reads/writes blocked" and the plan's composite-key rule.
 */
import { generateToken, hashToken } from '@qbuzz/auth';
import { eq, sql } from 'drizzle-orm';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDatabase, createPool, newId, withContext, type Database } from '../src/client.js';
import {
  auditEvents,
  invitations,
  locations,
  membershipLocations,
  memberships,
} from '../src/schema/index.js';
import { createTestDatabase, type TestDatabase } from '../src/testing/database.js';
import {
  insertLocation,
  insertMembership,
  insertTenant,
  insertUser,
} from '../src/testing/factories.js';

let testDb: TestDatabase;
let pool: pg.Pool;
let db: Database;
let tenantA: string;
let tenantB: string;
let locationA: string;
let locationB: string;
let userId: string;

/** Postgres error code for a failed RLS WITH CHECK / insufficient privilege. */
const INSUFFICIENT_PRIVILEGE = '42501';
const FOREIGN_KEY_VIOLATION = '23503';

function pgCode(error: unknown): string | undefined {
  let current: unknown = error;
  while (current instanceof Error) {
    const code = (current as { code?: unknown }).code;
    if (typeof code === 'string') return code;
    current = current.cause;
  }
  return undefined;
}

beforeAll(async () => {
  testDb = await createTestDatabase('qbuzz_rls');
  pool = createPool(testDb.appUrl, { max: 4 });
  db = createDatabase(pool);
  tenantA = (await insertTenant(db, { slug: 'tenant-a', name: 'Tenant A' })).id;
  tenantB = (await insertTenant(db, { slug: 'tenant-b', name: 'Tenant B' })).id;
  locationA = (await insertLocation(db, tenantA, { code: 'A-1', name: 'A one' })).id;
  locationB = (await insertLocation(db, tenantB, { code: 'B-1', name: 'B one' })).id;
  userId = (await insertUser(db, { email: 'both@example.com', displayName: 'Both' })).id;
  await insertMembership(db, tenantA, { userId, role: 'owner', allLocations: true });
  await insertMembership(db, tenantB, { userId, role: 'cashier', locationIds: [locationB] });
});

afterAll(async () => {
  await pool.end();
  await testDb.drop();
});

describe('row-level security for the app role', () => {
  it('returns no tenant rows when no tenant context is set', async () => {
    const rows = await withContext(db, {}, (tx) => tx.select().from(locations));
    expect(rows).toEqual([]);
    const outside = await db.select().from(locations);
    expect(outside).toEqual([]);
  });

  it('shows only the current tenant’s rows', async () => {
    const rows = await withContext(db, { tenantId: tenantA }, (tx) => tx.select().from(locations));
    expect(rows.map((row) => row.id)).toEqual([locationA]);
  });

  it('rejects inserting a row for another tenant', async () => {
    const attempt = withContext(db, { tenantId: tenantA }, (tx) =>
      tx
        .insert(locations)
        .values({ id: newId(), tenantId: tenantB, code: 'X', name: 'Sneaky', timezone: 'UTC' }),
    );
    await expect(attempt).rejects.toSatisfy((error) => pgCode(error) === INSUFFICIENT_PRIVILEGE);
  });

  it('cannot update or delete another tenant’s rows', async () => {
    const updated = await withContext(db, { tenantId: tenantA }, (tx) =>
      tx.update(locations).set({ name: 'Hijacked' }).where(eq(locations.id, locationB)).returning(),
    );
    expect(updated).toEqual([]);
    const deleted = await withContext(db, { tenantId: tenantA }, (tx) =>
      tx.delete(locations).where(eq(locations.id, locationB)).returning(),
    );
    expect(deleted).toEqual([]);
    const stillThere = await withContext(db, { tenantId: tenantB }, (tx) =>
      tx.select().from(locations).where(eq(locations.id, locationB)),
    );
    expect(stillThere[0]?.name).toBe('B one');
  });

  it('cannot move a row into another tenant by updating tenant_id', async () => {
    const attempt = withContext(db, { tenantId: tenantA }, (tx) =>
      tx.update(locations).set({ tenantId: tenantB }).where(eq(locations.id, locationA)),
    );
    await expect(attempt).rejects.toSatisfy((error) => pgCode(error) === INSUFFICIENT_PRIVILEGE);
  });

  it('lets a user read their own memberships across tenants with only a user context', async () => {
    const rows = await withContext(db, { userId }, (tx) => tx.select().from(memberships));
    expect(rows.map((row) => row.tenantId).sort()).toEqual([tenantA, tenantB].sort());
    const scopes = await withContext(db, { userId }, (tx) => tx.select().from(membershipLocations));
    expect(scopes.map((row) => row.locationId)).toEqual([locationB]);
  });

  it('does not let a user context read other users’ memberships', async () => {
    const stranger = (
      await insertUser(db, { email: 'stranger@example.com', displayName: 'Stranger' })
    ).id;
    const rows = await withContext(db, { userId: stranger }, (tx) => tx.select().from(memberships));
    expect(rows).toEqual([]);
  });

  it('keeps context transaction-local (no leakage to the next transaction on the same pool)', async () => {
    await withContext(db, { tenantId: tenantA }, (tx) => tx.select().from(locations));
    const leaked = await db.execute(sql`select current_setting('app.tenant_id', true) as tenant`);
    expect([null, '']).toContain((leaked.rows[0] as { tenant: string | null }).tenant);
  });

  it('resolves an invitation token to its tenant without a tenant context (narrow definer function)', async () => {
    const token = generateToken();
    const invitationId = newId();
    await withContext(db, { tenantId: tenantA }, (tx) =>
      tx.insert(invitations).values({
        id: invitationId,
        tenantId: tenantA,
        email: 'new@example.com',
        role: 'marketer',
        allLocations: true,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + 60_000),
      }),
    );
    const direct = await withContext(db, {}, (tx) => tx.select().from(invitations));
    expect(direct).toEqual([]);
    const resolved = await db.execute(
      sql`select invitation_id, tenant_id from app.find_invitation_by_token(${hashToken(token)})`,
    );
    expect(resolved.rows).toEqual([{ invitation_id: invitationId, tenant_id: tenantA }]);
  });
});

describe('append-only audit log', () => {
  it('lets the app insert and read audit events but never change them', async () => {
    const id = newId();
    await withContext(db, { tenantId: tenantA }, (tx) =>
      tx
        .insert(auditEvents)
        .values({ id, tenantId: tenantA, actorType: 'system', action: 'test.event' }),
    );
    const attempt = withContext(db, { tenantId: tenantA }, (tx) =>
      tx.update(auditEvents).set({ action: 'tampered' }).where(eq(auditEvents.id, id)),
    );
    await expect(attempt).rejects.toSatisfy((error) => pgCode(error) === INSUFFICIENT_PRIVILEGE);
    const deleteAttempt = withContext(db, { tenantId: tenantA }, (tx) =>
      tx.delete(auditEvents).where(eq(auditEvents.id, id)),
    );
    await expect(deleteAttempt).rejects.toSatisfy(
      (error) => pgCode(error) === INSUFFICIENT_PRIVILEGE,
    );
  });

  it('blocks updates even for the owner role through the trigger', async () => {
    const owner = new pg.Client({ connectionString: testDb.ownerUrl });
    await owner.connect();
    try {
      await expect(
        owner.query(`update audit_events set action = 'tampered'`),
      ).rejects.toMatchObject({
        message: expect.stringContaining('append-only'),
      });
    } finally {
      await owner.end();
    }
  });
});

describe('composite tenant foreign keys (enforced even without RLS)', () => {
  it('rejects linking a membership in tenant A to a location in tenant B', async () => {
    const owner = new pg.Client({ connectionString: testDb.ownerUrl });
    await owner.connect();
    try {
      const membership = await owner.query<{ id: string }>(
        'select id from memberships where tenant_id = $1 limit 1',
        [tenantA],
      );
      const membershipId = membership.rows[0]?.id;
      await expect(
        owner.query(
          'insert into membership_locations (tenant_id, membership_id, location_id) values ($1, $2, $3)',
          [tenantA, membershipId, locationB],
        ),
      ).rejects.toMatchObject({ code: FOREIGN_KEY_VIOLATION });
    } finally {
      await owner.end();
    }
  });
});
