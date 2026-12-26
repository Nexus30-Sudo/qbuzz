/**
 * Outbox dispatcher: at-least-once delivery, retries with back-off, dead-lettering, parallel
 * workers without double processing, and recovery of locks left by a crashed worker
 * (plan §11 reliability: "worker/idempotency after crash, outbox replay").
 */
import { createDatabase, createPool, newId, outboxEvents, type Database } from '@qbuzz/db';
import { createTestDatabase, type TestDatabase } from '@qbuzz/db/testing';
import { createLogger } from '@qbuzz/telemetry';
import { eq } from 'drizzle-orm';
import { Writable } from 'node:stream';
import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { OutboxDispatcher, type DispatcherOptions, type OutboxHandler } from '../src/dispatcher.js';

let testDb: TestDatabase;
let pool: pg.Pool;
let db: Database;
const silent = createLogger(
  { service: 'worker-test', level: 'silent' },
  new Writable({ write: (_c, _e, cb) => cb() }),
);

const options = (overrides: Partial<DispatcherOptions> = {}): DispatcherOptions => ({
  workerId: 'test-worker',
  batchSize: 10,
  maxAttempts: 3,
  lockMs: 60_000,
  retryBaseMs: 1_000,
  retryMaxMs: 60_000,
  ...overrides,
});

async function enqueue(eventType: string, count = 1): Promise<string[]> {
  const ids = Array.from({ length: count }, () => newId());
  await db.insert(outboxEvents).values(
    ids.map((id) => ({
      id,
      eventType,
      aggregateType: 'test',
      aggregateId: id,
      payload: { n: 1 },
      tenantId: null,
    })),
  );
  return ids;
}

beforeAll(async () => {
  testDb = await createTestDatabase('qbuzz_worker');
  pool = createPool(testDb.appUrl, { max: 6 });
  db = createDatabase(pool);
});

beforeEach(async () => {
  await db.delete(outboxEvents);
});

afterAll(async () => {
  await pool.end();
  await testDb.drop();
});

describe('outbox dispatcher', () => {
  it('delivers events to their handler and marks them processed', async () => {
    const seen: string[] = [];
    const handler: OutboxHandler = (event) => {
      seen.push(event.id);
      return Promise.resolve();
    };
    const ids = await enqueue('test.happened', 3);
    const dispatcher = new OutboxDispatcher(
      db,
      new Map([['test.happened', handler]]),
      silent,
      options(),
    );
    const result = await dispatcher.runOnce();
    expect(result).toMatchObject({ claimed: 3, processed: 3, failed: 0 });
    expect(seen.sort()).toEqual(ids.sort());
    const rows = await db.select().from(outboxEvents);
    expect(rows.every((row) => row.processedAt !== null && row.lockedBy === null)).toBe(true);
    expect((await dispatcher.runOnce()).claimed).toBe(0);
  });

  it('acknowledges events that have no registered consumer', async () => {
    await enqueue('nobody.listens');
    const result = await new OutboxDispatcher(db, new Map(), silent, options()).runOnce();
    expect(result).toMatchObject({ claimed: 1, skipped: 1 });
  });

  it('retries failures later with back-off and dead-letters after max attempts', async () => {
    const [id] = await enqueue('flaky.event');
    const failing: OutboxHandler = () => Promise.reject(new Error('provider down'));
    const dispatcher = new OutboxDispatcher(
      db,
      new Map([['flaky.event', failing]]),
      silent,
      options({ maxAttempts: 2 }),
    );

    expect((await dispatcher.runOnce()).failed).toBe(1);
    let row = (
      await db
        .select()
        .from(outboxEvents)
        .where(eq(outboxEvents.id, id ?? ''))
    )[0];
    expect(row?.attempts).toBe(1);
    expect(row?.lastError).toBe('provider down');
    expect(row?.availableAt.getTime()).toBeGreaterThan(Date.now());
    expect((await dispatcher.runOnce()).claimed).toBe(0);

    await db
      .update(outboxEvents)
      .set({ availableAt: new Date(Date.now() - 1) })
      .where(eq(outboxEvents.id, id ?? ''));
    expect((await dispatcher.runOnce()).deadLettered).toBe(1);
    row = (
      await db
        .select()
        .from(outboxEvents)
        .where(eq(outboxEvents.id, id ?? ''))
    )[0];
    expect(row?.deadLetteredAt).not.toBeNull();
    expect(row?.processedAt).toBeNull();
  });

  it('never hands the same event to two parallel workers', async () => {
    await enqueue('parallel.event', 40);
    const counts = new Map<string, number>();
    const handler: OutboxHandler = async (event) => {
      counts.set(event.id, (counts.get(event.id) ?? 0) + 1);
      await new Promise((resolve) => setTimeout(resolve, 2));
    };
    const handlers = new Map([['parallel.event', handler]]);
    const workers = ['w1', 'w2', 'w3', 'w4'].map(
      (workerId) => new OutboxDispatcher(db, handlers, silent, options({ workerId, batchSize: 7 })),
    );
    for (let round = 0; round < 4; round += 1) {
      await Promise.all(workers.map((worker) => worker.runOnce()));
    }
    expect(counts.size).toBe(40);
    expect([...counts.values()].every((count) => count === 1)).toBe(true);
  });

  it('reclaims events locked by a worker that crashed', async () => {
    const [id] = await enqueue('crash.event');
    await db
      .update(outboxEvents)
      .set({ lockedBy: 'dead-worker', lockedUntil: new Date(Date.now() - 1000), attempts: 1 })
      .where(eq(outboxEvents.id, id ?? ''));
    const handled: string[] = [];
    const dispatcher = new OutboxDispatcher(
      db,
      new Map<string, OutboxHandler>([
        [
          'crash.event',
          (event) => {
            handled.push(event.id);
            return Promise.resolve();
          },
        ],
      ]),
      silent,
      options(),
    );
    expect((await dispatcher.runOnce()).processed).toBe(1);
    expect(handled).toEqual([id]);
  });
});
