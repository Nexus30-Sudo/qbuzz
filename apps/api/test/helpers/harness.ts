import 'reflect-metadata';
import { randomBytes } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { ClientApp, SessionResponse } from '@qbuzz/contracts';
import { createDatabase, createPool, type Database } from '@qbuzz/db';
import {
  createTestDatabase,
  insertLocation,
  insertMembership,
  insertPlatformStaff,
  insertTenant,
  insertUser,
  type TestDatabase,
} from '@qbuzz/db/testing';
import type { Server } from 'node:http';
import type pg from 'pg';
import request from 'supertest';
import { createApp } from '../../src/app.factory.js';
import { loadConfig } from '../../src/config/config.js';

export const TEST_PASSWORD = 'correct horse battery staple';
export const APP_ORIGIN = 'http://localhost:3001';

export interface Harness {
  app: NestExpressApplication;
  server: Server;
  db: Database;
  pool: pg.Pool;
  testDb: TestDatabase;
  close: () => Promise<void>;
}

export async function startHarness(env: Record<string, string> = {}): Promise<Harness> {
  const testDb = await createTestDatabase('qbuzz_api');
  const config = loadConfig({
    NODE_ENV: 'test',
    DATABASE_URL: testDb.appUrl,
    DATABASE_POOL_MAX: '5',
    // Fresh per run, so no secret-like literal lives in the repository.
    CSRF_SECRET: randomBytes(32).toString('base64url'),
    VOUCHER_CODE_SECRET: randomBytes(32).toString('base64url'),
    LOG_LEVEL: 'silent',
    RATE_LIMIT_ENABLED: 'false',
    APP_ORIGINS: APP_ORIGIN,
    ...env,
  });
  const app = await createApp(config);
  await app.init();
  const pool = createPool(testDb.appUrl, { max: 3 });
  return {
    app,
    server: app.getHttpServer(),
    db: createDatabase(pool),
    pool,
    testDb,
    close: async () => {
      await app.close();
      await pool.end();
      await testDb.drop();
    },
  };
}

/** A signed-in browser for one client app: sends the cookie, client header and CSRF token. */
export class Browser {
  constructor(
    private readonly server: Server,
    readonly client: ClientApp,
    readonly cookie: string,
    readonly csrfToken: string,
    readonly session: SessionResponse,
  ) {}

  get(path: string) {
    return request(this.server)
      .get(path)
      .set('Cookie', this.cookie)
      .set('x-qbuzz-client', this.client);
  }

  post(path: string, body?: object, headers: Record<string, string> = {}) {
    return this.withWriteHeaders(request(this.server).post(path), headers).send(body);
  }

  patch(path: string, body: object, headers: Record<string, string> = {}) {
    return this.withWriteHeaders(request(this.server).patch(path), headers).send(body);
  }

  put(path: string, body: object, headers: Record<string, string> = {}) {
    return this.withWriteHeaders(request(this.server).put(path), headers).send(body);
  }

  private withWriteHeaders(test: request.Test, headers: Record<string, string>) {
    let result = test
      .set('Cookie', this.cookie)
      .set('x-qbuzz-client', this.client)
      .set('x-csrf-token', this.csrfToken)
      .set('Origin', APP_ORIGIN);
    for (const [name, value] of Object.entries(headers)) result = result.set(name, value);
    return result;
  }
}

export function sessionCookie(response: request.Response, client: ClientApp): string | undefined {
  const raw = response.headers['set-cookie'] as unknown;
  const cookies = Array.isArray(raw) ? (raw as string[]) : typeof raw === 'string' ? [raw] : [];
  const match = cookies.find((cookie) => cookie.startsWith(`qbz_${client}_session=`));
  return match?.split(';')[0];
}

export async function signIn(
  server: Server,
  email: string,
  client: ClientApp,
  password = TEST_PASSWORD,
): Promise<Browser> {
  const response = await request(server).post('/v1/auth/login').send({ email, password, client });
  if (response.status !== 200) {
    throw new Error(
      `Sign-in failed for ${email} (${client}): ${response.status} ${JSON.stringify(response.body)}`,
    );
  }
  const cookie = sessionCookie(response, client);
  if (cookie === undefined) throw new Error('No session cookie returned');
  const body = response.body as SessionResponse;
  return new Browser(server, client, cookie, body.csrfToken, body);
}

export interface World {
  superAdmin: string;
  support: string;
  tenantA: { id: string; locationA1: string; locationA2: string };
  tenantB: { id: string; locationB1: string };
  users: {
    ownerA: string;
    marketerA: string;
    analystA: string;
    cashierA1: string;
    ownerB: string;
  };
}

/**
 * Two tenants with distinct staff. Tenant A has two branches; its cashier works only at A1.
 * E-mails use the reserved .test domain.
 */
export async function seedWorld(db: Database): Promise<World> {
  const user = (email: string, name: string) =>
    insertUser(db, { email, displayName: name, password: TEST_PASSWORD }).then(
      (created) => created.id,
    );

  const superAdmin = await user('root@platform.test', 'Root Admin');
  await insertPlatformStaff(db, superAdmin, 'super_admin');
  const support = await user('support@platform.test', 'Support Agent');
  await insertPlatformStaff(db, support, 'support_agent');

  const a = await insertTenant(db, { slug: 'alpha-cafe', name: 'Alpha Cafe' });
  const locationA1 = (await insertLocation(db, a.id, { code: 'A1', name: 'Alpha One' })).id;
  const locationA2 = (await insertLocation(db, a.id, { code: 'A2', name: 'Alpha Two' })).id;
  const b = await insertTenant(db, { slug: 'beta-retail', name: 'Beta Retail' });
  const locationB1 = (await insertLocation(db, b.id, { code: 'B1', name: 'Beta One' })).id;

  const ownerA = await user('owner@alpha.test', 'Alpha Owner');
  const marketerA = await user('marketer@alpha.test', 'Alpha Marketer');
  const analystA = await user('analyst@alpha.test', 'Alpha Analyst');
  const cashierA1 = await user('cashier@alpha.test', 'Alpha Cashier');
  const ownerB = await user('owner@beta.test', 'Beta Owner');
  await insertMembership(db, a.id, { userId: ownerA, role: 'owner', allLocations: true });
  await insertMembership(db, a.id, { userId: marketerA, role: 'marketer', allLocations: true });
  await insertMembership(db, a.id, { userId: analystA, role: 'analyst', allLocations: true });
  await insertMembership(db, a.id, {
    userId: cashierA1,
    role: 'cashier',
    locationIds: [locationA1],
  });
  await insertMembership(db, b.id, { userId: ownerB, role: 'owner', allLocations: true });

  return {
    superAdmin,
    support,
    tenantA: { id: a.id, locationA1, locationA2 },
    tenantB: { id: b.id, locationB1 },
    users: { ownerA, marketerA, analystA, cashierA1, ownerB },
  };
}

let keyCounter = 0;
/** Unique Idempotency-Key per call. */
export function idempotencyKey(): string {
  keyCounter += 1;
  return `test-${process.pid}-${Date.now()}-${keyCounter}`;
}
