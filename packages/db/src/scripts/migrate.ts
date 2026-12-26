import { requireEnv } from '../env.js';
import { runMigrations } from '../migrate.js';

await runMigrations(requireEnv('DATABASE_MIGRATION_URL'));
console.log('Migrations applied.');
