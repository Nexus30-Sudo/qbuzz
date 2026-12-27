import type { FeedbackPeriod, FeedbackSummary } from '@qbuzz/contracts';

export const FEEDBACK_PERIODS: readonly { value: FeedbackPeriod; label: string }[] = [
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: '90d', label: '90 days' },
  { value: 'all', label: 'All' },
];

export interface FeedbackFilters {
  period: FeedbackPeriod;
  /** Empty: every branch the person can see. */
  locationId: string;
  /** Empty: every campaign. */
  campaignId: string;
}

/** The summary's query: period, branch and campaign. */
export function summaryQuery(filters: FeedbackFilters): string {
  return new URLSearchParams({
    period: filters.period,
    ...(filters.locationId === '' ? {} : { locationId: filters.locationId }),
    ...(filters.campaignId === '' ? {} : { campaignId: filters.campaignId }),
  }).toString();
}

/** The list's query: the summary's, plus stars (0: any) and "only with a comment". */
export function listQuery(filters: FeedbackFilters, rating: number, withComment: boolean): string {
  const query = new URLSearchParams(summaryQuery(filters));
  if (rating > 0) query.set('rating', String(rating));
  if (withComment) query.set('withComment', 'true');
  query.set('limit', '25');
  return query.toString();
}

/**
 * Who would, might or wouldn't recommend, in whole percents that add up to 100 (largest
 * remainder), so the bar and its legend agree.
 */
export function recommendShares(recommend: FeedbackSummary['recommend']): {
  would: number;
  maybe: number;
  wouldNot: number;
} {
  const { answered, promoters, passives, detractors } = recommend;
  if (answered === 0) return { would: 0, maybe: 0, wouldNot: 0 };
  const exact = [promoters, passives, detractors].map((count) => (count / answered) * 100);
  const shares = exact.map(Math.floor);
  let left = 100 - shares.reduce((sum, share) => sum + share, 0);
  const order = exact
    .map((value, index) => ({ index, remainder: value - Math.floor(value) }))
    .sort((a, b) => b.remainder - a.remainder);
  for (const { index } of order) {
    if (left === 0) break;
    shares[index] = (shares[index] ?? 0) + 1;
    left -= 1;
  }
  const [would = 0, maybe = 0, wouldNot = 0] = shares;
  return { would, maybe, wouldNot };
}

/** "+45", "−12" (a real minus sign) or "0". */
export function scoreLabel(score: number): string {
  if (score > 0) return `+${score}`;
  if (score < 0) return `−${Math.abs(score)}`;
  return '0';
}

/** "4.3": the average to one decimal. */
export function averageLabel(average: number): string {
  return average.toLocaleString('en-IN', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

/** A share of the total as a bar width, in percent (0 when there is nothing). */
export function barWidth(count: number, total: number): number {
  return total === 0 ? 0 : Math.round((count / total) * 100);
}

/** "today, 4:05 pm" → "Today, 4:05 pm". */
export function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The host of a review link, to show which page it is ("g.page"); the link itself if unreadable. */
export function linkHost(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}
