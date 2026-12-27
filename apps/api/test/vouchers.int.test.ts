/**
 * Sprint 2: vouchers issued on wins (QB-112) and staff redemption with voids (QB-113).
 */
import {
  auditEvents,
  gameSessions,
  issuedRewards,
  outboxEvents,
  redemptions,
  withContext,
  type Transaction,
} from '@qbuzz/db';
import { insertLocation, insertMembership, insertUser } from '@qbuzz/db/testing';
import { and, eq } from 'drizzle-orm';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  TEST_PASSWORD,
  idempotencyKey,
  seedWorld,
  signIn,
  startHarness,
  type Browser,
  type Harness,
  type World,
} from './helpers/harness.js';
import { CUSTOMER_ORIGIN, Device } from './helpers/play.js';

interface Voucher {
  code: string | null;
  prizeName: string;
  status: 'issued' | 'redeemed' | 'expired';
  issuedAt: string;
  expiresAt: string;
  redeemedAt: string | null;
  cancelledAt: string | null;
  demo: boolean;
}
interface RedemptionBody {
  id: string;
  status: 'completed' | 'voided';
  prizeName: string;
  campaignName: string;
  demo: boolean;
  location: { id: string; name: string };
  redeemedAt: string;
  redeemedBy: { name: string };
  voidedAt: string | null;
  voidRequest: VoidSummary | null;
}
interface VoidSummary {
  id: string;
  status: 'pending' | 'approved' | 'rejected';
  reason: string;
  requestedBy: { name: string };
  decidedBy: { name: string } | null;
  decisionNote: string | null;
  version: number;
}
interface VoidRequestBody extends VoidSummary {
  redemption: Omit<RedemptionBody, 'voidRequest'>;
}

const prizeSlice = (id: string, weight: number, name: string, stock: number) => ({
  id,
  label: name,
  accessibleLabel: `You won ${name}`,
  color: '#6D28D9',
  weightBasisPoints: weight,
  prize: { name, stock },
});
const blankSlice = (id: string) => ({
  id,
  label: 'Try again',
  accessibleLabel: 'Try again: no prize this time',
  color: '#E7E5F0',
  weightBasisPoints: 0,
  prize: null,
});

let h: Harness;
let world: World;
let admin: pg.Client;
let owner: Browser;
let ownerAtCounter: Browser;
let cashier: Browser;
let cashierA2: Browser;
let manager: Browser;
let finance: Browser;
let ownerB: Browser;
let tenantPath: string;
let a1: string;
let a2: string;
let sureWin: { qrCode: string; campaignId: string };

async function liveCampaign(slices: object[], name: string) {
  const base = `/v1/tenants/${world.tenantA.id}/campaigns`;
  const created = await owner.post(
    base,
    {
      name,
      locationId: world.tenantA.locationA1,
      gameType: 'spin-win',
      spinWin: { slices, fallbackSliceId: 'blank-1' },
    },
    { 'Idempotency-Key': idempotencyKey() },
  );
  expect(created.status).toBe(201);
  const campaign = created.body as { id: string; version: number };
  const published = await owner.post(
    `${base}/${campaign.id}/status`,
    { action: 'publish' },
    { 'If-Match': `"${campaign.version}"` },
  );
  expect(published.status).toBe(200);
  const qr = await owner.post(
    `${base}/${campaign.id}/qr-codes`,
    { label: 'Counter' },
    { 'Idempotency-Key': idempotencyKey() },
  );
  expect(qr.status).toBe(201);
  return { qrCode: (qr.body as { code: string }).code, campaignId: campaign.id };
}

/** A new phone wins the sure-win wheel; returns the phone and its voucher. */
async function win(qrCode = sureWin.qrCode) {
  const phone = new Device(h.server);
  await phone.view(qrCode);
  const session = (await phone.start(qrCode)).body as { sessionId: string };
  const spun = await phone.complete(qrCode, session.sessionId);
  expect(spun.status).toBe(200);
  const voucher = (spun.body as { voucher: Voucher | null }).voucher;
  expect(voucher).not.toBeNull();
  return { phone, session: session.sessionId, voucher: voucher as Voucher & { code: string } };
}

