import { bootstrapDatabase } from '../bootstrap.js';
import { requireEnv, rolePasswordsFromEnv } from '../env.js';

const adminUrl = requireEnv('DATABASE_ADMIN_URL');
const databaseName = process.env.DATABASE_NAME ?? 'qbuzz';

await bootstrapDatabase({ adminUrl, databaseName, ...rolePasswordsFromEnv() });
console.log(`Database "${databaseName}" and roles are ready.`);
