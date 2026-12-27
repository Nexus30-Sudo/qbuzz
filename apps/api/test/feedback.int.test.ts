/**
 * QB-115 (M09): private feedback after a game, and the business's feedback inbox. Feedback comes
 * only after the game is played, once per visit, with no customer details. The branch's public
 * review link is the same for every customer, whatever they rated or won, and never earns a prize.
 */
import { randomBytes } from 'node:crypto';
import { feedbackEntries, gameSessions, newId, withContext } from '@qbuzz/db';
import { insertMembership, insertUser } from '@qbuzz/db/testing';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  idempotencyKey,
  seedWorld,
  signIn,
  startHarness,
  TEST_PASSWORD,
  type Browser,
  type Harness,
  type World,
} from './helpers/harness.js';
import { CUSTOMER_ORIGIN, Device } from './helpers/play.js';

interface Feedback {
  rating: number;
  recommend: number | null;
  comment: string | null;
  createdAt: string;
}
interface Entry extends Omit<Feedback, 'createdAt'> {
  id: string;
  campaignId: string;
  campaignName: string;
  gameType: string;
  locationId: string;
  locationName: string;
  createdAt: string;
}
interface Summary {
  period: string;
  count: number;
  averageRating: number | null;
  ratings: number[];
  recommend: {
    answered: number;
    promoters: number;
    passives: number;
    detractors: number;
    score: number | null;
  };
  withComment: number;
  campaigns: { id: string; name: string }[];
}
interface View {
  location: { name: string; timeZone: string; reviewUrl: string | null };
  play: { sessionId: string; feedback: Feedback | null } | null;
}

const REVIEW_LINK = 'https://reviews.example.com/alpha-one';

let h: Harness;
let world: World;
let owner: Browser;
let manager: Browser;
let finance: Browser;
let ownerB: Browser;
let tenantPath: string;

beforeAll(async () => {
  h = await startHarness({ APP_ORIGINS: `http://localhost:3001,${CUSTOMER_ORIGIN}` });
  world = await seedWorld(h.db);
  const user = (email: string, name: string) =>
    insertUser(h.db, { email, displayName: name, password: TEST_PASSWORD }).then((u) => u.id);
  // A manager who looks after the second branch only.
  await insertMembership(h.db, world.tenantA.id, {
    userId: await user('manager@alpha.test', 'Alpha Manager'),
    role: 'branch_manager',
    locationIds: [world.tenantA.locationA2],
  });
  await insertMembership(h.db, world.tenantA.id, {
    userId: await user('finance@alpha.test', 'Alpha Finance'),
    role: 'finance',
    allLocations: true,
  });
  owner = await signIn(h.server, 'owner@alpha.test', 'dashboard');
  manager = await signIn(h.server, 'manager@alpha.test', 'dashboard');
  finance = await signIn(h.server, 'finance@alpha.test', 'dashboard');
  ownerB = await signIn(h.server, 'owner@beta.test', 'dashboard');
  tenantPath = `/v1/tenants/${world.tenantA.id}`;
});

afterAll(async () => {
  await h.close();
});

