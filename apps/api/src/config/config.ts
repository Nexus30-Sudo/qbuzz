import type { ClientApp } from '@qbuzz/contracts';
import { z } from 'zod';

const booleanish = z
  .enum(['true', 'false', '1', '0'])
  .transform((value) => value === 'true' || value === '1');

const csv = z
  .string()
  .default('')
  .transform((value) =>
    value
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item.length > 0),
  );

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_HOST: z.string().default('0.0.0.0'),
  API_PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
  APP_VERSION: z.string().default('0.1.0'),
  DATABASE_URL: z.string().min(1),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(200).default(10),
  /** HMAC key for CSRF tokens; at least 32 random characters. */
  CSRF_SECRET: z.string().min(32),
  /** HMAC key that derives voucher codes and their lookup hashes; at least 32 random characters. */
  VOUCHER_CODE_SECRET: z.string().min(32),
  /**
   * The key before the last rotation. While set, vouchers issued under it can still be shown to
   * their winners and redeemed. Remove it once those vouchers have expired.
   */
  VOUCHER_CODE_SECRET_PREVIOUS: z.string().min(32).optional(),
  COOKIE_SECURE: booleanish.optional(),
  /** Express "trust proxy" setting: e.g. loopback, 1, or a CIDR list of the load balancer. */
  TRUST_PROXY: z.string().default('loopback'),
  /** Origins of the web apps; state-changing requests with any other Origin are rejected. */
  APP_ORIGINS: csv,
  /** Extra origins allowed to call the API directly from a browser (normally empty). */
  CORS_ORIGINS: csv,
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).default(300),
  /** Set false only in tests that do not exercise rate limiting. */
  RATE_LIMIT_ENABLED: booleanish.default(true),
  OPENAPI_ENABLED: booleanish.optional(),
  INVITATION_TTL_HOURS: z.coerce.number().int().min(1).max(720).default(168),
  LOGIN_MAX_FAILURES: z.coerce.number().int().min(3).max(20).default(5),
});

export interface SessionPolicy {
  absoluteMs: number;
  idleMs: number;
}

const HOUR = 60 * 60 * 1000;

/** Session lifetimes per web app: the platform console is the strictest. */
export const SESSION_POLICIES: Record<ClientApp, SessionPolicy> = {
  admin: { absoluteMs: 8 * HOUR, idleMs: 0.5 * HOUR },
  dashboard: { absoluteMs: 7 * 24 * HOUR, idleMs: 12 * HOUR },
  agency: { absoluteMs: 7 * 24 * HOUR, idleMs: 12 * HOUR },
  staff: { absoluteMs: 14 * HOUR, idleMs: 4 * HOUR },
};

export interface AppConfig {
  env: 'development' | 'test' | 'production';
  host: string;
  port: number;
  version: string;
  databaseUrl: string;
  databasePoolMax: number;
  csrfSecret: string;
  voucherCodeSecrets: { current: string; previous?: string };
  cookieSecure: boolean;
  trustProxy: string | number | boolean;
  appOrigins: string[];
  corsOrigins: string[];
  logLevel: string;
  rateLimitPerMinute: number;
  rateLimitEnabled: boolean;
  openApiEnabled: boolean;
  invitationTtlMs: number;
  loginMaxFailures: number;
}

function parseTrustProxy(value: string): string | number | boolean {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return /^\d+$/.test(value) ? Number(value) : value;
}

export function loadConfig(env: NodeJS.ProcessEnv): AppConfig {
  const parsed = EnvSchema.safeParse(env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map(
      (issue) => `${issue.path.join('.')}: ${issue.message}`,
    );
    throw new Error(`Invalid API configuration:\n  ${problems.join('\n  ')}`);
  }
  const values = parsed.data;
  const production = values.NODE_ENV === 'production';
  const cookieSecure = values.COOKIE_SECURE ?? production;
  if (production && !cookieSecure) throw new Error('COOKIE_SECURE must be true in production.');
  if (values.VOUCHER_CODE_SECRET_PREVIOUS === values.VOUCHER_CODE_SECRET) {
    throw new Error('VOUCHER_CODE_SECRET_PREVIOUS must differ from VOUCHER_CODE_SECRET.');
  }
  if (values.VOUCHER_CODE_SECRET === values.CSRF_SECRET) {
    throw new Error('VOUCHER_CODE_SECRET must not reuse CSRF_SECRET.');
  }
  if (production && values.APP_ORIGINS.length === 0) {
    throw new Error('APP_ORIGINS must list the web app origins in production.');
  }
  return {
    env: values.NODE_ENV,
    host: values.API_HOST,
    port: values.API_PORT,
    version: values.APP_VERSION,
    databaseUrl: values.DATABASE_URL,
    databasePoolMax: values.DATABASE_POOL_MAX,
    csrfSecret: values.CSRF_SECRET,
    voucherCodeSecrets: {
      current: values.VOUCHER_CODE_SECRET,
      ...(values.VOUCHER_CODE_SECRET_PREVIOUS === undefined
        ? {}
        : { previous: values.VOUCHER_CODE_SECRET_PREVIOUS }),
    },
    cookieSecure,
    trustProxy: parseTrustProxy(values.TRUST_PROXY),
    appOrigins: values.APP_ORIGINS,
    corsOrigins: values.CORS_ORIGINS,
    logLevel: values.LOG_LEVEL,
    rateLimitPerMinute: values.RATE_LIMIT_PER_MINUTE,
    rateLimitEnabled: values.RATE_LIMIT_ENABLED,
    openApiEnabled: values.OPENAPI_ENABLED ?? !production,
    invitationTtlMs: values.INVITATION_TTL_HOURS * HOUR,
    loginMaxFailures: values.LOGIN_MAX_FAILURES,
  };
}

export const APP_CONFIG = Symbol('APP_CONFIG');
