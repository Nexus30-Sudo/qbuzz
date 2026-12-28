import { Injectable } from '@nestjs/common';
import { hashToken } from '@qbuzz/auth';
import {
  PublicResult,
  PublicSlice,
  type CampaignAvailability,
  type CustomerFeedback,
  type FeedbackRequest,
  type PlayOutcome,
  type PlaySession,
  type PlayView,
} from '@qbuzz/contracts';
import { cryptoRandom } from '@qbuzz/game-sdk';
import {
  applyContext,
  campaignPrizes,
  prizeBudgetEntries,
  campaigns,
  feedbackEntries,
  gameOutcomes,
  gameSessions,
  locations,
  newId,
  qrCodes,
  tenants,
  type Transaction,
} from '@qbuzz/db';
import { createGameRegistry, mysteryBox, scratchWin, spinWin } from '@qbuzz/games';
import { and, asc, eq, gt, sql } from 'drizzle-orm';
import { z } from 'zod';
import { problem } from '../../common/problem.js';
import { RequestContext } from '../../common/request-context.js';
import { readAppearance } from '../campaigns/campaigns.service.js';
import { readGame } from '../campaigns/game-setup.js';
import { VouchersService, type IssuedRewardRow } from '../rewards/vouchers.service.js';

type PlayViewBody = z.input<typeof PlayView>;
type PlaySessionBody = z.input<typeof PlaySession>;
type PlayOutcomeBody = z.input<typeof PlayOutcome>;
type CustomerFeedbackBody = z.input<typeof CustomerFeedback>;
type FeedbackRow = typeof feedbackEntries.$inferSelect;

function toFeedback(row: FeedbackRow): CustomerFeedbackBody {
  return {
    rating: row.rating,
    recommend: row.recommend,
    comment: row.comment,
    createdAt: row.createdAt.toISOString(),
  };
}
type CampaignRow = typeof campaigns.$inferSelect;
type SessionRow = typeof gameSessions.$inferSelect;

const AssignedDisplay = z.object({
  resultId: z.string(),
  resultIndex: z.int().min(0),
  drawnResultId: z.string(),
});

/** Every game version the platform can still play; a campaign plays the version it was saved with. */
const games = createGameRegistry();

/** The customer's view of a campaign's game: odds and labels, never prize ids. Empty for drafts. */
function publicGame(campaign: CampaignRow): PlayViewBody['game'] {
  const draft = campaign.status === 'draft';
  const game = readGame(campaign);
  switch (game.gameType) {
    case 'spin-win':
      return {
        type: game.gameType,
        spinDurationMs: game.config.spinDurationMs,
        slices: draft ? [] : z.array(PublicSlice).parse(spinWin.publicView(game.config).slices),
      };
    case 'scratch-win':
      return {
        type: game.gameType,
        revealPercent: game.config.revealPercent,
        results: draft
          ? []
          : z.array(PublicResult).parse(scratchWin.publicView(game.config).results),
      };
    case 'mystery-box':
      return {
        type: game.gameType,
        boxCount: game.config.boxCount,
        results: draft
          ? []
          : z.array(PublicResult).parse(mysteryBox.publicView(game.config).results),
      };
  }
}

/** A pick is required exactly when the game offers one (Mystery Box), and must be one on offer. */
function checkChoice(count: number | undefined, choice: number | undefined): void {
  const refuse = (code: string, message: string) =>
    problem.validation([{ path: 'body.choice', message, code }], 'Choose again.');
  if (count === undefined) {
    if (choice !== undefined) throw refuse('choice_not_allowed', 'This game has nothing to pick');
    return;
  }
  if (choice === undefined) throw refuse('choice_required', 'Pick one of the boxes');
  if (choice >= count) {
    throw refuse('choice_out_of_range', `Pick a box from 0 to ${String(count - 1)}`);
  }
}

const NOT_LIVE: Record<Exclude<CampaignAvailability, 'live'>, string> = {
  not_started: 'This campaign has not started yet.',
  paused: 'This campaign is paused right now. Please try again later.',
  ended: 'This campaign has ended.',
};

/** Calendar date (YYYY-MM-DD) in the location's time zone. */
export function localDate(timeZone: string, at: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at);
}

