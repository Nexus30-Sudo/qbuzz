/**
 * Invitations and member management (M01: invitations expire, role changes invalidate access,
 * owners manage memberships; last-owner protection; single-use tokens under concurrency).
 */
import { invitations, withContext } from '@qbuzz/db';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  APP_ORIGIN,
  idempotencyKey,
  seedWorld,
  sessionCookie,
  signIn,
  startHarness,
  type Browser,
  type Harness,
  type World,
} from './helpers/harness.js';

let h: Harness;
let world: World;
let owner: Browser;
let team: string;

beforeAll(async () => {
  h = await startHarness();
  world = await seedWorld(h.db);
  owner = await signIn(h.server, 'owner@alpha.test', 'dashboard');
  team = `/v1/tenants/${world.tenantA.id}`;
});

afterAll(async () => {
  await h.close();
});

async function invite(body: object) {
  return owner.post(`${team}/invitations`, body, { 'Idempotency-Key': idempotencyKey() });
}

function accept(token: string, body: object) {
  return request(h.server)
    .post(`/v1/invitations/${token}/accept`)
    .set('Origin', APP_ORIGIN)
    .send(body);
}

describe('inviting and joining', () => {
  it('invites a branch cashier, previews safely and lets the invitee create an account', async () => {
    const created = await invite({
      email: 'Priya@Alpha.test',
      role: 'cashier',
      allLocations: false,
      locationIds: [world.tenantA.locationA2],
    });
    expect(created.status).toBe(201);
    expect(created.body.invitation).toMatchObject({
      email: 'priya@alpha.test',
      role: 'cashier',
      status: 'pending',
    });
    const token = created.body.acceptToken as string;
    expect(token.length).toBeGreaterThanOrEqual(43);

    const preview = await request(h.server).get(`/v1/invitations/${token}`);
    expect(preview.status).toBe(200);
    expect(preview.body).toMatchObject({
      tenantName: 'Alpha Cafe',
      role: 'cashier',
      emailHint: 'pr***@alpha.test',
      accountExists: false,
    });

    const weak = await accept(token, { displayName: 'Priya', password: 'short' });
    expect(weak.status).toBe(422);
    expect(weak.body.errors[0]).toMatchObject({ path: 'body.password', code: 'too_short' });

    const joined = await accept(token, {
      displayName: 'Priya',
      password: 'a long and private passphrase',
    });
    expect(joined.status).toBe(200);
    expect(joined.body).toMatchObject({ tenantId: world.tenantA.id, signedIn: false });

    const cashier = await signIn(
      h.server,
      'priya@alpha.test',
      'staff',
      'a long and private passphrase',
    );
    const branches = await cashier.get(`${team}/locations`);
    expect((branches.body.items as { id: string }[]).map((item) => item.id)).toEqual([
      world.tenantA.locationA2,
    ]);

    expect(
      (await accept(token, { displayName: 'Again', password: 'a long and private passphrase' }))
        .status,
    ).toBe(410);
    expect((await request(h.server).get(`/v1/invitations/${token}`)).status).toBe(410);
  });

  it('signs new dashboard members straight in', async () => {
    const created = await invite({
      email: 'marketing2@alpha.test',
      role: 'marketer',
      allLocations: true,
    });
    const joined = await accept(created.body.acceptToken as string, {
      displayName: 'New Marketer',
      password: 'marketing is a long game',
    });
    expect(joined.status).toBe(200);
    expect(joined.body.signedIn).toBe(true);
    expect(sessionCookie(joined, 'dashboard')).toMatch(/^qbz_dashboard_session=.+/);
  });

  it('makes existing users sign in first, then accept with their session', async () => {
    const created = await invite({ email: 'owner@beta.test', role: 'analyst', allLocations: true });
    const token = created.body.acceptToken as string;
    expect((await request(h.server).get(`/v1/invitations/${token}`)).body.accountExists).toBe(true);
    const anonymous = await accept(token, {});
    expect(anonymous.status).toBe(409);
    expect(anonymous.body.code).toBe('sign_in_required');

    const ownerB = await signIn(h.server, 'owner@beta.test', 'dashboard');
    const accepted = await ownerB.post(`/v1/invitations/${token}/accept`, {});
    expect(accepted.status).toBe(200);
    const session = await ownerB.get('/v1/auth/session');
    expect(
      (session.body.memberships as { tenantId: string }[]).map((m) => m.tenantId).sort(),
    ).toEqual([world.tenantA.id, world.tenantB.id].sort());
  });

  it('accepts a token exactly once under concurrent attempts', async () => {
    const created = await invite({ email: 'race@alpha.test', role: 'analyst', allLocations: true });
    const token = created.body.acceptToken as string;
    const results = await Promise.all(
      [1, 2, 3].map(() =>
        accept(token, { displayName: 'Racer', password: 'racing condition passphrase' }),
      ),
    );
    const statuses = results.map((result) => result.status).sort();
    expect(statuses.filter((status) => status === 200)).toHaveLength(1);
    expect(
      statuses.filter((status) => status === 200).length +
        statuses.filter((status) => status === 410 || status === 409).length,
    ).toBe(3);
  });

  it('rejects expired and revoked invitations and unknown tokens', async () => {
    const expiring = await invite({
      email: 'late@alpha.test',
      role: 'analyst',
      allLocations: true,
    });
    await withContext(h.db, { tenantId: world.tenantA.id }, (tx) =>
      tx
        .update(invitations)
        .set({ expiresAt: new Date(Date.now() - 1000) })
        .where(eq(invitations.id, expiring.body.invitation.id as string)),
    );
    expect(
      (
        await accept(expiring.body.acceptToken as string, {
          displayName: 'Late',
          password: 'arrived too late sadly',
        })
      ).status,
    ).toBe(410);

    const revoking = await invite({
      email: 'revoked@alpha.test',
      role: 'analyst',
      allLocations: true,
    });
    const revoke = await owner.post(
      `${team}/invitations/${revoking.body.invitation.id as string}/revoke`,
    );
    expect(revoke.status).toBe(200);
    expect(revoke.body.status).toBe('revoked');
    expect(
      (await owner.post(`${team}/invitations/${revoking.body.invitation.id as string}/revoke`))
        .status,
    ).toBe(409);
    expect(
      (
        await accept(revoking.body.acceptToken as string, {
          displayName: 'R',
          password: 'revoked but trying anyway',
        })
      ).status,
    ).toBe(410);

    expect((await request(h.server).get(`/v1/invitations/${'x'.repeat(43)}`)).status).toBe(404);
  });

  it('prevents duplicate pending invitations and inviting existing members', async () => {
    expect(
      (await invite({ email: 'dup@alpha.test', role: 'analyst', allLocations: true })).status,
    ).toBe(201);
    const duplicate = await invite({
      email: 'dup@alpha.test',
      role: 'finance',
      allLocations: true,
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.code).toBe('invitation_pending');
    const member = await invite({
      email: 'marketer@alpha.test',
      role: 'analyst',
      allLocations: true,
    });
    expect(member.body.code).toBe('already_member');
  });

  it('refuses branch scopes that point at another tenant’s locations', async () => {
    const response = await invite({
      email: 'cross@alpha.test',
      role: 'cashier',
      allLocations: false,
      locationIds: [world.tenantB.locationB1],
    });
    expect(response.status).toBe(422);
    expect(response.body.errors[0].code).toBe('invalid_location');
  });

  it('lists invitations by status', async () => {
    const pending = await owner.get(`${team}/invitations?status=pending&limit=100`);
    expect(pending.status).toBe(200);
    expect(
      (pending.body.items as { status: string }[]).every((item) => item.status === 'pending'),
    ).toBe(true);
    const revoked = await owner.get(`${team}/invitations?status=revoked`);
    expect(
      (revoked.body.items as { email: string }[]).some(
        (item) => item.email === 'revoked@alpha.test',
      ),
    ).toBe(true);
  });
});

describe('managing members', () => {
  it('protects the last active owner', async () => {
    const members = await owner.get(`${team}/members?limit=100`);
    const self = (members.body.items as { membershipId: string; email: string }[]).find(
      (m) => m.email === 'owner@alpha.test',
    );
    const demote = await owner.patch(`${team}/members/${self?.membershipId ?? ''}`, {
      role: 'admin',
    });
    expect(demote.status).toBe(409);
    expect(demote.body.code).toBe('last_owner');
  });

  it('changes a member’s branch scope and records it in the audit log', async () => {
    const members = await owner.get(`${team}/members?limit=100`);
    const cashier = (members.body.items as { membershipId: string; email: string }[]).find(
      (m) => m.email === 'cashier@alpha.test',
    );
    const updated = await owner.patch(`${team}/members/${cashier?.membershipId ?? ''}`, {
      locationIds: [world.tenantA.locationA1, world.tenantA.locationA2],
    });
    expect(updated.status).toBe(200);
    expect((updated.body.locationIds as string[]).sort()).toEqual(
      [world.tenantA.locationA1, world.tenantA.locationA2].sort(),
    );

    const audit = await owner.get(`${team}/audit-events?limit=5`);
    expect(audit.body.items[0]).toMatchObject({
      action: 'member.updated',
      targetId: cashier?.membershipId,
    });
    expect(JSON.stringify(audit.body.items[0].metadata)).not.toContain('@');
  });

  it('requires at least one location for branch-scoped members', async () => {
    const members = await owner.get(`${team}/members?limit=100`);
    const marketer = (members.body.items as { membershipId: string; email: string }[]).find(
      (m) => m.email === 'marketer@alpha.test',
    );
    const response = await owner.patch(`${team}/members/${marketer?.membershipId ?? ''}`, {
      allLocations: false,
    });
    expect(response.status).toBe(422);
  });
});
