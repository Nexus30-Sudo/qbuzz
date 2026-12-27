/**
 * Private feedback (M09, QB-115). Customers rate their visit after playing, privately: only the
 * business sees it. Asking for it, and the branch's public review link, never depend on the rating,
 * the result or the prize (plan M09: "neutral public-review invitation independent of sentiment or
 * reward; no review gating").
 */
import { z } from 'zod';
import { Timestamp, Uuid } from './common.js';
import { GameType } from './campaigns.js';

/** Longest comment a customer can leave (as the database allows). */
export const FEEDBACK_COMMENT_MAX = 500;

export const FeedbackRequest = z
  .object({
    /** 1 to 5 stars. */
    rating: z.int().min(1).max(5),
    /** "How likely are you to recommend us?" 0 to 10; optional. */
    recommend: z.int().min(0).max(10).optional(),
    /** Optional; an empty comment counts as none. */
    comment: z.string().trim().max(FEEDBACK_COMMENT_MAX).optional(),
  })
  .meta({ id: 'FeedbackRequest' });
export type FeedbackRequest = z.infer<typeof FeedbackRequest>;

/** The customer's own feedback, as shown back to them. */
export const CustomerFeedback = z
  .object({
    rating: z.int(),
    recommend: z.int().nullable(),
    comment: z.string().nullable(),
    createdAt: Timestamp,
  })
  .meta({ id: 'CustomerFeedback' });
export type CustomerFeedback = z.infer<typeof CustomerFeedback>;

/** One entry in the business's feedback inbox. Nothing identifies the customer. */
export const FeedbackEntry = z
  .object({
    id: Uuid,
    campaignId: Uuid,
    campaignName: z.string(),
    gameType: GameType,
    locationId: Uuid,
    locationName: z.string(),
    rating: z.int(),
    recommend: z.int().nullable(),
    comment: z.string().nullable(),
    createdAt: Timestamp,
  })
  .meta({ id: 'FeedbackEntry' });
export type FeedbackEntry = z.infer<typeof FeedbackEntry>;

export const FeedbackPeriod = z.enum(['7d', '30d', '90d', 'all']);
export type FeedbackPeriod = z.infer<typeof FeedbackPeriod>;

const Filters = {
  period: FeedbackPeriod.default('30d'),
  /** Only feedback from this branch (one the caller can see). */
  locationId: Uuid.optional(),
  campaignId: Uuid.optional(),
};

export const FeedbackListQuery = z.object({
  ...Filters,
  /** Only entries with this many stars. */
  rating: z.coerce.number().int().min(1).max(5).optional(),
  /** Only entries with a comment. */
  withComment: z.enum(['true', 'false']).default('false'),
  cursor: z.string().min(1).max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export type FeedbackListQuery = z.output<typeof FeedbackListQuery>;

export const FeedbackSummaryQuery = z.object(Filters);
export type FeedbackSummaryQuery = z.output<typeof FeedbackSummaryQuery>;

export const FeedbackSummary = z
  .object({
    period: FeedbackPeriod,
    count: z.int(),
    /** Mean of the stars, to one decimal; null when there is no feedback. */
    averageRating: z.number().nullable(),
    /** How many gave 1, 2, 3, 4 and 5 stars, in that order. */
    ratings: z.array(z.int()).length(5),
    recommend: z.object({
      answered: z.int(),
      /** 9 or 10. */
      promoters: z.int(),
      /** 7 or 8. */
      passives: z.int(),
      /** 0 to 6. */
      detractors: z.int(),
      /** Net promoter score: % promoters minus % detractors, −100 to 100; null when none answered. */
      score: z.int().nullable(),
    }),
    withComment: z.int(),
    /**
     * Campaigns with feedback in the period and branches asked for (whatever campaign is chosen),
     * for the campaign filter: branch managers cannot read the campaigns themselves.
     */
    campaigns: z.array(z.object({ id: Uuid, name: z.string() })),
  })
  .meta({ id: 'FeedbackSummary' });
export type FeedbackSummary = z.infer<typeof FeedbackSummary>;
