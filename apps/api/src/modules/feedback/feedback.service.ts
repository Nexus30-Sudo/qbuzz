import { Injectable } from '@nestjs/common';
import type {
  FeedbackEntry,
  FeedbackListQuery,
  FeedbackPeriod,
  FeedbackSummary,
  FeedbackSummaryQuery,
} from '@qbuzz/contracts';
import { campaigns, feedbackEntries, locations } from '@qbuzz/db';
import { and, count, desc, eq, gte, inArray, isNotNull, lt, sql, type SQL } from 'drizzle-orm';
import type { z } from 'zod';
import { problem } from '../../common/problem.js';
import { RequestContext, type TenantState } from '../../common/request-context.js';
import { afterCursor, pageOf, type Page } from '../rewards/paging.js';

type FeedbackEntryBody = z.input<typeof FeedbackEntry>;
type FeedbackSummaryBody = z.input<typeof FeedbackSummary>;

const DAYS: Record<Exclude<FeedbackPeriod, 'all'>, number> = { '7d': 7, '30d': 30, '90d': 90 };

/** The branches a member may see; undefined means every branch of the business. */
function scopeOf(principal: TenantState): readonly string[] | undefined {
  return principal.allLocations ? undefined : [...principal.locationIds];
}

/** Conditions shared by the inbox and the summary: business, branches seen, period and filters. */
function filters(
  principal: TenantState,
  query: {
    period: FeedbackPeriod;
    locationId?: string | undefined;
    campaignId?: string | undefined;
  },
  now: Date,
): SQL | undefined {
  const scope = scopeOf(principal);
  if (query.locationId !== undefined && scope !== undefined && !scope.includes(query.locationId)) {
    throw problem.notFound('location');
  }
  return and(
    eq(feedbackEntries.tenantId, principal.tenantId),
    scope === undefined
      ? undefined
      : scope.length === 0
        ? sql`false`
        : inArray(feedbackEntries.locationId, [...scope]),
    query.period === 'all'
      ? undefined
      : gte(feedbackEntries.createdAt, new Date(now.getTime() - DAYS[query.period] * 86_400_000)),
    query.locationId === undefined ? undefined : eq(feedbackEntries.locationId, query.locationId),
    query.campaignId === undefined ? undefined : eq(feedbackEntries.campaignId, query.campaignId),
  );
}

/**
 * The business's private feedback inbox (M09, QB-115). Read-only: customers' words are never edited
 * (the table is append-only for the runtime role). Members limited to some branches see those only.
 */
@Injectable()
export class FeedbackService {
  async list(query: FeedbackListQuery): Promise<Page<FeedbackEntryBody>> {
    const tx = RequestContext.tx();
    const principal = RequestContext.tenant();
    const before = afterCursor(query.cursor);
    const rows = await tx
      .select({
        entry: feedbackEntries,
        campaignName: campaigns.name,
        gameType: campaigns.gameType,
        locationName: locations.name,
      })
      .from(feedbackEntries)
      .innerJoin(
        campaigns,
        and(
          eq(campaigns.tenantId, feedbackEntries.tenantId),
          eq(campaigns.id, feedbackEntries.campaignId),
        ),
      )
      .innerJoin(
        locations,
        and(
          eq(locations.tenantId, feedbackEntries.tenantId),
          eq(locations.id, feedbackEntries.locationId),
        ),
      )
      .where(
        and(
          filters(principal, query, new Date()),
          query.rating === undefined ? undefined : eq(feedbackEntries.rating, query.rating),
          query.withComment === 'true' ? isNotNull(feedbackEntries.comment) : undefined,
          before === undefined ? undefined : lt(feedbackEntries.id, before),
        ),
      )
      .orderBy(desc(feedbackEntries.id))
      .limit(query.limit + 1);
    const items = rows.map(({ entry, campaignName, gameType, locationName }) => ({
      id: entry.id,
      campaignId: entry.campaignId,
      campaignName,
      gameType,
      locationId: entry.locationId,
      locationName,
      rating: entry.rating,
      recommend: entry.recommend,
      comment: entry.comment,
      createdAt: entry.createdAt.toISOString(),
    }));
    return pageOf(items, query.limit, (item) => item.id);
  }

  async summary(query: FeedbackSummaryQuery): Promise<FeedbackSummaryBody> {
    const tx = RequestContext.tx();
    const principal = RequestContext.tenant();
    const now = new Date();
    const rating = feedbackEntries.rating;
    const recommend = feedbackEntries.recommend;
    const stars = (value: number) => sql<number>`count(*) filter (where ${rating} = ${value})::int`;
    const [row] = await tx
      .select({
        total: count(),
        average: sql<string | null>`round(avg(${rating}), 1)`,
        one: stars(1),
        two: stars(2),
        three: stars(3),
        four: stars(4),
        five: stars(5),
        answered: count(recommend),
        promoters: sql<number>`count(*) filter (where ${recommend} >= 9)::int`,
        passives: sql<number>`count(*) filter (where ${recommend} between 7 and 8)::int`,
        detractors: sql<number>`count(*) filter (where ${recommend} <= 6)::int`,
        withComment: count(feedbackEntries.comment),
      })
      .from(feedbackEntries)
      .where(filters(principal, query, now));
    if (row === undefined) throw new Error('Feedback summary returned no row');
    // For the campaign filter: every campaign with feedback here, whichever one is chosen.
    const campaignChoices = await tx
      .selectDistinct({ id: campaigns.id, name: campaigns.name })
      .from(feedbackEntries)
      .innerJoin(
        campaigns,
        and(
          eq(campaigns.tenantId, feedbackEntries.tenantId),
          eq(campaigns.id, feedbackEntries.campaignId),
        ),
      )
      .where(filters(principal, { ...query, campaignId: undefined }, now))
      .orderBy(campaigns.name, campaigns.id);
    const answered = row.answered;
    return {
      period: query.period,
      count: row.total,
      averageRating: row.average === null ? null : Number(row.average),
      ratings: [row.one, row.two, row.three, row.four, row.five],
      recommend: {
        answered,
        promoters: row.promoters,
        passives: row.passives,
        detractors: row.detractors,
        score:
          answered === 0 ? null : Math.round(((row.promoters - row.detractors) / answered) * 100),
      },
      withComment: row.withComment,
      campaigns: campaignChoices,
    };
  }
}
