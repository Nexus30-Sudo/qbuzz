/**
 * Idempotency keys, optimistic concurrency, audit trail and outbox for location management.
 * (Plan §9: idempotency key for state changes, optimistic concurrency; §8 outbox in same tx.)
 */
import { auditEvents, idempotencyRecords, outboxEvents, withContext } from '@qbuzz/db';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  idempotencyKey,
  seedWorld,
  signIn,
  startHarness,
  type Browser,
  type Harness,
  type World,
} from './helpers/harness.js';

let h: Harness;
let world: World;
let owner: Browser;
let base: string;

beforeAll(async () => {
  h = await startHarness();
  world = await seedWorld(h.db);
  owner = await signIn(h.server, 'owner@alpha.test', 'dashboard');
  base = `/v1/tenants/${world.tenantA.id}/locations`;
});

afterAll(async () => {
  await h.close();
});

describe('creating locations', () => {
  it('requires an Idempotency-Key', async () => {
    const response = await owner.post(base, {
      code: 'X1',
      name: 'No key',
      timezone: 'Asia/Kolkata',
    });
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('idempotency_key_required');
  });

  it('creates once and replays the same response for a retried key', async () => {
    const key = idempotencyKey();
    const body = {
      code: 'cbe-02',
      name: 'Coimbatore Two',
      timezone: 'Asia/Kolkata',
      address: { city: 'Coimbatore' },
    };
    const first = await owner.post(base, body, { 'Idempotency-Key': key });
    expect(first.status).toBe(201);
    expect(first.body).toMatchObject({
      code: 'CBE-02',
      version: 1,
      address: { city: 'Coimbatore', line1: null },
    });
    expect(first.headers.etag).toBe('"1"');

    const retry = await owner.post(base, body, { 'Idempotency-Key': key });
    expect(retry.status).toBe(201);
    expect(retry.headers['idempotent-replayed']).toBe('true');
    expect(retry.body).toEqual(first.body);

    const list = await owner.get(`${base}?limit=100`);
    expect(
      (list.body.items as { code: string }[]).filter((item) => item.code === 'CBE-02'),
    ).toHaveLength(1);
  });

  it('rejects reusing a key for a different payload', async () => {
    const key = idempotencyKey();
    expect(
      (
        await owner.post(
          base,
          { code: 'K1', name: 'Key one', timezone: 'Asia/Kolkata' },
          { 'Idempotency-Key': key },
        )
      ).status,
    ).toBe(201);
    const reuse = await owner.post(
      base,
      { code: 'K2', name: 'Key two', timezone: 'Asia/Kolkata' },
      { 'Idempotency-Key': key },
    );
    expect(reuse.status).toBe(422);
    expect(reuse.body.code).toBe('idempotency_key_reused');
  });

  it('handles concurrent duplicates: exactly one location is created', async () => {
    const key = idempotencyKey();
    const body = { code: 'RACE', name: 'Race branch', timezone: 'Asia/Kolkata' };
    const responses = await Promise.all(
      [1, 2, 3].map(() => owner.post(base, body, { 'Idempotency-Key': key })),
    );
    expect(responses.map((response) => response.status)).toEqual([201, 201, 201]);
    const ids = new Set(responses.map((response) => (response.body as { id: string }).id));
    expect(ids.size).toBe(1);
  });

  it('rejects a duplicate code with 409 and does not store the failed attempt', async () => {
    const key = idempotencyKey();
    const response = await owner.post(
      base,
      { code: 'a1', name: 'Dup', timezone: 'Asia/Kolkata' },
      { 'Idempotency-Key': key },
    );
    expect(response.status).toBe(409);
    expect(response.body.code).toBe('location_code_taken');
    const stored = await h.db
      .select()
      .from(idempotencyRecords)
      .where(eq(idempotencyRecords.idempotencyKey, key));
    expect(stored).toEqual([]);
  });

  it('writes the audit event and outbox event in the same transaction', async () => {
    const response = await owner.post(
      base,
      { code: 'AUD1', name: 'Audited', timezone: 'Asia/Kolkata' },
      { 'Idempotency-Key': idempotencyKey() },
    );
    const id = (response.body as { id: string }).id;
    const audit = await withContext(h.db, { tenantId: world.tenantA.id }, (tx) =>
      tx.select().from(auditEvents).where(eq(auditEvents.targetId, id)),
    );
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({
      action: 'location.created',
      actorUserId: world.users.ownerA,
      actorType: 'user',
    });
    expect(audit[0]?.traceId).toBe(response.headers['x-request-id']);
    const outbox = await h.db.select().from(outboxEvents).where(eq(outboxEvents.aggregateId, id));
    expect(outbox.map((event) => event.eventType)).toEqual(['location.created']);
  });
});

describe('updating locations with optimistic concurrency', () => {
  it('requires If-Match, rejects stale versions and bumps the version', async () => {
    const created = await owner.post(
      base,
      { code: 'OCC', name: 'Concurrency', timezone: 'Asia/Kolkata' },
      { 'Idempotency-Key': idempotencyKey() },
    );
    const url = `${base}/${(created.body as { id: string }).id}`;

    expect((await owner.patch(url, { name: 'No precondition' })).status).toBe(428);

    const first = await owner.patch(url, { name: 'Renamed' }, { 'If-Match': '"1"' });
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ name: 'Renamed', version: 2 });
    expect(first.headers.etag).toBe('"2"');

    const stale = await owner.patch(url, { name: 'Lost update' }, { 'If-Match': '"1"' });
    expect(stale.status).toBe(412);
    expect(stale.body.code).toBe('version_mismatch');

    const archived = await owner.patch(
      url,
      { status: 'archived', address: { city: 'Madurai' } },
      { 'If-Match': 'W/"2"' },
    );
    expect(archived.status).toBe(200);
    expect(archived.body).toMatchObject({
      status: 'archived',
      version: 3,
      address: { city: 'Madurai' },
    });

    const activeOnly = await owner.get(`${base}?status=active&limit=100`);
    expect(
      (activeOnly.body.items as { id: string }[]).some(
        (item) => item.id === (created.body as { id: string }).id,
      ),
    ).toBe(false);
  });

  it('paginates with opaque cursors', async () => {
    const page1 = await owner.get(`${base}?limit=2`);
    expect(page1.body.items).toHaveLength(2);
    expect(typeof page1.body.nextCursor).toBe('string');
    const page2 = await owner.get(
      `${base}?limit=2&cursor=${encodeURIComponent(page1.body.nextCursor as string)}`,
    );
    expect(page2.status).toBe(200);
    const firstIds = (page1.body.items as { id: string }[]).map((item) => item.id);
    expect((page2.body.items as { id: string }[]).some((item) => firstIds.includes(item.id))).toBe(
      false,
    );
    expect((await owner.get(`${base}?cursor=garbage`)).status).toBe(400);
  });
});