/** A live Scratch & Win card at one branch. `stock` desserts can be won; after that, no prize. */
async function liveCampaign(name: string, locationId: string, stock = 50) {
  const base = `${tenantPath}/campaigns`;
  const created = await owner.post(
    base,
    {
      name,
      locationId,
      gameType: 'scratch-win',
      scratchWin: {
        results: [
          {
            id: 'win',
            label: 'Free dessert',
            accessibleLabel: 'You won Free dessert',
            weightBasisPoints: 10_000,
            prize: { name: 'Free dessert', stock },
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
    { label: 'Billing counter' },
    { 'Idempotency-Key': idempotencyKey() },
  );
  expect(qr.status).toBe(201);
  return { id: campaign.id, code: (qr.body as { code: string }).code };
}

/** A new phone that has opened the page and started today's session. */
async function phoneWithSession(code: string) {
  const phone = new Device(h.server);
  await phone.view(code);
  const started = await phone.start(code);
  expect(started.status).toBe(201);
  return { phone, sessionId: (started.body as { sessionId: string }).sessionId };
}

/** A phone that has played: the card is scratched and the result is known. */
async function playedPhone(code: string) {
  const played = await phoneWithSession(code);
  const completed = await played.phone.complete(code, played.sessionId);
  expect(completed.status).toBe(200);
  return { ...played, outcome: completed.body as { isPrize: boolean } };
}

function leaveFeedback(phone: Device, code: string, sessionId: string, body: object) {
  return phone.feedback(code, sessionId, body);
}

async function locationVersion(locationId: string): Promise<number> {
  const response = await owner.get(`${tenantPath}/locations/${locationId}`);
  expect(response.status).toBe(200);
  return (response.body as { version: number }).version;
}

async function setReviewLink(locationId: string, reviewUrl: string | null) {
  return owner.patch(
    `${tenantPath}/locations/${locationId}`,
    { reviewUrl },
    { 'If-Match': `"${await locationVersion(locationId)}"` },
  );
}

function errorsOf(body: unknown) {
  return (body as { errors?: { path: string; code: string }[] }).errors ?? [];
}

describe('the branch review link', () => {
  it('is set, changed and cleared on the branch, and must be a full https address', async () => {
    const set = await setReviewLink(world.tenantA.locationA1, REVIEW_LINK);
    expect(set.status).toBe(200);
    expect(set.body).toMatchObject({ reviewUrl: REVIEW_LINK });

    for (const bad of [
      'http://reviews.example.com/a1',
      'javascript:alert(1)',
      'reviews.example.com',
    ]) {
      const refused = await setReviewLink(world.tenantA.locationA1, bad);
      expect(refused.status, bad).toBe(422);
      expect(errorsOf(refused.body).map((error) => error.path)).toContain('body.reviewUrl');
    }
    const tooLong = await setReviewLink(
      world.tenantA.locationA1,
      `https://reviews.example.com/${'a'.repeat(480)}`,
    );
    expect(tooLong.status).toBe(422);

    const cleared = await setReviewLink(world.tenantA.locationA1, null);
    expect(cleared.status).toBe(200);
    expect(cleared.body).toMatchObject({ reviewUrl: null });
    expect((await setReviewLink(world.tenantA.locationA1, REVIEW_LINK)).status).toBe(200);
  });

  it('can be given when a branch is added, and is empty otherwise', async () => {
    const withLink = await owner.post(
      `${tenantPath}/locations`,
      {
        code: 'RV1',
        name: 'Review Branch',
        timezone: 'Asia/Kolkata',
        reviewUrl: 'https://reviews.example.com/rv1',
      },
      { 'Idempotency-Key': idempotencyKey() },
    );
    expect(withLink.status).toBe(201);
    expect(withLink.body).toMatchObject({ reviewUrl: 'https://reviews.example.com/rv1' });
    const without = await owner.post(
      `${tenantPath}/locations`,
      { code: 'RV2', name: 'Plain Branch', timezone: 'Asia/Kolkata' },
      { 'Idempotency-Key': idempotencyKey() },
    );
    expect(without.body).toMatchObject({ reviewUrl: null });
  });
});

describe('leaving feedback after a game', () => {
  let code: string;

  beforeAll(async () => {
    await setReviewLink(world.tenantA.locationA1, REVIEW_LINK);
    // One dessert: the first phone wins it, the next ones get no prize.
    code = (await liveCampaign('Feedback Scratch', world.tenantA.locationA1, 1)).code;
  });

  it('asks the customer to play first', async () => {
    const { phone, sessionId } = await phoneWithSession(code);
    const early = await leaveFeedback(phone, code, sessionId, { rating: 5 });
    expect(early.status).toBe(409);
    expect(early.body).toMatchObject({ code: 'play_first' });
  });

  it('stores one entry per visit, trimmed, and a retry gets what was stored', async () => {
    const { phone, sessionId } = await playedPhone(code);
    const sent = await leaveFeedback(phone, code, sessionId, {
      rating: 4,
      recommend: 9,
      comment: '  Lovely filter coffee  ',
    });
    expect(sent.status).toBe(200);
    expect(sent.body).toMatchObject({ rating: 4, recommend: 9, comment: 'Lovely filter coffee' });
    // Only what the customer said comes back: no prize, link or customer details.
    expect(Object.keys(sent.body as object).sort()).toEqual([
      'comment',
      'createdAt',
      'rating',
      'recommend',
    ]);

    const again = await leaveFeedback(phone, code, sessionId, { rating: 1, comment: 'Changed' });
    expect(again.status).toBe(200);
    expect(again.body).toEqual(sent.body);

    const stored = await withContext(h.db, { tenantId: world.tenantA.id, userId: null }, (tx) =>
      tx.select().from(feedbackEntries).where(eq(feedbackEntries.sessionId, sessionId)),
    );
    expect(stored).toHaveLength(1);

    // After a reload the page knows feedback was given.
    const view = (await phone.view(code)).body as View;
    expect(view.play?.feedback).toEqual(sent.body);
  });

  it('keeps an empty comment and a skipped question empty', async () => {
    const { phone, sessionId } = await playedPhone(code);
    const sent = await leaveFeedback(phone, code, sessionId, { rating: 3, comment: '   ' });
    expect(sent.status).toBe(200);
    expect(sent.body).toMatchObject({ rating: 3, recommend: null, comment: null });
  });

  it('says exactly what is wrong with the answers', async () => {
    const { phone, sessionId } = await playedPhone(code);
    const cases: [object, string][] = [
      [{}, 'body.rating'],
      [{ rating: 0 }, 'body.rating'],
      [{ rating: 6 }, 'body.rating'],
      [{ rating: 3.5 }, 'body.rating'],
      [{ rating: 4, recommend: 11 }, 'body.recommend'],
      [{ rating: 4, recommend: -1 }, 'body.recommend'],
      [{ rating: 4, comment: 'x'.repeat(501) }, 'body.comment'],
    ];
    for (const [body, path] of cases) {
      const refused = await leaveFeedback(phone, code, sessionId, body);
      expect(refused.status, JSON.stringify(body)).toBe(422);
      expect(errorsOf(refused.body).map((error) => error.path)).toContain(path);
    }
    // Nothing was stored by the refused tries.
    const view = (await phone.view(code)).body as View;
    expect(view.play?.feedback).toBeNull();
  });

  it('accepts feedback only from the phone that played', async () => {
    const { sessionId } = await playedPhone(code);
    const stranger = new Device(h.server);
    await stranger.view(code);
    const refused = await leaveFeedback(stranger, code, sessionId, { rating: 1 });
    expect(refused.status).toBe(404);
    const unknown = await leaveFeedback(stranger, code, newId(), { rating: 1 });
    expect(unknown.status).toBe(404);
  });

  it('shows every customer the same review link, whatever they won or rated', async () => {
    const fresh = new Device(h.server);
    const before = (await fresh.view(code)).body as View;
    expect(before.location.reviewUrl).toBe(REVIEW_LINK);

    // A separate card with stock, so one phone surely wins and the other surely does not.
    const second = await liveCampaign('Second Scratch', world.tenantA.locationA1, 1);
    const winner = await playedPhone(second.code);
    const loser = await playedPhone(second.code);
    expect(winner.outcome.isPrize).toBe(true);
    expect(loser.outcome.isPrize).toBe(false);
    await leaveFeedback(winner.phone, second.code, winner.sessionId, { rating: 5 });
    await leaveFeedback(loser.phone, second.code, loser.sessionId, { rating: 1 });

    for (const phone of [winner.phone, loser.phone]) {
      const view = (await phone.view(second.code)).body as View;
      expect(view.location.reviewUrl).toBe(REVIEW_LINK);
    }
  });
});

describe('the feedback inbox', () => {
  let shop: { id: string; code: string };
  let other: { id: string; code: string };

  beforeAll(async () => {
    shop = await liveCampaign('Inbox Scratch', world.tenantA.locationA1);
    other = await liveCampaign('Branch Two Scratch', world.tenantA.locationA2);
    const answers = [
      { rating: 5, recommend: 10, comment: 'Quick billing' },
      { rating: 5, recommend: 9 },
      { rating: 4 },
      { rating: 1, recommend: 2, comment: 'Long queue at the counter' },
    ];
    for (const answer of answers) {
      const { phone, sessionId } = await playedPhone(shop.code);
      expect((await leaveFeedback(phone, shop.code, sessionId, answer)).status).toBe(200);
    }
    const { phone, sessionId } = await playedPhone(other.code);
    await leaveFeedback(phone, other.code, sessionId, { rating: 2, comment: 'Parking was full' });
  });

  it('lists feedback newest first with the campaign and branch names', async () => {
    const response = await owner.get(`${tenantPath}/feedback?campaignId=${shop.id}`);
    expect(response.status).toBe(200);
    const items = (response.body as { items: Entry[] }).items;
    expect(items.map((item) => item.rating)).toEqual([1, 4, 5, 5]);
    expect(items[0]).toMatchObject({
      campaignId: shop.id,
      campaignName: 'Inbox Scratch',
      gameType: 'scratch-win',
      locationId: world.tenantA.locationA1,
      locationName: 'Alpha One',
      recommend: 2,
      comment: 'Long queue at the counter',
    });
  });

  it('filters by stars, comments and branch, and pages without repeats', async () => {
    const ones = await owner.get(`${tenantPath}/feedback?campaignId=${shop.id}&rating=1`);
    expect((ones.body as { items: Entry[] }).items.map((item) => item.rating)).toEqual([1]);

    const commented = await owner.get(
      `${tenantPath}/feedback?campaignId=${shop.id}&withComment=true`,
    );
    expect((commented.body as { items: Entry[] }).items.map((item) => item.comment)).toEqual([
      'Long queue at the counter',
      'Quick billing',
    ]);

    const branchTwo = await owner.get(
      `${tenantPath}/feedback?locationId=${world.tenantA.locationA2}`,
    );
    const branchItems = (branchTwo.body as { items: Entry[] }).items;
    expect(branchItems.map((item) => item.comment)).toEqual(['Parking was full']);

    const first = await owner.get(`${tenantPath}/feedback?campaignId=${shop.id}&limit=3`);
    const page1 = first.body as { items: Entry[]; nextCursor: string | null };
    expect(page1.items).toHaveLength(3);
    expect(page1.nextCursor).not.toBeNull();
    const rest = await owner.get(
      `${tenantPath}/feedback?campaignId=${shop.id}&limit=3&cursor=${page1.nextCursor}`,
    );
    const page2 = rest.body as { items: Entry[]; nextCursor: string | null };
    expect(page2.items).toHaveLength(1);
    expect(page2.nextCursor).toBeNull();
    const ids = [...page1.items, ...page2.items].map((item) => item.id);
    expect(new Set(ids).size).toBe(4);

    expect((await owner.get(`${tenantPath}/feedback?rating=9`)).status).toBe(422);
    expect((await owner.get(`${tenantPath}/feedback?period=1y`)).status).toBe(422);
    expect((await owner.get(`${tenantPath}/feedback?cursor=nonsense`)).status).toBe(400);
  });

  it('sums up stars, the recommend score and comments', async () => {
    const response = await owner.get(`${tenantPath}/feedback/summary?campaignId=${shop.id}`);
    expect(response.status).toBe(200);
    const { campaigns, ...summary } = response.body as Summary;
    expect(summary).toEqual({
      period: '30d',
      count: 4,
      // (5 + 5 + 4 + 1) / 4 = 3.75, shown to one decimal.
      averageRating: 3.8,
      ratings: [1, 0, 0, 1, 2],
      // Two of three would recommend (9-10), one would not (0-6): 67% - 33% = 33.
      recommend: { answered: 3, promoters: 2, passives: 0, detractors: 1, score: 33 },
      withComment: 2,
    } satisfies Omit<Summary, 'campaigns'>);
    // The campaign filter's choices: every campaign with feedback, whichever one is chosen.
    expect(campaigns).toEqual(
      expect.arrayContaining([
        { id: shop.id, name: 'Inbox Scratch' },
        { id: other.id, name: 'Branch Two Scratch' },
      ]),
    );
    const names = campaigns.map((campaign) => campaign.name);
    expect(names).toEqual([...names].sort());

    const empty = await owner.get(`${tenantPath}/feedback/summary?campaignId=${newId()}`);
    const { campaigns: still, ...none } = empty.body as Summary;
    expect(none).toEqual({
      period: '30d',
      count: 0,
      averageRating: null,
      ratings: [0, 0, 0, 0, 0],
      recommend: { answered: 0, promoters: 0, passives: 0, detractors: 0, score: null },
      withComment: 0,
    } satisfies Omit<Summary, 'campaigns'>);
    expect(still).toEqual(campaigns);
  });

  it('counts only the chosen period', async () => {
    // Feedback from 40 days ago, written straight to the database.
    const longAgo = new Date(Date.now() - 40 * 86_400_000);
    await withContext(h.db, { tenantId: world.tenantA.id, userId: null }, async (tx) => {
      const [session] = await tx
        .select()
        .from(gameSessions)
        .where(eq(gameSessions.campaignId, shop.id))
        .limit(1);
      if (session === undefined) throw new Error('No session to copy');
      const oldSession = newId();
      await tx.insert(gameSessions).values({
        ...session,
        id: oldSession,
        deviceHash: randomBytes(32),
        playDate: longAgo.toISOString().slice(0, 10),
        status: 'completed',
        createdAt: longAgo,
        completedAt: longAgo,
      });
      await tx.insert(feedbackEntries).values({
        id: newId(),
        tenantId: world.tenantA.id,
        sessionId: oldSession,
        campaignId: shop.id,
        locationId: session.locationId,
        rating: 2,
        createdAt: longAgo,
      });
    });
    const recent = await owner.get(`${tenantPath}/feedback/summary?campaignId=${shop.id}`);
    expect((recent.body as Summary).count).toBe(4);
    const quarter = await owner.get(
      `${tenantPath}/feedback/summary?campaignId=${shop.id}&period=90d`,
    );
    expect(quarter.body).toMatchObject({ period: '90d', count: 5, ratings: [1, 1, 0, 1, 2] });
    const week = await owner.get(`${tenantPath}/feedback?campaignId=${shop.id}&period=7d`);
    expect((week.body as { items: Entry[] }).items).toHaveLength(4);
    const ever = await owner.get(`${tenantPath}/feedback?campaignId=${shop.id}&period=all`);
    expect((ever.body as { items: Entry[] }).items).toHaveLength(5);
  });

  it('shows a branch manager only their own branches', async () => {
    const mine = await manager.get(`${tenantPath}/feedback?period=all`);
    expect(mine.status).toBe(200);
    expect((mine.body as { items: Entry[] }).items.map((item) => item.locationId)).toEqual([
      world.tenantA.locationA2,
    ]);
    const summary = await manager.get(`${tenantPath}/feedback/summary?period=all`);
    expect(summary.body).toMatchObject({
      count: 1,
      ratings: [0, 1, 0, 0, 0],
      campaigns: [{ id: other.id, name: 'Branch Two Scratch' }],
    });
    const elsewhere = await manager.get(
      `${tenantPath}/feedback?locationId=${world.tenantA.locationA1}`,
    );
    expect(elsewhere.status).toBe(404);
  });

  it('is closed to roles without feedback access and to other businesses', async () => {
    expect((await finance.get(`${tenantPath}/feedback`)).status).toBe(403);
    expect((await finance.get(`${tenantPath}/feedback/summary`)).status).toBe(403);
    expect((await ownerB.get(`${tenantPath}/feedback`)).status).toBe(404);
    const own = await ownerB.get(`/v1/tenants/${world.tenantB.id}/feedback?period=all`);
    expect(own.status).toBe(200);
    expect((own.body as { items: Entry[] }).items).toEqual([]);
  });

  it('never lets the app change or delete what a customer said', async () => {
    const context = { tenantId: world.tenantA.id, userId: null };
    await expect(
      withContext(h.db, context, (tx) => tx.update(feedbackEntries).set({ rating: 5 })),
    ).rejects.toThrow();
    await expect(withContext(h.db, context, (tx) => tx.delete(feedbackEntries))).rejects.toThrow();
    const response = await owner.get(`${tenantPath}/feedback/summary?campaignId=${shop.id}`);
    expect((response.body as Summary).ratings).toEqual([1, 0, 0, 1, 2]);
  });
});
