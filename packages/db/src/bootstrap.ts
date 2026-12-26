import pg from 'pg';
import { APP_ROLE, LOCAL_DEFAULT_PASSWORDS, OWNER_ROLE } from './roles.js';

export interface BootstrapOptions {
  /** Superuser (or managed-database admin) connection to any existing database, e.g. postgres. */
  adminUrl: string;
  databaseName: string;
  ownerPassword: string;
  appPassword: string;
  /** Create the database from this template instead of the default (used by tests). */
  template?: string;
}

const IDENTIFIER = /^[a-z_][a-z0-9_]{0,62}$/;

function assertIdentifier(name: string): void {
  if (!IDENTIFIER.test(name)) throw new Error(`Unsafe database identifier: ${name}`);
}

export function assertProductionSafePasswords(ownerPassword: string, appPassword: string): void {
  if (process.env.NODE_ENV !== 'production') return;
  const weak = [LOCAL_DEFAULT_PASSWORDS.owner, LOCAL_DEFAULT_PASSWORDS.app];
  if (weak.includes(ownerPassword as never) || weak.includes(appPassword as never)) {
    throw new Error('Refusing to use local default database passwords in production.');
  }
  if (ownerPassword.length < 16 || appPassword.length < 16) {
    throw new Error('Production database passwords must be at least 16 characters.');
  }
}

/**
 * Idempotently creates the roles and the database, and locks down default privileges.
 * Safe to run repeatedly. Intended for local development, CI and first-time environment setup;
 * on managed PostgreSQL run it once with the provider's admin user.
 */
export async function bootstrapDatabase(options: BootstrapOptions): Promise<void> {
  assertIdentifier(options.databaseName);
  if (options.template !== undefined) assertIdentifier(options.template);
  assertProductionSafePasswords(options.ownerPassword, options.appPassword);

  const admin = new pg.Client({ connectionString: options.adminUrl });
  await admin.connect();
  try {
    await admin.query(`
      do $$
      begin
        if not exists (select 1 from pg_roles where rolname = '${OWNER_ROLE}') then
          create role ${OWNER_ROLE} login;
        end if;
        if not exists (select 1 from pg_roles where rolname = '${APP_ROLE}') then
          create role ${APP_ROLE} login nosuperuser nocreatedb nocreaterole nobypassrls;
        end if;
      end $$;
    `);
    await admin.query(`alter role ${APP_ROLE} nosuperuser nocreatedb nocreaterole nobypassrls`);
    await admin.query(
      `alter role ${OWNER_ROLE} password ${admin.escapeLiteral(options.ownerPassword)}`,
    );
    await admin.query(
      `alter role ${APP_ROLE} password ${admin.escapeLiteral(options.appPassword)}`,
    );

    const exists = await admin.query('select 1 from pg_database where datname = $1', [
      options.databaseName,
    ]);
    if (exists.rowCount === 0) {
      const template = options.template === undefined ? '' : ` template ${options.template}`;
      await admin.query(`create database ${options.databaseName} owner ${OWNER_ROLE}${template}`);
    }
  } finally {
    await admin.end();
  }

  const adminUrl = new URL(options.adminUrl);
  adminUrl.pathname = `/${options.databaseName}`;
  const database = new pg.Client({ connectionString: adminUrl.toString() });
  await database.connect();
  try {
    await database.query(`revoke all on database ${options.databaseName} from public`);
    await database.query(
      `grant connect, temporary on database ${options.databaseName} to ${APP_ROLE}`,
    );
    await database.query(`alter schema public owner to ${OWNER_ROLE}`);
    await database.query('revoke create on schema public from public');
    await database.query(`grant usage on schema public to ${APP_ROLE}`);
  } finally {
    await database.end();
  }
}

/** Builds a connection URL for one of the two application roles on the same server. */
export function roleUrl(
  adminUrl: string,
  databaseName: string,
  role: string,
  password: string,
): string {
  const url = new URL(adminUrl);
  url.username = role;
  url.password = password;
  url.pathname = `/${databaseName}`;
  return url.toString();
}