/** Whether a campaign accepts play right now. Drafts are reported as not started. */
export function availabilityOf(
  campaign: Pick<CampaignRow, 'status' | 'startsAt' | 'endsAt'>,
  now: Date,
): CampaignAvailability {
  if (campaign.status === 'ended') return 'ended';
  if (campaign.endsAt !== null && now >= campaign.endsAt) return 'ended';
  if (campaign.status === 'draft') return 'not_started';
  if (campaign.status === 'paused') return 'paused';
  if (campaign.startsAt !== null && now < campaign.startsAt) return 'not_started';
  return 'live';
}

interface Resolved {
  tenantId: string;
  tenantName: string;
  /** The business's currency: prize costs and budgets are in its minor units. */
  currency: string;
  qrCode: typeof qrCodes.$inferSelect;
  campaign: CampaignRow;
  location: typeof locations.$inferSelect;
}

type OutcomeRow = typeof gameOutcomes.$inferSelect;

/**
 * Public play. A QR code is resolved by a narrow SECURITY DEFINER function, after which the request
 * runs under that tenant's RLS context like any other. Devices are identified only by the SHA-256
 * of an opaque cookie; there is no customer account yet. A win issues its voucher in the same
 * transaction as the outcome.
 */
@Injectable()
export class PlayService {
  constructor(private readonly vouchers: VouchersService) {}

  async view(code: string, deviceToken: string | undefined): Promise<PlayViewBody> {
    const tx = RequestContext.tx();
    const resolved = await this.resolve(tx, code);
    const { campaign, location } = resolved;
    const now = new Date();

    let play: PlaySessionBody | null = null;
    if (deviceToken !== undefined) {
      const session = (
        await tx
          .select()
          .from(gameSessions)
          .where(
            and(
              eq(gameSessions.tenantId, resolved.tenantId),
              eq(gameSessions.campaignId, campaign.id),
              eq(gameSessions.deviceHash, hashToken(deviceToken)),
              eq(gameSessions.playDate, localDate(location.timezone, now)),
            ),
          )
          .limit(1)
      )[0];
      if (session !== undefined) play = await this.sessionView(tx, session);
    }
    const vouchers =
      deviceToken === undefined
        ? []
        : await this.vouchers.forDevice(tx, resolved.tenantId, campaign.id, hashToken(deviceToken));

    return {
      business: { name: resolved.tenantName },
      // Offered alike to every customer: never tied to their rating, result or prize (M09).
      location: { name: location.name, timeZone: location.timezone, reviewUrl: location.reviewUrl },
      campaign: {
        name: campaign.name,
        availability: availabilityOf(campaign, now),
        startsAt: campaign.startsAt?.toISOString() ?? null,
        endsAt: campaign.endsAt?.toISOString() ?? null,
        demoMode: campaign.demoMode,
      },
      game: publicGame(campaign),
      appearance: readAppearance(campaign.appearance),
      play,
      vouchers: vouchers.map((voucher) => this.vouchers.toCustomer(voucher, now)),
    };
  }

  /** One session per device per campaign per local day; repeating the call returns it. */
  async start(code: string, deviceToken: string | undefined): Promise<PlaySessionBody> {
    const device = this.requireDevice(deviceToken);
    const tx = RequestContext.tx();
    const resolved = await this.resolve(tx, code);
    const now = new Date();
    this.assertLive(resolved.campaign, now);

    const values = {
      id: newId(),
      tenantId: resolved.tenantId,
      campaignId: resolved.campaign.id,
      qrCodeId: resolved.qrCode.id,
      locationId: resolved.location.id,
      deviceHash: device,
      playDate: localDate(resolved.location.timezone, now),
    };
    // A concurrent duplicate waits on the unique index, then reads the committed row.
    await tx
      .insert(gameSessions)
      .values(values)
      .onConflictDoNothing({
        target: [gameSessions.campaignId, gameSessions.deviceHash, gameSessions.playDate],
      });
    const session = (
      await tx
        .select()
        .from(gameSessions)
        .where(
          and(
            eq(gameSessions.tenantId, values.tenantId),
            eq(gameSessions.campaignId, values.campaignId),
            eq(gameSessions.deviceHash, values.deviceHash),
            eq(gameSessions.playDate, values.playDate),
          ),
        )
        .limit(1)
    )[0];
    if (session === undefined) throw new Error('Game session insert returned no row');
    return this.sessionView(tx, session);
  }

