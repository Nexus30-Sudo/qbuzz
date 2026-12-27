import { Injectable } from '@nestjs/common';
import type {
  CancelVoucherRequest,
  RedemptionExportRow,
  RewardsExportRequest,
  RewardsReport,
  RewardsReportQuery,
  TenantPrincipal,
  TenantVoucher,
  VoucherListQuery,
  VoucherListStatus,
} from '@qbuzz/contracts';
import {
  campaigns,
  issuedRewards,
  locations,
  redemptionVoidRequests,
  redemptions,
  users,
  type Transaction,
} from '@qbuzz/db';
import { and, asc, desc, eq, gt, inArray, lt, lte, sql, type SQL } from 'drizzle-orm';
import { alias, type AnyPgColumn } from 'drizzle-orm/pg-core';
import type { z } from 'zod';
import { ProblemError, problem } from '../../common/problem.js';
import { RequestContext } from '../../common/request-context.js';
import { AuditService } from '../../core/audit.service.js';
import { afterCursor, pageOf, type Page } from './paging.js';
import { VoucherCodes } from './voucher-codes.js';
import { voucherStatus, type IssuedRewardRow } from './vouchers.service.js';

type TenantVoucherBody = z.input<typeof TenantVoucher>;
type RewardsReportBody = z.input<typeof RewardsReport>;
type RedemptionExportRowBody = z.input<typeof RedemptionExportRow>;
/** Branch ids a member may see; undefined when they see every branch. */
type Scope = readonly string[] | undefined;
type ReportRange = Pick<RewardsReportQuery, 'from' | 'to' | 'campaignId'>;

const redeemLocation = alias(locations, 'redeem_location');
const redeemer = alias(users, 'redeemer');
const canceller = alias(users, 'canceller');
const requester = alias(users, 'requester');
const approver = alias(users, 'approver');

function scopeOf(principal: TenantPrincipal): Scope {
  return principal.allLocations ? undefined : [...principal.locationIds];
}

function inScope(column: AnyPgColumn, scope: Scope): SQL | undefined {
  if (scope === undefined) return undefined;
  return scope.length === 0 ? sql`false` : inArray(column, [...scope]);
}

function canSee(scope: Scope, locationId: string): boolean {
  return scope === undefined || scope.includes(locationId);
}

function statusCondition(status: VoucherListStatus, now: Date): SQL | undefined {
  switch (status) {
    case 'all':
      return undefined;
    case 'open':
      return and(eq(issuedRewards.status, 'issued'), gt(issuedRewards.expiresAt, now));
    case 'expired':
      return and(eq(issuedRewards.status, 'issued'), lte(issuedRewards.expiresAt, now));
    case 'redeemed':
      return eq(issuedRewards.status, 'redeemed');
    case 'cancelled':
      return eq(issuedRewards.status, 'cancelled');
  }
}

/** Something happened from the first day to the last, each branch counting its own days. */
function onBranchDays(column: AnyPgColumn, timeZone: AnyPgColumn, range: ReportRange): SQL {
  return sql`${column} >= (${range.from}::date::timestamp at time zone ${timeZone}) and ${column} < ((${range.to}::date + 1)::timestamp at time zone ${timeZone})`;
}

function voucherNotFound(): ProblemError {
  return new ProblemError(
    404,
    'voucher_not_found',
    'Not found',
    'No voucher matches this code. Check it and try again.',
  );
}

/**
 * Rewards in the dashboard: vouchers won and what happened to them, cancelling an unused voucher,
 * the report and the downloads for the accounts. reward.read is not a branch-scoped permission, so
 * members limited to some branches are limited here, by the branch where each voucher was won (and,
 * for the redemptions download, the branch where it was redeemed).
 *
 * Cancelling locks only the voucher row, like redeeming, so the two can never both win: whichever
 * locks first decides, and the other sees the new status.
 */
@Injectable()
export class RewardsService {
  constructor(
    private readonly codes: VoucherCodes,
    private readonly audit: AuditService,
  ) {}

