/**
 * Platform Super Admin: tenant onboarding (tenant + first-owner invitation, atomically),
 * suspension, platform audit, and platform-role permissions.
 */
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  APP_ORIGIN,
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
let root: Browser;
let support: Browser;

beforeAll(async () => {
  h = await startHarness();
  world = await seedWorld(h.db);
  root = await signIn(h.server, 'root@platform.test', 'admin');
  support = await signIn(h.server, 'support@platform.test', 'admin');
});

afterAll(async () => {
  await h.close();
});

describe('tenant onboarding', () => {
  it('creates a tenant with an owner invitation, idempotently', async () => {
    const key = idempotencyKey();
    const body = { name: 'Gamma Salon', slug: 'gamma-salon', ownerEmail: 'Owner@Gamma.test' };
    const created = await root.post('/v1/admin/tenants', body, { 'Idempotency-Key': key });
    expect(created.status).toBe(201);
    expect(created.body.tenant).toMatchObject({
      slug: 'gamma-salon',
      status: 'active',
      countryCode: 'IN',
      currency: 'INR',
      defaultTimezone: 'Asia/Kolkata',
    });
    expect(created.body.ownerInvitation.invitation).toMatchObject({
      email: 'owner@gamma.test',
      role: 'owner',
      allLocations: true,
    });

    const replay = await root.post('/v1/admin/tenants', body, { 'Idempotency-Key': key });
    expect(replay.body.tenant.id).toBe(created.body.tenant.id);
    expect(replay.headers['idempotent-replayed']).toBe('true');

    const joined = await request(h.server)
      .post(`/v1/invitations/${created.body.ownerInvitation.acceptToken as string}/accept`)
      .set('Origin', APP_ORIGIN)
      .send({ displayName: 'Gamma Owner', password: 'salon keys and coffee beans' });
    expect(joined.status).toBe(200);
    const owner = await signIn(
      h.server,
      'owner@gamma.test',
      'dashboard',
      'salon keys and coffee beans',
    );
    expect((await owner.get(`/v1/tenants/${created.body.tenant.id as string}`)).body.name).toBe(
      'Gamma Salon',
    );
  });

  it('rejects duplicate slugs', async () => {
    const response = await root.post(
      '/v1/admin/tenants',
      { name: 'Alpha Again', slug: 'alpha-cafe', ownerEmail: 'x@y.test' },
      { 'Idempotency-Key': idempotencyKey() },
    );
    expect(response.status).toBe(409);
    expect(response.body.code).toBe('slug_taken');
  });

  it('lets support agents read but not change tenants', async () => {
    expect((await support.get('/v1/admin/tenants')).status).toBe(200);
    const attempt = await support.post(
      '/v1/admin/tenants',
      { name: 'Nope', slug: 'nope-co', ownerEmail: 'n@o.test' },
      { 'Idempotency-Key': idempotencyKey() },
    );
    expect(attempt.status).toBe(403);
    expect((await support.get('/v1/admin/audit-events')).status).toBe(403);
  });

  it('searches and filters tenants', async () => {
    const response = await root.get('/v1/admin/tenants?q=beta');
    expect((response.body.items as { slug: string }[]).map((tenant) => tenant.slug)).toEqual([
      'beta-retail',
    ]);
    const wildcard = await root.get('/v1/admin/tenants?q=%25');
    expect(wildcard.body.items).toEqual([]);
  });
});

describe('suspension', () => {
  it('suspends and reactivates a tenant with a reason, audited on both sides', async () => {
    const ownerB = await signIn(h.server, 'owner@beta.test', 'dashboard');
    const suspended = await root.post(`/v1/admin/tenants/${world.tenantB.id}/status`, {
      status: 'suspended',
      reason: 'Payment overdue',
    });
    expect(suspended.status).toBe(200);
    expect(suspended.body.status).toBe('suspended');
    expect((await ownerB.get(`/v1/tenants/${world.tenantB.id}`)).body.code).toBe(
      'tenant_suspended',
    );

    const reactivated = await root.post(`/v1/admin/tenants/${world.tenantB.id}/status`, {
      status: 'active',
      reason: 'Paid',
    });
    expect(reactivated.body.status).toBe('active');
    expect((await ownerB.get(`/v1/tenants/${world.tenantB.id}`)).status).toBe(200);

    const platformAudit = await root.get('/v1/admin/audit-events?limit=10');
    const actions = (platformAudit.body.items as { action: string }[]).map((event) => event.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        'tenant.suspended',
        'tenant.reactivated',
        'tenant.created',
        'auth.admin_login',
      ]),
    );
    const tenantAudit = await ownerB.get(`/v1/tenants/${world.tenantB.id}/audit-events`);
    expect((tenantAudit.body.items as { action: string; actorType: string }[])[0]).toMatchObject({
      action: 'tenant.reactivated',
      actorType: 'platform_staff',
    });
  });

  it('keeps tenant users out of platform endpoints', async () => {
    const ownerA = await signIn(h.server, 'owner@alpha.test', 'dashboard');
    expect((await ownerA.get('/v1/admin/tenants')).status).toBe(403);
  });
});
