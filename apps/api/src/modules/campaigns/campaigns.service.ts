import { Injectable } from '@nestjs/common';
import {
  CampaignAppearance,
  DEFAULT_APPEARANCE,
  decodeCursor,
  encodeCursor,
  type Campaign,
  type CampaignAction,
  type CampaignPhase,
  type CampaignStatus,
  type CreateCampaignRequest,
  type GameType,
  type UpdateCampaignRequest,
} from '@qbuzz/contracts';
import {
  campaignPrizes,
  campaigns,
  gameOutcomes,
  newId,
  prizeBudgetEntries,
  qrCodes,
  tenants,
  type Transaction,
} from '@qbuzz/db';
import { and, asc, count, eq, gt, inArray, sql, type SQL } from 'drizzle-orm';
import type { z } from 'zod';
import { toPage } from '../../common/mappers.js';
import { problem } from '../../common/problem.js';
import { RequestContext, type TenantState } from '../../common/request-context.js';
import { AuditService } from '../../core/audit.service.js';
import { assertActiveLocations } from '../team/location-scope.js';
import { buildGame, readGame, SETUP_FIELD, type GameSetup } from './game-setup.js';

type Budget = { currency: string; spentMinor: number };

type CampaignBody = z.input<typeof Campaign>;
type CampaignRow = typeof campaigns.$inferSelect;
type PrizeRow = typeof campaignPrizes.$inferSelect;

const TRANSITIONS: Record<
  CampaignAction,
  { from: readonly CampaignStatus[]; to: CampaignStatus; past: string }
> = {
  publish: { from: ['draft'], to: 'published', past: 'published' },
  pause: { from: ['published'], to: 'paused', past: 'paused' },
  resume: { from: ['paused'], to: 'published', past: 'resumed' },
  end: { from: ['published', 'paused'], to: 'ended', past: 'ended' },
};

const iso = (value: Date | null): string | null => (value === null ? null : value.toISOString());
const toDate = (value: string | null | undefined): Date | null =>
  value === null || value === undefined ? null : new Date(value);

/** Stored appearance, or the default if an old row predates it (the column has a default too). */
export function readAppearance(value: unknown): CampaignAppearance {
  const parsed = CampaignAppearance.safeParse(value);
  return parsed.success ? parsed.data : DEFAULT_APPEARANCE;
}

/** Brand colours are stored in one spelling (lowercase #rrggbb), whatever the browser sent. */
export function normaliseAppearance(appearance: CampaignAppearance): CampaignAppearance {
  const base: CampaignAppearance = {
    style: appearance.style,
    effects: appearance.effects,
    ...(appearance.shine === undefined ? {} : { shine: appearance.shine }),
  };
  if (appearance.brand === undefined) return base;
  const { main, second, highlight } = appearance.brand;
  return {
    ...base,
    brand: {
      main: main.toLowerCase(),
      second: second.toLowerCase(),
      highlight: highlight.toLowerCase(),
    },
  };
}

export function inLocationScope(principal: TenantState, locationId: string): boolean {
  return principal.allLocations || principal.locationIds.includes(locationId);
}

function assertScope(principal: TenantState, locationId: string, path: string): void {
  if (!inLocationScope(principal, locationId)) {
    throw problem.validation([
      {
        path,
        message: 'You can only use locations you are assigned to',
        code: 'location_out_of_scope',
      },
    ]);
  }
}

/**
 * The end must come after the start, and an end that is sent must still be ahead: a campaign that
 * would be over before anyone could play is refused when saved, not only when published.
 */
function assertWindow(
  startsAt: Date | null,
  endsAt: Date | null,
  endSent: boolean,
  now: Date,
): void {
  if (startsAt !== null && endsAt !== null && endsAt <= startsAt) {
    throw problem.validation([
      { path: 'body.endsAt', message: 'The end must be after the start', code: 'window_invalid' },
    ]);
  }
  if (endSent && endsAt !== null && endsAt <= now) {
    throw problem.validation([
      { path: 'body.endsAt', message: 'This end time has already passed', code: 'end_passed' },
    ]);
  }
}

