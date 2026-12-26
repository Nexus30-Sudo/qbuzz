/**
 * Sprint 1 vertical slice: campaign lifecycle (QB-104), participation rule (QB-105), QR codes
 * (QB-106), guest device sessions (QB-107/108), server-decided outcomes with simulated stock
 * (QB-109) and the stock-locking guarantee of the reward engine (QB-111, demo scope).
 */
import { auditEvents, gameOutcomes, gameSessions, withContext } from '@qbuzz/db';
import { and, eq } from 'drizzle-orm';
import request from 'supertest';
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

const CUSTOMER_ORIGIN = 'http://localhost:3000';

interface Slice {
  id: string;
  label: string;
  accessibleLabel: string;
  color: string;
  weightBasisPoints: number;
  prize: { name: string; stock: number } | null;
}
interface CampaignBody {
  id: string;
  version: number;
  status: string;
  publishedAt: string | null;
  spinWin: { slices: { id: string; prizeId: string | null }[] };
  prizes: { id: string; name: string; stockTotal: number; stockRemaining: number }[];
  stats: { plays: number; wins: number };
}

const slice = (
  id: string,
  weightBasisPoints: number,
  prize: Slice['prize'],
  label = id,
): Slice => ({
  id,
  label,
  accessibleLabel: prize === null ? `${label}: no prize this time` : `You won ${prize.name}`,
  color: prize === null ? '#E7E5F0' : '#6D28D9',
  weightBasisPoints,
  prize,
});

/** A typical cafe wheel: 70% chance of a prize, 30% "try again". */
function cafeWheel(): { slices: Slice[]; fallbackSliceId: string } {
  return {
    slices: [
      slice('coffee', 1000, { name: 'Free coffee', stock: 5 }),
      slice('ten-off', 2000, { name: '10% off your bill', stock: 50 }),
      slice('try-1', 2000, null, 'Try again'),
      slice('cookie', 1000, { name: 'Free cookie', stock: 10 }),
      slice('five-off', 3000, { name: '5% off', stock: 100 }),
      slice('try-2', 1000, null, 'Next time'),
    ],
    fallbackSliceId: 'try-1',
  };
}

/** Every spin draws the jackpot; only one unit of stock exists. */
function lastUnitWheel(): { slices: Slice[]; fallbackSliceId: string } {
  return {
    slices: [
      slice('jackpot', 10_000, { name: 'Jackpot', stock: 1 }),
      slice('none-1', 0, null),
      slice('none-2', 0, null),
      slice('none-3', 0, null),
    ],
    fallbackSliceId: 'none-1',
  };
}

/** A phone: keeps the device cookie the API sets and sends it like a browser would. */
class Device {
  private cookie: string | undefined;
  constructor(private readonly server: Harness['server']) {}

  async view(code: string) {
    let call = request(this.server).get(`/v1/public/q/${code}`);
    if (this.cookie !== undefined) call = call.set('Cookie', this.cookie);
    const response = await call;
    const setCookie = ([] as string[])
      .concat(response.headers['set-cookie'] ?? [])
      .find((value) => value.startsWith('qbz_device='));
    if (setCookie !== undefined) this.cookie = setCookie.split(';')[0];
    return response;
  }

  start(code: string, origin = CUSTOMER_ORIGIN) {
    return this.write(`/v1/public/q/${code}/sessions`, origin);
  }

  spin(code: string, sessionId: string) {
    return this.write(`/v1/public/q/${code}/sessions/${sessionId}/spin`, CUSTOMER_ORIGIN);
  }

  private write(path: string, origin: string) {
    let call = request(this.server).post(path).set('Origin', origin);
    if (this.cookie !== undefined) call = call.set('Cookie', this.cookie);
    return call.send();
  }
}

let h: Harness;
let world: World;
let owner: Browser;
let marketer: Browser;
let ownerB: Browser;
let base: string;