  async list(query: VoucherListQuery): Promise<Page<TenantVoucherBody>> {
    const tx = RequestContext.tx();
    const principal = RequestContext.tenant();
    const scope = scopeOf(principal);
    if (query.locationId !== undefined && !canSee(scope, query.locationId)) {
      throw problem.notFound('location');
    }
    const now = new Date();
    const before = afterCursor(query.cursor);
    const items = await this.loadVouchers(
      tx,
      principal.tenantId,
      and(
        inScope(issuedRewards.issuedLocationId, scope),
        statusCondition(query.status, now),
        query.campaignId === undefined ? undefined : eq(issuedRewards.campaignId, query.campaignId),
        query.locationId === undefined
          ? undefined
          : eq(issuedRewards.issuedLocationId, query.locationId),
        before === undefined ? undefined : lt(issuedRewards.id, before),
      ),
      'newest',
      query.limit + 1,
      now,
    );
    return pageOf(items, query.limit, (item) => item.id);
  }

  async find(code: string): Promise<TenantVoucherBody> {
    const tx = RequestContext.tx();
    const principal = RequestContext.tenant();
    const [item] = await this.loadVouchers(
      tx,
      principal.tenantId,
      and(
        inArray(issuedRewards.codeHash, this.codes.lookupHashes(code)),
        inScope(issuedRewards.issuedLocationId, scopeOf(principal)),
      ),
      'newest',
      1,
      new Date(),
    );
    if (item === undefined) throw voucherNotFound();
    return item;
  }

  async cancel(
    voucherId: string,
    expectedVersion: number,
    input: CancelVoucherRequest,
  ): Promise<TenantVoucherBody> {
    const tx = RequestContext.tx();
    const principal = RequestContext.tenant();
    const { userId } = RequestContext.auth();
    const reward: IssuedRewardRow | undefined = (
      await tx
        .select()
        .from(issuedRewards)
        .where(and(eq(issuedRewards.tenantId, principal.tenantId), eq(issuedRewards.id, voucherId)))
        .limit(1)
        .for('update')
    )[0];
    if (reward === undefined || !canSee(scopeOf(principal), reward.issuedLocationId)) {
      throw problem.notFound('voucher');
    }
    if (reward.version !== expectedVersion) throw problem.preconditionFailed();
    const now = new Date();
    const status = voucherStatus(reward, now);
    if (status === 'redeemed') {
      throw problem.conflict(
        'voucher_redeemed',
        'This voucher has been redeemed, so it cannot be cancelled. To reverse the redemption, ask for an undo instead.',
      );
    }
    if (status === 'cancelled') {
      throw problem.conflict('voucher_cancelled', 'This voucher has already been cancelled.');
    }
    if (status === 'expired') {
      throw problem.conflict(
        'voucher_expired',
        'This voucher has expired, so there is nothing to cancel.',
      );
    }

    const updated = await tx
      .update(issuedRewards)
      .set({
        status: 'cancelled',
        cancelledAt: now,
        cancelledByUserId: userId,
        cancelReason: input.reason,
        cancelNote: input.note ?? null,
        version: sql`${issuedRewards.version} + 1`,
        updatedAt: now,
      })
      .where(
        and(
          eq(issuedRewards.tenantId, principal.tenantId),
          eq(issuedRewards.id, reward.id),
          eq(issuedRewards.status, 'issued'),
        ),
      )
      .returning({ id: issuedRewards.id });
    // The row is locked above, so this can only fail if the invariant itself is broken.
    if (updated.length !== 1) throw new Error(`Voucher ${reward.id} changed while locked`);

    await this.audit.tenantEvent(principal.tenantId, {
      action: 'voucher.cancelled',
      targetType: 'issued_reward',
      targetId: reward.id,
      locationId: reward.issuedLocationId,
      metadata: {
        campaignId: reward.campaignId,
        prizeName: reward.prizeName,
        reason: input.reason,
        ...(input.note === undefined ? {} : { note: input.note }),
        demo: reward.demo,
      },
    });
    await this.audit.publish({
      type: 'reward.cancelled',
      tenantId: principal.tenantId,
      aggregateType: 'issued_reward',
      aggregateId: reward.id,
      payload: {
        rewardId: reward.id,
        campaignId: reward.campaignId,
        locationId: reward.issuedLocationId,
        reason: input.reason,
        demo: reward.demo,
      },
    });
    const [item] = await this.loadVouchers(
      tx,
      principal.tenantId,
      eq(issuedRewards.id, reward.id),
      'newest',
      1,
      now,
    );
    if (item === undefined) throw new Error(`Voucher ${reward.id} not found after write`);
    return item;
  }