const counter = (locationId: string) => `${tenantPath}/locations/${locationId}`;

function validate(browser: Browser, locationId: string, code: string) {
  return browser.post(`${counter(locationId)}/redemptions/validate`, { code });
}

function redeem(browser: Browser, locationId: string, code: string, key = idempotencyKey()) {
  return browser.post(`${counter(locationId)}/redemptions`, { code }, { 'Idempotency-Key': key });
}

function requestVoid(browser: Browser, locationId: string, redemptionId: string, reason: string) {
  return browser.post(
    `${counter(locationId)}/redemptions/${redemptionId}/void-requests`,
    { reason },
    { 'Idempotency-Key': idempotencyKey() },
  );
}

function decide(
  browser: Browser,
  locationId: string,
  request: { id: string; version: number },
  decision: 'approve' | 'reject',
  body: object = {},
) {
  return browser.post(`${counter(locationId)}/void-requests/${request.id}/${decision}`, body, {
    'If-Match': `"${request.version}"`,
  });
}

async function customerVouchers(phone: Device, qrCode = sureWin.qrCode): Promise<Voucher[]> {
  return ((await phone.view(qrCode)).body as { vouchers: Voucher[] }).vouchers;
}

async function auditActions(targetId: string) {
  const rows = await withContext(h.db, { tenantId: world.tenantA.id, userId: null }, (tx) =>
    tx
      .select({ action: auditEvents.action, metadata: auditEvents.metadata })
      .from(auditEvents)
      .where(and(eq(auditEvents.tenantId, world.tenantA.id), eq(auditEvents.targetId, targetId))),
  );
  return rows;
}

beforeAll(async () => {
  h = await startHarness({ APP_ORIGINS: `http://localhost:3001,${CUSTOMER_ORIGIN}` });
  world = await seedWorld(h.db);
  a1 = world.tenantA.locationA1;
  a2 = world.tenantA.locationA2;
  tenantPath = `/v1/tenants/${world.tenantA.id}`;
  admin = new pg.Client({ connectionString: h.testDb.adminUrl });
  await admin.connect();

  const user = (email: string, name: string) =>
    insertUser(h.db, { email, displayName: name, password: TEST_PASSWORD }).then((u) => u.id);
  const managerId = await user('manager@alpha.test', 'Alpha Manager');
  const cashierA2Id = await user('cashier2@alpha.test', 'Alpha Cashier Two');
  const financeId = await user('finance@alpha.test', 'Alpha Finance');
  await insertMembership(h.db, world.tenantA.id, {
    userId: managerId,
    role: 'branch_manager',
    locationIds: [a1],
  });
  await insertMembership(h.db, world.tenantA.id, {
    userId: cashierA2Id,
    role: 'cashier',
    locationIds: [a2],
  });
  await insertMembership(h.db, world.tenantA.id, {
    userId: financeId,
    role: 'finance',
    allLocations: true,
  });

  owner = await signIn(h.server, 'owner@alpha.test', 'dashboard');
  ownerAtCounter = await signIn(h.server, 'owner@alpha.test', 'staff');
  cashier = await signIn(h.server, 'cashier@alpha.test', 'staff');
  cashierA2 = await signIn(h.server, 'cashier2@alpha.test', 'staff');
  manager = await signIn(h.server, 'manager@alpha.test', 'staff');
  finance = await signIn(h.server, 'finance@alpha.test', 'dashboard');
  ownerB = await signIn(h.server, 'owner@beta.test', 'staff');

  sureWin = await liveCampaign(
    [
      prizeSlice('coffee', 10_000, 'Free filter coffee', 1000),
      blankSlice('blank-1'),
      blankSlice('blank-2'),
      blankSlice('blank-3'),
    ],
    'Margazhi Spin',
  );
});

afterAll(async () => {
  await admin.end();
  await h.close();
});