beforeAll(async () => {
  h = await startHarness({ APP_ORIGINS: `http://localhost:3001,${CUSTOMER_ORIGIN}` });
  world = await seedWorld(h.db);
  owner = await signIn(h.server, 'owner@alpha.test', 'dashboard');
  marketer = await signIn(h.server, 'marketer@alpha.test', 'dashboard');
  ownerB = await signIn(h.server, 'owner@beta.test', 'dashboard');
  base = `/v1/tenants/${world.tenantA.id}/campaigns`;
});

afterAll(async () => {
  await h.close();
});

function create(
  browser: Browser,
  overrides: Partial<{ name: string; spinWin: object; locationId: string }> = {},
) {
  return browser.post(
    base,
    {
      name: 'Pongal Spin',
      locationId: world.tenantA.locationA1,
      gameType: 'spin-win',
      spinWin: cafeWheel(),
      ...overrides,
    },
    { 'Idempotency-Key': idempotencyKey() },
  );
}

function transition(browser: Browser, campaign: { id: string; version: number }, action: string) {
  return browser.post(
    `${base}/${campaign.id}/status`,
    { action },
    { 'If-Match': `"${campaign.version}"` },
  );
}

async function liveCampaign(spinWin: object = cafeWheel()) {
  const created = await create(owner, { spinWin });
  expect(created.status).toBe(201);
  const published = await transition(owner, created.body as CampaignBody, 'publish');
  expect(published.status).toBe(200);
  const qr = await owner.post(
    `${base}/${(created.body as CampaignBody).id}/qr-codes`,
    { label: 'Counter' },
    { 'Idempotency-Key': idempotencyKey() },
  );
  expect(qr.status).toBe(201);
  return {
    campaign: published.body as CampaignBody,
    qr: qr.body as { id: string; code: string; version: number },
  };
}

