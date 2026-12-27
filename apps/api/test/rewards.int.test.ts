/**
 * Rewards in the dashboard (Sprint 2: the rest of QB-112/QB-113): vouchers list and code search,
 * cancelling an unused voucher, the rewards report and the downloads for the accounts.
 */
import { auditEvents, issuedRewards, withContext, type Transaction } from '@qbuzz/db';
import { insertMembership, insertUser } from '@qbuzz/db/testing';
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

interface TenantVoucher {
  id: string;
  prizeName: string;
  campaign: { id: string; name: string };
  demo: boolean;
  status: 'issued' | 'redeemed' | 'expired' | 'cancelled';
  wonAt: string;
  location: { id: string; name: string; timeZone: string };
  expiresAt: string;
  redeemed: { at: string; location: { id: string; name: string }; by: { name: string } } | null;
  cancelled: { at: string; by: { name: string }; reason: string; note: string | null } | null;
  version: number;
}
interface Counts {
  won: number;
  redeemed: number;
  open: number;
  expired: number;
  cancelled: number;
  undone: number;
}
interface Report {
  from: string;
  to: string;
  totals: Counts;
  byBranch: (Counts & { location: { id: string; name: string } })[];
  demoVouchers: number;
  campaigns: { id: string; name: string }[];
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
const sureWinSlices = (prize: string) => [
  prizeSlice('prize', 10_000, prize, 1000),
  blankSlice('blank-1'),
  blankSlice('blank-2'),
  blankSlice('blank-3'),
];

let h: Harness;
let world: World;
let admin: pg.Client;
let owner: Browser;
let cashier: Browser;
let manager: Browser;
let managerAtCounter: Browser;
let finance: Browser;
let marketer: Browser;
let ownerB: Browser;
let tenantPath: string;
let a1: string;
let a2: string;
let coffee: { qrCode: string; campaignId: string };

/** Today and yesterday at the test branches (Asia/Kolkata). */
const branchDay = (offsetDays = 0) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
    new Date(Date.now() + offsetDays * 86_400_000),
  );