/**
 * Where the campaign stands at `now`. Start and end are read at every request, so a published
 * campaign opens and closes on time with no background job (plan: "enforced by request-time
 * server clock even if background worker delayed"). A draft stays a draft whatever its dates.
 */
export function phaseOf(
  row: Pick<CampaignRow, 'status' | 'startsAt' | 'endsAt'>,
  now: Date,
): CampaignPhase {
  if (row.status === 'draft') return 'draft';
  if (row.status === 'ended') return 'ended';
  if (row.endsAt !== null && now >= row.endsAt) return 'ended';
  if (row.status === 'paused') return 'paused';
  if (row.startsAt !== null && now < row.startsAt) return 'scheduled';
  return 'live';
}

/** Refuses changes that only make sense before the end: by `End campaign` or by its end time. */
export function assertNotEnded(row: CampaignRow, now: Date, message: string): void {
  if (phaseOf(row, now) === 'ended') throw problem.conflict('campaign_ended', message);
}

/** The campaign's game settings, under the game's own name. */
function gameView(row: CampaignRow) {
  const game = readGame(row);
  switch (game.gameType) {
    case 'spin-win':
      return {
        gameType: game.gameType,
        spinWin: {
          slices: game.config.slices,
          fallbackSliceId: game.config.fallbackSliceId,
          spinDurationMs: game.config.spinDurationMs,
        },
      };
    case 'scratch-win':
      return {
        gameType: game.gameType,
        scratchWin: {
          results: game.config.results,
          fallbackResultId: game.config.fallbackResultId,
          revealPercent: game.config.revealPercent,
        },
      };
    case 'mystery-box':
      return {
        gameType: game.gameType,
        mysteryBox: {
          results: game.config.results,
          fallbackResultId: game.config.fallbackResultId,
          boxCount: game.config.boxCount,
        },
      };
  }
}

/** A new campaign's settings, from the field that matches its game. */
function setupOf(input: CreateCampaignRequest): GameSetup {
  switch (input.gameType) {
    case 'spin-win':
      return { gameType: input.gameType, setup: input.spinWin };
    case 'scratch-win':
      return { gameType: input.gameType, setup: input.scratchWin };
    case 'mystery-box':
      return { gameType: input.gameType, setup: input.mysteryBox };
  }
}

/** New settings for a draft, if sent. Settings for another game are refused: the game cannot change. */
function changedSetupOf(gameType: GameType, input: UpdateCampaignRequest): GameSetup | undefined {
  const others = (Object.keys(SETUP_FIELD) as GameType[]).filter(
    (type) => type !== gameType && input[SETUP_FIELD[type]] !== undefined,
  );
  if (others.length > 0) {
    throw problem.validation(
      others.map((type) => ({
        path: `body.${SETUP_FIELD[type]}`,
        message: `This campaign's game cannot change; send its settings as ${SETUP_FIELD[gameType]}`,
        code: 'game_mismatch',
      })),
    );
  }
  switch (gameType) {
    case 'spin-win':
      return input.spinWin === undefined ? undefined : { gameType, setup: input.spinWin };
    case 'scratch-win':
      return input.scratchWin === undefined ? undefined : { gameType, setup: input.scratchWin };
    case 'mystery-box':
      return input.mysteryBox === undefined ? undefined : { gameType, setup: input.mysteryBox };
  }
}

