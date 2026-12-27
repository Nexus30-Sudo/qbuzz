import { hostname } from 'node:os';
import { createDatabase, createPool } from '@qbuzz/db';
import { createLogger } from '@qbuzz/telemetry';
import { z } from 'zod';
import { OutboxDispatcher } from './dispatcher.js';
import { createHandlers } from './handlers.js';

const env = z
  .object({
    DATABASE_URL: z.string().min(1),
    LOG_LEVEL: z.string().default('info'),
    WORKER_ID: z.string().default(`${hostname()}-${process.pid}`),
    WORKER_POLL_INTERVAL_MS: z.coerce.number().int().min(100).default(1000),
    WORKER_BATCH_SIZE: z.coerce.number().int().min(1).max(500).default(20),
    WORKER_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(50).default(10),
    APP_VERSION: z.string().default('0.1.0'),
  })
  .parse(process.env);

const logger = createLogger({ service: 'worker', level: env.LOG_LEVEL, version: env.APP_VERSION });
const pool = createPool(env.DATABASE_URL, {
  max: 4,
  applicationName: 'qbuzz-worker',
  onIdleError: (error) => {
    logger.warn({ err: error }, 'idle database connection closed');
  },
});
const dispatcher = new OutboxDispatcher(createDatabase(pool), createHandlers(), logger, {
  workerId: env.WORKER_ID,
  batchSize: env.WORKER_BATCH_SIZE,
  maxAttempts: env.WORKER_MAX_ATTEMPTS,
  lockMs: 60_000,
  retryBaseMs: 1_000,
  retryMaxMs: 15 * 60_000,
});

async function shutdown(signal: string): Promise<void> {
  logger.info({ signal }, 'Worker stopping');
  await dispatcher.stop();
  await pool.end();
  process.exit(0);
}
process.once('SIGTERM', () => void shutdown('SIGTERM'));
process.once('SIGINT', () => void shutdown('SIGINT'));

logger.info({ workerId: env.WORKER_ID }, 'Worker started');
await dispatcher.start(env.WORKER_POLL_INTERVAL_MS);