describe('issuing vouchers', () => {
  it('gives every win a voucher with a hard-to-guess code, valid for 30 days', async () => {
    const { voucher } = await win();
    expect(voucher.code).toMatch(
      /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/,
    );
    expect(voucher).toMatchObject({
      prizeName: 'Free filter coffee',
      status: 'issued',
      redeemedAt: null,
      demo: true,
    });
    // Valid through the whole 30th day after today: it ends at a midnight at the branch.
    const days = (Date.parse(voucher.expiresAt) - Date.parse(voucher.issuedAt)) / 86_400_000;
    expect(days).toBeGreaterThan(30);
    expect(days).toBeLessThanOrEqual(31);
    const localTime = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(new Date(voucher.expiresAt));
    expect(localTime).toBe('00:00');
  });

  it('shows the same voucher after a retry, a reload and on later days, to that phone only', async () => {
    const { phone, session, voucher } = await win();
    const retried = await phone.complete(sureWin.qrCode, session);
    expect((retried.body as { voucher: Voucher }).voucher).toEqual(voucher);
    const reloadedResponse = await phone.view(sureWin.qrCode);
    // Codes must never sit in a shared cache.
    expect(reloadedResponse.headers['cache-control']).toBe('no-store');
    const reloaded = reloadedResponse.body as {
      location: { name: string; timeZone: string; reviewUrl: string | null };
      play: { outcome: { voucher: Voucher } };
      vouchers: Voucher[];
    };
    // Dates on the voucher are shown in the branch's time zone.
    expect(reloaded.location).toEqual({
      name: 'Alpha One',
      timeZone: 'Asia/Kolkata',
      reviewUrl: null,
    });
    expect(reloaded.play.outcome.voucher).toEqual(voucher);
    expect(reloaded.vouchers).toEqual([voucher]);

    // Another day: no session today, but the voucher is still listed with its code.
    await withContext(h.db, { tenantId: world.tenantA.id, userId: null }, (tx) =>
      tx.update(gameSessions).set({ playDate: '2026-12-01' }).where(eq(gameSessions.id, session)),
    );
    const later = (await phone.view(sureWin.qrCode)).body as { play: null; vouchers: Voucher[] };
    expect(later.play).toBeNull();
    expect(later.vouchers).toEqual([voucher]);

    const stranger = new Device(h.server);
    expect(await customerVouchers(stranger)).toEqual([]);
  });

  it('issues nothing when the wheel lands on a slice without a prize', async () => {
    const lastUnit = await liveCampaign(
      [
        prizeSlice('jackpot', 10_000, 'Silk saree', 1),
        blankSlice('blank-1'),
        blankSlice('blank-2'),
        blankSlice('blank-3'),
      ],
      'Saree Spin',
    );
    await win(lastUnit.qrCode);
    const phone = new Device(h.server);
    await phone.view(lastUnit.qrCode);
    const session = (await phone.start(lastUnit.qrCode)).body as { sessionId: string };
    const spun = (await phone.complete(lastUnit.qrCode, session.sessionId)).body as {
      isPrize: boolean;
      voucher: Voucher | null;
    };
    expect(spun).toMatchObject({ isPrize: false, voucher: null });
    expect(await customerVouchers(phone, lastUnit.qrCode)).toEqual([]);
  });

  it('never stores the code, only a keyed hash, and keeps it out of events', async () => {
    const { voucher } = await win();
    const rows = await admin.query<{ id: string; row: string; hash: Buffer; sha: Buffer }>(
      `select id, row_to_json(r)::text as row, code_hash as hash, sha256(convert_to($1, 'UTF8')) as sha
       from issued_rewards r order by id desc limit 1`,
      [voucher.code.replaceAll('-', '')],
    );
    const stored = rows.rows[0];
    expect(stored).toBeDefined();
    expect(stored?.row).not.toContain(voucher.code.replaceAll('-', ''));
    expect(stored?.hash).toHaveLength(32);
    expect(stored?.hash.equals(stored.sha)).toBe(false);
    const events = await admin.query<{ payload: string }>(
      `select payload::text from outbox_events where event_type = 'reward.issued' and aggregate_id = $1`,
      [stored?.id],
    );
    expect(events.rows).toHaveLength(1);
    expect(events.rows[0]?.payload).not.toContain(voucher.code.replaceAll('-', ''));
  });
});

