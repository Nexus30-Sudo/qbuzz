import { outboxEvents, type Database } from '@qbuzz/db';
import type { Logger } from '@qbuzz/telemetry';
import { eq, sql } from 'drizzle-orm';

export type OutboxEvent = typeof outboxEvents.$inferSelect;

/**
 * Handlers must be idempotent: delivery is at-least-once (a crash after the handler succeeds but
 * before the row is marked processed causes a redelivery). Use the event id as a dedupe key.
 */
export type OutboxHandler = (
  event: OutboxEvent,
  context: { db: Database; logger: Logger },
) => Promise<void>;

export interface DispatcherOptions {
  workerId: string;
  batchSize: number;
  maxAttempts: number;
  /** How long a claimed batch stays locked before another worker may reclaim it. */
  lockMs: number;
  /** Base delay for exponential back-off between retries. */
  retryBaseMs: number;
  retryMaxMs: number;
}

export interface RunResult {
  claimed: number;
  processed: number;
  skipped: number;
  failed: number;
  deadLettered: number;
}

/**
 * Transactional-outbox dispatcher. Claims due events with FOR UPDATE SKIP LOCKED so several
 * worker instances can run safely in parallel, then marks each processed, retried with
 * exponential back-off, or dead-lettered after maxAttempts.
 */
export class OutboxDispatcher {
  private running = false;
  private stopping = false;
  private currentRun: Promise<RunResult> | undefined;

  constructor(
    private readonly db: Database,
    private readonly handlers: ReadonlyMap<string, OutboxHandler>,
    private readonly logger: Logger,
    private readonly options: DispatcherOptions,
  ) {}

  async claimBatch(): Promise<OutboxEvent[]> {
    const lockUntil = new Date(Date.now() + this.options.lockMs);
    const result = await this.db.execute<{ id: string }>(sql`
      update ${outboxEvents}
      set locked_by = ${this.options.workerId}, locked_until = ${lockUntil}, attempts = attempts + 1
      where id in (
        select id from ${outboxEvents}
        where processed_at is null
          and dead_lettered_at is null
          and available_at <= now()
          and (locked_until is null or locked_until < now())
        order by available_at, id
        limit ${this.options.batchSize}
        for update skip locked
      )
      returning id
    `);
    const ids = result.rows.map((row) => row.id);
    if (ids.length === 0) return [];
    const rows = await this.db.query.outboxEvents.findMany({
      where: (table, { inArray }) => inArray(table.id, ids),
      orderBy: (table, { asc }) => [asc(table.availableAt), asc(table.id)],
    });
    return rows;
  }

  async runOnce(): Promise<RunResult> {
    const result: RunResult = { claimed: 0, processed: 0, skipped: 0, failed: 0, deadLettered: 0 };
    const batch = await this.claimBatch();
    result.claimed = batch.length;
    for (const event of batch) {
      const handler = this.handlers.get(event.eventType);
      if (handler === undefined) {
        // No consumer registered for this event type yet: acknowledge so it does not loop.
        await this.markProcessed(event.id);
        result.skipped += 1;
        continue;
      }
      try {
        await handler(event, { db: this.db, logger: this.logger });
        await this.markProcessed(event.id);
        result.processed += 1;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (event.attempts >= this.options.maxAttempts) {
          await this.db
            .update(outboxEvents)
            .set({
              deadLetteredAt: new Date(),
              lastError: message.slice(0, 2000),
              lockedBy: null,
              lockedUntil: null,
            })
            .where(eq(outboxEvents.id, event.id));
          result.deadLettered += 1;
          this.logger.error(
            { eventId: event.id, eventType: event.eventType, attempts: event.attempts },
            'Outbox event dead-lettered',
          );
        } else {
          await this.db
            .update(outboxEvents)
            .set({
              availableAt: new Date(Date.now() + this.backoffMs(event.attempts)),
              lastError: message.slice(0, 2000),
              lockedBy: null,
              lockedUntil: null,
            })
            .where(eq(outboxEvents.id, event.id));
          result.failed += 1;
          this.logger.warn(
            { eventId: event.id, eventType: event.eventType, attempts: event.attempts },
            'Outbox handler failed; will retry',
          );
        }
      }
    }
    return result;
  }

  /** Polls until stop() is called. */
  async start(pollIntervalMs: number): Promise<void> {
    this.running = true;
    while (!this.stopping) {
      this.currentRun = this.runOnce();
      try {
        const result = await this.currentRun;
        if (result.claimed > 0) this.logger.info(result, 'Outbox batch done');
        if (result.claimed === this.options.batchSize) continue;
      } catch (error) {
        this.logger.error({ err: error }, 'Outbox poll failed');
      }
      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
    }
    this.running = false;
  }

  /** Stops polling and waits for the in-flight batch (graceful shutdown). */
  async stop(): Promise<void> {
    this.stopping = true;
    await this.currentRun?.catch(() => undefined);
  }

  get isRunning(): boolean {
    return this.running;
  }

  private async markProcessed(id: string): Promise<void> {
    await this.db
      .update(outboxEvents)
      .set({ processedAt: new Date(), lockedBy: null, lockedUntil: null, lastError: null })
      .where(eq(outboxEvents.id, id));
  }

  private backoffMs(attempts: number): number {
    const exponential = this.options.retryBaseMs * 2 ** Math.max(attempts - 1, 0);
    const jitter = Math.random() * this.options.retryBaseMs;
    return Math.min(exponential + jitter, this.options.retryMaxMs);
  }
}
