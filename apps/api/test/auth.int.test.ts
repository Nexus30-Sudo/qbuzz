/**
 * Authentication and session security (M01, plan §2/§10): generic errors, lockout, session cookie
 * flags, client binding, CSRF, origin checks, expiry and revocation.
 */
import { sessions, users } from '@qbuzz/db';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  APP_ORIGIN,
  seedWorld,
  sessionCookie,
  signIn,
  startHarness,
  TEST_PASSWORD,
  type Harness,
  type World,
} from './helpers/harness.js';

let h: Harness;
let world: World;

beforeAll(async () => {
  h = await startHarness();
  world = await seedWorld(h.db);
});

afterAll(async () => {
  await h.close();
});

function login(email: string, password: string, client = 'dashboard') {
  return request(h.server).post('/v1/auth/login').send({ email, password, client });
}

describe('platform basics', () => {
  it('serves liveness and readiness with a trace id', async () => {
    const live = await request(h.server).get('/health/live');
    expect(live.status).toBe(200);
    expect(live.body).toMatchObject({ status: 'ok', checks: {} });
    expect(live.headers['x-request-id']).toMatch(/.{8,}/);
    const ready = await request(h.server).get('/health/ready');
    expect(ready.status).toBe(200);
    expect(ready.body.checks).toEqual({ database: 'ok' });
  });

  it('answers unknown routes and malformed JSON with problem details', async () => {
    const missing = await request(h.server).get('/v1/nope');
    expect(missing.status).toBe(404);
    expect(missing.headers['content-type']).toContain('application/problem+json');
    expect(missing.body).toMatchObject({ status: 404, code: 'route_not_found' });
    expect(missing.body.traceId).toBe(missing.headers['x-request-id']);

    const malformed = await request(h.server)
      .post('/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email": ');
    expect(malformed.status).toBe(400);
    expect(malformed.body.code).toBe('malformed_json');
  });

  it('validates bodies against the contract with field-level errors', async () => {
    const response = await request(h.server)
      .post('/v1/auth/login')
      .send({ email: 'not-an-email', client: 'tv' });
    expect(response.status).toBe(422);
    const paths = (response.body.errors as { path: string }[]).map((error) => error.path);
    expect(paths).toEqual(expect.arrayContaining(['body.email', 'body.password', 'body.client']));
  });

  it('serves the OpenAPI document outside production and sets security headers', async () => {
    const response = await request(h.server).get('/openapi.json');
    expect(response.status).toBe(200);
    expect(response.body.openapi).toBe('3.1.0');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['cache-control']).toBe('no-store');
  });
});

describe('sign-in', () => {
  it('sets an HttpOnly, SameSite=Lax session cookie and returns memberships and a CSRF token', async () => {
    const response = await login('owner@alpha.test', TEST_PASSWORD);
    expect(response.status).toBe(200);
    const raw = (response.headers['set-cookie'] as unknown as string[]).join(';');
    expect(raw).toContain('HttpOnly');
    expect(raw).toContain('SameSite=Lax');
    expect(response.body.user.email).toBe('owner@alpha.test');
    expect(response.body.memberships).toEqual([
      expect.objectContaining({ tenantId: world.tenantA.id, role: 'owner', allLocations: true }),
    ]);
    expect(response.body.csrfToken).toMatch(/^[A-Za-z0-9_-]{20,}$/);
    expect(JSON.stringify(response.body)).not.toContain('passwordHash');
  });

  it('gives the same generic error for a wrong password and an unknown e-mail', async () => {
    const wrong = await login('owner@alpha.test', 'not the right password');
    const unknown = await login('nobody@alpha.test', 'not the right password');
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.code).toBe('invalid_credentials');
    expect({ ...wrong.body, traceId: undefined }).toEqual({ ...unknown.body, traceId: undefined });
  });

  it('locks the account after repeated failures, even for the right password', async () => {
    await h.db.insert(users).values({
      id: '01900000-0000-7000-8000-00000000aa01',
      email: 'locked@alpha.test',
      displayName: 'Lock Test',
      passwordHash:
        (await h.db.select().from(users).where(eq(users.email, 'owner@alpha.test')))[0]
          ?.passwordHash ?? null,
    });
    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect((await login('locked@alpha.test', 'wrong password!!')).status).toBe(401);
    }
    const blocked = await login('locked@alpha.test', TEST_PASSWORD);
    expect(blocked.status).toBe(401);
    const row = (await h.db.select().from(users).where(eq(users.email, 'locked@alpha.test')))[0];
    expect(row?.failedLoginCount).toBe(5);
    expect(row?.lockedUntil?.getTime()).toBeGreaterThan(Date.now());
  });

  it('only lets platform staff into the admin console and cashiers into the staff portal', async () => {
    expect((await login('owner@alpha.test', TEST_PASSWORD, 'admin')).body.code).toBe('no_access');
    expect((await login('root@platform.test', TEST_PASSWORD, 'admin')).status).toBe(200);
    expect((await login('cashier@alpha.test', TEST_PASSWORD, 'dashboard')).status).toBe(403);
    expect((await login('cashier@alpha.test', TEST_PASSWORD, 'staff')).status).toBe(200);
    expect((await login('owner@alpha.test', TEST_PASSWORD, 'agency')).body.code).toBe(
      'client_unavailable',
    );
  });
});