  /**
   * Decides the outcome exactly once, for every chance game: the wheel's slice, the scratch card's
   * result or what is in the opened box. The box the customer picks is stored but never read by the
   * draw. Lock order: session row, then the campaign's prize rows (by id), so concurrent plays on one
   * campaign serialise on stock and can never oversell it.
   */
  async complete(
    code: string,
    sessionId: string,
    deviceToken: string | undefined,
    choice: number | undefined,
  ): Promise<PlayOutcomeBody> {
    const device = this.requireDevice(deviceToken);
    const tx = RequestContext.tx();
    const resolved = await this.resolve(tx, code);
    const { tenantId, campaign } = resolved;

    const session = (
      await tx
        .select()
        .from(gameSessions)
        .where(
          and(
            eq(gameSessions.tenantId, tenantId),
            eq(gameSessions.id, sessionId),
            eq(gameSessions.campaignId, campaign.id),
            eq(gameSessions.deviceHash, device),
          ),
        )
        .limit(1)
        .for('update')
    )[0];
    // Another device's session (or a forged id) looks exactly like a missing one.
    if (session === undefined) throw problem.notFound('session');

    // The first valid call decides; a retry, or a later pick of another box, gets the stored result.
    const stored = await this.findOutcome(tx, tenantId, session.id);
    if (stored !== undefined) return this.outcomeView(tx, stored);

    const definition = games.get(campaign.gameType, campaign.gameSchemaVersion);
    if (definition?.assignOutcome === undefined) {
      throw new Error(
        `No playable game ${campaign.gameType}@${String(campaign.gameSchemaVersion)}`,
      );
    }
    const config = definition.configSchema.parse(campaign.config);
    checkChoice(definition.choiceCount?.(config), choice);

    const now = new Date();
    this.assertLive(campaign, now);
    if (session.playDate !== localDate(resolved.location.timezone, now)) {
      throw problem.gone(
        'session_expired',
        'That game was for an earlier day. Scan the code again to play today.',
      );
    }

    const prizes = await tx
      .select()
      .from(campaignPrizes)
      .where(and(eq(campaignPrizes.tenantId, tenantId), eq(campaignPrizes.campaignId, campaign.id)))
      .orderBy(asc(campaignPrizes.id))
      .for('update');
    const stock = new Map(prizes.map((prize) => [prize.id, prize]));
    // Every play of this campaign waits on the prize rows locked above, so the spend read here is
    // final until this transaction ends: two plays can never both take the budget's last rupees.
    const budgetMinor = campaign.prizeBudgetMinor;
    const spentMinor = budgetMinor === null ? 0 : await this.budgetSpent(tx, tenantId, campaign.id);
    const payable = (prizeId: string) => {
      const candidate = stock.get(prizeId);
      if (candidate === undefined || candidate.stockRemaining <= 0) return false;
      return budgetMinor === null || spentMinor + (candidate.unitCostMinor ?? 0) <= budgetMinor;
    };

    const assigned = definition.assignOutcome(config, {
      random: cryptoRandom,
      // A prize the budget cannot pay for is treated like one out of stock: the declared fallback.
      hasStock: payable,
    });
    const display = AssignedDisplay.parse(assigned.display);
    const prize = assigned.prizeId === null ? undefined : stock.get(assigned.prizeId);
    if (assigned.prizeId !== null && prize === undefined) {
      throw new Error(`Prize ${assigned.prizeId} is not part of campaign ${campaign.id}`);
    }

    if (prize !== undefined) {
      const [decremented] = await tx
        .update(campaignPrizes)
        .set({ stockRemaining: sql`${campaignPrizes.stockRemaining} - 1`, updatedAt: now })
        .where(
          and(
            eq(campaignPrizes.tenantId, tenantId),
            eq(campaignPrizes.id, prize.id),
            gt(campaignPrizes.stockRemaining, 0),
          ),
        )
        .returning({ id: campaignPrizes.id });
      // The row is locked above, so this can only fail if the invariant itself is broken.
      if (decremented === undefined) throw new Error(`Prize ${prize.id} has no stock left`);
    }

    const [outcome] = await tx
      .insert(gameOutcomes)
      .values({
        id: newId(),
        tenantId,
        sessionId: session.id,
        campaignId: campaign.id,
        sliceId: display.resultId,
        sliceIndex: display.resultIndex,
        drawnSliceId: display.drawnResultId,
        choice: choice ?? null,
        fallbackApplied: assigned.fallbackApplied,
        prizeId: prize?.id ?? null,
        prizeName: prize?.name ?? null,
        demo: campaign.demoMode,
      })
      .returning();
    if (outcome === undefined) throw new Error('Outcome insert returned no row');
    const voucher =
      prize === undefined
        ? undefined
        : await this.vouchers.issue(tx, {
            tenantId,
            campaignId: campaign.id,
            outcomeId: outcome.id,
            prize: { id: prize.id, name: prize.name },
            locationId: session.locationId,
            timeZone: resolved.location.timezone,
            playDate: session.playDate,
            demo: outcome.demo,
          });
    if (voucher !== undefined && prize !== undefined && prize.unitCostMinor !== null) {
      // The ledger: the budget's spend is the sum of these, one per voucher (unique).
      await tx.insert(prizeBudgetEntries).values({
        id: newId(),
        tenantId,
        campaignId: campaign.id,
        prizeId: prize.id,
        issuedRewardId: voucher.id,
        amountMinor: prize.unitCostMinor,
        currency: resolved.currency,
      });
    }
    await tx
      .update(gameSessions)
      .set({ status: 'completed', completedAt: now })
      .where(and(eq(gameSessions.tenantId, tenantId), eq(gameSessions.id, session.id)));
    return this.toOutcome(outcome, voucher, now);
  }

