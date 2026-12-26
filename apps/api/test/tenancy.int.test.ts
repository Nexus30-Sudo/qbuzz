/**
 * Multi-tenant isolation and role/branch permissions through the HTTP API (M01 acceptance:
 * "cross-tenant reads/writes blocked; role changes invalidate access"; plan §2 deny by default).
 */
import { memberships, tenants, withContext } from '@qbuzz/db';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  idempotencyKey,
  seedWorld,
  signIn,
  startHarness,
  type Browser,
  type Harness,
  type World,
} from './helpers/harness.js';

let h: Harness;
let world: World;
let ownerA: Browser;
let ownerB: Browser;
let marketerA: Browser;
let analystA: Browser;
let cashierA1: Browser;

beforeAll(async () => {
  h = await startHarness();
  world = await seedWorld(h.db);
  ownerA = await signIn(h.server, 'owner@alpha.test', 'dashboard');
  ownerB = await signIn(h.server, 'owner@beta.test', 'dashboard');
  marketerA = await signIn(h.server, 'marketer@alpha.test', 'dashboard');
  analystA = await signIn(h.server, 'analyst@alpha.test', 'dashboard');
  cashierA1 = await signIn(h.server, 'cashier@alpha.test', 'staff');
});

afterAll(async () => {
  await h.close();
});

describe('cross-tenant isolation', () => {
  it('returns 404 (not 403) for a tenant the user does not belong to', async () => {
    const response = await ownerA.get(`/v1/tenants/${world.tenantB.id}/locations`);
    expect(response.status).toBe(404);
    expect(response.body.code).toBe('not_found');
  });

  it('cannot read or write another tenant’s location by id, even via own tenant path', async () => {
    const viaOwnPath = await ownerA.get(
      `/v1/tenants/${world.tenantA.id}/locations/${world.tenantB.locationB1}`,
    );
    expect(viaOwnPath.status).toBe(404);
    const update = await ownerA.patch(
      `/v1/tenants/${world.tenantA.id}/locations/${world.tenantB.locationB1}`,
      { name: 'Hijacked' },
      { 'If-Match': '"1"' },
    );
    expect(update.status).toBe(404);
    const stillIntact = await ownerB.get(
      `/v1/tenants/${world.tenantB.id}/locations/${world.tenantB.locationB1}`,
    );
    expect(stillIntact.body.name).toBe('Beta One');
  });

  it('lists only the current tenant’s data', async () => {
    const listA = await ownerA.get(`/v1/tenants/${world.tenantA.id}/locations`);
    expect(listA.status).toBe(200);
    expect(
      (listA.body.items as { tenantId: string }[]).every(
        (item) => item.tenantId === world.tenantA.id,
      ),
    ).toBe(true);
    expect(listA.body.items).toHaveLength(2);
    const membersB = await ownerB.get(`/v1/tenants/${world.tenantB.id}/members`);
    expect((membersB.body.items as { email: string }[]).map((member) => member.email)).toEqual([
      'owner@beta.test',
    ]);
  });

  it('rejects malformed tenant ids as not found', async () => {
    expect((await ownerA.get('/v1/tenants/not-a-uuid/locations')).status).toBe(404);
  });
});

describe('role permissions', () => {
  it('lets marketers and analysts read locations but not manage them', async () => {
    expect((await marketerA.get(`/v1/tenants/${world.tenantA.id}/locations`)).status).toBe(200);
    const create = await marketerA.post(
      `/v1/tenants/${world.tenantA.id}/locations`,
      { code: 'MK1', name: 'Marketer branch', timezone: 'Asia/Kolkata' },
      { 'Idempotency-Key': idempotencyKey() },
    );
    expect(create.status).toBe(403);
    expect((await analystA.get(`/v1/tenants/${world.tenantA.id}/audit-events`)).status).toBe(403);
  });

  it('keeps team management with owners', async () => {
    const invite = await marketerA.post(
      `/v1/tenants/${world.tenantA.id}/invitations`,
      { email: 'new@alpha.test', role: 'admin', allLocations: true },
      { 'Idempotency-Key': idempotencyKey() },
    );
    expect(invite.status).toBe(403);
    expect((await marketerA.get(`/v1/tenants/${world.tenantA.id}/members`)).status).toBe(403);
  });

  it('applies a role change on the very next request', async () => {
    expect((await analystA.get(`/v1/tenants/${world.tenantA.id}`)).status).toBe(200);
    // Test setup reads through RLS too, so it needs the tenant context.
    const membership = (
      await withContext(h.db, { tenantId: world.tenantA.id }, (tx) =>
        tx
          .select({ id: memberships.id })
          .from(memberships)
          .where(
            and(
              eq(memberships.tenantId, world.tenantA.id),
              eq(memberships.userId, world.users.analystA),
            ),
          ),
      )
    )[0];
    expect(membership).toBeDefined();
    const demote = await ownerA.patch(
      `/v1/tenants/${world.tenantA.id}/members/${membership?.id ?? ''}`,
      {
        status: 'suspended',
      },
    );
    expect(demote.status).toBe(200);
    expect((await analystA.get(`/v1/tenants/${world.tenantA.id}`)).status).toBe(404);
    await ownerA.patch(`/v1/tenants/${world.tenantA.id}/members/${membership?.id ?? ''}`, {
      status: 'active',
    });
    expect((await analystA.get(`/v1/tenants/${world.tenantA.id}`)).status).toBe(200);
  });
});

describe('branch scope (staff portal)', () => {
  it('shows a cashier only their assigned branch', async () => {
    const list = await cashierA1.get(`/v1/tenants/${world.tenantA.id}/locations`);
    expect(list.status).toBe(200);
    expect((list.body.items as { id: string }[]).map((item) => item.id)).toEqual([
      world.tenantA.locationA1,
    ]);
    expect(
      (await cashierA1.get(`/v1/tenants/${world.tenantA.id}/locations/${world.tenantA.locationA1}`))
        .status,
    ).toBe(200);
    expect(
      (await cashierA1.get(`/v1/tenants/${world.tenantA.id}/locations/${world.tenantA.locationA2}`))
        .status,
    ).toBe(404);
  });

  it('keeps dashboard-only routes out of the staff portal', async () => {
    const response = await cashierA1.get(`/v1/tenants/${world.tenantA.id}/members`);
    expect(response.status).toBe(403);
    expect(response.body.code).toBe('client_not_allowed');
  });
});

describe('suspended tenants', () => {
  it('blocks members of a suspended tenant with a clear message', async () => {
    await h.db.update(tenants).set({ status: 'suspended' }).where(eq(tenants.id, world.tenantB.id));
    const response = await ownerB.get(`/v1/tenants/${world.tenantB.id}`);
    expect(response.status).toBe(403);
    expect(response.body.code).toBe('tenant_suspended');
    await h.db.update(tenants).set({ status: 'active' }).where(eq(tenants.id, world.tenantB.id));
  });
});