describe('building and publishing campaigns', () => {
  it('creates a draft Spin & Win campaign with demo prize stock', async () => {
    const response = await create(owner);
    expect(response.status).toBe(201);
    expect(response.headers.etag).toBe('"1"');
    const campaign = response.body as CampaignBody & { demoMode: boolean };
    expect(campaign.status).toBe('draft');
    expect(campaign.demoMode).toBe(true);
    expect(campaign.prizes.map((prize) => [prize.name, prize.stockRemaining])).toEqual([
      ['Free coffee', 5],
      ['10% off your bill', 50],
      ['Free cookie', 10],
      ['5% off', 100],
    ]);
    const coffee = campaign.spinWin.slices.find((item) => item.id === 'coffee');
    expect(coffee?.prizeId).toBe(campaign.prizes[0]?.id);
    expect(campaign.spinWin.slices.find((item) => item.id === 'try-1')?.prizeId).toBeNull();

    const audit = await withContext(h.db, { tenantId: world.tenantA.id, userId: null }, (tx) =>
      tx
        .select({ action: auditEvents.action })
        .from(auditEvents)
        .where(
          and(eq(auditEvents.tenantId, world.tenantA.id), eq(auditEvents.targetId, campaign.id)),
        ),
    );
    expect(audit.map((row) => row.action)).toEqual(['campaign.created']);
  });

  it('rejects a wheel whose odds do not total 100%', async () => {
    const wheel = cafeWheel();
    wheel.slices[0] = { ...wheel.slices[0]!, weightBasisPoints: 1500 };
    const response = await create(owner, { spinWin: wheel });
    expect(response.status).toBe(422);
    expect(response.body.errors).toContainEqual(
      expect.objectContaining({ path: 'body.spinWin.slices', code: 'weights_not_100_percent' }),
    );
  });

  it('rejects a fallback slice that carries a prize', async () => {
    const response = await create(owner, {
      spinWin: { ...cafeWheel(), fallbackSliceId: 'coffee' },
    });
    expect(response.status).toBe(422);
    expect(response.body.errors).toContainEqual(
      expect.objectContaining({ path: 'body.spinWin.fallbackSliceId', code: 'fallback_has_prize' }),
    );
  });

  it('rejects a wheel where no winnable prize has stock', async () => {
    const wheel = lastUnitWheel();
    wheel.slices[0] = slice('jackpot', 10_000, { name: 'Jackpot', stock: 0 });
    const response = await create(owner, { spinWin: wheel });
    expect(response.status).toBe(422);
    expect(response.body.errors).toContainEqual(
      expect.objectContaining({ code: 'no_prize_stock' }),
    );
  });

  it('lets a marketer build a campaign but only an owner publish it', async () => {
    const created = await create(marketer);
    expect(created.status).toBe(201);
    const campaign = created.body as CampaignBody;
    expect((await transition(marketer, campaign, 'publish')).status).toBe(403);
    const published = await transition(owner, campaign, 'publish');
    expect(published.status).toBe(200);
    expect(published.body.status).toBe('published');
    expect(published.body.publishedAt).not.toBeNull();
  });

  it('keeps campaigns invisible to other businesses', async () => {
    const campaign = (await create(owner)).body as CampaignBody;
    expect((await ownerB.get(`${base}/${campaign.id}`)).status).toBe(404);
    const viaOwnTenant = await ownerB.get(
      `/v1/tenants/${world.tenantB.id}/campaigns/${campaign.id}`,
    );
    expect(viaOwnTenant.status).toBe(404);
    const list = await ownerB.get(`/v1/tenants/${world.tenantB.id}/campaigns`);
    expect(list.body.items).toEqual([]);
  });

  it('edits drafts only, with optimistic concurrency', async () => {
    const campaign = (await create(owner)).body as CampaignBody;
    const stale = await owner.patch(
      `${base}/${campaign.id}`,
      { name: 'Renamed' },
      { 'If-Match': '"9"' },
    );
    expect(stale.status).toBe(412);
    const edited = await owner.patch(
      `${base}/${campaign.id}`,
      { name: 'Renamed', spinWin: lastUnitWheel() },
      { 'If-Match': `"${campaign.version}"` },
    );
    expect(edited.status).toBe(200);
    expect(edited.body.version).toBe(2);
    expect(edited.body.prizes.map((prize: { name: string }) => prize.name)).toEqual(['Jackpot']);

    const published = await transition(owner, edited.body as CampaignBody, 'publish');
    const locked = await owner.patch(
      `${base}/${campaign.id}`,
      { name: 'Too late' },
      { 'If-Match': `"${(published.body as CampaignBody).version}"` },
    );
    expect(locked.status).toBe(409);
    expect(locked.body.code).toBe('campaign_not_draft');
  });

  it('allows only valid status changes', async () => {
    const campaign = (await create(owner)).body as CampaignBody;
    const response = await transition(owner, campaign, 'pause');
    expect(response.status).toBe(409);
    expect(response.body.code).toBe('invalid_transition');
  });
});