  /**
   * Private feedback on a visit, once the game has been played: never before, so it cannot change
   * the result, and never tied to the prize. One per session; a retry gets what was stored.
   */
  async feedback(
    code: string,
    sessionId: string,
    deviceToken: string | undefined,
    input: FeedbackRequest,
  ): Promise<CustomerFeedbackBody> {
    const device = this.requireDevice(deviceToken);
    const tx = RequestContext.tx();
    const { tenantId, campaign } = await this.resolve(tx, code);
    // Locked, so two taps on Send store one entry.
    const session = (
      await tx
        .select()
        .from(gameSessions)
        .where(
          and(
            eq(gameSessions.tenantId, tenantId),
            eq(gameSessions.id, sessionId),
            eq(gameSessions.campaignId, campaign.id),
            eq(gameSessions.deviceHash, device),
          ),
        )
        .limit(1)
        .for('update')
    )[0];
    if (session === undefined) throw problem.notFound('session');

    const stored = await this.findFeedback(tx, tenantId, session.id);
    if (stored !== undefined) return toFeedback(stored);
    if (session.status !== 'completed') {
      throw problem.conflict('play_first', 'Play the game first, then tell us how your visit was.');
    }
    const [row] = await tx
      .insert(feedbackEntries)
      .values({
        id: newId(),
        tenantId,
        sessionId: session.id,
        campaignId: campaign.id,
        locationId: session.locationId,
        rating: input.rating,
        recommend: input.recommend ?? null,
        comment: input.comment === undefined || input.comment === '' ? null : input.comment,
      })
      .returning();
    if (row === undefined) throw new Error('Feedback insert returned no row');
    return toFeedback(row);
  }

  private async findFeedback(tx: Transaction, tenantId: string, sessionId: string) {
    return (
      await tx
        .select()
        .from(feedbackEntries)
        .where(
          and(eq(feedbackEntries.tenantId, tenantId), eq(feedbackEntries.sessionId, sessionId)),
        )
        .limit(1)
    )[0];
  }

  private requireDevice(deviceToken: string | undefined): Buffer {
    if (deviceToken === undefined) {
      throw problem.badRequest(
        'device_cookie_required',
        'Please allow cookies for this page, then reload it to play.',
      );
    }
    return hashToken(deviceToken);
  }