async function liveCampaign(name: string, prize: string, locationId: string) {
  const base = `/v1/tenants/${world.tenantA.id}/campaigns`;
  const created = await owner.post(
    base,
    {
      name,
      locationId,
      gameType: 'spin-win',
      spinWin: { slices: sureWinSlices(prize), fallbackSliceId: 'blank-1' },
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

/** A new phone wins; returns the phone, the code and the voucher as the business sees it. */
async function win(campaign = coffee) {
  const phone = new Device(h.server);
  await phone.view(campaign.qrCode);
  const session = (await phone.start(campaign.qrCode)).body as { sessionId: string };
  const spun = await phone.complete(campaign.qrCode, session.sessionId);
  expect(spun.status).toBe(200);
  const code = (spun.body as { voucher: { code: string } }).voucher.code;
  const found = await owner.post(`${tenantPath}/vouchers/find`, { code });
  expect(found.status).toBe(200);
  return { phone, code, voucher: found.body as TenantVoucher };
}

const counter = (locationId: string) => `${tenantPath}/locations/${locationId}`;

function redeem(browser: Browser, locationId: string, code: string) {
  return browser.post(
    `${counter(locationId)}/redemptions`,
    { code },
    { 'Idempotency-Key': idempotencyKey() },
  );
}

function cancel(
  browser: Browser,
  voucher: { id: string; version: number },
  body: object = { reason: 'misuse', note: 'Posted on a coupon group' },
) {
  return browser.post(`${tenantPath}/vouchers/${voucher.id}/cancel`, body, {
    'If-Match': `"${voucher.version}"`,
  });
}

async function listIds(browser: Browser, query: string): Promise<string[]> {
  const response = await browser.get(`${tenantPath}/vouchers?limit=100&${query}`);
  expect(response.status).toBe(200);
  return (response.body.items as TenantVoucher[]).map((item) => item.id);
}

async function report(browser: Browser, query: string) {
  return browser.get(`${tenantPath}/reports/rewards?${query}`);
}

/** Moves a voucher (and its expiry) back in time, as if it had been won earlier. */
async function wonEarlier(voucherId: string, interval: string) {
  await admin.query(
    `update issued_rewards set created_at = created_at - $2::interval,
       expires_at = expires_at - $2::interval where id = $1`,
    [voucherId, interval],
  );
}

async function auditFor(targetId: string) {
  return withContext(h.db, { tenantId: world.tenantA.id, userId: null }, (tx) =>
    tx
      .select({ action: auditEvents.action, metadata: auditEvents.metadata })
      .from(auditEvents)
      .where(and(eq(auditEvents.tenantId, world.tenantA.id), eq(auditEvents.targetId, targetId))),
  );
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
  await insertMembership(h.db, world.tenantA.id, {
    userId: await user('manager@alpha.test', 'Alpha Manager'),
    role: 'branch_manager',
    locationIds: [a1],
  });
  await insertMembership(h.db, world.tenantA.id, {
    userId: await user('finance@alpha.test', 'Alpha Finance'),
    role: 'finance',
    allLocations: true,
  });

  owner = await signIn(h.server, 'owner@alpha.test', 'dashboard');
  cashier = await signIn(h.server, 'cashier@alpha.test', 'staff');
  manager = await signIn(h.server, 'manager@alpha.test', 'dashboard');
  managerAtCounter = await signIn(h.server, 'manager@alpha.test', 'staff');
  finance = await signIn(h.server, 'finance@alpha.test', 'dashboard');
  marketer = await signIn(h.server, 'marketer@alpha.test', 'dashboard');
  ownerB = await signIn(h.server, 'owner@beta.test', 'dashboard');

  coffee = await liveCampaign('Margazhi Spin', 'Free filter coffee', a1);
});

afterAll(async () => {
  await admin.end();
  await h.close();
});

describe('vouchers in the dashboard', () => {
  it('lists vouchers newest first, by status, and never shows a code', async () => {
    const open = await win();
    const used = await win();
    expect((await redeem(cashier, a1, used.code)).status).toBe(201);
    const old = await win();
    await wonEarlier(old.voucher.id, '40 days');
    const gone = await win();
    expect((await cancel(owner, gone.voucher)).status).toBe(200);

    const all = await owner.get(`${tenantPath}/vouchers?limit=100`);
    expect(all.status).toBe(200);
    const ids = (all.body.items as TenantVoucher[]).map((item) => item.id);
    expect(ids.slice(0, 4)).toEqual([gone, old, used, open].map((w) => w.voucher.id));
    expect(JSON.stringify(all.body)).not.toContain(open.code);
    expect(JSON.stringify(all.body)).not.toContain(open.code.replaceAll('-', ''));

    expect(await listIds(owner, 'status=open')).toContain(open.voucher.id);
    expect(await listIds(owner, 'status=open')).not.toContain(old.voucher.id);
    expect(await listIds(owner, 'status=expired')).toEqual([old.voucher.id]);
    expect(await listIds(owner, 'status=redeemed')).toEqual([used.voucher.id]);
    expect(await listIds(owner, 'status=cancelled')).toEqual([gone.voucher.id]);

    const redeemed = (all.body.items as TenantVoucher[]).find((i) => i.id === used.voucher.id);
    expect(redeemed).toMatchObject({
      status: 'redeemed',
      redeemed: { location: { id: a1, name: 'Alpha One' }, by: { name: 'Alpha Cashier' } },
      location: { id: a1, name: 'Alpha One', timeZone: 'Asia/Kolkata' },
      campaign: { id: coffee.campaignId, name: 'Margazhi Spin' },
      cancelled: null,
    });

    const page1 = await owner.get(`${tenantPath}/vouchers?limit=2`);
    const page2 = await owner.get(
      `${tenantPath}/vouchers?limit=2&cursor=${page1.body.nextCursor as string}`,
    );
    expect((page2.body.items as TenantVoucher[]).map((item) => item.id)).toEqual(
      [used, open].map((w) => w.voucher.id),
    );
  });

  it('finds one voucher by its code however it is typed; unknown codes are not found', async () => {
    const { code, voucher } = await win();
    const messy = ` ${code.toLowerCase().replaceAll('-', ' ')} `;
    const found = await owner.post(`${tenantPath}/vouchers/find`, { code: messy });
    expect(found.status).toBe(200);
    expect(found.body.id).toBe(voucher.id);
    expect(found.headers.etag).toBe(`"${voucher.version}"`);

    const unknown = await owner.post(`${tenantPath}/vouchers/find`, { code: 'ABCD-EFGH-JKMN' });
    expect(unknown.status).toBe(404);
    expect(unknown.body.code).toBe('voucher_not_found');
    expect((await owner.post(`${tenantPath}/vouchers/find`, { code: 'hello' })).status).toBe(422);
    // Another business never sees it, and cashiers have no dashboard.
    const other = await ownerB.post(`/v1/tenants/${world.tenantB.id}/vouchers/find`, { code });
    expect(other.status).toBe(404);
    expect((await ownerB.post(`${tenantPath}/vouchers/find`, { code })).status).toBe(404);
  });

  it('shows members limited to some branches only the vouchers won there', async () => {
    const atA2 = await liveCampaign('Pollachi Spin', 'Free cookie', a2);
    const there = await win(atA2);
    const here = await win();
    const managerIds = await listIds(manager, 'status=all');
    expect(managerIds).toContain(here.voucher.id);
    expect(managerIds).not.toContain(there.voucher.id);
    expect((await manager.get(`${tenantPath}/vouchers?locationId=${a2}`)).status).toBe(404);
    const found = await manager.post(`${tenantPath}/vouchers/find`, { code: there.code });
    expect(found.status).toBe(404);
    expect(await listIds(owner, `locationId=${a2}`)).toEqual([there.voucher.id]);
    expect(await listIds(owner, `campaignId=${atA2.campaignId}`)).toEqual([there.voucher.id]);
  });
});

describe('cancelling a voucher', () => {
  it('cancels an unused voucher for good: the customer sees it, the counter refuses it, it is audited', async () => {
    const { phone, code, voucher } = await win();
    const cancelled = await cancel(owner, voucher, { reason: 'misuse', note: 'Shared online' });
    expect(cancelled.status).toBe(200);
    expect(cancelled.headers.etag).toBe(`"${voucher.version + 1}"`);
    expect(cancelled.body).toMatchObject({
      status: 'cancelled',
      cancelled: { by: { name: 'Alpha Owner' }, reason: 'misuse', note: 'Shared online' },
    });

    const preview = await cashier.post(`${counter(a1)}/redemptions/validate`, { code });
    expect(preview.body).toMatchObject({
      status: 'cancelled',
      cancelled: { at: expect.any(String) },
    });
    const refused = await redeem(cashier, a1, code);
    expect(refused.status).toBe(410);
    expect(refused.body.code).toBe('voucher_cancelled');

    const [mine] = (await phone.view(coffee.qrCode)).body.vouchers as {
      status: string;
      code: string | null;
      cancelledAt: string | null;
    }[];
    expect(mine).toMatchObject({
      status: 'cancelled',
      code: null,
      cancelledAt: expect.any(String),
    });

    expect(await auditFor(voucher.id)).toEqual([
      expect.objectContaining({
        action: 'voucher.cancelled',
        metadata: expect.objectContaining({ reason: 'misuse', note: 'Shared online' }),
      }),
    ]);
    // Once only: the old version is stale, and the new one finds it already cancelled.
    expect((await cancel(owner, voucher)).status).toBe(412);
    const again = await cancel(owner, cancelled.body as TenantVoucher);
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('voucher_cancelled');
  });

  it('refuses redeemed and expired vouchers, a missing If-Match, and anyone but the owner or an admin', async () => {
    const used = await win();
    await redeem(cashier, a1, used.code);
    const redeemed = await owner.post(`${tenantPath}/vouchers/find`, { code: used.code });
    const refused = await cancel(owner, redeemed.body as TenantVoucher);
    expect(refused.status).toBe(409);
    expect(refused.body.code).toBe('voucher_redeemed');

    const old = await win();
    await wonEarlier(old.voucher.id, '40 days');
    const expired = await cancel(owner, old.voucher);
    expect(expired.status).toBe(409);
    expect(expired.body.code).toBe('voucher_expired');

    const { voucher } = await win();
    const noIfMatch = await owner.post(`${tenantPath}/vouchers/${voucher.id}/cancel`, {
      reason: 'mistake',
    });
    expect(noIfMatch.status).toBe(428);
    expect((await cancel(finance, voucher)).status).toBe(403);
    expect((await cancel(marketer, voucher)).status).toBe(403);
    expect((await cancel(manager, voucher)).status).toBe(403);
    const vague = await cancel(owner, voucher, { reason: 'other' });
    expect(vague.status).toBe(422);
    expect(vague.body.errors[0].path).toBe('body.note');
    expect((await cancel(owner, voucher, { reason: 'mistake' })).status).toBe(200);
  });

  it('lets only one of a cancel and a redemption at the same moment through', async () => {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const { code, voucher } = await win();
      const [cancelled, redeemed] = await Promise.all([
        cancel(owner, voucher),
        redeem(cashier, a1, code),
      ]);
      const winners = [cancelled.status === 200, redeemed.status === 201].filter(Boolean);
      expect(winners).toHaveLength(1);
      const now = await owner.post(`${tenantPath}/vouchers/find`, { code });
      expect(now.body.status).toBe(cancelled.status === 200 ? 'cancelled' : 'redeemed');
    }
  });

  it('keeps a cancelled voucher final in the database itself, even for the runtime role', async () => {
    const { voucher } = await win();
    await cancel(owner, voucher);
    const used = await win();
    await redeem(cashier, a1, used.code);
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
    await denied((tx) =>
      tx
        .update(issuedRewards)
        .set({ status: 'issued', cancelledAt: null, cancelledByUserId: null, cancelReason: null })
        .where(eq(issuedRewards.id, voucher.id)),
    );
    await denied((tx) =>
      tx
        .update(issuedRewards)
        .set({ status: 'cancelled', redeemedAt: null, cancelledAt: new Date() })
        .where(eq(issuedRewards.id, used.voucher.id)),
    );
  });
});

describe('rewards report', () => {
  it("counts the vouchers won in the period by branch, each on its branch's own days", async () => {
    const reportSpin = await liveCampaign('Report Spin', 'Free vada', a1);
    const today = branchDay();
    const yesterday = branchDay(-1);
    const used = await win(reportSpin);
    const gone = await win(reportSpin);
    await win(reportSpin);
    await redeem(cashier, a1, used.code);
    await cancel(owner, gone.voucher, { reason: 'customer_request' });
    // Undone: redeemed, then reversed by the manager (self-approved), so open again.
    const undo = await win(reportSpin);
    const redemption = (await redeem(managerAtCounter, a1, undo.code)).body as { id: string };
    const voided = await managerAtCounter.post(
      `${counter(a1)}/redemptions/${redemption.id}/void-requests`,
      { reason: 'Scanned the wrong phone' },
      { 'Idempotency-Key': idempotencyKey() },
    );
    expect(voided.body.status).toBe('approved');
    // Won at 23:30 yesterday, branch time: counted yesterday, not today.
    const late = await win(reportSpin);
    await admin.query(
      `update issued_rewards set created_at = ($2::date::timestamp + interval '23 hours 30 minutes') at time zone 'Asia/Kolkata'
       where id = $1`,
      [late.voucher.id, yesterday],
    );

    const todays = await report(
      owner,
      `from=${today}&to=${today}&campaignId=${reportSpin.campaignId}`,
    );
    expect(todays.status).toBe(200);
    const body = todays.body as Report;
    expect(body.totals).toEqual({
      won: 4,
      redeemed: 1,
      open: 2,
      expired: 0,
      cancelled: 1,
      undone: 1,
    });
    expect(body.byBranch).toEqual([{ location: { id: a1, name: 'Alpha One' }, ...body.totals }]);
    expect(body.demoVouchers).toBe(4);
    // The filter's choices: every campaign with vouchers that day, not only the one asked for.
    expect(body.campaigns).toContainEqual({ id: reportSpin.campaignId, name: 'Report Spin' });
    expect(body.campaigns).toContainEqual({ id: coffee.campaignId, name: 'Margazhi Spin' });
    const both = (
      await report(owner, `from=${yesterday}&to=${today}&campaignId=${reportSpin.campaignId}`)
    ).body as Report;
    expect(both.totals.won).toBe(5);
    const before = (
      await report(owner, `from=${yesterday}&to=${yesterday}&campaignId=${reportSpin.campaignId}`)
    ).body as Report;
    expect(before.totals).toMatchObject({ won: 1, open: 1 });
  });

  it('shows branch-limited members their branches only, and checks the dates', async () => {
    const today = branchDay();
    const all = (await report(owner, `from=${today}&to=${today}`)).body as Report;
    expect(all.byBranch.map((branch) => branch.location.id).sort()).toEqual([a1, a2].sort());
    const mine = (await report(manager, `from=${today}&to=${today}`)).body as Report;
    expect(mine.byBranch.map((branch) => branch.location.id)).toEqual([a1]);
    // The filter offers every campaign with vouchers that day, whatever campaign was asked for.
    expect(all.campaigns.map((campaign) => campaign.name)).toContain('Pollachi Spin');
    expect(mine.campaigns.map((campaign) => campaign.name)).not.toContain('Pollachi Spin');
    expect(mine.totals.won).toBe(all.byBranch.find((b) => b.location.id === a1)?.won);

    const backwards = await report(owner, `from=${today}&to=${branchDay(-1)}`);
    expect(backwards.status).toBe(422);
    const tooLong = await report(owner, `from=${branchDay(-400)}&to=${today}`);
    expect(tooLong.status).toBe(422);
    expect((await report(owner, `from=yesterday&to=${today}`)).status).toBe(422);
    expect((await report(cashier, `from=${today}&to=${today}`)).status).toBe(403);
  });
});

describe('downloads for the accounts', () => {
  it('lists the period’s redemptions with undone ones marked, and the vouchers won, page by page', async () => {
    const exportSpin = await liveCampaign('Export Spin', 'Free payasam', a1);
    const today = branchDay();
    const range = { from: today, to: today, campaignId: exportSpin.campaignId };
    const download = (browser: Browser, kind: 'redemptions' | 'vouchers', extra: object = {}) =>
      browser.post(`${tenantPath}/reports/rewards/${kind}/export`, { ...range, ...extra });
    const kept = await win(exportSpin);
    const undone = await win(exportSpin);
    const open = await win(exportSpin);
    await redeem(cashier, a1, kept.code);
    const second = (await redeem(cashier, a1, undone.code)).body as { id: string };
    const request = await cashier.post(
      `${counter(a1)}/redemptions/${second.id}/void-requests`,
      { reason: 'Typed the wrong code' },
      { 'Idempotency-Key': idempotencyKey() },
    );
    const approved = await finance.post(
      `${counter(a1)}/void-requests/${request.body.id as string}/approve`,
      {},
      { 'If-Match': `"${request.body.version as number}"` },
    );
    expect(approved.status).toBe(200);

    const redemptions = await download(finance, 'redemptions');
    if (redemptions.status !== 200) console.error('DEBUG', JSON.stringify(redemptions.body));
    expect(redemptions.status).toBe(200);
    expect(redemptions.body.items).toHaveLength(2);
    expect(redemptions.body.items[0]).toMatchObject({
      status: 'completed',
      undo: null,
      prizeName: 'Free payasam',
      campaignName: 'Export Spin',
      redeemedBy: { name: 'Alpha Cashier' },
      location: { id: a1, name: 'Alpha One', timeZone: 'Asia/Kolkata' },
      voucher: { id: kept.voucher.id, location: { id: a1 } },
    });
    expect(redemptions.body.items[1]).toMatchObject({
      id: second.id,
      status: 'voided',
      undo: {
        reason: 'Typed the wrong code',
        requestedBy: { name: 'Alpha Cashier' },
        approvedBy: { name: 'Alpha Finance' },
      },
    });

    const vouchers = await download(finance, 'vouchers');
    expect((vouchers.body.items as TenantVoucher[]).map((v) => [v.id, v.status])).toEqual([
      [kept.voucher.id, 'redeemed'],
      [undone.voucher.id, 'issued'],
      [open.voucher.id, 'issued'],
    ]);
    const page1 = await download(finance, 'vouchers', { limit: 2 });
    const page2 = await download(finance, 'vouchers', {
      limit: 2,
      cursor: page1.body.nextCursor as string,
    });
    expect((page2.body.items as TenantVoucher[]).map((v) => v.id)).toEqual([open.voucher.id]);
    expect(page2.body.nextCursor).toBeNull();

    // Finance, owners and admins only; each download's first page is audited.
    expect((await download(manager, 'vouchers')).status).toBe(403);
    expect((await download(marketer, 'redemptions')).status).toBe(403);
    expect((await download(finance, 'vouchers', { to: branchDay(-1) })).status).toBe(422);
    const exported = await withContext(h.db, { tenantId: world.tenantA.id, userId: null }, (tx) =>
      tx
        .select({ metadata: auditEvents.metadata })
        .from(auditEvents)
        .where(
          and(
            eq(auditEvents.tenantId, world.tenantA.id),
            eq(auditEvents.action, 'rewards.exported'),
          ),
        ),
    );
    const kinds = exported
      .filter(
        (row) => (row.metadata as { campaignId?: string }).campaignId === exportSpin.campaignId,
      )
      .map((row) => (row.metadata as { kind: string }).kind)
      .sort();
    expect(kinds).toEqual(['redemptions', 'vouchers', 'vouchers']);
  });

  it('lists decided undo requests for the dashboard', async () => {
    const decided = await finance.get(`${tenantPath}/void-requests?status=decided&limit=100`);
    expect(decided.status).toBe(200);
    const statuses = new Set((decided.body.items as { status: string }[]).map((i) => i.status));
    expect(statuses.size).toBeGreaterThan(0);
    expect([...statuses].every((status) => status === 'approved' || status === 'rejected')).toBe(
      true,
    );
  });
});