  async report(query: RewardsReportQuery): Promise<RewardsReportBody> {
    const tx = RequestContext.tx();
    const principal = RequestContext.tenant();
    const wonInPeriod = and(
      eq(issuedRewards.tenantId, principal.tenantId),
      onBranchDays(issuedRewards.createdAt, locations.timezone, query),
      query.campaignId === undefined ? undefined : eq(issuedRewards.campaignId, query.campaignId),
      inScope(issuedRewards.issuedLocationId, scopeOf(principal)),
    );
    const branchJoin = and(
      eq(locations.tenantId, issuedRewards.tenantId),
      eq(locations.id, issuedRewards.issuedLocationId),
    );
    const rows = await tx
      .select({
        locationId: issuedRewards.issuedLocationId,
        locationName: locations.name,
        won: sql<number>`count(*)::int`,
        redeemed: sql<number>`(count(*) filter (where ${issuedRewards.status} = 'redeemed'))::int`,
        open: sql<number>`(count(*) filter (where ${issuedRewards.status} = 'issued' and ${issuedRewards.expiresAt} > now()))::int`,
        expired: sql<number>`(count(*) filter (where ${issuedRewards.status} = 'issued' and ${issuedRewards.expiresAt} <= now()))::int`,
        cancelled: sql<number>`(count(*) filter (where ${issuedRewards.status} = 'cancelled'))::int`,
        demo: sql<number>`(count(*) filter (where ${issuedRewards.demo}))::int`,
      })
      .from(issuedRewards)
      .innerJoin(locations, branchJoin)
      .where(wonInPeriod)
      .groupBy(issuedRewards.issuedLocationId, locations.name)
      .orderBy(asc(locations.name));
    const undone = await tx
      .select({
        locationId: issuedRewards.issuedLocationId,
        undone: sql<number>`count(*)::int`,
      })
      .from(redemptions)
      .innerJoin(
        issuedRewards,
        and(
          eq(issuedRewards.tenantId, redemptions.tenantId),
          eq(issuedRewards.id, redemptions.rewardId),
        ),
      )
      .innerJoin(locations, branchJoin)
      .where(and(wonInPeriod, eq(redemptions.status, 'voided')))
      .groupBy(issuedRewards.issuedLocationId);
    const undoneAt = new Map(undone.map((row) => [row.locationId, row.undone]));
    const campaignChoices = await tx
      .selectDistinct({ id: campaigns.id, name: campaigns.name })
      .from(issuedRewards)
      .innerJoin(locations, branchJoin)
      .innerJoin(
        campaigns,
        and(
          eq(campaigns.tenantId, issuedRewards.tenantId),
          eq(campaigns.id, issuedRewards.campaignId),
        ),
      )
      .where(
        and(
          eq(issuedRewards.tenantId, principal.tenantId),
          onBranchDays(issuedRewards.createdAt, locations.timezone, query),
          inScope(issuedRewards.issuedLocationId, scopeOf(principal)),
        ),
      )
      .orderBy(asc(campaigns.name), asc(campaigns.id));

    const byBranch = rows.map((row) => ({
      location: { id: row.locationId, name: row.locationName },
      won: row.won,
      redeemed: row.redeemed,
      open: row.open,
      expired: row.expired,
      cancelled: row.cancelled,
      undone: undoneAt.get(row.locationId) ?? 0,
    }));
    const sum = (key: 'won' | 'redeemed' | 'open' | 'expired' | 'cancelled' | 'undone') =>
      byBranch.reduce((total, branch) => total + branch[key], 0);
    return {
      from: query.from,
      to: query.to,
      totals: {
        won: sum('won'),
        redeemed: sum('redeemed'),
        open: sum('open'),
        expired: sum('expired'),
        cancelled: sum('cancelled'),
        undone: sum('undone'),
      },
      byBranch,
      demoVouchers: rows.reduce((total, row) => total + row.demo, 0),
      campaigns: campaignChoices,
    };
  }