describe('wheel style', () => {
  const ROYAL = {
    style: 'royal',
    effects: { lights: true, confetti: true, sound: false, vibration: true },
  };

  it('defaults to QBUZZ Classic with every effect on, or takes the chosen style', async () => {
    const plain = (await create(owner)).body as CampaignBody & { appearance: unknown };
    expect(plain.appearance).toEqual({
      style: 'classic',
      effects: { lights: true, confetti: true, sound: true, vibration: true },
    });
    const styled = await owner.post(
      base,
      {
        name: 'Royal night',
        locationId: world.tenantA.locationA1,
        gameType: 'spin-win',
        spinWin: cafeWheel(),
        appearance: ROYAL,
      },
      { 'Idempotency-Key': idempotencyKey() },
    );
    expect(styled.status).toBe(201);
    expect(styled.body.appearance).toEqual(ROYAL);
  });

  it('lets a marketer restyle a live campaign; customers see it and the change is audited', async () => {
    const { campaign, qr } = await liveCampaign();
    const changed = await marketer.put(
      `${base}/${campaign.id}/appearance`,
      {
        style: 'festive',
        effects: { lights: true, confetti: true, sound: true, vibration: false },
      },
      { 'If-Match': `"${campaign.version}"` },
    );
    expect(changed.status).toBe(200);
    expect(changed.body.version).toBe(campaign.version + 1);
    expect(changed.body.spinWin).toEqual(campaign.spinWin);
    const view = await new Device(h.server).view(qr.code);
    expect(view.body.appearance.style).toBe('festive');
    expect(view.body.appearance.effects.vibration).toBe(false);
    const audit = await withContext(h.db, { tenantId: world.tenantA.id, userId: null }, (tx) =>
      tx
        .select({ action: auditEvents.action })
        .from(auditEvents)
        .where(
          and(eq(auditEvents.tenantId, world.tenantA.id), eq(auditEvents.targetId, campaign.id)),
        ),
    );
    expect(audit.map((row) => row.action)).toContain('campaign.appearance_changed');
  });

  it('rejects unknown styles, stale versions and ended campaigns', async () => {
    const campaign = (await create(owner)).body as CampaignBody;
    const path = `${base}/${campaign.id}/appearance`;
    const bad = await owner.put(
      path,
      { ...ROYAL, style: 'disco' },
      { 'If-Match': `"${campaign.version}"` },
    );
    expect(bad.status).toBe(422);
    expect((await owner.put(path, ROYAL, { 'If-Match': '"99"' })).status).toBe(412);
    const published = (await transition(owner, campaign, 'publish')).body as CampaignBody;
    const ended = (await transition(owner, published, 'end')).body as CampaignBody;
    const late = await owner.put(path, ROYAL, { 'If-Match': `"${ended.version}"` });
    expect(late.status).toBe(409);
    expect(late.body.code).toBe('campaign_ended');
  });
  it('stores brand colours in lowercase, shows them to customers and keeps them on a style change', async () => {
    const { campaign, qr } = await liveCampaign();
    const path = `${base}/${campaign.id}/appearance`;
    const sent = { main: '#1E3A8A', second: '#F59E0B', highlight: '#E11D48' };
    const stored = { main: '#1e3a8a', second: '#f59e0b', highlight: '#e11d48' };
    const branded = await marketer.put(
      path,
      { style: 'brand', effects: ROYAL.effects, brand: sent },
      { 'If-Match': `"${campaign.version}"` },
    );
    expect(branded.status).toBe(200);
    expect(branded.body.appearance).toEqual({
      style: 'brand',
      effects: ROYAL.effects,
      brand: stored,
    });
    const view = await new Device(h.server).view(qr.code);
    expect(view.body.appearance.brand).toEqual(stored);
    const back = await marketer.put(
      path,
      { ...ROYAL, brand: stored },
      { 'If-Match': `"${branded.body.version}"` },
    );
    expect(back.status).toBe(200);
    expect(back.body.appearance).toEqual({ ...ROYAL, brand: stored });
  });

  it('stores the shine level, shows it to customers and rejects unknown levels', async () => {
    const { campaign, qr } = await liveCampaign();
    const path = `${base}/${campaign.id}/appearance`;
    const flat = await marketer.put(
      path,
      { ...ROYAL, shine: 'flat' },
      { 'If-Match': `"${campaign.version}"` },
    );
    expect(flat.status).toBe(200);
    expect(flat.body.appearance).toEqual({ ...ROYAL, shine: 'flat' });
    const view = await new Device(h.server).view(qr.code);
    expect(view.body.appearance.shine).toBe('flat');
    const sparkly = await marketer.put(
      path,
      { ...ROYAL, shine: 'sparkly' },
      { 'If-Match': `"${flat.body.version}"` },
    );
    expect(sparkly.status).toBe(422);
    expect(sparkly.body.errors).toContainEqual(expect.objectContaining({ path: 'body.shine' }));
  });

  it('needs all three brand colours, written as #rrggbb', async () => {
    const campaign = (await create(owner)).body as CampaignBody;
    const path = `${base}/${campaign.id}/appearance`;
    const ifMatch = { 'If-Match': `"${campaign.version}"` };
    const missing = await owner.put(path, { style: 'brand', effects: ROYAL.effects }, ifMatch);
    expect(missing.status).toBe(422);
    expect(missing.body.errors).toContainEqual(expect.objectContaining({ path: 'body.brand' }));
    const named = await owner.put(
      path,
      {
        style: 'brand',
        effects: ROYAL.effects,
        brand: { main: 'teal', second: '#f59e0b', highlight: '#e11d48' },
      },
      ifMatch,
    );
    expect(named.status).toBe(422);
    expect(named.body.errors).toContainEqual(expect.objectContaining({ path: 'body.brand.main' }));
  });
});