function toCampaign(
  row: CampaignRow,
  prizes: PrizeRow[],
  stats: { plays: number; wins: number } | undefined,
  budget: Budget,
  now: Date,
): CampaignBody {
  return {
    id: row.id,
    tenantId: row.tenantId,
    locationId: row.locationId,
    name: row.name,
    ...gameView(row),
    status: row.status,
    phase: phaseOf(row, now),
    demoMode: row.demoMode,
    startsAt: iso(row.startsAt),
    endsAt: iso(row.endsAt),
    publishedAt: iso(row.publishedAt),
    endedAt: iso(row.endedAt),
    prizes: prizes.map((prize) => ({
      id: prize.id,
      name: prize.name,
      stockTotal: prize.stockTotal,
      stockRemaining: prize.stockRemaining,
      unitCostMinor: prize.unitCostMinor,
    })),
    budget:
      row.prizeBudgetMinor === null
        ? null
        : {
            currency: budget.currency,
            totalMinor: row.prizeBudgetMinor,
            spentMinor: budget.spentMinor,
            remainingMinor: Math.max(0, row.prizeBudgetMinor - budget.spentMinor),
          },
    appearance: readAppearance(row.appearance),
    stats: { plays: stats?.plays ?? 0, wins: stats?.wins ?? 0 },
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class CampaignsService {
  constructor(private readonly audit: AuditService) {}

  async list(query: {
    limit: number;
    cursor?: string | undefined;
    status?: CampaignStatus | undefined;
    locationId?: string | undefined;
  }): Promise<{ items: CampaignBody[]; nextCursor: string | null }> {
    const tx = RequestContext.tx();
    const principal = RequestContext.tenant();
    const conditions: SQL[] = [eq(campaigns.tenantId, principal.tenantId)];
    if (!principal.allLocations) {
      if (principal.locationIds.length === 0) return { items: [], nextCursor: null };
      conditions.push(inArray(campaigns.locationId, principal.locationIds));
    }
    if (query.status !== undefined) conditions.push(eq(campaigns.status, query.status));
    if (query.locationId !== undefined) conditions.push(eq(campaigns.locationId, query.locationId));
    if (query.cursor !== undefined) {
      const after = decodeCursor(query.cursor);
      if (after === null) throw problem.badRequest('invalid_cursor', 'The cursor is not valid.');
      conditions.push(gt(campaigns.id, after));
    }
    const rows = await tx
      .select()
      .from(campaigns)
      .where(and(...conditions))
      .orderBy(asc(campaigns.id))
      .limit(query.limit + 1);
    const page = toPage(rows, query.limit, (row) => row, encodeCursor);
    return {
      items: await this.decorate(tx, principal.tenantId, page.items),
      nextCursor: page.nextCursor,
    };
  }

  async get(campaignId: string): Promise<CampaignBody> {
    const tx = RequestContext.tx();
    const principal = RequestContext.tenant();
    const row = await this.findVisible(tx, principal, campaignId);
    return this.decorateOne(tx, principal.tenantId, row);
  }

  async create(input: CreateCampaignRequest): Promise<CampaignBody> {
    const tx = RequestContext.tx();
    const principal = RequestContext.tenant();
    const { tenantId } = principal;
    assertScope(principal, input.locationId, 'body.locationId');
    await assertActiveLocations(tx, tenantId, [input.locationId], 'body.locationId');
    const startsAt = toDate(input.startsAt);
    const endsAt = toDate(input.endsAt);
    assertWindow(startsAt, endsAt, input.endsAt !== undefined, new Date());

    const id = newId();
    const budgetMinor = input.prizeBudgetMinor ?? null;
    const built = buildGame(setupOf(input), { tenantId, campaignId: id }, budgetMinor);
    const [row] = await tx
      .insert(campaigns)
      .values({
        id,
        tenantId,
        locationId: input.locationId,
        name: input.name,
        gameType: input.gameType,
        gameSchemaVersion: built.schemaVersion,
        config: built.config,
        appearance: normaliseAppearance(input.appearance ?? DEFAULT_APPEARANCE),
        startsAt,
        endsAt,
        prizeBudgetMinor: budgetMinor,
      })
      .returning();
    if (row === undefined) throw new Error('Campaign insert returned no row');
    if (built.prizes.length > 0) await tx.insert(campaignPrizes).values(built.prizes);

    await this.audit.tenantEvent(tenantId, {
      action: 'campaign.created',
      targetType: 'campaign',
      targetId: id,
      locationId: input.locationId,
      metadata: {
        gameType: input.gameType,
        results: built.size,
        ...(budgetMinor === null ? {} : { budgetMinor }),
      },
    });
    await this.audit.publish({
      type: 'campaign.created',
      tenantId,
      aggregateType: 'campaign',
      aggregateId: id,
      payload: { campaignId: id },
    });
    return this.decorateOne(tx, tenantId, row);
  }

  /** Drafts only; sending the game's settings replaces them and their demo prizes. */
  async update(
    campaignId: string,
    expectedVersion: number,
    input: UpdateCampaignRequest,
  ): Promise<CampaignBody> {
    const tx = RequestContext.tx();
    const principal = RequestContext.tenant();
    const { tenantId } = principal;
    const current = await this.findVisible(tx, principal, campaignId);
    if (current.status !== 'draft') {
      throw problem.conflict(
        'campaign_not_draft',
        'Only draft campaigns can be edited. End this campaign and create a new one to change it.',
      );
    }

    const changes: Partial<typeof campaigns.$inferInsert> = {};
    if (input.name !== undefined) changes.name = input.name;
    if (input.locationId !== undefined && input.locationId !== current.locationId) {
      assertScope(principal, input.locationId, 'body.locationId');
      await assertActiveLocations(tx, tenantId, [input.locationId], 'body.locationId');
      const placed = await tx
        .select({ id: qrCodes.id })
        .from(qrCodes)
        .where(and(eq(qrCodes.tenantId, tenantId), eq(qrCodes.campaignId, campaignId)))
        .limit(1);
      if (placed.length > 0) {
        throw problem.conflict(
          'campaign_has_qr_codes',
          'This campaign already has QR codes at its location, so the location cannot change.',
        );
      }
      changes.locationId = input.locationId;
    }
    const startsAt = input.startsAt === undefined ? current.startsAt : toDate(input.startsAt);
    const endsAt = input.endsAt === undefined ? current.endsAt : toDate(input.endsAt);
    assertWindow(startsAt, endsAt, input.endsAt !== undefined, new Date());
    if (input.startsAt !== undefined) changes.startsAt = startsAt;
    if (input.endsAt !== undefined) changes.endsAt = endsAt;

    const budgetMinor =
      input.prizeBudgetMinor === undefined ? current.prizeBudgetMinor : input.prizeBudgetMinor;
    if (input.prizeBudgetMinor !== undefined) changes.prizeBudgetMinor = input.prizeBudgetMinor;

    let prizes: (typeof campaignPrizes.$inferInsert)[] | undefined;
    const setup = changedSetupOf(current.gameType, input);
    if (setup !== undefined) {
      const built = buildGame(setup, { tenantId, campaignId }, budgetMinor);
      changes.config = built.config;
      changes.gameSchemaVersion = built.schemaVersion;
      prizes = built.prizes;
    } else if (input.prizeBudgetMinor !== undefined && budgetMinor !== null) {
      // A new budget for the prizes already set: they all need a cost that fits in it.
      const existing = await tx
        .select({ unitCostMinor: campaignPrizes.unitCostMinor })
        .from(campaignPrizes)
        .where(
          and(eq(campaignPrizes.tenantId, tenantId), eq(campaignPrizes.campaignId, campaignId)),
        );
      if (existing.some((prize) => prize.unitCostMinor === null)) {
        throw problem.validation(
          [
            {
              path: 'body.prizeBudgetMinor',
              message: 'Add what each prize costs you before setting a budget',
              code: 'prize_cost_required',
            },
          ],
          'The budget cannot be set yet.',
        );
      }
      if (existing.some((prize) => (prize.unitCostMinor ?? 0) > budgetMinor)) {
        throw problem.validation(
          [
            {
              path: 'body.prizeBudgetMinor',
              message: 'A prize costs more than this budget, so nobody could win it',
              code: 'prize_cost_over_budget',
            },
          ],
          'The budget is too small.',
        );
      }
    }

    const [row] = await tx
      .update(campaigns)
      .set({ ...changes, version: sql`${campaigns.version} + 1`, updatedAt: new Date() })
      .where(
        and(
          eq(campaigns.tenantId, tenantId),
          eq(campaigns.id, campaignId),
          eq(campaigns.version, expectedVersion),
          eq(campaigns.status, 'draft'),
        ),
      )
      .returning();
    if (row === undefined) throw problem.preconditionFailed();
    if (prizes !== undefined) {
      // Drafts cannot be played, so no outcome references these prize rows yet.
      await tx
        .delete(campaignPrizes)
        .where(
          and(eq(campaignPrizes.tenantId, tenantId), eq(campaignPrizes.campaignId, campaignId)),
        );
      if (prizes.length > 0) await tx.insert(campaignPrizes).values(prizes);
    }

    await this.audit.tenantEvent(tenantId, {
      action: 'campaign.updated',
      targetType: 'campaign',
      targetId: campaignId,
      locationId: row.locationId,
      metadata: { fields: Object.keys(changes).sort(), version: row.version },
    });
    return this.decorateOne(tx, tenantId, row);
  }

  async transition(
    campaignId: string,
    expectedVersion: number,
    action: CampaignAction,
  ): Promise<CampaignBody> {
    const tx = RequestContext.tx();
    const principal = RequestContext.tenant();
    const { tenantId } = principal;
    const current = await this.findVisible(tx, principal, campaignId);
    const rule = TRANSITIONS[action];
    if (!rule.from.includes(current.status)) {
      throw problem.conflict(
        'invalid_transition',
        `A ${current.status} campaign cannot be ${rule.past}.`,
      );
    }

    const now = new Date();
    if (action === 'pause' || action === 'resume') {
      assertNotEnded(
        current,
        now,
        'This campaign has reached its end time, so it can no longer be paused or resumed.',
      );
    }
    const changes: Partial<typeof campaigns.$inferInsert> = { status: rule.to };
    if (action === 'publish') {
      await assertActiveLocations(tx, tenantId, [current.locationId], 'locationId');
      if (current.endsAt !== null && current.endsAt <= now) {
        throw problem.unprocessable(
          'campaign_window_over',
          'The end time has already passed. Change the dates before publishing.',
        );
      }
      changes.publishedAt = now;
    }
    if (action === 'end') changes.endedAt = now;

    const [row] = await tx
      .update(campaigns)
      .set({ ...changes, version: sql`${campaigns.version} + 1`, updatedAt: now })
      .where(
        and(
          eq(campaigns.tenantId, tenantId),
          eq(campaigns.id, campaignId),
          eq(campaigns.version, expectedVersion),
        ),
      )
      .returning();
    if (row === undefined) throw problem.preconditionFailed();

    await this.audit.tenantEvent(tenantId, {
      action: `campaign.${rule.past}`,
      targetType: 'campaign',
      targetId: campaignId,
      locationId: row.locationId,
      metadata: { from: current.status, to: rule.to, version: row.version },
    });
    await this.audit.publish({
      type: `campaign.${rule.past}`,
      tenantId,
      aggregateType: 'campaign',
      aggregateId: campaignId,
      payload: { campaignId, status: rule.to },
    });
    return this.decorateOne(tx, tenantId, row);
  }

  /** The look can change until the campaign ends, even while live: odds, prizes and stock are untouched. */
  async setAppearance(
    campaignId: string,
    expectedVersion: number,
    requested: CampaignAppearance,
  ): Promise<CampaignBody> {
    const appearance = normaliseAppearance(requested);
    const tx = RequestContext.tx();
    const principal = RequestContext.tenant();
    const { tenantId } = principal;
    const current = await this.findVisible(tx, principal, campaignId);
    assertNotEnded(
      current,
      new Date(),
      'This campaign has ended, so its style can no longer change.',
    );
    const [row] = await tx
      .update(campaigns)
      .set({ appearance, version: sql`${campaigns.version} + 1`, updatedAt: new Date() })
      .where(
        and(
          eq(campaigns.tenantId, tenantId),
          eq(campaigns.id, campaignId),
          eq(campaigns.version, expectedVersion),
        ),
      )
      .returning();
    if (row === undefined) throw problem.preconditionFailed();
    await this.audit.tenantEvent(tenantId, {
      action: 'campaign.appearance_changed',
      targetType: 'campaign',
      targetId: campaignId,
      locationId: row.locationId,
      metadata: {
        style: appearance.style,
        effects: appearance.effects,
        ...(appearance.shine === undefined ? {} : { shine: appearance.shine }),
        ...(appearance.brand === undefined ? {} : { brand: appearance.brand }),
        version: row.version,
      },
    });
    return this.decorateOne(tx, tenantId, row);
  }

  /** 404 for campaigns of other tenants (RLS) and outside a branch-limited member's locations. */
  async findVisible(
    tx: Transaction,
    principal: TenantState,
    campaignId: string,
  ): Promise<CampaignRow> {
    const row = (
      await tx
        .select()
        .from(campaigns)
        .where(and(eq(campaigns.tenantId, principal.tenantId), eq(campaigns.id, campaignId)))
        .limit(1)
    )[0];
    if (row === undefined || !inLocationScope(principal, row.locationId)) {
      throw problem.notFound('campaign');
    }
    return row;
  }

  private async decorateOne(
    tx: Transaction,
    tenantId: string,
    row: CampaignRow,
  ): Promise<CampaignBody> {
    const [campaign] = await this.decorate(tx, tenantId, [row]);
    if (campaign === undefined) throw new Error('Campaign decoration returned nothing');
    return campaign;
  }

  /** Adds demo prize stock, play counts and budget use (four queries for the whole page). */
  private async decorate(
    tx: Transaction,
    tenantId: string,
    rows: CampaignRow[],
  ): Promise<CampaignBody[]> {
    if (rows.length === 0) return [];
    const ids = rows.map((row) => row.id);
    const prizes = await tx
      .select()
      .from(campaignPrizes)
      .where(and(eq(campaignPrizes.tenantId, tenantId), inArray(campaignPrizes.campaignId, ids)))
      .orderBy(asc(campaignPrizes.id));
    const stats = await tx
      .select({
        campaignId: gameOutcomes.campaignId,
        plays: count(gameOutcomes.id),
        wins: count(gameOutcomes.prizeId),
      })
      .from(gameOutcomes)
      .where(and(eq(gameOutcomes.tenantId, tenantId), inArray(gameOutcomes.campaignId, ids)))
      .groupBy(gameOutcomes.campaignId);
    const spent = await tx
      .select({
        campaignId: prizeBudgetEntries.campaignId,
        spentMinor: sql<number>`coalesce(sum(${prizeBudgetEntries.amountMinor}), 0)::int`,
      })
      .from(prizeBudgetEntries)
      .where(
        and(eq(prizeBudgetEntries.tenantId, tenantId), inArray(prizeBudgetEntries.campaignId, ids)),
      )
      .groupBy(prizeBudgetEntries.campaignId);
    const [tenant] = await tx
      .select({ currency: tenants.currency })
      .from(tenants)
      .where(eq(tenants.id, tenantId));
    const currency = tenant?.currency ?? 'INR';
    const now = new Date();
    return rows.map((row) =>
      toCampaign(
        row,
        prizes.filter((prize) => prize.campaignId === row.id),
        stats.find((stat) => stat.campaignId === row.id),
        {
          currency,
          spentMinor: spent.find((entry) => entry.campaignId === row.id)?.spentMinor ?? 0,
        },
        now,
      ),
    );
  }
}
