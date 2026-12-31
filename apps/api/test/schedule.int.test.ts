/**
 * QB-104 (M04): campaign dates. A campaign may have a start and an end; both are read with the
 * server's clock at every request, so a published campaign opens and closes on time with no
 * background job. The campaign's `phase` says where it stands now. Time passing is simulated by
 * moving a campaign's stored dates with the owner role (no waiting, no RLS) after it was saved.
 */
import pg from 'pg';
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

interface CampaignBody {
  id: string;
  version: number;
  status: string;
  phase: string;
  startsAt: string | null;
  endsAt: string | null;
}

const ROYAL = {
  style: 'royal',
  effects: { lights: true, confetti: true, sound: true, vibration: true },
};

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

const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();

/** A Scratch & Win card that always draws the prize. */
function card(name: string, window: { startsAt?: string | null; endsAt?: string | null } = {}) {
  return {
    name,
    locationId: world.tenantA.locationA1,
    gameType: 'scratch-win',
    ...window,
    scratchWin: {
      results: [
        {
          id: 'win',
          label: 'Free dessert',
          accessibleLabel: 'You won Free dessert',
          weightBasisPoints: 10_000,
          prize: { name: 'Free dessert', stock: 50 },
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

async function create(body: object) {
  return owner.post(base, body, { 'Idempotency-Key': idempotencyKey() });
}

async function get(id: string): Promise<CampaignBody> {
  const response = await owner.get(`${base}/${id}`);
  expect(response.status).toBe(200);
  return response.body as CampaignBody;
}

async function act(id: string, action: string) {
  const current = await get(id);
  return owner.post(`${base}/${id}/status`, { action }, { 'If-Match': `"${current.version}"` });
}

/** Stands in for the clock moving on: sets a stored date to some minutes from now. */
async function moveDate(id: string, column: 'starts_at' | 'ends_at', minutes: number) {
  const client = new pg.Client({ connectionString: h.testDb.ownerUrl });
  await client.connect();
  try {
    await client.query(
      `update campaigns set ${column} = now() + make_interval(mins => $2) where id = $1`,
      [id, minutes],
    );
  } finally {
    await client.end();
  }
}

async function qrFor(id: string) {
  const qr = await owner.post(
    `${base}/${id}/qr-codes`,
    { label: 'Counter' },
    { 'Idempotency-Key': idempotencyKey() },
  );
  expect(qr.status).toBe(201);
  return (qr.body as { code: string }).code;
}

describe('campaign dates (QB-104)', () => {
  it('moves from scheduled to live to ended by the server clock, with no job running', async () => {
    const created = await create(
      card('Pongal Scratch', { startsAt: inMinutes(60), endsAt: inMinutes(180) }),
    );
    expect(created.status).toBe(201);
    const id = (created.body as CampaignBody).id;
    expect((created.body as CampaignBody).phase).toBe('draft');

    const published = await act(id, 'publish');
    expect(published.status).toBe(200);
    expect((published.body as CampaignBody).phase).toBe('scheduled');
    const code = await qrFor(id);

    // Before the start: the page shows when it opens, and nobody can play yet.
    const phone = new Device(h.server);
    const before = await phone.view(code);
    expect(before.body.campaign.availability).toBe('not_started');
    expect(before.body.campaign.startsAt).toBe((created.body as CampaignBody).startsAt);
    expect(before.body.location.timeZone).toBe('Asia/Kolkata');
    const early = await phone.start(code);
    expect(early.status).toBe(409);
    expect(early.body.code).toBe('campaign_not_live');

    // The start time arrives.
    await moveDate(id, 'starts_at', -1);
    expect((await get(id)).phase).toBe('live');
    const started = await phone.start(code);
    expect(started.status).toBe(201);
    const played = await phone.complete(code, (started.body as { sessionId: string }).sessionId);
    expect(played.status).toBe(200);

    // The end time passes: the campaign is ended for everyone, though its status was never changed.
    await moveDate(id, 'ends_at', -1);
    const after = await get(id);
    expect(after).toMatchObject({ status: 'published', phase: 'ended' });
    const listed = await owner.get(`${base}?limit=100`);
    expect(
      (listed.body as { items: CampaignBody[] }).items.find((item) => item.id === id)?.phase,
    ).toBe('ended');
    const late = new Device(h.server);
    expect((await late.view(code)).body.campaign.availability).toBe('ended');
    const refused = await late.start(code);
    expect(refused.status).toBe(409);
    expect(refused.body.code).toBe('campaign_not_live');
  });

  it('refuses pausing, resuming, restyling and new QR codes once the end has passed', async () => {
    const created = await create(card('Margazhi Scratch', { endsAt: inMinutes(120) }));
    const id = (created.body as CampaignBody).id;
    expect((await act(id, 'publish')).status).toBe(200);
    expect((await act(id, 'pause')).status).toBe(200);
    await moveDate(id, 'ends_at', -1);
    expect((await get(id)).phase).toBe('ended');

    const resume = await act(id, 'resume');
    expect(resume.status).toBe(409);
    expect(resume.body.code).toBe('campaign_ended');
    const current = await get(id);
    const restyle = await owner.put(`${base}/${id}/appearance`, ROYAL, {
      'If-Match': `"${current.version}"`,
    });
    expect(restyle.status).toBe(409);
    expect(restyle.body.code).toBe('campaign_ended');
    const qr = await owner.post(
      `${base}/${id}/qr-codes`,
      { label: 'Door' },
      { 'Idempotency-Key': idempotencyKey() },
    );
    expect(qr.status).toBe(409);
    expect(qr.body.code).toBe('campaign_ended');

    // Ending it by hand is still possible, and records when.
    const ended = await act(id, 'end');
    expect(ended.status).toBe(200);
    expect(ended.body).toMatchObject({ status: 'ended', phase: 'ended' });

    const running = (await create(card('Live Scratch', { endsAt: inMinutes(120) })))
      .body as CampaignBody;
    expect((await act(running.id, 'publish')).status).toBe(200);
    await moveDate(running.id, 'ends_at', -1);
    const pause = await act(running.id, 'pause');
    expect(pause.status).toBe(409);
    expect(pause.body.code).toBe('campaign_ended');
  });

  it('keeps a paused campaign paused through its start, and resumes it to scheduled or live', async () => {
    const created = await create(card('Weekend Scratch', { startsAt: inMinutes(60) }));
    const id = (created.body as CampaignBody).id;
    expect((await act(id, 'publish')).status).toBe(200);
    const paused = await act(id, 'pause');
    expect((paused.body as CampaignBody).phase).toBe('paused');
    const resumed = await act(id, 'resume');
    expect((resumed.body as CampaignBody).phase).toBe('scheduled');
    expect((await act(id, 'pause')).status).toBe(200);
    await moveDate(id, 'starts_at', -1);
    expect((await get(id)).phase).toBe('paused');
    const live = await act(id, 'resume');
    expect((live.body as CampaignBody).phase).toBe('live');
  });

  it('opens at once on publishing when the start has already passed, or there is none', async () => {
    const past = (await create(card('Yesterday Scratch', { startsAt: inMinutes(-24 * 60) })))
      .body as CampaignBody;
    expect(((await act(past.id, 'publish')).body as CampaignBody).phase).toBe('live');
    const open = (await create(card('Open Scratch'))).body as CampaignBody;
    expect(open).toMatchObject({ startsAt: null, endsAt: null });
    expect(((await act(open.id, 'publish')).body as CampaignBody).phase).toBe('live');
  });

  it('refuses an end that has passed or comes before the start, when saving and when publishing', async () => {
    const passed = await create(card('Late Scratch', { endsAt: inMinutes(-1) }));
    expect(passed.status).toBe(422);
    expect(passed.body.errors).toContainEqual(
      expect.objectContaining({ path: 'body.endsAt', code: 'end_passed' }),
    );
    const backwards = await create(
      card('Backwards Scratch', { startsAt: inMinutes(120), endsAt: inMinutes(60) }),
    );
    expect(backwards.status).toBe(422);
    expect(backwards.body.errors).toContainEqual(
      expect.objectContaining({ path: 'body.endsAt', code: 'window_invalid' }),
    );

    // A draft saved in time whose end then passes: other edits still save, publishing is refused
    // until the dates change, and a new end in the future fixes it.
    const draft = (await create(card('Draft Scratch', { endsAt: inMinutes(60) })))
      .body as CampaignBody;
    await moveDate(draft.id, 'ends_at', -1);
    const renamed = await owner.patch(
      `${base}/${draft.id}`,
      { name: 'Draft Scratch 2' },
      { 'If-Match': `"${(await get(draft.id)).version}"` },
    );
    expect(renamed.status).toBe(200);
    expect((renamed.body as CampaignBody).phase).toBe('draft');
    const publish = await act(draft.id, 'publish');
    expect(publish.status).toBe(422);
    expect(publish.body.code).toBe('campaign_window_over');
    const stillPast = await owner.patch(
      `${base}/${draft.id}`,
      { endsAt: inMinutes(-5) },
      { 'If-Match': `"${(await get(draft.id)).version}"` },
    );
    expect(stillPast.status).toBe(422);
    expect(stillPast.body.errors).toContainEqual(
      expect.objectContaining({ path: 'body.endsAt', code: 'end_passed' }),
    );
    const fixed = await owner.patch(
      `${base}/${draft.id}`,
      { endsAt: inMinutes(60) },
      { 'If-Match': `"${(await get(draft.id)).version}"` },
    );
    expect(fixed.status).toBe(200);
    expect(((await act(draft.id, 'publish')).body as CampaignBody).phase).toBe('live');
  });
});
