/**
 * QB-111 (M07): the prize budget and its ledger. With a budget, a play whose prize would take the
 * spend over it gets the declared "no prize" result instead, exactly as when stock runs out; every
 * voucher with a cost has one ledger entry, so the spend always reconciles with the vouchers. Also
 * the plan's acceptance test for stock: 100 parallel plays on the last unit issue exactly one.
 */
import { issuedRewards, prizeBudgetEntries, withContext } from '@qbuzz/db';
import { and, eq } from 'drizzle-orm';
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
import { CUSTOMER_ORIGIN, Device } from './helpers/play.js';

interface Budget {
  currency: string;
  totalMinor: number;
  spentMinor: number;
  remainingMinor: number;
}
interface CampaignBody {
  id: string;
  version: number;
  budget: Budget | null;
  prizes: { stockRemaining: number; unitCostMinor: number | null }[];
  stats: { plays: number; wins: number };
}

let h: Harness;
let world: World;
let owner: Browser;
let base: string;

beforeAll(async () => {
  h = await startHarness({ APP_ORIGINS: `http://localhost:3001,${CUSTOMER_ORIGIN}` });
  world = await seedWorld(h.db);
  owner = await signIn(h.server, 'owner@alpha.test', 'dashboard');
  base = `/v1/tenants/${world.tenantA.id}/campaigns`;
});

afterAll(async () => {
  await h.close();
});

/** A Scratch & Win card where every play draws the dessert; with no stock or budget left, no prize. */
function card(
  name: string,
  options: { stock?: number; unitCostMinor?: number | null; budgetMinor?: number | null } = {},
) {
  return {
    name,
    locationId: world.tenantA.locationA1,
    gameType: 'scratch-win',
    ...(options.budgetMinor === undefined ? {} : { prizeBudgetMinor: options.budgetMinor }),
    scratchWin: {
      results: [
        {
          id: 'win',
          label: 'Free dessert',
          accessibleLabel: 'You won Free dessert',
          weightBasisPoints: 10_000,
          prize: {
            name: 'Free dessert',
            stock: options.stock ?? 50,
            ...(options.unitCostMinor === undefined
              ? {}
              : { unitCostMinor: options.unitCostMinor }),
          },
        },
        {
          id: 'none',
          label: 'Better luck next time',
          accessibleLabel: 'Better luck next time: no prize this time',
          weightBasisPoints: 0,
          prize: null,
        },
      ],
      fallbackResultId: 'none',
    },
  };
}

async function draft(body: object) {
  const created = await owner.post(base, body, { 'Idempotency-Key': idempotencyKey() });
  return created;
}

async function live(body: object) {
  const created = await draft(body);
  expect(created.status).toBe(201);
  const campaign = created.body as CampaignBody;
  const published = await owner.post(
    `${base}/${campaign.id}/status`,
    { action: 'publish' },
    { 'If-Match': `"${campaign.version}"` },
  );
  expect(published.status).toBe(200);
  const qr = await owner.post(
    `${base}/${campaign.id}/qr-codes`,
    { label: 'Billing counter' },
    { 'Idempotency-Key': idempotencyKey() },
  );
  expect(qr.status).toBe(201);
  return { id: campaign.id, code: (qr.body as { code: string }).code };
}

/** Phones that have opened the page and started today's session, ready to play at once. */
async function readyPhones(code: string, count: number) {
  const phones: { phone: Device; sessionId: string }[] = [];
  for (let index = 0; index < count; index += 1) {
    const phone = new Device(h.server);
    await phone.view(code);
    const started = await phone.start(code);
    expect(started.status).toBe(201);
    phones.push({ phone, sessionId: (started.body as { sessionId: string }).sessionId });
  }
  return phones;
}

async function playAll(code: string, phones: { phone: Device; sessionId: string }[]) {
  const results = await Promise.all(
    phones.map(({ phone, sessionId }) => phone.complete(code, sessionId)),
  );
  expect(results.every((result) => result.status === 200)).toBe(true);
  return results.map((result) => result.body as { isPrize: boolean; resultId: string });
}

async function campaign(id: string): Promise<CampaignBody> {
  const response = await owner.get(`${base}/${id}`);
  expect(response.status).toBe(200);
  return response.body as CampaignBody;
}

function ledger(campaignId: string) {
  return withContext(h.db, { tenantId: world.tenantA.id, userId: null }, (tx) =>
    tx
      .select()
      .from(prizeBudgetEntries)
      .where(
        and(
          eq(prizeBudgetEntries.tenantId, world.tenantA.id),
          eq(prizeBudgetEntries.campaignId, campaignId),
        ),
      ),
  );
}

