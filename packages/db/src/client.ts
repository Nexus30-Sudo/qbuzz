import { sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { v7 as uuidv7 } from 'uuid';
import * as schema from './schema/index.js';

export type Schema = typeof schema;
export type Database = NodePgDatabase<Schema>;
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

export interface PoolOptions {
  max?: number;
  applicationName?: string;
  /** Server-side statement timeout in milliseconds (protects the pool from runaway queries). */
  statementTimeoutMs?: number;
  /** Told when the server closes an idle connection (restart, failover, admin command). */
  onIdleError?: (error: Error) => void;
}

export function createPool(connectionString: string, options: PoolOptions = {}): pg.Pool {
  const pool = new pg.Pool({
    connectionString,
    max: options.max ?? 10,
    application_name: options.applicationName ?? 'qbuzz',
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    statement_timeout: options.statementTimeoutMs ?? 15_000,
  });
  // pg drops the broken connection and opens a new one on the next query. Without a listener,
  // Node treats the pool's 'error' event as uncaught and stops the whole process.
  pool.on('error', (error) => options.onIdleError?.(error));
  return pool;
}

export function createDatabase(pool: pg.Pool): Database {
  return drizzle({ client: pool, schema });
}

/** UUIDv7: time-ordered ids give good index locality and natural keyset pagination. */
export function newId(): string {
  return uuidv7();
}

/**
 * Who is acting. `tenantId` drives row-level security; `userId` lets members read their own
 * memberships across tenants (e.g. the tenant switcher) without a tenant context.
 */
export interface DbContext {
  tenantId?: string | null;
  userId?: string | null;
}

/** Sets transaction-local settings read by the RLS policies (app.current_tenant_id()). */
export async function applyContext(tx: Transaction, context: DbContext): Promise<void> {
  await tx.execute(
    sql`select set_config('app.tenant_id', ${context.tenantId ?? ''}, true), set_config('app.user_id', ${context.userId ?? ''}, true)`,
  );
}

/**
 * Runs `work` in a transaction with the given context. All tenant data access must go through
 * this (or the API's unit-of-work, which calls it) — outside it, RLS returns no tenant rows.
 */
export async function withContext<T>(
  db: Database,
  context: DbContext,
  work: (tx: Transaction) => Promise<T>,
  options: { readOnly?: boolean } = {},
): Promise<T> {
  return db.transaction(
    async (tx) => {
      await applyContext(tx, context);
      return work(tx);
    },
    {
      isolationLevel: 'read committed',
      accessMode: options.readOnly === true ? 'read only' : 'read write',
    },
  );
}
