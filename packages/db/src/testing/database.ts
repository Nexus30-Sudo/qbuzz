import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { bootstrapDatabase, roleUrl } from '../bootstrap.js';
import { rolePasswordsFromEnv } from '../env.js';
import { runMigrations } from '../migrate.js';
import { APP_ROLE, OWNER_ROLE } from '../roles.js';

/** Local default matching compose.yaml; CI and other machines set TEST_DATABASE_ADMIN_URL. */
export const DEFAULT_TEST_ADMIN_URL = 'postgresql://postgres:localdev@localhost:5432/postgres';
export const TEMPLATE_DATABASE = 'qbuzz_test_template';

export function testAdminUrl(): string {
  return process.env.TEST_DATABASE_ADMIN_URL ?? DEFAULT_TEST_ADMIN_URL;
}

async function withAdmin<T>(adminUrl: string, work: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: adminUrl });
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
}

export async function dropDatabase(adminUrl: string, name: string): Promise<void> {
  if (!/^[a-z_][a-z0-9_]{0,62}$/.test(name)) throw new Error(`Unsafe database name ${name}`);
  await withAdmin(adminUrl, (client) =>
    client.query(`drop database if exists ${name} with (force)`),
  );
}

/** Creates the migrated template once per test run (vitest globalSetup). */
export async function prepareTemplateDatabase(): Promise<void> {
  const adminUrl = testAdminUrl();
  const { ownerPassword, appPassword } = rolePasswordsFromEnv();
  await dropDatabase(adminUrl, TEMPLATE_DATABASE);
  await bootstrapDatabase({
    adminUrl,
    databaseName: TEMPLATE_DATABASE,
    ownerPassword,
    appPassword,
  });
  await runMigrations(roleUrl(adminUrl, TEMPLATE_DATABASE, OWNER_ROLE, ownerPassword));
}

export interface TestDatabase {
  name: string;
  /** Superuser connection to this database (test setup/inspection only). */
  adminUrl: string;
  /** Owner role: not subject to RLS. Use only to prove database constraints. */
  ownerUrl: string;
  /** Runtime role used by the API: subject to RLS. */
  appUrl: string;
  drop: () => Promise<void>;
}

/** Clones the template into a fresh, isolated database (fast: file copy, no re-migration). */
export async function createTestDatabase(prefix = 'qbuzz_test'): Promise<TestDatabase> {
  const adminUrl = testAdminUrl();
  const { ownerPassword, appPassword } = rolePasswordsFromEnv();
  const name = `${prefix}_${randomBytes(6).toString('hex')}`;
  await withAdmin(adminUrl, async (client) => {
    await client.query(`create database ${name} template ${TEMPLATE_DATABASE} owner ${OWNER_ROLE}`);
    await client.query(`revoke all on database ${name} from public`);
    await client.query(`grant connect, temporary on database ${name} to ${APP_ROLE}`);
  });
  const databaseAdminUrl = new URL(adminUrl);
  databaseAdminUrl.pathname = `/${name}`;
  return {
    name,
    adminUrl: databaseAdminUrl.toString(),
    ownerUrl: roleUrl(adminUrl, name, OWNER_ROLE, ownerPassword),
    appUrl: roleUrl(adminUrl, name, APP_ROLE, appPassword),
    drop: () => dropDatabase(adminUrl, name),
  };
}
