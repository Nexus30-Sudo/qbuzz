import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { idempotencyRecords, newId, type Transaction } from '@qbuzz/db';
import { and, eq } from 'drizzle-orm';
import { ProblemError, problem } from '../common/problem.js';

const RETENTION_MS = 24 * 60 * 60 * 1000;
const KEY_PATTERN = /^[A-Za-z0-9._:-]{1,255}$/;

export type IdempotencyClaim =
  { kind: 'new'; id: string } | { kind: 'replay'; status: number; body: unknown };

/** Serialises with sorted keys so equivalent payloads hash identically. */
function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => a.localeCompare(b));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/**
 * Idempotency-Key handling (IETF draft semantics). The claim row is inserted inside the request's
 * transaction: a concurrent duplicate blocks on the unique index until the first request commits,
 * then replays its stored response. If the first request fails, its claim rolls back with it.
 */
@Injectable()
export class IdempotencyService {
  parseKey(header: string | undefined): string {
    if (header === undefined || header === '') {
      throw problem.badRequest(
        'idempotency_key_required',
        'This operation requires an Idempotency-Key header.',
      );
    }
    if (!KEY_PATTERN.test(header)) {
      throw problem.badRequest(
        'invalid_idempotency_key',
        'Idempotency-Key must be 1–255 characters of letters, digits, ".", "_", ":" or "-".',
      );
    }
    return header;
  }

  requestHash(routeId: string, params: unknown, body: unknown): string {
    return createHash('sha256').update(canonicalJson({ routeId, params, body })).digest('hex');
  }

  async claim(
    tx: Transaction,
    input: { scope: string; key: string; requestHash: string; method: string; path: string },
  ): Promise<IdempotencyClaim> {
    const inserted = await this.insert(tx, input);
    if (inserted !== undefined) return { kind: 'new', id: inserted };

    const existing = (
      await tx
        .select()
        .from(idempotencyRecords)
        .where(
          and(
            eq(idempotencyRecords.scope, input.scope),
            eq(idempotencyRecords.idempotencyKey, input.key),
          ),
        )
        .limit(1)
    )[0];
    if (existing === undefined) {
      throw problem.conflict(
        'idempotency_conflict',
        'A request with this Idempotency-Key is being processed. Retry shortly.',
      );
    }
    if (existing.expiresAt <= new Date()) {
      await tx.delete(idempotencyRecords).where(eq(idempotencyRecords.id, existing.id));
      const retried = await this.insert(tx, input);
      if (retried !== undefined) return { kind: 'new', id: retried };
      throw problem.conflict(
        'idempotency_conflict',
        'A request with this Idempotency-Key is being processed. Retry shortly.',
      );
    }
    if (existing.requestHash !== input.requestHash) {
      throw new ProblemError(
        422,
        'idempotency_key_reused',
        'Idempotency key reused',
        'This Idempotency-Key was already used with a different request. Use a new key for a new operation.',
      );
    }
    if (existing.completedAt === null || existing.responseStatus === null) {
      throw problem.conflict(
        'idempotency_in_progress',
        'The original request is still being processed.',
      );
    }
    return { kind: 'replay', status: existing.responseStatus, body: existing.responseBody };
  }

  async complete(tx: Transaction, id: string, status: number, body: unknown): Promise<void> {
    await tx
      .update(idempotencyRecords)
      .set({ responseStatus: status, responseBody: body ?? null, completedAt: new Date() })
      .where(eq(idempotencyRecords.id, id));
  }

  private async insert(
    tx: Transaction,
    input: { scope: string; key: string; requestHash: string; method: string; path: string },
  ): Promise<string | undefined> {
    const rows = await tx
      .insert(idempotencyRecords)
      .values({
        id: newId(),
        scope: input.scope,
        idempotencyKey: input.key,
        requestHash: input.requestHash,
        method: input.method,
        path: input.path,
        expiresAt: new Date(Date.now() + RETENTION_MS),
      })
      .onConflictDoNothing({
        target: [idempotencyRecords.scope, idempotencyRecords.idempotencyKey],
      })
      .returning({ id: idempotencyRecords.id });
    return rows[0]?.id;
  }
}