describe('sessions', () => {
  it('returns the session with the matching client header and rejects other clients', async () => {
    const owner = await signIn(h.server, 'owner@alpha.test', 'dashboard');
    const ok = await owner.get('/v1/auth/session');
    expect(ok.status).toBe(200);
    expect(ok.body.client).toBe('dashboard');

    const noHeader = await request(h.server).get('/v1/auth/session').set('Cookie', owner.cookie);
    expect(noHeader.status).toBe(401);

    const asAdmin = await request(h.server)
      .get('/v1/admin/tenants')
      .set('Cookie', owner.cookie)
      .set('x-qbuzz-client', 'admin');
    expect(asAdmin.status).toBe(401);
  });

  it('requires the CSRF token and an allowed Origin for state-changing requests', async () => {
    const owner = await signIn(h.server, 'owner@alpha.test', 'dashboard');
    const noCsrf = await request(h.server)
      .post('/v1/auth/logout')
      .set('Cookie', owner.cookie)
      .set('x-qbuzz-client', 'dashboard');
    expect(noCsrf.status).toBe(403);
    expect(noCsrf.body.code).toBe('csrf_failed');

    const evilOrigin = await request(h.server)
      .post('/v1/auth/logout')
      .set('Cookie', owner.cookie)
      .set('x-qbuzz-client', 'dashboard')
      .set('x-csrf-token', owner.csrfToken)
      .set('Origin', 'https://evil.example');
    expect(evilOrigin.status).toBe(403);
    expect(evilOrigin.body.code).toBe('origin_not_allowed');

    expect(APP_ORIGIN).toBe('http://localhost:3001');
  });

  it('revokes the session on logout and clears the cookie', async () => {
    const owner = await signIn(h.server, 'owner@alpha.test', 'dashboard');
    const out = await owner.post('/v1/auth/logout');
    expect(out.status).toBe(204);
    expect(sessionCookie(out, 'dashboard')).toBe('qbz_dashboard_session=');
    expect((await owner.get('/v1/auth/session')).status).toBe(401);
  });

  it('rejects idle-expired, expired and revoked sessions and disabled users', async () => {
    const idle = await signIn(h.server, 'marketer@alpha.test', 'dashboard');
    await h.db
      .update(sessions)
      .set({ idleExpiresAt: new Date(Date.now() - 1000) })
      .where(eq(sessions.userId, world.users.marketerA));
    expect((await idle.get('/v1/auth/session')).status).toBe(401);

    const expired = await signIn(h.server, 'analyst@alpha.test', 'dashboard');
    await h.db
      .update(sessions)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(sessions.userId, world.users.analystA));
    expect((await expired.get('/v1/auth/session')).status).toBe(401);

    const disabled = await signIn(h.server, 'owner@beta.test', 'dashboard');
    await h.db.update(users).set({ status: 'disabled' }).where(eq(users.id, world.users.ownerB));
    expect((await disabled.get('/v1/auth/session')).status).toBe(401);
    await h.db.update(users).set({ status: 'active' }).where(eq(users.id, world.users.ownerB));
  });

  it('stores only a hash of the session token', async () => {
    const owner = await signIn(h.server, 'owner@alpha.test', 'dashboard');
    const token = owner.cookie.split('=')[1] ?? '';
    const rows = await h.db.select({ tokenHash: sessions.tokenHash }).from(sessions);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) expect(row.tokenHash.toString('utf8')).not.toContain(token);
  });
});