describe('playing from a QR code', () => {
  let live: Awaited<ReturnType<typeof liveCampaign>>;

  beforeAll(async () => {
    live = await liveCampaign();
  });

  it('resolves the code to the wheel with disclosed odds, and sets an http-only device cookie', async () => {
    const response = await new Device(h.server).view(live.qr.code);
    expect(response.status).toBe(200);
    expect(response.body.business.name).toBe('Alpha Cafe');
    expect(response.body.campaign.availability).toBe('live');
    expect(response.body.game.slices).toHaveLength(6);
    expect(response.body.game.slices[0]).toMatchObject({
      id: 'coffee',
      oddsPercent: 10,
      isPrize: true,
    });
    expect(response.body.play).toBeNull();
    expect(String(response.headers['set-cookie'])).toMatch(/qbz_device=.+HttpOnly/);
    // Prize ids and stock stay on the server.
    expect(JSON.stringify(response.body)).not.toContain(live.campaign.prizes[0]!.id);
    expect(JSON.stringify(response.body)).not.toContain('stock');
  });

  it('answers 404 for unknown codes', async () => {
    const response = await new Device(h.server).view('AAAAAAAAAAAAAAAAAAAAAA');
    expect(response.status).toBe(404);
  });

  it('starts one session per device per day and returns the same one again', async () => {
    const phone = new Device(h.server);
    await phone.view(live.qr.code);
    const first = await phone.start(live.qr.code);
    const second = await phone.start(live.qr.code);
    expect(first.status).toBe(201);
    expect(first.body.status).toBe('started');
    expect(second.body.sessionId).toBe(first.body.sessionId);

    const other = new Device(h.server);
    await other.view(live.qr.code);
    expect((await other.start(live.qr.code)).body.sessionId).not.toBe(first.body.sessionId);
  });

  it('needs the device cookie and a trusted origin', async () => {
    const noCookie = await new Device(h.server).start(live.qr.code);
    expect(noCookie.status).toBe(400);
    expect(noCookie.body.code).toBe('device_cookie_required');

    const phone = new Device(h.server);
    await phone.view(live.qr.code);
    const foreign = await phone.start(live.qr.code, 'https://evil.example');
    expect(foreign.status).toBe(403);
  });

  it('decides the outcome once: retries and reloads return the stored result', async () => {
    const phone = new Device(h.server);
    await phone.view(live.qr.code);
    const session = (await phone.start(live.qr.code)).body as { sessionId: string };
    const spun = await phone.spin(live.qr.code, session.sessionId);
    expect(spun.status).toBe(200);
    const outcome = spun.body as {
      sliceId: string;
      sliceIndex: number;
      isPrize: boolean;
      prizeName: string | null;
      demo: boolean;
    };
    expect(cafeWheel().slices[outcome.sliceIndex]?.id).toBe(outcome.sliceId);
    expect(outcome.isPrize).toBe(outcome.prizeName !== null);
    expect(outcome.demo).toBe(true);

    const retried = await phone.spin(live.qr.code, session.sessionId);
    expect(retried.body).toEqual(spun.body);
    const reloaded = await phone.view(live.qr.code);
    expect(reloaded.body.play).toMatchObject({ status: 'completed', outcome: spun.body });
    // Participation rule: the device's session for today is used up.
    const again = await phone.start(live.qr.code);
    expect(again.body).toMatchObject({ sessionId: session.sessionId, status: 'completed' });
  });

  it("does not let one device spin another device's session", async () => {
    const victim = new Device(h.server);
    await victim.view(live.qr.code);
    const session = (await victim.start(live.qr.code)).body as { sessionId: string };
    const attacker = new Device(h.server);
    await attacker.view(live.qr.code);
    expect((await attacker.spin(live.qr.code, session.sessionId)).status).toBe(404);
  });

  it('refuses sessions from an earlier day', async () => {
    const phone = new Device(h.server);
    await phone.view(live.qr.code);
    const session = (await phone.start(live.qr.code)).body as { sessionId: string };
    await withContext(h.db, { tenantId: world.tenantA.id, userId: null }, (tx) =>
      tx
        .update(gameSessions)
        .set({ playDate: '2000-01-01' })
        .where(eq(gameSessions.id, session.sessionId)),
    );
    const response = await phone.spin(live.qr.code, session.sessionId);
    expect(response.status).toBe(410);
    expect(response.body.code).toBe('session_expired');
  });

  it('blocks new sessions while paused and after the campaign ends', async () => {
    const other = await liveCampaign();
    const phone = new Device(h.server);
    const paused = await transition(owner, other.campaign, 'pause');
    expect((await phone.view(other.qr.code)).body.campaign.availability).toBe('paused');
    const blocked = await phone.start(other.qr.code);
    expect(blocked.status).toBe(409);
    expect(blocked.body.code).toBe('campaign_not_live');

    const resumed = await transition(owner, paused.body as CampaignBody, 'resume');
    expect((await phone.start(other.qr.code)).status).toBe(201);
    await transition(owner, resumed.body as CampaignBody, 'end');
    expect((await phone.view(other.qr.code)).body.campaign.availability).toBe('ended');
    expect((await phone.start(other.qr.code)).status).toBe(409);
  });

  it('stops resolving disabled QR codes', async () => {
    const other = await liveCampaign();
    const path = `${base}/${other.campaign.id}/qr-codes/${other.qr.id}`;
    const disabled = await owner.patch(path, { status: 'disabled' }, { 'If-Match': '"1"' });
    expect(disabled.status).toBe(200);
    const response = await new Device(h.server).view(other.qr.code);
    expect(response.status).toBe(410);
    expect(response.body.code).toBe('qr_code_inactive');
    expect((await owner.patch(path, { status: 'active' }, { 'If-Match': '"2"' })).status).toBe(200);
  });

  it('never oversells the last unit, even under parallel spins', async () => {
    const jackpot = await liveCampaign(lastUnitWheel());
    const phones = Array.from({ length: 12 }, () => new Device(h.server));
    const sessions: string[] = [];
    for (const phone of phones) {
      await phone.view(jackpot.qr.code);
      sessions.push(((await phone.start(jackpot.qr.code)).body as { sessionId: string }).sessionId);
    }
    const results = await Promise.all(
      phones.map((phone, index) => phone.spin(jackpot.qr.code, sessions[index]!)),
    );
    expect(results.every((result) => result.status === 200)).toBe(true);
    const winners = results.filter((result) => result.body.isPrize === true);
    expect(winners).toHaveLength(1);
    // Everyone else drew the jackpot too, found no stock and got the declared fallback.
    for (const result of results.filter((item) => item.body.isPrize === false)) {
      expect(result.body.sliceId).toBe('none-1');
    }

    const after = (await owner.get(`${base}/${jackpot.campaign.id}`)).body as CampaignBody;
    expect(after.prizes[0]?.stockRemaining).toBe(0);
    expect(after.stats).toEqual({ plays: 12, wins: 1 });
  });

  it('keeps outcomes append-only for the runtime role', async () => {
    await expect(
      withContext(h.db, { tenantId: world.tenantA.id, userId: null }, (tx) =>
        tx.update(gameOutcomes).set({ prizeName: 'Changed' }),
      ),
    ).rejects.toThrow();
  });
});
