import { pino, type DestinationStream, type Logger, type LoggerOptions } from 'pino';
import { v7 as uuidv7 } from 'uuid';

/**
 * Paths that must never reach logs: credentials, tokens, cookies and direct identifiers.
 * Add to this list rather than logging request bodies wholesale.
 */
export const REDACT_PATHS = [
  'password',
  '*.password',
  'passwordHash',
  '*.passwordHash',
  'token',
  '*.token',
  'acceptToken',
  '*.acceptToken',
  'csrfToken',
  '*.csrfToken',
  'secret',
  '*.secret',
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-csrf-token"]',
  'req.headers["idempotency-key"]',
  'res.headers["set-cookie"]',
  'email',
  '*.email',
  'phone',
  '*.phone',
];

export interface LoggerConfig {
  service: string;
  level?: string;
  version?: string;
  /** Pretty output is for local development only; production logs are JSON lines. */
  pretty?: boolean;
}

export function createLoggerOptions(config: LoggerConfig): LoggerOptions {
  return {
    level: config.level ?? 'info',
    base: { service: config.service, version: config.version ?? '0.0.0' },
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: { paths: REDACT_PATHS, censor: '[redacted]' },
    formatters: {
      level: (label) => ({ level: label }),
    },
  };
}

export function createLogger(config: LoggerConfig, destination?: DestinationStream): Logger {
  return destination === undefined
    ? pino(createLoggerOptions(config))
    : pino(createLoggerOptions(config), destination);
}

const TRACE_ID_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;

/**
 * Accepts an inbound request id only if it looks safe to log and echo; otherwise mints a UUIDv7.
 * (Full W3C trace-context propagation arrives with OpenTelemetry in a later phase.)
 */
export function resolveTraceId(candidate: string | string[] | undefined): string {
  const value = Array.isArray(candidate) ? candidate[0] : candidate;
  return value !== undefined && TRACE_ID_PATTERN.test(value) ? value : uuidv7();
}

export type { Logger } from 'pino';