describe('checking and redeeming at the counter', () => {
  it('previews a voucher for staff at their branch, however the code is typed, changing nothing', async () => {
    const { voucher } = await win();
    const typed = voucher.code.toLowerCase().replaceAll('-', ' ');
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const preview = await validate(cashier, a1, typed);
      expect(preview.status).toBe(200);
      expect(preview.body).toEqual({
        status: 'valid',
        prizeName: 'Free filter coffee',
        campaignName: 'Margazhi Spin',
        demo: true,
        issuedAt: voucher.issuedAt,
        expiresAt: voucher.expiresAt,
        redeemed: null,
        cancelled: null,
      });
    }
  });

  it('redeems exactly once: the same key replays the answer, any other attempt is already redeemed', async () => {
    const { phone, voucher } = await win();
    const key = idempotencyKey();
    const first = await redeem(cashier, a1, voucher.code, key);
    expect(first.status).toBe(201);
    const redemption = first.body as RedemptionBody;
    expect(redemption).toMatchObject({
      status: 'completed',
      prizeName: 'Free filter coffee',
      campaignName: 'Margazhi Spin',
      demo: true,
      location: { id: a1, name: 'Alpha One' },
      redeemedBy: { name: 'Alpha Cashier' },
      voidedAt: null,
      voidRequest: null,
    });

    const replay = await redeem(cashier, a1, voucher.code, key);
    expect(replay.status).toBe(201);
    expect(replay.headers['idempotent-replayed']).toBe('true');
    expect(replay.body).toEqual(first.body);

    const again = await redeem(cashier, a1, voucher.code);
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('already_redeemed');

    const preview = (await validate(cashier, a1, voucher.code)).body as {
      status: string;
      redeemed: { at: string; locationName: string };
    };
    expect(preview).toMatchObject({
      status: 'redeemed',
      redeemed: { at: redemption.redeemedAt, locationName: 'Alpha One' },
    });

    const [mine] = await customerVouchers(phone);
    expect(mine).toMatchObject({ status: 'redeemed', code: null });
    expect(mine?.redeemedAt).not.toBeNull();

    const audit = await auditActions(redemption.id);
    expect(audit.map((row) => row.action)).toEqual(['voucher.redeemed']);
    const events = await withContext(h.db, { tenantId: world.tenantA.id, userId: null }, (tx) =>
      tx.select().from(outboxEvents).where(eq(outboxEvents.eventType, 'reward.redeemed')),
    );
    expect(events.some((event) => event.payload.redemptionId === redemption.id)).toBe(true);
  });

  it('lets exactly one of many simultaneous redemptions through', async () => {
    const { voucher } = await win();
    const attempts = await Promise.all([
      redeem(cashier, a1, voucher.code),
      redeem(cashier, a1, voucher.code),
      redeem(manager, a1, voucher.code),
      redeem(manager, a1, voucher.code),
      redeem(cashierA2, a2, voucher.code),
      redeem(cashierA2, a2, voucher.code),
      redeem(ownerAtCounter, a2, voucher.code),
      redeem(ownerAtCounter, a1, voucher.code),
    ]);
    const statuses = attempts.map((attempt) => attempt.status).sort();
    expect(statuses).toEqual([201, 409, 409, 409, 409, 409, 409, 409]);
    const won = attempts.find((attempt) => attempt.status === 201)?.body as RedemptionBody;
    const live = await withContext(h.db, { tenantId: world.tenantA.id, userId: null }, (tx) =>
      tx
        .select({ id: redemptions.id })
        .from(redemptions)
        .innerJoin(issuedRewards, eq(issuedRewards.id, redemptions.rewardId))
        .where(and(eq(redemptions.status, 'completed'), eq(redemptions.id, won.id))),
    );
    expect(live).toHaveLength(1);
  });

  it('accepts a voucher at any branch of the business', async () => {
    const { voucher } = await win();
    const response = await redeem(cashierA2, a2, voucher.code);
    expect(response.status).toBe(201);
    expect((response.body as RedemptionBody).location).toEqual({ id: a2, name: 'Alpha Two' });
  });

  it('refuses branches the staff member does not work at, other businesses and other apps', async () => {
    const { voucher } = await win();
    expect((await validate(cashier, a2, voucher.code)).status).toBe(404);
    expect((await redeem(cashier, a2, voucher.code)).status).toBe(404);
    // Another business cannot reach tenant A, nor find A's voucher from its own branch.
    expect((await validate(ownerB, a1, voucher.code)).status).toBe(404);
    const fromB = await ownerB.post(
      `/v1/tenants/${world.tenantB.id}/locations/${world.tenantB.locationB1}/redemptions/validate`,
      { code: voucher.code },
    );
    expect(fromB.status).toBe(404);
    expect(fromB.body.code).toBe('voucher_not_found');
    // Redeeming is a counter action: not from the dashboard, and not for finance.
    const fromDashboard = await validate(owner, a1, voucher.code);
    expect(fromDashboard.status).toBe(403);
    expect(fromDashboard.body.code).toBe('client_not_allowed');
    expect((await validate(finance, a1, voucher.code)).status).toBe(403);
    expect((await validate(cashier, a1, voucher.code)).body.status).toBe('valid');
  });

  it('refuses unknown and archived branches, even for members with every branch', async () => {
    const { voucher } = await win();
    const archived = await insertLocation(h.db, world.tenantA.id, { code: 'A9', name: 'Old Shop' });
    await admin.query(`update locations set status = 'archived' where id = $1`, [archived.id]);
    const atArchived = await redeem(ownerAtCounter, archived.id, voucher.code);
    expect(atArchived.status).toBe(409);
    expect(atArchived.body.code).toBe('location_archived');
    expect((await validate(ownerAtCounter, archived.id, voucher.code)).status).toBe(409);
    const nowhere = await redeem(
      ownerAtCounter,
      '00000000-0000-7000-8000-000000000000',
      voucher.code,
    );
    expect(nowhere.status).toBe(404);
    expect((await validate(cashier, a1, voucher.code)).body.status).toBe('valid');
  });

  it('rejects unknown and malformed codes, and expired vouchers', async () => {
    const unknown = await validate(cashier, a1, 'ABCD-EFGH-JKMN');
    expect(unknown.status).toBe(404);
    expect(unknown.body.code).toBe('voucher_not_found');
    const malformed = await validate(cashier, a1, 'hello');
    expect(malformed.status).toBe(422);
    expect(malformed.body.errors[0].path).toBe('body.code');

    const { phone, voucher } = await win();
    await admin.query(
      `update issued_rewards set created_at = now() - interval '40 days',
         expires_at = now() - interval '1 day'
       where id = (select id from issued_rewards order by id desc limit 1)`,
    );
    expect((await validate(cashier, a1, voucher.code)).body.status).toBe('expired');
    const late = await redeem(cashier, a1, voucher.code);
    expect(late.status).toBe(410);
    expect(late.body.code).toBe('voucher_expired');
    const [mine] = await customerVouchers(phone);
    expect(mine).toMatchObject({ status: 'expired', code: null });
  });

  it("lists a branch's redemptions newest first, page by page, to that branch only", async () => {
    const first = (await redeem(cashier, a1, (await win()).voucher.code)).body as RedemptionBody;
    const second = (await redeem(cashier, a1, (await win()).voucher.code)).body as RedemptionBody;
    const page1 = await cashier.get(`${counter(a1)}/redemptions?limit=1`);
    expect(page1.status).toBe(200);
    expect(page1.body.items.map((item: RedemptionBody) => item.id)).toEqual([second.id]);
    expect(page1.body.nextCursor).toEqual(expect.any(String));
    const page2 = await cashier.get(
      `${counter(a1)}/redemptions?limit=1&cursor=${page1.body.nextCursor as string}`,
    );
    expect(page2.body.items.map((item: RedemptionBody) => item.id)).toEqual([first.id]);

    const all = await cashier.get(`${counter(a1)}/redemptions?limit=100`);
    expect(all.body.items.every((item: RedemptionBody) => item.location.id === a1)).toBe(true);
    expect((await cashierA2.get(`${counter(a1)}/redemptions`)).status).toBe(404);
  });

  it('never lets the runtime role change what a voucher is worth, or delete reward records', async () => {
    /** PostgreSQL's insufficient_privilege, whether drizzle wraps the error or not. */
    const denied = async (work: (tx: Transaction) => Promise<unknown>) => {
      const error = await withContext(
        h.db,
        { tenantId: world.tenantA.id, userId: null },
        work,
      ).then(
        () => undefined,
        (caught: unknown) => caught as { code?: string; cause?: { code?: string } },
      );
      expect(error?.cause?.code ?? error?.code).toBe('42501');
    };
    await denied((tx) => tx.update(issuedRewards).set({ prizeName: 'Gold coin' }));
    await denied((tx) => tx.update(issuedRewards).set({ expiresAt: new Date('2099-01-01') }));
    await denied((tx) => tx.update(redemptions).set({ locationId: a2 }));
    await denied((tx) => tx.delete(redemptions));
    await denied((tx) => tx.delete(issuedRewards));
  });
});

