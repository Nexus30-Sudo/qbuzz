/**
 * Schema guardrails that fail CI when a future migration forgets a security rule:
 * every table with tenant_id must have RLS with a tenant policy, the runtime role must not be able
 * to bypass RLS, and append-only tables must stay append-only.
 */
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { APP_ROLE, APPEND_ONLY_TABLES, KEPT_TABLE_UPDATABLE_COLUMNS } from '../src/roles.js';
import { createTestDatabase, type TestDatabase } from '../src/testing/database.js';

let testDb: TestDatabase;
let admin: pg.Client;

/** Platform tables that carry a tenant_id for reference but are intentionally not tenant-owned. */
const TENANT_REFERENCE_ONLY = new Set(['platform_audit_events', 'outbox_events']);

beforeAll(async () => {
  testDb = await createTestDatabase('qbuzz_guard');
  admin = new pg.Client({ connectionString: testDb.adminUrl });
  await admin.connect();
});

afterAll(async () => {
  await admin.end();
  await testDb.drop();
});

describe('row-level security coverage', () => {
  it('enables RLS and a tenant_isolation policy on every tenant-owned table', async () => {
    const tables = await admin.query<{ table_name: string; rls: boolean; policies: string[] }>(`
      select c.table_name,
             cls.relrowsecurity as rls,
             coalesce(array_agg(p.policyname) filter (where p.policyname is not null), '{}') as policies
      from information_schema.columns c
      join pg_class cls on cls.relname = c.table_name and cls.relkind = 'r'
      join pg_namespace n on n.oid = cls.relnamespace and n.nspname = 'public'
      left join pg_policies p on p.tablename = c.table_name and p.schemaname = 'public'
      where c.table_schema = 'public' and c.column_name = 'tenant_id'
      group by c.table_name, cls.relrowsecurity
      order by c.table_name
    `);
    const tenantOwned = tables.rows.filter((row) => !TENANT_REFERENCE_ONLY.has(row.table_name));
    expect(tenantOwned.length).toBeGreaterThanOrEqual(6);
    for (const row of tenantOwned) {
      expect(row.rls, `${row.table_name} must enable RLS`).toBe(true);
      expect(row.policies, `${row.table_name} needs a tenant_isolation policy`).toContain(
        'tenant_isolation',
      );
    }
  });

  it('keeps the runtime role unable to bypass RLS and not owning any table', async () => {
    const role = await admin.query<{
      rolsuper: boolean;
      rolbypassrls: boolean;
      rolcreaterole: boolean;
    }>('select rolsuper, rolbypassrls, rolcreaterole from pg_roles where rolname = $1', [APP_ROLE]);
    expect(role.rows[0]).toEqual({ rolsuper: false, rolbypassrls: false, rolcreaterole: false });
    const owned = await admin.query(
      `select tablename from pg_tables where schemaname = 'public' and tableowner = $1`,
      [APP_ROLE],
    );
    expect(owned.rows).toEqual([]);
  });

  it('never forces RLS on tables (the owner must be able to run data migrations)', async () => {
    const forced = await admin.query(
      `select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relforcerowsecurity`,
    );
    expect(forced.rows).toEqual([]);
  });
});

describe('append-only tables', () => {
  it('grants the runtime role no UPDATE, DELETE or TRUNCATE', async () => {
    for (const table of APPEND_ONLY_TABLES) {
      const privileges = await admin.query<{ privilege_type: string }>(
        `select privilege_type from information_schema.role_table_grants
         where grantee = $1 and table_schema = 'public' and table_name = $2`,
        [APP_ROLE, table],
      );
      const granted = privileges.rows.map((row) => row.privilege_type).sort();
      expect(granted, table).toEqual(['INSERT', 'SELECT']);
    }
  });
});

describe('reward records', () => {
  it('lets the runtime role read and insert, update only state columns, and never delete', async () => {
    for (const [table, columns] of Object.entries(KEPT_TABLE_UPDATABLE_COLUMNS)) {
      const tableGrants = await admin.query<{ privilege_type: string }>(
        `select privilege_type from information_schema.role_table_grants
         where grantee = $1 and table_schema = 'public' and table_name = $2`,
        [APP_ROLE, table],
      );
      expect(tableGrants.rows.map((row) => row.privilege_type).sort(), table).toEqual([
        'INSERT',
        'SELECT',
      ]);
      const columnGrants = await admin.query<{ column_name: string }>(
        `select column_name from information_schema.column_privileges
         where grantee = $1 and table_schema = 'public' and table_name = $2
           and privilege_type = 'UPDATE'
         order by column_name`,
        [APP_ROLE, table],
      );
      expect(
        columnGrants.rows.map((row) => row.column_name),
        table,
      ).toEqual([...columns]);
    }
  });

  it('refuses deletes even for the owner role', async () => {
    for (const table of Object.keys(KEPT_TABLE_UPDATABLE_COLUMNS)) {
      await expect(admin.query(`delete from ${table}`), table).rejects.toMatchObject({
        code: '42501',
      });
      // CASCADE would otherwise empty every table that references this one.
      await expect(admin.query(`truncate ${table} cascade`), table).rejects.toMatchObject({
        code: '42501',
      });
    }
  });
});

describe('runtime role privileges', () => {
  it('cannot create tables or see the migrations journal', async () => {
    const app = new pg.Client({ connectionString: testDb.appUrl });
    await app.connect();
    try {
      await expect(app.query('create table rogue (id int)')).rejects.toMatchObject({
        code: '42501',
      });
      await expect(app.query('select * from drizzle.__drizzle_migrations')).rejects.toMatchObject({
        code: '42501',
      });
    } finally {
      await app.end();
    }
  });
});
