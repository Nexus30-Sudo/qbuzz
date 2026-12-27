/**
 * The connection pool must outlive the server closing one of its idle connections (a restart, a
 * failover, an admin command): the API and worker would otherwise stop on an uncaught 'error'.
 */
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createPool } from '../src/client.js';
import { createTestDatabase, type TestDatabase } from '../src/testing/database.js';

let testDb: TestDatabase;
let admin: pg.Client;

beforeAll(async () => {
  testDb = await createTestDatabase('qbuzz_pool');
  admin = new pg.Client({ connectionString: testDb.adminUrl });
  await admin.connect();
});

afterAll(async () => {
  await admin.end();
  await testDb.drop();
});

describe('connection pool', () => {
  it('reports a closed idle connection and keeps working', async () => {
    const closed: Error[] = [];
    const pool = createPool(testDb.appUrl, {
      max: 1,
      applicationName: 'qbuzz-pool-test',
      onIdleError: (error) => closed.push(error),
    });
    try {
      await pool.query('select 1');
      await admin.query(
        `select pg_terminate_backend(pid) from pg_stat_activity
          where application_name = 'qbuzz-pool-test' and pid <> pg_backend_pid()`,
      );
      await vi.waitFor(() => {
        expect(closed).toHaveLength(1);
      });
      // pg dropped the broken connection; the next query opens a fresh one.
      const { rows } = await pool.query<{ ok: number }>('select 1 as ok');
      expect(rows[0]?.ok).toBe(1);
    } finally {
      await pool.end();
    }
  });
});