function errorsOf(body: unknown) {
  return (body as { errors?: { path: string; code: string }[] }).errors ?? [];
}

describe('setting a prize budget', () => {
  it('needs every prize to have a cost that fits in the budget', async () => {
    const noCost = await draft(card('No cost', { budgetMinor: 10_000 }));
    expect(noCost.status).toBe(422);
    expect(errorsOf(noCost.body)).toContainEqual(
      expect.objectContaining({
        path: 'body.scratchWin.results.0.prize.unitCostMinor',
        code: 'prize_cost_required',
      }),
    );

    const tooDear = await draft(card('Too dear', { budgetMinor: 10_000, unitCostMinor: 20_000 }));
    expect(tooDear.status).toBe(422);
    expect(errorsOf(tooDear.body)).toContainEqual(
      expect.objectContaining({
        path: 'body.scratchWin.results.0.prize.unitCostMinor',
        code: 'prize_cost_over_budget',
      }),
    );

    for (const [body, path] of [
      [card('Tiny budget', { budgetMinor: 50, unitCostMinor: 10 }), 'body.prizeBudgetMinor'],
      [
        card('Huge budget', { budgetMinor: 1_000_000_001, unitCostMinor: 10 }),
        'body.prizeBudgetMinor',
      ],
      [
        card('Negative cost', { unitCostMinor: -1 }),
        'body.scratchWin.results.0.prize.unitCostMinor',
      ],
      [
        card('Costly prize', { unitCostMinor: 10_000_001 }),
        'body.scratchWin.results.0.prize.unitCostMinor',
      ],
    ] as const) {
      const refused = await draft(body);
      expect(refused.status, body.name).toBe(422);
      expect(errorsOf(refused.body).map((error) => error.path)).toContain(path);
    }
  });

  it('checks a budget added later against the prizes already set, and can remove it', async () => {
    const created = await draft(card('Budget later', { unitCostMinor: 4_000 }));
    expect(created.status).toBe(201);
    const body = created.body as CampaignBody;
    expect(body.budget).toBeNull();
    expect(body.prizes[0]?.unitCostMinor).toBe(4_000);

    const small = await owner.patch(
      `${base}/${body.id}`,
      { prizeBudgetMinor: 3_000 },
      { 'If-Match': `"${body.version}"` },
    );
    expect(small.status).toBe(422);
    expect(errorsOf(small.body)).toContainEqual(
      expect.objectContaining({ path: 'body.prizeBudgetMinor', code: 'prize_cost_over_budget' }),
    );

    const set = await owner.patch(
      `${base}/${body.id}`,
      { prizeBudgetMinor: 20_000 },
      { 'If-Match': `"${body.version}"` },
    );
    expect(set.status).toBe(200);
    expect((set.body as CampaignBody).budget).toEqual({
      currency: 'INR',
      totalMinor: 20_000,
      spentMinor: 0,
      remainingMinor: 20_000,
    });

    const removed = await owner.patch(
      `${base}/${body.id}`,
      { prizeBudgetMinor: null },
      { 'If-Match': `"${(set.body as CampaignBody).version}"` },
    );
    expect(removed.status).toBe(200);
    expect((removed.body as CampaignBody).budget).toBeNull();

    const uncosted = await draft(card('No costs yet'));
    const plain = uncosted.body as CampaignBody;
    const refused = await owner.patch(
      `${base}/${plain.id}`,
      { prizeBudgetMinor: 20_000 },
      { 'If-Match': `"${plain.version}"` },
    );
    expect(refused.status).toBe(422);
    expect(errorsOf(refused.body)).toContainEqual(
      expect.objectContaining({ path: 'body.prizeBudgetMinor', code: 'prize_cost_required' }),
    );
  });
});

