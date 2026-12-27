/**
 * Sprint 3 (QB-114): Scratch & Win (G02) and Mystery Box (G04) on the same server rules as the
 * wheel: settings checked on save, odds and labels shown without prize ids, the outcome decided
 * once on the server, a voucher issued with it, and stock that never oversells. Which box is opened
 * never changes the outcome.
 */
import { auditEvents, gameOutcomes, issuedRewards, withContext } from '@qbuzz/db';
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

type GameType = 'scratch-win' | 'mystery-box';
const FIELD = { 'scratch-win': 'scratchWin', 'mystery-box': 'mysteryBox' } as const;

interface Result {
  id: string;
  label: string;
  accessibleLabel: string;
  weightBasisPoints: number;
  prize: { name: string; stock: number } | null;
}
interface Settings {
  results: Result[];
  fallbackResultId: string;
  revealPercent?: number;
  boxCount?: number;
}
interface GameBody {
  results: { id: string; prizeId: string | null; weightBasisPoints: number }[];
  fallbackResultId: string;
  revealPercent?: number;
  boxCount?: number;
}
interface CampaignBody {
  id: string;
  version: number;
  gameType: string;
  scratchWin?: GameBody;
  mysteryBox?: GameBody;
  spinWin?: unknown;
  prizes: { id: string; name: string; stockTotal: number; stockRemaining: number }[];
  stats: { plays: number; wins: number };
}
interface Outcome {
  resultId: string;
  resultIndex: number;
  choice: number | null;
  isPrize: boolean;
  prizeName: string | null;
  demo: boolean;
  voucher: { status: string; prizeName: string; demo: boolean } | null;
}

const result = (
  id: string,
  weightBasisPoints: number,
  prize: Result['prize'],
  label = id,
): Result => ({
  id,
  label,
  accessibleLabel: prize === null ? `${label}: no prize this time` : `You won ${prize.name}`,
  weightBasisPoints,
  prize,
});

/** A typical card: half the plays win something. */
function cafeResults(): Settings {
  return {
    results: [
      result('coffee', 2000, { name: 'Free filter coffee', stock: 20 }),
      result('ten-off', 3000, { name: '10% off your bill', stock: 50 }),
      result('none', 5000, null, 'Better luck next time'),
    ],
    fallbackResultId: 'none',
  };
}