  private assertLive(campaign: CampaignRow, now: Date): void {
    const availability = availabilityOf(campaign, now);
    if (availability !== 'live')
      throw problem.conflict('campaign_not_live', NOT_LIVE[availability]);
  }

  private async resolve(tx: Transaction, code: string): Promise<Resolved> {
    const lookup = await tx.execute<{ qr_code_id: string; tenant_id: string }>(
      sql`select qr_code_id, tenant_id from app.resolve_qr_code(${code})`,
    );
    const match = lookup.rows[0];
    if (match === undefined) throw problem.notFound('qr_code');
    await applyContext(tx, { tenantId: match.tenant_id, userId: null });

    const row = (
      await tx
        .select({ qrCode: qrCodes, campaign: campaigns, location: locations, tenant: tenants })
        .from(qrCodes)
        .innerJoin(
          campaigns,
          and(eq(campaigns.tenantId, qrCodes.tenantId), eq(campaigns.id, qrCodes.campaignId)),
        )
        .innerJoin(
          locations,
          and(eq(locations.tenantId, qrCodes.tenantId), eq(locations.id, qrCodes.locationId)),
        )
        .innerJoin(tenants, eq(tenants.id, qrCodes.tenantId))
        .where(and(eq(qrCodes.tenantId, match.tenant_id), eq(qrCodes.id, match.qr_code_id)))
        .limit(1)
    )[0];
    if (row === undefined) throw problem.notFound('qr_code');
    if (row.qrCode.status !== 'active' || row.tenant.status !== 'active') {
      throw problem.gone('qr_code_inactive', 'This QR code is no longer active.');
    }
    return {
      tenantId: match.tenant_id,
      tenantName: row.tenant.name,
      currency: row.tenant.currency,
      qrCode: row.qrCode,
      campaign: row.campaign,
      location: row.location,
    };
  }

  /** What a campaign's vouchers have cost so far: the sum of its budget ledger. */
  private async budgetSpent(tx: Transaction, tenantId: string, campaignId: string) {
    const [row] = await tx
      .select({
        spent: sql<number>`coalesce(sum(${prizeBudgetEntries.amountMinor}), 0)::int`,
      })
      .from(prizeBudgetEntries)
      .where(
        and(
          eq(prizeBudgetEntries.tenantId, tenantId),
          eq(prizeBudgetEntries.campaignId, campaignId),
        ),
      );
    return row?.spent ?? 0;
  }

  private async findOutcome(tx: Transaction, tenantId: string, sessionId: string) {
    return (
      await tx
        .select()
        .from(gameOutcomes)
        .where(and(eq(gameOutcomes.tenantId, tenantId), eq(gameOutcomes.sessionId, sessionId)))
        .limit(1)
    )[0];
  }

  private async sessionView(tx: Transaction, session: SessionRow): Promise<PlaySessionBody> {
    const outcome = await this.findOutcome(tx, session.tenantId, session.id);
    const feedback = await this.findFeedback(tx, session.tenantId, session.id);
    return {
      sessionId: session.id,
      status: session.status,
      playDate: session.playDate,
      outcome: outcome === undefined ? null : await this.outcomeView(tx, outcome),
      feedback: feedback === undefined ? null : toFeedback(feedback),
    };
  }

  private async outcomeView(tx: Transaction, outcome: OutcomeRow): Promise<PlayOutcomeBody> {
    const voucher =
      outcome.prizeId === null
        ? undefined
        : await this.vouchers.forOutcome(tx, outcome.tenantId, outcome.id);
    return this.toOutcome(outcome, voucher, new Date());
  }

  private toOutcome(
    row: OutcomeRow,
    voucher: IssuedRewardRow | undefined,
    now: Date,
  ): PlayOutcomeBody {
    return {
      resultId: row.sliceId,
      resultIndex: row.sliceIndex,
      choice: row.choice,
      isPrize: row.prizeId !== null,
      prizeName: row.prizeName,
      demo: row.demo,
      decidedAt: row.createdAt.toISOString(),
      voucher: voucher === undefined ? null : this.vouchers.toCustomer(voucher, now),
    };
  }
}
