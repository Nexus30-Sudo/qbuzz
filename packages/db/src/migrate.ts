import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { createPool } from './client.js';

/** packages/db/migrations (this file compiles to packages/db/dist/migrate.js). */
export const MIGRATIONS_FOLDER = fileURLToPath(new URL('../migrations', import.meta.url));

/** Applies pending migrations. Must run as the owner role (DATABASE_MIGRATION_URL). */
export async function runMigrations(
  connectionString: string,
  migrationsFolder = MIGRATIONS_FOLDER,
): Promise<void> {
  const pool = createPool(connectionString, {
    max: 1,
    applicationName: 'qbuzz-migrate',
    statementTimeoutMs: 0,
  });
  try {
    await migrate(drizzle({ client: pool }), { migrationsFolder });
  } finally {
    await pool.end();
  }
}
