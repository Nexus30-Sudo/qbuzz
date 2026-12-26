import { Injectable } from '@nestjs/common';
import {
  can,
  decodeCursor,
  encodeCursor,
  type PageQuery,
  type Redemption,
  type VoidDecisionRequest,
  type VoidRedemptionRequest,
  type VoidRequest,
  type VoidRequestListQuery,
  type VoucherPreview,
} from '@qbuzz/contracts';
import {
  campaigns,
  issuedRewards,
  locations,
  newId,
  redemptionVoidRequests,
  redemptions,
  users,
  type Transaction,
} from '@qbuzz/db';
import { and, desc, eq, inArray, lt, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { z } from 'zod';
import { ProblemError, problem } from '../../common/problem.js';
import { RequestContext } from '../../common/request-context.js';
import { AuditService } from '../../core/audit.service.js';
import { VoucherCodes } from './voucher-codes.js';
import { voucherStatus } from './vouchers.service.js';

type RedemptionBody = z.input<typeof Redemption>;
type VoidRequestBody = z.input<typeof VoidRequest>;
type VoucherPreviewBody = z.input<typeof VoucherPreview>;
type RedemptionRow = typeof redemptions.$inferSelect;
type VoidRequestRow = typeof redemptionVoidRequests.$inferSelect;
type Page<T> = { items: T[]; nextCursor: string | null };

const requester = alias(users, 'requester');
const decider = alias(users, 'decider');
const redeemer = alias(users, 'redeemer');

function voucherNotFound(): ProblemError {
  return new ProblemError(
    404,
    'voucher_not_found',
    'Not found',
    'No voucher matches this code. Check it with the customer and try again.',
  );
}

function afterCursor(cursor: string | undefined): string | undefined {
  if (cursor === undefined) return undefined;
  const id = decodeCursor(cursor);
  if (id === null) throw problem.badRequest('invalid_cursor', 'The cursor is not valid.');
  return id;
}

function pageOf<T>(items: T[], limit: number, idOf: (item: T) => string): Page<T> {
  const page = items.slice(0, limit);
  const last = page.at(-1);
  return {
    items: page,
    nextCursor: items.length > limit && last !== undefined ? encodeCursor(idOf(last)) : null,
  };
}

/**
 * Staff redemption at the counter. Branch scope is checked by the auth guard from the
 * {locationId} in the path before any handler runs; the list of void requests, which has no branch
 * in its path, filters by the caller's branches itself.
 *
 * Lock order, everywhere: void request → redemption → voucher. Redeeming locks only the voucher,
 * so the two paths can never deadlock, and the partial unique index on live redemptions is the last
 * line against a double spend.
 */
@Injectable()
export class RedemptionsService {
  constructor(
    private readonly codes: VoucherCodes,
    private readonly audit: AuditService,
  ) {}

  async validate(locationId: string, code: string): Promise<VoucherPreviewBody> {
    const tx = RequestContext.tx();
    const { tenantId } = RequestContext.tenant();
    await this.assertOpenBranch(tx, tenantId, locationId);
    const { reward, campaignName } = await this.findByCode(tx, tenantId, code, false);
    const status = voucherStatus(reward, new Date());

    let redeemed: VoucherPreviewBody['redeemed'] = null;
    if (status === 'redeemed') {
      const live = (
        await tx
          .select({ at: redemptions.createdAt, locationName: locations.name })
          .from(redemptions)
          .innerJoin(
            locations,
            and(
              eq(locations.tenantId, redemptions.tenantId),
              eq(locations.id, redemptions.locationId),
            ),
          )
          .where(
            and(
              eq(redemptions.tenantId, tenantId),
              eq(redemptions.rewardId, reward.id),
              eq(redemptions.status, 'completed'),
            ),
          )
          .limit(1)
      )[0];
      if (live !== undefined)
        redeemed = { at: live.at.toISOString(), locationName: live.locationName };
    }

    return {
      status: status === 'issued' ? 'valid' : status,
      prizeName: reward.prizeName,
      campaignName,
      demo: reward.demo,
      issuedAt: reward.createdAt.toISOString(),
      expiresAt: reward.expiresAt.toISOString(),
      redeemed,
    };
  }

  async redeem(locationId: string, code: string): Promise<RedemptionBody> {
    const tx = RequestContext.tx();
    const { tenantId } = RequestContext.tenant();
    const { userId } = RequestContext.auth();
    await this.assertOpenBranch(tx, tenantId, locationId);
    const { reward } = await this.findByCode(tx, tenantId, code, true);
    const now = new Date();
    const status = voucherStatus(reward, now);
    if (status === 'redeemed') {
      throw problem.conflict(
        'already_redeemed',
        'This voucher has already been redeemed. Check it to see where and when.',
      );
    }
    if (status === 'expired') {
      throw problem.gone('voucher_expired', 'This voucher has expired, so it cannot be redeemed.');
    }

    const id = newId();
    await tx.insert(redemptions).values({
      id,
      tenantId,
      rewardId: reward.id,
      locationId,
      redeemedByUserId: userId,
      demo: reward.demo,
    });
    const updated = await tx
      .update(issuedRewards)
      .set({
        status: 'redeemed',
        redeemedAt: now,
        version: sql`${issuedRewards.version} + 1`,
        updatedAt: now,
      })
      .where(
        and(
          eq(issuedRewards.tenantId, tenantId),
          eq(issuedRewards.id, reward.id),
          eq(issuedRewards.status, 'issued'),
        ),
      )
      .returning({ id: issuedRewards.id });
    // The voucher row is locked above, so this can only fail if the invariant itself is broken.
    if (updated.length !== 1) throw new Error(`Voucher ${reward.id} changed while locked`);

    await this.audit.tenantEvent(tenantId, {
      action: 'voucher.redeemed',
      targetType: 'redemption',
      targetId: id,
      locationId,
      metadata: {
        rewardId: reward.id,
        campaignId: reward.campaignId,
        prizeName: reward.prizeName,
        demo: reward.demo,
      },
    });
    await this.audit.publish({
      type: 'reward.redeemed',
      tenantId,
      aggregateType: 'issued_reward',
      aggregateId: reward.id,
      payload: { rewardId: reward.id, redemptionId: id, locationId, demo: reward.demo },
    });
    return this.loadRedemption(tx, tenantId, id);
  }

  async list(locationId: string, query: PageQuery): Promise<Page<RedemptionBody>> {
    const tx = RequestContext.tx();
    const { tenantId } = RequestContext.tenant();
    const before = afterCursor(query.cursor);
    const conditions: SQL[] = [eq(redemptions.locationId, locationId)];
    if (before !== undefined) conditions.push(lt(redemptions.id, before));
    const items = await this.loadRedemptions(tx, tenantId, and(...conditions), query.limit + 1);
    return pageOf(items, query.limit, (item) => item.id);
  }

  /**
   * Voids need someone who may approve voids at the branch. When that person asks, it takes effect
   * at once (recorded as self-approved); anyone else's request waits for an approver.
   */
  async requestVoid(
    locationId: string,
    redemptionId: string,
    input: VoidRedemptionRequest,
  ): Promise<VoidRequestBody> {
    const tx = RequestContext.tx();
    const tenant = RequestContext.tenant();
    const { userId } = RequestContext.auth();
    const redemption = await this.lockRedemption(tx, tenant.tenantId, locationId, redemptionId);
    if (redemption === undefined) throw problem.notFound('redemption');
    if (redemption.status === 'voided') {
      throw problem.conflict('redemption_voided', 'This redemption has already been voided.');
    }
    const pending = await tx
      .select({ id: redemptionVoidRequests.id })
      .from(redemptionVoidRequests)
      .where(
        and(
          eq(redemptionVoidRequests.tenantId, tenant.tenantId),
          eq(redemptionVoidRequests.redemptionId, redemptionId),
          eq(redemptionVoidRequests.status, 'pending'),
        ),
      )
      .limit(1);
    if (pending.length > 0) {
      throw problem.conflict(
        'void_already_requested',
        'Someone has already asked to void this redemption. A manager needs to approve or reject that request first.',
      );
    }

    const selfApproved = can(tenant, 'redemption.void.approve', { locationId });
    const now = new Date();
    const id = newId();
    await tx.insert(redemptionVoidRequests).values({
      id,
      tenantId: tenant.tenantId,
      redemptionId,
      locationId,
      status: selfApproved ? 'approved' : 'pending',
      reason: input.reason,
      requestedByUserId: userId,
      decidedByUserId: selfApproved ? userId : null,
      decidedAt: selfApproved ? now : null,
    });
    if (selfApproved) await this.applyVoid(tx, tenant.tenantId, redemption, now);

    await this.audit.tenantEvent(tenant.tenantId, {
      action: selfApproved ? 'redemption.voided' : 'redemption.void_requested',
      targetType: 'redemption',
      targetId: redemptionId,
      locationId,
      metadata: {
        voidRequestId: id,
        rewardId: redemption.rewardId,
        reason: input.reason,
        selfApproved,
      },
    });
    await this.audit.publish({
      type: selfApproved ? 'redemption.voided' : 'redemption.void_requested',
      tenantId: tenant.tenantId,
      aggregateType: 'redemption',
      aggregateId: redemptionId,
      payload: { redemptionId, voidRequestId: id, rewardId: redemption.rewardId, locationId },
    });
    return this.loadVoidRequest(tx, tenant.tenantId, id);
  }

  async listVoidRequests(query: VoidRequestListQuery): Promise<Page<VoidRequestBody>> {
    const tx = RequestContext.tx();
    const principal = RequestContext.tenant();
    const conditions: SQL[] = [eq(redemptionVoidRequests.status, query.status)];
    if (query.locationId !== undefined) {
      if (!can(principal, 'redemption.void.approve', { locationId: query.locationId })) {
        throw problem.notFound('location');
      }
      conditions.push(eq(redemptionVoidRequests.locationId, query.locationId));
    } else if (!principal.allLocations) {
      if (principal.locationIds.length === 0) return { items: [], nextCursor: null };
      conditions.push(inArray(redemptionVoidRequests.locationId, [...principal.locationIds]));
    }
    const before = afterCursor(query.cursor);
    if (before !== undefined) conditions.push(lt(redemptionVoidRequests.id, before));
    const items = await this.loadVoidRequests(
      tx,
      principal.tenantId,
      and(...conditions),
      query.limit + 1,
    );
    return pageOf(items, query.limit, (item) => item.id);
  }

  async decide(
    locationId: string,
    voidRequestId: string,
    expectedVersion: number,
    decision: 'approve' | 'reject',
    input: VoidDecisionRequest,
  ): Promise<VoidRequestBody> {
    const tx = RequestContext.tx();
    const { tenantId } = RequestContext.tenant();
    const { userId } = RequestContext.auth();
    const request = (
      await tx
        .select()
        .from(redemptionVoidRequests)
        .where(
          and(
            eq(redemptionVoidRequests.tenantId, tenantId),
            eq(redemptionVoidRequests.id, voidRequestId),
            eq(redemptionVoidRequests.locationId, locationId),
          ),
        )
        .limit(1)
        .for('update')
    )[0];
    if (request === undefined) throw problem.notFound('void request');
    if (request.version !== expectedVersion) throw problem.preconditionFailed();
    if (request.status !== 'pending') {
      throw problem.conflict('void_request_decided', 'This request has already been decided.');
    }

    const now = new Date();
    if (decision === 'approve') {
      const redemption = await this.lockRedemption(tx, tenantId, locationId, request.redemptionId);
      // A pending request blocks every other void of its redemption, so it is still live.
      if (redemption === undefined || redemption.status !== 'completed') {
        throw new Error(`Redemption ${request.redemptionId} is not live under a pending void`);
      }
      await this.applyVoid(tx, tenantId, redemption, now);
    }
    await tx
      .update(redemptionVoidRequests)
      .set({
        status: decision === 'approve' ? 'approved' : 'rejected',
        decidedByUserId: userId,
        decidedAt: now,
        decisionNote: input.note ?? null,
        version: sql`${redemptionVoidRequests.version} + 1`,
        updatedAt: now,
      })
      .where(
        and(
          eq(redemptionVoidRequests.tenantId, tenantId),
          eq(redemptionVoidRequests.id, request.id),
        ),
      );

    const action = decision === 'approve' ? 'redemption.voided' : 'redemption.void_rejected';
    await this.audit.tenantEvent(tenantId, {
      action,
      targetType: 'redemption',
      targetId: request.redemptionId,
      locationId,
      metadata: {
        voidRequestId: request.id,
        requestedByUserId: request.requestedByUserId,
        reason: request.reason,
        ...(input.note === undefined ? {} : { note: input.note }),
        selfApproved: false,
      },
    });
    await this.audit.publish({
      type: action,
      tenantId,
      aggregateType: 'redemption',
      aggregateId: request.redemptionId,
      payload: { redemptionId: request.redemptionId, voidRequestId: request.id, locationId },
    });
    return this.loadVoidRequest(tx, tenantId, request.id);
  }

  // ── Internals ────────────────────────────────────────────────────────────────────────────────

  /** Members with every branch pass the scope check for any id, so the branch itself is checked. */
  private async assertOpenBranch(tx: Transaction, tenantId: string, locationId: string) {
    const branch = (
      await tx
        .select({ status: locations.status })
        .from(locations)
        .where(and(eq(locations.tenantId, tenantId), eq(locations.id, locationId)))
        .limit(1)
    )[0];
    if (branch === undefined) throw problem.notFound('location');
    if (branch.status !== 'active') {
      throw problem.conflict(
        'location_archived',
        'This branch is archived, so vouchers cannot be redeemed here.',
      );
    }
  }

  private async findByCode(tx: Transaction, tenantId: string, code: string, lock: boolean) {
    const query = tx
      .select({ reward: issuedRewards, campaignName: campaigns.name })
      .from(issuedRewards)
      .innerJoin(
        campaigns,
        and(
          eq(campaigns.tenantId, issuedRewards.tenantId),
          eq(campaigns.id, issuedRewards.campaignId),
        ),
      )
      .where(
        and(
          eq(issuedRewards.tenantId, tenantId),
          inArray(issuedRewards.codeHash, this.codes.lookupHashes(code)),
        ),
      )
      .limit(1);
    const row = (await (lock ? query.for('update', { of: issuedRewards }) : query))[0];
    if (row === undefined) throw voucherNotFound();
    return row;
  }

  private async lockRedemption(
    tx: Transaction,
    tenantId: string,
    locationId: string,
    redemptionId: string,
  ): Promise<RedemptionRow | undefined> {
    return (
      await tx
        .select()
        .from(redemptions)
        .where(
          and(
            eq(redemptions.tenantId, tenantId),
            eq(redemptions.id, redemptionId),
            eq(redemptions.locationId, locationId),
          ),
        )
        .limit(1)
        .for('update')
    )[0];
  }

  /** Reverses a live redemption and gives the voucher back. The redemption row is already locked. */
  private async applyVoid(
    tx: Transaction,
    tenantId: string,
    redemption: RedemptionRow,
    now: Date,
  ): Promise<void> {
    await tx
      .select({ id: issuedRewards.id })
      .from(issuedRewards)
      .where(and(eq(issuedRewards.tenantId, tenantId), eq(issuedRewards.id, redemption.rewardId)))
      .for('update');
    const voided = await tx
      .update(redemptions)
      .set({ status: 'voided', voidedAt: now, updatedAt: now })
      .where(
        and(
          eq(redemptions.tenantId, tenantId),
          eq(redemptions.id, redemption.id),
          eq(redemptions.status, 'completed'),
        ),
      )
      .returning({ id: redemptions.id });
    const restored = await tx
      .update(issuedRewards)
      .set({
        status: 'issued',
        redeemedAt: null,
        version: sql`${issuedRewards.version} + 1`,
        updatedAt: now,
      })
      .where(
        and(
          eq(issuedRewards.tenantId, tenantId),
          eq(issuedRewards.id, redemption.rewardId),
          eq(issuedRewards.status, 'redeemed'),
        ),
      )
      .returning({ id: issuedRewards.id });
    // A live redemption always means a redeemed voucher; anything else is a broken invariant.
    if (voided.length !== 1 || restored.length !== 1) {
      throw new Error(`Redemption ${redemption.id} and its voucher are out of step`);
    }
  }

  private async loadRedemption(tx: Transaction, tenantId: string, id: string) {
    const [item] = await this.loadRedemptions(tx, tenantId, eq(redemptions.id, id), 1);
    if (item === undefined) throw new Error(`Redemption ${id} not found after write`);
    return item;
  }

  private async loadRedemptions(
    tx: Transaction,
    tenantId: string,
    where: SQL | undefined,
    limit: number,
  ): Promise<RedemptionBody[]> {
    const rows = await tx
      .select({
        redemption: redemptions,
        prizeName: issuedRewards.prizeName,
        campaignName: campaigns.name,
        locationName: locations.name,
        redeemedByName: users.displayName,
      })
      .from(redemptions)
      .innerJoin(
        issuedRewards,
        and(
          eq(issuedRewards.tenantId, redemptions.tenantId),
          eq(issuedRewards.id, redemptions.rewardId),
        ),
      )
      .innerJoin(
        campaigns,
        and(
          eq(campaigns.tenantId, issuedRewards.tenantId),
          eq(campaigns.id, issuedRewards.campaignId),
        ),
      )
      .innerJoin(
        locations,
        and(eq(locations.tenantId, redemptions.tenantId), eq(locations.id, redemptions.locationId)),
      )
      .innerJoin(users, eq(users.id, redemptions.redeemedByUserId))
      .where(and(eq(redemptions.tenantId, tenantId), where))
      .orderBy(desc(redemptions.id))
      .limit(limit);

    const latest = new Map<string, ReturnType<typeof toVoidSummary>>();
    if (rows.length > 0) {
      const requests = await tx
        .select({
          request: redemptionVoidRequests,
          requestedByName: requester.displayName,
          decidedByName: decider.displayName,
        })
        .from(redemptionVoidRequests)
        .innerJoin(requester, eq(requester.id, redemptionVoidRequests.requestedByUserId))
        .leftJoin(decider, eq(decider.id, redemptionVoidRequests.decidedByUserId))
        .where(
          and(
            eq(redemptionVoidRequests.tenantId, tenantId),
            inArray(
              redemptionVoidRequests.redemptionId,
              rows.map((row) => row.redemption.id),
            ),
          ),
        )
        .orderBy(desc(redemptionVoidRequests.id));
      for (const request of requests) {
        if (!latest.has(request.request.redemptionId)) {
          latest.set(request.request.redemptionId, toVoidSummary(request));
        }
      }
    }

    return rows.map((row) => ({
      ...toRedemptionSummary(row.redemption, row),
      voidRequest: latest.get(row.redemption.id) ?? null,
    }));
  }

  private async loadVoidRequest(tx: Transaction, tenantId: string, id: string) {
    const [item] = await this.loadVoidRequests(tx, tenantId, eq(redemptionVoidRequests.id, id), 1);
    if (item === undefined) throw new Error(`Void request ${id} not found after write`);
    return item;
  }

  private async loadVoidRequests(
    tx: Transaction,
    tenantId: string,
    where: SQL | undefined,
    limit: number,
  ): Promise<VoidRequestBody[]> {
    const rows = await tx
      .select({
        request: redemptionVoidRequests,
        requestedByName: requester.displayName,
        decidedByName: decider.displayName,
        redemption: redemptions,
        prizeName: issuedRewards.prizeName,
        campaignName: campaigns.name,
        locationName: locations.name,
        redeemedByName: redeemer.displayName,
      })
      .from(redemptionVoidRequests)
      .innerJoin(
        redemptions,
        and(
          eq(redemptions.tenantId, redemptionVoidRequests.tenantId),
          eq(redemptions.id, redemptionVoidRequests.redemptionId),
        ),
      )
      .innerJoin(
        issuedRewards,
        and(
          eq(issuedRewards.tenantId, redemptions.tenantId),
          eq(issuedRewards.id, redemptions.rewardId),
        ),
      )
      .innerJoin(
        campaigns,
        and(
          eq(campaigns.tenantId, issuedRewards.tenantId),
          eq(campaigns.id, issuedRewards.campaignId),
        ),
      )
      .innerJoin(
        locations,
        and(eq(locations.tenantId, redemptions.tenantId), eq(locations.id, redemptions.locationId)),
      )
      .innerJoin(requester, eq(requester.id, redemptionVoidRequests.requestedByUserId))
      .leftJoin(decider, eq(decider.id, redemptionVoidRequests.decidedByUserId))
      .innerJoin(redeemer, eq(redeemer.id, redemptions.redeemedByUserId))
      .where(and(eq(redemptionVoidRequests.tenantId, tenantId), where))
      .orderBy(desc(redemptionVoidRequests.id))
      .limit(limit);
    return rows.map((row) => ({
      ...toVoidSummary(row),
      redemption: toRedemptionSummary(row.redemption, {
        prizeName: row.prizeName,
        campaignName: row.campaignName,
        locationName: row.locationName,
        redeemedByName: row.redeemedByName,
      }),
    }));
  }
}

function toRedemptionSummary(
  row: RedemptionRow,
  names: { prizeName: string; campaignName: string; locationName: string; redeemedByName: string },
) {
  return {
    id: row.id,
    status: row.status,
    prizeName: names.prizeName,
    campaignName: names.campaignName,
    demo: row.demo,
    location: { id: row.locationId, name: names.locationName },
    redeemedAt: row.createdAt.toISOString(),
    redeemedBy: { name: names.redeemedByName },
    voidedAt: row.voidedAt?.toISOString() ?? null,
  };
}

function toVoidSummary(row: {
  request: VoidRequestRow;
  requestedByName: string;
  decidedByName: string | null;
}) {
  return {
    id: row.request.id,
    status: row.request.status,
    reason: row.request.reason,
    requestedAt: row.request.createdAt.toISOString(),
    requestedBy: { name: row.requestedByName },
    decidedAt: row.request.decidedAt?.toISOString() ?? null,
    decidedBy: row.decidedByName === null ? null : { name: row.decidedByName },
    decisionNote: row.request.decisionNote,
    version: row.request.version,
  };
}
