import { LOCAL_DEFAULT_PASSWORDS } from './roles.js';

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (value === undefined || value.trim() === '') {
    throw new Error(`Missing required environment variable ${name}. See .env.example.`);
  }
  return value;
}

export function rolePasswordsFromEnv(): { ownerPassword: string; appPassword: string } {
  const production = process.env.NODE_ENV === 'production';
  const ownerPassword =
    process.env.OWNER_DB_PASSWORD ?? (production ? undefined : LOCAL_DEFAULT_PASSWORDS.owner);
  const appPassword =
    process.env.APP_DB_PASSWORD ?? (production ? undefined : LOCAL_DEFAULT_PASSWORDS.app);
  if (ownerPassword === undefined || appPassword === undefined) {
    throw new Error('OWNER_DB_PASSWORD and APP_DB_PASSWORD are required in production.');
  }
  return { ownerPassword, appPassword };
}