  /** Every redemption made in the period at the branches the caller can see, oldest first. */
  async exportRedemptions(query: RewardsExportRequest): Promise<Page<RedemptionExportRowBody>> {
    const tx = RequestContext.tx();
    const principal = RequestContext.tenant();
    const after = afterCursor(query.cursor);
    const rows = await tx
      .select({
        redemption: redemptions,
        redeemLocationName: redeemLocation.name,
        redeemTimeZone: redeemLocation.timezone,
        voucherId: issuedRewards.id,
        prizeName: issuedRewards.prizeName,
        demo: issuedRewards.demo,
        wonAt: issuedRewards.createdAt,
        wonLocationId: issuedRewards.issuedLocationId,
        wonLocationName: locations.name,
        wonTimeZone: locations.timezone,
        campaignName: campaigns.name,
        redeemedByName: redeemer.displayName,
        undoAt: redemptionVoidRequests.decidedAt,
        undoReason: redemptionVoidRequests.reason,
        undoRequestedBy: requester.displayName,
        undoApprovedBy: approver.displayName,
      })
      .from(redemptions)
      .innerJoin(
        redeemLocation,
        and(
          eq(redeemLocation.tenantId, redemptions.tenantId),
          eq(redeemLocation.id, redemptions.locationId),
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
        locations,
        and(
          eq(locations.tenantId, issuedRewards.tenantId),
          eq(locations.id, issuedRewards.issuedLocationId),
        ),
      )
      .innerJoin(
        campaigns,
        and(
          eq(campaigns.tenantId, issuedRewards.tenantId),
          eq(campaigns.id, issuedRewards.campaignId),
        ),
      )
      .innerJoin(redeemer, eq(redeemer.id, redemptions.redeemedByUserId))
      // An undone redemption has exactly one approved request (unique index).
      .leftJoin(
        redemptionVoidRequests,
        and(
          eq(redemptionVoidRequests.tenantId, redemptions.tenantId),
          eq(redemptionVoidRequests.redemptionId, redemptions.id),
          eq(redemptionVoidRequests.status, 'approved'),
        ),
      )
      .leftJoin(requester, eq(requester.id, redemptionVoidRequests.requestedByUserId))
      .leftJoin(approver, eq(approver.id, redemptionVoidRequests.decidedByUserId))
      .where(
        and(
          eq(redemptions.tenantId, principal.tenantId),
          onBranchDays(redemptions.createdAt, redeemLocation.timezone, query),
          query.campaignId === undefined
            ? undefined
            : eq(issuedRewards.campaignId, query.campaignId),
          inScope(redemptions.locationId, scopeOf(principal)),
          after === undefined ? undefined : gt(redemptions.id, after),
        ),
      )
      .orderBy(asc(redemptions.id))
      .limit(query.limit + 1);
    if (query.cursor === undefined)
      await this.auditExport(principal.tenantId, 'redemptions', query);

    const items = rows.map((row): RedemptionExportRowBody => ({
      id: row.redemption.id,
      redeemedAt: row.redemption.createdAt.toISOString(),
      location: {
        id: row.redemption.locationId,
        name: row.redeemLocationName,
        timeZone: row.redeemTimeZone,
      },
      prizeName: row.prizeName,
      campaignName: row.campaignName,
      demo: row.demo,
      redeemedBy: { name: row.redeemedByName },
      status: row.redemption.status,
      undo:
        row.undoAt === null ||
        row.undoReason === null ||
        row.undoRequestedBy === null ||
        row.undoApprovedBy === null
          ? null
          : {
              at: row.undoAt.toISOString(),
              reason: row.undoReason,
              requestedBy: { name: row.undoRequestedBy },
              approvedBy: { name: row.undoApprovedBy },
            },
      voucher: {
        id: row.voucherId,
        wonAt: row.wonAt.toISOString(),
        location: { id: row.wonLocationId, name: row.wonLocationName, timeZone: row.wonTimeZone },
      },
    }));
    return pageOf(items, query.limit, (item) => item.id);
  }

  /** Every voucher won in the period at the branches the caller can see, oldest first. */
  async exportVouchers(query: RewardsExportRequest): Promise<Page<TenantVoucherBody>> {
    const tx = RequestContext.tx();
    const principal = RequestContext.tenant();
    const after = afterCursor(query.cursor);
    const items = await this.loadVouchers(
      tx,
      principal.tenantId,
      and(
        onBranchDays(issuedRewards.createdAt, locations.timezone, query),
        query.campaignId === undefined ? undefined : eq(issuedRewards.campaignId, query.campaignId),
        inScope(issuedRewards.issuedLocationId, scopeOf(principal)),
        after === undefined ? undefined : gt(issuedRewards.id, after),
      ),
      'oldest',
      query.limit + 1,
      new Date(),
    );
    if (query.cursor === undefined) await this.auditExport(principal.tenantId, 'vouchers', query);
    return pageOf(items, query.limit, (item) => item.id);
  }

  // ── Internals ────────────────────────────────────────────────────────────────────────────────

  private async auditExport(
    tenantId: string,
    kind: 'redemptions' | 'vouchers',
    range: ReportRange,
  ) {
    await this.audit.tenantEvent(tenantId, {
      action: 'rewards.exported',
      targetType: 'rewards_report',
      metadata: {
        kind,
        from: range.from,
        to: range.to,
        ...(range.campaignId === undefined ? {} : { campaignId: range.campaignId }),
      },
    });
  }

  /** Vouchers with their campaign, branch, live redemption and cancellation, in id order. */
  private async loadVouchers(
    tx: Transaction,
    tenantId: string,
    where: SQL | undefined,
    order: 'newest' | 'oldest',
    limit: number,
    now: Date,
  ): Promise<TenantVoucherBody[]> {
    const rows = await tx
      .select({
        reward: issuedRewards,
        campaignName: campaigns.name,
        locationName: locations.name,
        timeZone: locations.timezone,
        redeemedAt: redemptions.createdAt,
        redeemedLocationId: redemptions.locationId,
        redeemedLocationName: redeemLocation.name,
        redeemedByName: redeemer.displayName,
        cancelledByName: canceller.displayName,
      })
      .from(issuedRewards)
      .innerJoin(
        campaigns,
        and(
          eq(campaigns.tenantId, issuedRewards.tenantId),
          eq(campaigns.id, issuedRewards.campaignId),
        ),
      )
      .innerJoin(
        locations,
        and(
          eq(locations.tenantId, issuedRewards.tenantId),
          eq(locations.id, issuedRewards.issuedLocationId),
        ),
      )
      // At most one live redemption per voucher (partial unique index).
      .leftJoin(
        redemptions,
        and(
          eq(redemptions.tenantId, issuedRewards.tenantId),
          eq(redemptions.rewardId, issuedRewards.id),
          eq(redemptions.status, 'completed'),
        ),
      )
      .leftJoin(
        redeemLocation,
        and(
          eq(redeemLocation.tenantId, redemptions.tenantId),
          eq(redeemLocation.id, redemptions.locationId),
        ),
      )
      .leftJoin(redeemer, eq(redeemer.id, redemptions.redeemedByUserId))
      .leftJoin(canceller, eq(canceller.id, issuedRewards.cancelledByUserId))
      .where(and(eq(issuedRewards.tenantId, tenantId), where))
      .orderBy(order === 'newest' ? desc(issuedRewards.id) : asc(issuedRewards.id))
      .limit(limit);

    return rows.map((row): TenantVoucherBody => {
      const { reward } = row;
      return {
        id: reward.id,
        prizeName: reward.prizeName,
        campaign: { id: reward.campaignId, name: row.campaignName },
        demo: reward.demo,
        status: voucherStatus(reward, now),
        wonAt: reward.createdAt.toISOString(),
        location: { id: reward.issuedLocationId, name: row.locationName, timeZone: row.timeZone },
        expiresAt: reward.expiresAt.toISOString(),
        redeemed:
          row.redeemedAt === null ||
          row.redeemedLocationId === null ||
          row.redeemedLocationName === null ||
          row.redeemedByName === null
            ? null
            : {
                at: row.redeemedAt.toISOString(),
                location: { id: row.redeemedLocationId, name: row.redeemedLocationName },
                by: { name: row.redeemedByName },
              },
        cancelled:
          reward.cancelledAt === null || reward.cancelReason === null
            ? null
            : {
                at: reward.cancelledAt.toISOString(),
                by: { name: row.cancelledByName ?? 'Someone' },
                reason: reward.cancelReason,
                note: reward.cancelNote,
              },
        version: reward.version,
      };
    });
  }
}