/** Every play draws the prize; `stock` units exist. */
function sureWin(stock: number): Settings {
  return {
    results: [result('win', 10_000, { name: 'Free dessert', stock }), result('none', 0, null)],
    fallbackResultId: 'none',
  };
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

function create(gameType: GameType, settings: object, extra: object = {}) {
  return owner.post(
    base,
    {
      name: gameType === 'scratch-win' ? 'Diwali Scratch' : 'Weekend Mystery Box',
      locationId: world.tenantA.locationA1,
      gameType,
      [FIELD[gameType]]: settings,
      ...extra,
    },
    { 'Idempotency-Key': idempotencyKey() },
  );
}

async function liveCampaign(gameType: GameType, settings: Settings) {
  const created = await create(gameType, settings);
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
  return { campaign: published.body as CampaignBody, code: (qr.body as { code: string }).code };
}

/** A new phone that has opened the page and started today's session. */
async function phoneWithSession(code: string) {
  const phone = new Device(h.server);
  await phone.view(code);
  const session = (await phone.start(code)).body as { sessionId: string };
  return { phone, sessionId: session.sessionId };
}

function errorsOf(body: unknown) {
  return (body as { errors?: { path: string; code: string }[] }).errors ?? [];
}

describe('saving the new games', () => {
  it('stores a Scratch & Win card with its prizes, the default reveal, and an audit entry', async () => {
    const created = await create('scratch-win', cafeResults());
    expect(created.status).toBe(201);
    const campaign = created.body as CampaignBody;
    expect(campaign.gameType).toBe('scratch-win');
    expect(campaign.spinWin).toBeUndefined();
    expect(campaign.scratchWin?.revealPercent).toBe(60);
    expect(campaign.scratchWin?.fallbackResultId).toBe('none');
    const coffee = campaign.scratchWin?.results.find((item) => item.id === 'coffee');
    expect(campaign.prizes.find((prize) => prize.id === coffee?.prizeId)).toMatchObject({
      name: 'Free filter coffee',
      stockTotal: 20,
      stockRemaining: 20,
    });
    expect(campaign.scratchWin?.results.find((item) => item.id === 'none')?.prizeId).toBeNull();

    const audit = await withContext(h.db, { tenantId: world.tenantA.id, userId: null }, (tx) =>
      tx
        .select()
        .from(auditEvents)
        .where(
          and(eq(auditEvents.action, 'campaign.created'), eq(auditEvents.targetId, campaign.id)),
        ),
    );
    expect(audit[0]?.metadata).toEqual({ gameType: 'scratch-win', results: 3 });
  });

  it('stores a Mystery Box with four boxes unless told otherwise', async () => {
    const plain = (await create('mystery-box', cafeResults())).body as CampaignBody;
    expect(plain.gameType).toBe('mystery-box');
    expect(plain.mysteryBox?.boxCount).toBe(4);
    const six = await create('mystery-box', { ...cafeResults(), boxCount: 6 });
    expect((six.body as CampaignBody).mysteryBox?.boxCount).toBe(6);
  });

  it('says exactly what is wrong with the settings', async () => {
    const odds = await create('scratch-win', {
      ...cafeResults(),
      results: cafeResults().results.map((item) => ({ ...item, weightBasisPoints: 1000 })),
    });
    expect(odds.status).toBe(422);
    expect(errorsOf(odds.body)).toContainEqual(
      expect.objectContaining({ path: 'body.scratchWin.results', code: 'weights_not_100_percent' }),
    );

    const fallback = await create('mystery-box', { ...cafeResults(), fallbackResultId: 'coffee' });
    expect(errorsOf(fallback.body)).toContainEqual(
      expect.objectContaining({
        path: 'body.mysteryBox.fallbackResultId',
        code: 'fallback_has_prize',
      }),
    );

    const empty = await create('scratch-win', sureWin(0));
    expect(errorsOf(empty.body)).toContainEqual(
      expect.objectContaining({ path: 'body.scratchWin.results', code: 'no_prize_stock' }),
    );

    const tooMany = await create('mystery-box', { ...cafeResults(), boxCount: 9 });
    expect(tooMany.status).toBe(422);
    expect(errorsOf(tooMany.body).map((error) => error.path)).toContain('body.mysteryBox.boxCount');

    const tooLittle = await create('scratch-win', { ...cafeResults(), revealPercent: 20 });
    expect(errorsOf(tooLittle.body).map((error) => error.path)).toContain(
      'body.scratchWin.revealPercent',
    );

    // Settings must sit under the game's own name.
    const misplaced = await create('scratch-win', cafeResults(), { mysteryBox: cafeResults() });
    expect(misplaced.status).toBe(201);
    expect((misplaced.body as CampaignBody).mysteryBox).toBeUndefined();
    const missing = await owner.post(
      base,
      {
        name: 'No settings',
        locationId: world.tenantA.locationA1,
        gameType: 'mystery-box',
        scratchWin: cafeResults(),
      },
      { 'Idempotency-Key': idempotencyKey() },
    );
    expect(missing.status).toBe(422);
    expect(errorsOf(missing.body).map((error) => error.path)).toContain('body.mysteryBox');
  });

  it('keeps the game fixed when a draft is edited, and replaces its prizes', async () => {
    const draft = (await create('scratch-win', cafeResults())).body as CampaignBody;
    const path = `${base}/${draft.id}`;
    const wrongGame = await owner.patch(
      path,
      { mysteryBox: cafeResults() },
      { 'If-Match': `"${draft.version}"` },
    );
    expect(wrongGame.status).toBe(422);
    expect(errorsOf(wrongGame.body)).toContainEqual(
      expect.objectContaining({ path: 'body.mysteryBox', code: 'game_mismatch' }),
    );

    const changed = await owner.patch(
      path,
      { scratchWin: { ...sureWin(3), revealPercent: 75 } },
      { 'If-Match': `"${draft.version}"` },
    );
    expect(changed.status).toBe(200);
    const body = changed.body as CampaignBody;
    expect(body.scratchWin?.revealPercent).toBe(75);
    expect(body.scratchWin?.results.map((item) => item.id)).toEqual(['win', 'none']);
    expect(body.prizes).toEqual([
      expect.objectContaining({ name: 'Free dessert', stockTotal: 3, stockRemaining: 3 }),
    ]);
  });
});

describe('playing Scratch & Win', () => {
  it('shows customers the odds and labels, never prize ids', async () => {
    const live = await liveCampaign('scratch-win', cafeResults());
    const view = await new Device(h.server).view(live.code);
    expect(view.status).toBe(200);
    expect(view.body.game).toEqual({
      type: 'scratch-win',
      revealPercent: 60,
      results: [
        {
          id: 'coffee',
          label: 'coffee',
          accessibleLabel: 'You won Free filter coffee',
          oddsPercent: 20,
          isPrize: true,
        },
        {
          id: 'ten-off',
          label: 'ten-off',
          accessibleLabel: 'You won 10% off your bill',
          oddsPercent: 30,
          isPrize: true,
        },
        {
          id: 'none',
          label: 'Better luck next time',
          accessibleLabel: 'Better luck next time: no prize this time',
          oddsPercent: 50,
          isPrize: false,
        },
      ],
    });
    const raw = JSON.stringify(view.body);
    for (const prize of live.campaign.prizes) expect(raw).not.toContain(prize.id);
    expect(raw).not.toContain('prizeId');
  });

  it('decides once, issues the voucher with the win, and returns the same on retry', async () => {
    const live = await liveCampaign('scratch-win', sureWin(5));
    const { phone, sessionId } = await phoneWithSession(live.code);
    const played = await phone.complete(live.code, sessionId);
    expect(played.status).toBe(200);
    const outcome = played.body as Outcome;
    expect(outcome).toMatchObject({
      resultId: 'win',
      resultIndex: 0,
      choice: null,
      isPrize: true,
      prizeName: 'Free dessert',
      demo: true,
    });
    expect(outcome.voucher).toMatchObject({ status: 'issued', prizeName: 'Free dessert' });

    const retried = await phone.complete(live.code, sessionId);
    expect(retried.body).toEqual(played.body);
    const reloaded = await phone.view(live.code);
    expect(reloaded.body.play).toMatchObject({ status: 'completed', outcome: played.body });
    const after = (await owner.get(`${base}/${live.campaign.id}`)).body as CampaignBody;
    expect(after.prizes[0]?.stockRemaining).toBe(4);
    expect(after.stats).toEqual({ plays: 1, wins: 1 });
  });

  it('refuses a box choice, as the wheel does', async () => {
    const live = await liveCampaign('scratch-win', cafeResults());
    const { phone, sessionId } = await phoneWithSession(live.code);
    const refused = await phone.complete(live.code, sessionId, { choice: 0 });
    expect(refused.status).toBe(422);
    expect(errorsOf(refused.body)).toEqual([
      expect.objectContaining({ path: 'body.choice', code: 'choice_not_allowed' }),
    ]);
    // Nothing was decided: the same session can still play.
    expect((await phone.complete(live.code, sessionId)).status).toBe(200);

    const wheel = await owner.post(
      base,
      {
        name: 'Wheel',
        locationId: world.tenantA.locationA1,
        gameType: 'spin-win',
        spinWin: {
          slices: [
            { ...result('win', 10_000, { name: 'Free tea', stock: 2 }), color: '#6D28D9' },
            { ...result('none-1', 0, null), color: '#E7E5F0' },
            { ...result('none-2', 0, null), color: '#E7E5F0' },
            { ...result('none-3', 0, null), color: '#E7E5F0' },
          ],
          fallbackSliceId: 'none-1',
        },
      },
      { 'Idempotency-Key': idempotencyKey() },
    );
    expect(wheel.status).toBe(201);
    const wheelBody = wheel.body as CampaignBody;
    await owner.post(
      `${base}/${wheelBody.id}/status`,
      { action: 'publish' },
      { 'If-Match': `"${wheelBody.version}"` },
    );
    const qr = await owner.post(
      `${base}/${wheelBody.id}/qr-codes`,
      { label: 'Counter' },
      { 'Idempotency-Key': idempotencyKey() },
    );
    const code = (qr.body as { code: string }).code;
    const spinner = await phoneWithSession(code);
    const spun = await spinner.phone.complete(code, spinner.sessionId, { choice: 1 });
    expect(errorsOf(spun.body)).toEqual([
      expect.objectContaining({ path: 'body.choice', code: 'choice_not_allowed' }),
    ]);
  });
});

describe('playing Mystery Box', () => {
  it('shows how many boxes there are, and the odds without prize ids', async () => {
    const live = await liveCampaign('mystery-box', { ...cafeResults(), boxCount: 5 });
    const view = await new Device(h.server).view(live.code);
    expect(view.body.game).toMatchObject({ type: 'mystery-box', boxCount: 5 });
    expect((view.body.game as { results: unknown[] }).results).toHaveLength(3);
    expect(JSON.stringify(view.body)).not.toContain('prizeId');
  });

  it('needs one of the boxes on offer, and keeps the first box opened', async () => {
    const live = await liveCampaign('mystery-box', sureWin(5));
    const { phone, sessionId } = await phoneWithSession(live.code);

    const none = await phone.complete(live.code, sessionId);
    expect(none.status).toBe(422);
    expect(errorsOf(none.body)).toEqual([
      expect.objectContaining({ path: 'body.choice', code: 'choice_required' }),
    ]);
    const outside = await phone.complete(live.code, sessionId, { choice: 4 });
    expect(errorsOf(outside.body)).toEqual([
      expect.objectContaining({ path: 'body.choice', code: 'choice_out_of_range' }),
    ]);
    const nonsense = await phone.complete(live.code, sessionId, { choice: 9 });
    expect(nonsense.status).toBe(422);
    expect(errorsOf(nonsense.body).map((error) => error.path)).toEqual(['body.choice']);

    const opened = await phone.complete(live.code, sessionId, { choice: 2 });
    expect(opened.status).toBe(200);
    expect(opened.body).toMatchObject({ resultId: 'win', choice: 2, isPrize: true });
    // A second tap on another box changes nothing.
    const other = await phone.complete(live.code, sessionId, { choice: 3 });
    expect(other.body).toEqual(opened.body);
  });

  it('decides one outcome and takes stock once when several boxes are tapped at the same time', async () => {
    const live = await liveCampaign('mystery-box', sureWin(5));
    const { phone, sessionId } = await phoneWithSession(live.code);
    const taps = await Promise.all(
      Array.from({ length: 8 }, (_, index) =>
        phone.complete(live.code, sessionId, { choice: index % 4 }),
      ),
    );
    expect(taps.every((tap) => tap.status === 200)).toBe(true);
    for (const tap of taps) expect(tap.body).toEqual(taps[0]?.body);

    const rows = await withContext(
      h.db,
      { tenantId: world.tenantA.id, userId: null },
      async (tx) => {
        const outcomes = await tx
          .select()
          .from(gameOutcomes)
          .where(eq(gameOutcomes.sessionId, sessionId));
        const vouchers = await tx
          .select()
          .from(issuedRewards)
          .where(eq(issuedRewards.campaignId, live.campaign.id));
        return { outcomes, vouchers };
      },
    );
    expect(rows.outcomes).toHaveLength(1);
    expect(rows.outcomes[0]?.choice).toBe((taps[0]?.body as Outcome).choice);
    expect(rows.vouchers).toHaveLength(1);
    const after = (await owner.get(`${base}/${live.campaign.id}`)).body as CampaignBody;
    expect(after.prizes[0]?.stockRemaining).toBe(4);
  });

  it('never oversells the last prize, whichever boxes are opened', async () => {
    const live = await liveCampaign('mystery-box', sureWin(1));
    const phones = await Promise.all(Array.from({ length: 10 }, () => phoneWithSession(live.code)));
    const results = await Promise.all(
      phones.map(({ phone, sessionId }, index) =>
        phone.complete(live.code, sessionId, { choice: index % 4 }),
      ),
    );
    expect(results.every((item) => item.status === 200)).toBe(true);
    const outcomes = results.map((item) => item.body as Outcome);
    expect(outcomes.filter((outcome) => outcome.isPrize)).toHaveLength(1);
    for (const outcome of outcomes.filter((item) => !item.isPrize)) {
      expect(outcome.resultId).toBe('none');
      expect(outcome.voucher).toBeNull();
    }
    const after = (await owner.get(`${base}/${live.campaign.id}`)).body as CampaignBody;
    expect(after.prizes[0]?.stockRemaining).toBe(0);
    expect(after.stats).toEqual({ plays: 10, wins: 1 });
  });
});
