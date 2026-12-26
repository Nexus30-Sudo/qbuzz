import { defineConfig } from 'drizzle-kit';

/**
 * drizzle-kit only generates SQL migration files from the TypeScript schema; it never connects to
 * a database here. Migrations are reviewed, committed and applied with `pnpm db:migrate`.
 * Row-level security, grants, triggers and functions live in hand-written custom migrations.
 */
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/schema/index.ts',
  out: './migrations',
  strict: true,
  verbose: true,
});