describe('voiding a redemption', () => {
  it('a cashier asks, a manager approves, and the voucher goes back to the customer', async () => {
    const { phone, voucher } = await win();
    const redemption = (await redeem(cashier, a1, voucher.code)).body as RedemptionBody;

    const asked = await requestVoid(cashier, a1, redemption.id, 'Scanned the wrong phone');
    expect(asked.status).toBe(201);
    const request = asked.body as VoidRequestBody;
    expect(asked.headers.etag).toBe(`"${request.version}"`);
    expect(request).toMatchObject({
      status: 'pending',
      reason: 'Scanned the wrong phone',
      requestedBy: { name: 'Alpha Cashier' },
      decidedBy: null,
      redemption: { id: redemption.id, status: 'completed' },
    });
    const twice = await requestVoid(cashier, a1, redemption.id, 'Asking again');
    expect(twice.status).toBe(409);
    expect(twice.body.code).toBe('void_already_requested');

    // Cashiers cannot see or decide requests; the branch manager can.
    expect((await cashier.get(`${tenantPath}/void-requests`)).status).toBe(403);
    expect((await decide(cashier, a1, request, 'approve')).status).toBe(403);
    const pending = await manager.get(`${tenantPath}/void-requests`);
    expect(pending.body.items.map((item: VoidRequestBody) => item.id)).toContain(request.id);

    const noIfMatch = await manager.post(`${counter(a1)}/void-requests/${request.id}/approve`, {});
    expect(noIfMatch.status).toBe(428);
    expect((await decide(manager, a1, { ...request, version: 99 }, 'approve')).status).toBe(412);
    const approved = await decide(manager, a1, request, 'approve', { note: 'Checked the till' });
    expect(approved.status).toBe(200);
    expect(approved.body).toMatchObject({
      status: 'approved',
      decidedBy: { name: 'Alpha Manager' },
      decisionNote: 'Checked the till',
      redemption: { id: redemption.id, status: 'voided' },
    });
    expect(approved.body.redemption.voidedAt).not.toBeNull();
    const late = await decide(manager, a1, approved.body as VoidRequestBody, 'reject');
    expect(late.status).toBe(409);
    expect(late.body.code).toBe('void_request_decided');

    // The customer has the voucher back, with the same code, and it can be redeemed again.
    const [mine] = await customerVouchers(phone);
    expect(mine).toMatchObject({ status: 'issued', code: voucher.code, redeemedAt: null });
    expect((await validate(cashier, a1, voucher.code)).body.status).toBe('valid');
    expect((await redeem(cashier, a1, voucher.code)).status).toBe(201);

    const history = (await cashier.get(`${counter(a1)}/redemptions?limit=100`)).body
      .items as RedemptionBody[];
    expect(history.find((item) => item.id === redemption.id)).toMatchObject({
      status: 'voided',
      voidRequest: { id: request.id, status: 'approved', decidedBy: { name: 'Alpha Manager' } },
    });
    expect((await auditActions(redemption.id)).map((row) => row.action).sort()).toEqual([
      'redemption.void_requested',
      'redemption.voided',
      'voucher.redeemed',
    ]);
  });

  it("takes a manager's own void at once and records it as self-approved", async () => {
    const { phone, voucher } = await win();
    const redemption = (await redeem(manager, a1, voucher.code)).body as RedemptionBody;
    const voided = await requestVoid(manager, a1, redemption.id, 'Customer changed their mind');
    expect(voided.status).toBe(201);
    expect(voided.body).toMatchObject({
      status: 'approved',
      requestedBy: { name: 'Alpha Manager' },
      decidedBy: { name: 'Alpha Manager' },
      redemption: { status: 'voided' },
    });
    expect((await customerVouchers(phone))[0]?.status).toBe('issued');
    const audit = await auditActions(redemption.id);
    expect(audit.find((row) => row.action === 'redemption.voided')?.metadata).toMatchObject({
      selfApproved: true,
      reason: 'Customer changed their mind',
    });
    const again = await requestVoid(manager, a1, redemption.id, 'Once more');
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('redemption_voided');
  });

  it('leaves the redemption in place when a request is rejected; a new request may follow', async () => {
    const { phone, voucher } = await win();
    const redemption = (await redeem(cashier, a1, voucher.code)).body as RedemptionBody;
    const request = (await requestVoid(cashier, a1, redemption.id, 'Not sure it was right'))
      .body as VoidRequestBody;
    const rejected = await decide(manager, a1, request, 'reject', { note: 'Coffee was served' });
    expect(rejected.status).toBe(200);
    expect(rejected.body).toMatchObject({
      status: 'rejected',
      decisionNote: 'Coffee was served',
      redemption: { status: 'completed', voidedAt: null },
    });
    expect((await customerVouchers(phone))[0]?.status).toBe('redeemed');
    expect((await requestVoid(cashier, a1, redemption.id, 'Found the receipt')).status).toBe(201);
  });

  it("limits approvals to the approver's branches; finance can approve anywhere", async () => {
    const { voucher } = await win();
    const redemption = (await redeem(cashierA2, a2, voucher.code)).body as RedemptionBody;
    const request = (await requestVoid(cashierA2, a2, redemption.id, 'Typed the wrong code'))
      .body as VoidRequestBody;
    expect(request.status).toBe('pending');

    const managerList = (await manager.get(`${tenantPath}/void-requests?limit=100`)).body
      .items as VoidRequestBody[];
    expect(managerList.map((item) => item.id)).not.toContain(request.id);
    expect((await decide(manager, a2, request, 'approve')).status).toBe(404);
    expect((await decide(manager, a1, request, 'approve')).status).toBe(404);
    // Nor can a cashier void a redemption at a branch they do not work at.
    expect((await requestVoid(cashier, a2, redemption.id, 'Not my branch')).status).toBe(404);
    expect((await requestVoid(cashier, a1, redemption.id, 'Wrong branch path')).status).toBe(404);

    const financeList = (await finance.get(`${tenantPath}/void-requests?limit=100`)).body
      .items as VoidRequestBody[];
    expect(financeList.map((item) => item.id)).toContain(request.id);
    // One branch at a time: only branches the caller approves for.
    const atA2 = (await finance.get(`${tenantPath}/void-requests?locationId=${a2}&limit=100`)).body
      .items as VoidRequestBody[];
    expect(atA2.map((item) => item.id)).toContain(request.id);
    expect(atA2.every((item) => item.redemption.location.id === a2)).toBe(true);
    const atA1 = (await finance.get(`${tenantPath}/void-requests?locationId=${a1}&limit=100`)).body
      .items as VoidRequestBody[];
    expect(atA1.map((item) => item.id)).not.toContain(request.id);
    expect((await manager.get(`${tenantPath}/void-requests?locationId=${a2}`)).status).toBe(404);
    const approved = await decide(finance, a2, request, 'approve');
    expect(approved.status).toBe(200);
    expect(approved.body.decidedBy).toEqual({ name: 'Alpha Finance' });

    const decided = (await finance.get(`${tenantPath}/void-requests?status=approved&limit=100`))
      .body.items as VoidRequestBody[];
    expect(decided.map((item) => item.id)).toContain(request.id);
  });
});