describe('playing with a budget', () => {
  it('gives no prize once the next one would go over the budget', async () => {
    // ₹100 budget, ₹40 a dessert: two can be given, the third would make ₹120.
    const shop = await live(card('Budget dessert', { budgetMinor: 10_000, unitCostMinor: 4_000 }));
    const phones = await readyPhones(shop.code, 3);
    const results: { isPrize: boolean; resultId: string }[] = [];
    for (const { phone, sessionId } of phones) {
      const result = await phone.complete(shop.code, sessionId);
      expect(result.status).toBe(200);
      results.push(result.body as { isPrize: boolean; resultId: string });
    }
    expect(results.map((result) => result.isPrize)).toEqual([true, true, false]);
    expect(results[2]?.resultId).toBe('none');

    const after = await campaign(shop.id);
    expect(after.budget).toEqual({
      currency: 'INR',
      totalMinor: 10_000,
      spentMinor: 8_000,
      remainingMinor: 2_000,
    });
    expect(after.prizes[0]?.stockRemaining).toBe(48);
    expect(after.stats).toEqual({ plays: 3, wins: 2 });

    // The ledger reconciles with the vouchers: one entry each, for the prize's cost.
    const entries = await ledger(shop.id);
    expect(entries.map((entry) => entry.amountMinor)).toEqual([4_000, 4_000]);
    expect(entries.every((entry) => entry.currency === 'INR')).toBe(true);
    const vouchers = await withContext(h.db, { tenantId: world.tenantA.id, userId: null }, (tx) =>
      tx.select().from(issuedRewards).where(eq(issuedRewards.campaignId, shop.id)),
    );
    expect(new Set(entries.map((entry) => entry.issuedRewardId))).toEqual(
      new Set(vouchers.map((voucher) => voucher.id)),
    );
  });

  it('never goes over the budget when many play at the same moment', async () => {
    // ₹120 at ₹40 each: exactly three prizes, however the plays interleave.
    const rush = await live(card('Budget rush', { budgetMinor: 12_000, unitCostMinor: 4_000 }));
    const results = await playAll(rush.code, await readyPhones(rush.code, 30));
    expect(results.filter((result) => result.isPrize)).toHaveLength(3);
    const after = await campaign(rush.id);
    expect(after.budget).toMatchObject({ spentMinor: 12_000, remainingMinor: 0 });
    expect(after.stats).toEqual({ plays: 30, wins: 3 });
    expect(await ledger(rush.id)).toHaveLength(3);
  });

  it('records prize costs without a budget, and then limits prizes by stock only', async () => {
    const shop = await live(card('Costs only', { unitCostMinor: 2_500 }));
    const results = await playAll(shop.code, await readyPhones(shop.code, 4));
    expect(results.every((result) => result.isPrize)).toBe(true);
    expect((await campaign(shop.id)).budget).toBeNull();
    expect((await ledger(shop.id)).map((entry) => entry.amountMinor)).toEqual([
      2_500, 2_500, 2_500, 2_500,
    ]);
  });

  it('keeps a cancelled voucher’s cost spent, as it keeps its stock', async () => {
    const shop = await live(card('Cancel keeps', { budgetMinor: 10_000, unitCostMinor: 4_000 }));
    await playAll(shop.code, await readyPhones(shop.code, 1));
    const listed = await owner.get(
      `/v1/tenants/${world.tenantA.id}/vouchers?campaignId=${shop.id}&limit=10`,
    );
    const [voucher] = (listed.body as { items: { id: string; version: number }[] }).items;
    if (voucher === undefined) throw new Error('No voucher to cancel');
    const cancelled = await owner.post(
      `/v1/tenants/${world.tenantA.id}/vouchers/${voucher.id}/cancel`,
      { reason: 'mistake' },
      { 'If-Match': `"${voucher.version}"` },
    );
    expect(cancelled.status).toBe(200);
    const after = await campaign(shop.id);
    expect(after.budget).toMatchObject({ spentMinor: 4_000, remainingMinor: 6_000 });
    expect(after.prizes[0]?.stockRemaining).toBe(49);
  });

  it('never lets the app change or delete a ledger entry', async () => {
    const context = { tenantId: world.tenantA.id, userId: null };
    await expect(
      withContext(h.db, context, (tx) => tx.update(prizeBudgetEntries).set({ amountMinor: 1 })),
    ).rejects.toThrow();
    await expect(
      withContext(h.db, context, (tx) => tx.delete(prizeBudgetEntries)),
    ).rejects.toThrow();
  });
});

describe('the last unit', () => {
  it('goes to exactly one of 100 phones playing at the same moment', async () => {
    const jackpot = await live(card('Last dessert', { stock: 1 }));
    const results = await playAll(jackpot.code, await readyPhones(jackpot.code, 100));
    expect(results.filter((result) => result.isPrize)).toHaveLength(1);
    expect(results.filter((result) => !result.isPrize).every((r) => r.resultId === 'none')).toBe(
      true,
    );
    const after = await campaign(jackpot.id);
    expect(after.prizes[0]?.stockRemaining).toBe(0);
    expect(after.stats).toEqual({ plays: 100, wins: 1 });
    const vouchers = await withContext(h.db, { tenantId: world.tenantA.id, userId: null }, (tx) =>
      tx.select().from(issuedRewards).where(eq(issuedRewards.campaignId, jackpot.id)),
    );
    expect(vouchers).toHaveLength(1);
  });
});
