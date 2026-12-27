import { Injectable, Logger } from '@nestjs/common';
import { VOUCHER_VALID_DAYS, type CustomerVoucher, type VoucherStatus } from '@qbuzz/contracts';
import { gameOutcomes, gameSessions, issuedRewards, newId, type Transaction } from '@qbuzz/db';
import { and, desc, eq, sql } from 'drizzle-orm';
import type { z } from 'zod';
import { AuditService } from '../../core/audit.service.js';
import { VoucherCodes } from './voucher-codes.js';

export type IssuedRewardRow = typeof issuedRewards.$inferSelect;
type CustomerVoucherBody = z.input<typeof CustomerVoucher>;

/** How many of a device's vouchers the play page lists. */
const DEVICE_VOUCHER_LIMIT = 20;

/** Expiry is derived, not stored: an unused voucher whose last day has passed. */
export function voucherStatus(
  row: Pick<IssuedRewardRow, 'status' | 'expiresAt'>,
  now: Date,
): VoucherStatus {
  if (row.status === 'redeemed' || row.status === 'cancelled') return row.status;
  return row.expiresAt <= now ? 'expired' : 'issued';
}

/**
 * Issues vouchers for wins and shows them to the phone that won them. Issuing runs inside the spin
 * transaction, so an outcome with a prize and its voucher are committed together or not at all.
 */
@Injectable()
export class VouchersService {
  private readonly logger = new Logger('VouchersService');

  constructor(
    private readonly codes: VoucherCodes,
    private readonly audit: AuditService,
  ) {}

  async issue(
    tx: Transaction,
    input: {
      tenantId: string;
      campaignId: string;
      outcomeId: string;
      prize: { id: string; name: string };
      locationId: string;
      /** The branch's time zone and the local date of the play: the voucher ends at midnight there. */
      timeZone: string;
      playDate: string;
      demo: boolean;
    },
  ): Promise<IssuedRewardRow> {
    const id = newId();
    const { hash } = this.codes.issue(id);
    const [row] = await tx
      .insert(issuedRewards)
      .values({
        id,
        tenantId: input.tenantId,
        campaignId: input.campaignId,
        outcomeId: input.outcomeId,
        prizeId: input.prize.id,
        prizeName: input.prize.name,
        issuedLocationId: input.locationId,
        codeHash: hash,
        demo: input.demo,
        // Valid through the whole of the last day: expires at the next local midnight.
        expiresAt: sql`((${input.playDate}::date + ${VOUCHER_VALID_DAYS + 1}::int)::timestamp at time zone ${input.timeZone})`,
      })
      .returning();
    if (row === undefined) throw new Error('Voucher insert returned no row');
    await this.audit.publish({
      type: 'reward.issued',
      tenantId: input.tenantId,
      aggregateType: 'issued_reward',
      aggregateId: id,
      payload: {
        rewardId: id,
        campaignId: input.campaignId,
        prizeId: input.prize.id,
        locationId: input.locationId,
        demo: input.demo,
      },
    });
    return row;
  }

  async forOutcome(
    tx: Transaction,
    tenantId: string,
    outcomeId: string,
  ): Promise<IssuedRewardRow | undefined> {
    return (
      await tx
        .select()
        .from(issuedRewards)
        .where(and(eq(issuedRewards.tenantId, tenantId), eq(issuedRewards.outcomeId, outcomeId)))
        .limit(1)
    )[0];
  }

  /** Every voucher this device won in the campaign, on any day, newest first. */
  async forDevice(
    tx: Transaction,
    tenantId: string,
    campaignId: string,
    deviceHash: Buffer,
  ): Promise<IssuedRewardRow[]> {
    const rows = await tx
      .select({ reward: issuedRewards })
      .from(issuedRewards)
      .innerJoin(
        gameOutcomes,
        and(
          eq(gameOutcomes.tenantId, issuedRewards.tenantId),
          eq(gameOutcomes.id, issuedRewards.outcomeId),
        ),
      )
      .innerJoin(
        gameSessions,
        and(
          eq(gameSessions.tenantId, gameOutcomes.tenantId),
          eq(gameSessions.id, gameOutcomes.sessionId),
        ),
      )
      .where(
        and(
          eq(issuedRewards.tenantId, tenantId),
          eq(gameSessions.campaignId, campaignId),
          eq(gameSessions.deviceHash, deviceHash),
        ),
      )
      .orderBy(desc(issuedRewards.id))
      .limit(DEVICE_VOUCHER_LIMIT);
    return rows.map((row) => row.reward);
  }

  /** The winner's view. The code is shown only while the voucher can be used. */
  toCustomer(row: IssuedRewardRow, now: Date): CustomerVoucherBody {
    const status = voucherStatus(row, now);
    let code: string | null = null;
    if (status === 'issued') {
      code = this.codes.reveal(row.id, row.codeHash);
      if (code === null) {
        this.logger.warn(
          { rewardId: row.id },
          'Voucher was issued under a key that is no longer configured; its code cannot be shown',
        );
      }
    }
    return {
      code,
      prizeName: row.prizeName,
      status,
      issuedAt: row.createdAt.toISOString(),
      expiresAt: row.expiresAt.toISOString(),
      redeemedAt: row.redeemedAt?.toISOString() ?? null,
      cancelledAt: row.cancelledAt?.toISOString() ?? null,
      demo: row.demo,
    };
  }
}
