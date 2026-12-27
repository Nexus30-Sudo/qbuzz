'use client';

import {
  roleHasPermission,
  type FeedbackEntry,
  type FeedbackSummary,
  type Location,
} from '@qbuzz/contracts';
import { Alert, Badge, Button, Card, EmptyState, PageHeader, Skeleton } from '@qbuzz/ui';
import { useResource, useSession } from '@qbuzz/ui/session';
import { useParams } from 'next/navigation';
import { useId, useState, type ReactNode } from 'react';
import type { Page } from '../../../../lib/campaigns';
import {
  averageLabel,
  barWidth,
  capitalise,
  FEEDBACK_PERIODS,
  listQuery,
  recommendShares,
  scoreLabel,
  summaryQuery,
  type FeedbackFilters,
} from '../../../../lib/feedback';
import { momentLabel } from '../../../../lib/rewards';

const NUMBER_FONT = "'Space Grotesk', ui-monospace, monospace";
const STAR =
  'M12 2.6l2.9 5.9 6.5.95-4.7 4.6 1.1 6.5L12 17.5l-5.8 3.05 1.1-6.5-4.7-4.6 6.5-.95L12 2.6z';
const SELECT =
  'h-11 w-full appearance-none rounded-lg border border-line-strong bg-surface pr-9 pl-3 text-sm font-semibold text-ink shadow-sm focus:border-brand focus:ring-2 focus:ring-brand/25 focus:outline-none';
/** Would, maybe, wouldn't: told apart by lightness as well as colour. */
const SPLIT = [
  { key: 'would', label: 'would', colour: '#0f6e5a' },
  { key: 'maybe', label: 'maybe', colour: '#d9d5e5' },
  { key: 'wouldNot', label: 'wouldn’t', colour: '#e8873a' },
] as const;

function RatingStars({
  count,
  size = 16,
  label,
}: {
  count: number;
  size?: number;
  label?: string;
}) {
  return (
    <span
      role="img"
      aria-label={label ?? `${count} of 5 stars`}
      className="inline-flex flex-none gap-0.5"
    >
      {[0, 1, 2, 3, 4].map((index) => (
        <svg key={index} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
          <path
            d={STAR}
            fill={index < count ? '#e8a92c' : '#e7e4ef'}
            stroke={index < count ? '#b47716' : '#cfcbdc'}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </svg>
      ))}
    </span>
  );
}

function Select({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="text-xs font-bold text-ink-muted">
        {label}
      </label>
      <div className="relative">
        <select
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={SELECT}
        >
          {children}
        </select>
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink-muted"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </div>
    </div>
  );
}

function Toggle({
  pressed,
  onClick,
  children,
  className = '',
}: {
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`min-h-11 cursor-pointer rounded-full border-[1.5px] px-3.5 text-sm font-bold ${
        pressed
          ? 'border-brand bg-brand-soft text-brand-ink'
          : 'border-line bg-surface text-ink-muted hover:text-ink'
      } ${className}`}
    >
      {children}
    </button>
  );
}

function StarsCard({ summary }: { summary: FeedbackSummary }) {
  const average = summary.averageRating ?? 0;
  return (
    <section
      aria-labelledby="feedback-stars"
      className="flex items-center gap-4 rounded-2xl border border-line bg-surface p-4"
    >
      <h2 id="feedback-stars" className="sr-only">
        Stars
      </h2>
      <div className="flex w-[104px] flex-none flex-col items-center gap-1 text-center">
        <span
          className="text-[40px] leading-none font-bold text-ink"
          style={{ fontFamily: NUMBER_FONT }}
        >
          {averageLabel(average)}
        </span>
        <RatingStars
          count={Math.round(average)}
          size={15}
          label={`Average ${averageLabel(average)} of 5 stars`}
        />
        <span className="text-xs font-bold text-ink-muted">
          {summary.count.toLocaleString('en-IN')} {summary.count === 1 ? 'visit' : 'visits'} rated
        </span>
      </div>
      <ul className="flex min-w-0 flex-1 flex-col gap-1.5">
        {[5, 4, 3, 2, 1].map((star) => {
          const given = summary.ratings[star - 1] ?? 0;
          return (
            <li key={star} className="flex items-center gap-2 text-[13px] font-bold text-ink-muted">
              <span aria-hidden="true" className="w-7">
                {star}★
              </span>
              <span className="sr-only">
                {star} {star === 1 ? 'star' : 'stars'}:
              </span>
              <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-surface-sunken">
                <span
                  className="block h-full rounded-full bg-[#e8a92c]"
                  style={{ width: `${barWidth(given, summary.count)}%` }}
                />
              </span>
              <span className="w-9 text-right">{given.toLocaleString('en-IN')}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function RecommendCard({ summary }: { summary: FeedbackSummary }) {
  const { recommend } = summary;
  const shares = recommendShares(recommend);
  const score = recommend.score;
  const scoreColour = score === null || score === 0 ? undefined : score > 0 ? '#0f6e5a' : '#9a4a0b';
  return (
    <section
      aria-labelledby="feedback-recommend"
      className="flex flex-col gap-2.5 rounded-2xl border border-line bg-surface p-4"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="feedback-recommend" className="text-[15px] font-extrabold text-ink">
          Would they recommend you?
        </h2>
        {score === null ? null : (
          <span
            className="text-[26px] leading-none font-bold text-ink"
            style={{ fontFamily: NUMBER_FONT, color: scoreColour }}
          >
            {scoreLabel(score)}
            <span className="sr-only"> recommend score</span>
          </span>
        )}
      </div>
      {recommend.answered === 0 ? (
        <p className="text-sm font-semibold text-ink-muted">
          Nobody has answered this yet. It is optional for customers.
        </p>
      ) : (
        <>
          <div aria-hidden="true" className="flex h-3 gap-0.5 overflow-hidden rounded-full">
            {SPLIT.filter((part) => shares[part.key] > 0).map((part) => (
              <span
                key={part.key}
                style={{ width: `${shares[part.key]}%`, background: part.colour }}
              />
            ))}
          </div>
          <ul className="flex flex-wrap gap-x-3.5 gap-y-1.5 text-xs font-bold text-ink-muted">
            {SPLIT.map((part) => (
              <li key={part.key} className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="size-2.5 rounded-[3px]"
                  style={{ background: part.colour }}
                />
                {shares[part.key]}% {part.label}
              </li>
            ))}
          </ul>
          <p className="text-xs leading-normal font-semibold text-ink-muted">
            {recommend.answered.toLocaleString('en-IN')} of {summary.count.toLocaleString('en-IN')}{' '}
            answered. The score is the share who would (9 or 10) minus the share who wouldn’t (0 to
            6), from −100 to +100.
          </p>
        </>
      )}
    </section>
  );
}

function Entry({ entry, timeZone }: { entry: FeedbackEntry; timeZone: string }) {
  const recommend = entry.recommend;
  return (
    <li className="flex flex-col gap-1.5 py-3.5">
      <div className="flex items-center gap-2">
        <RatingStars count={entry.rating} />
        <span className="ml-auto text-xs font-semibold text-ink-muted">
          {capitalise(momentLabel(entry.createdAt, timeZone))}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs font-bold text-ink-muted">
          {entry.locationName} · {entry.campaignName}
        </span>
        {recommend === null ? null : (
          <Badge
            tone={recommend >= 9 ? 'success' : recommend <= 6 ? 'danger' : 'neutral'}
            className="font-extrabold"
          >
            <span aria-hidden="true">Recommend: {recommend}/10</span>
            <span className="sr-only">Would recommend: {recommend} out of 10</span>
          </Badge>
        )}
      </div>
      {entry.comment === null ? (
        <p className="text-[13px] font-semibold text-ink-muted">No comment</p>
      ) : (
        <p className="text-sm leading-normal font-semibold break-words text-ink">
          “{entry.comment}”
        </p>
      )}
    </li>
  );
}

/** One set of filters' feedback, page by page. Remounted when the filters change. */
function FeedbackList({
  tenantId,
  query,
  zoneOf,
}: {
  tenantId: string;
  query: string;
  zoneOf: (locationId: string) => string;
}) {
  const { api } = useSession();
  const path = `/v1/tenants/${tenantId}/feedback?${query}`;
  const first = useResource(`feedback:${tenantId}:${query}`, () =>
    api.get<Page<FeedbackEntry>>(path),
  );
  const [more, setMore] = useState<{ items: FeedbackEntry[]; nextCursor: string | null } | null>(
    null,
  );
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);

  if (first.error !== undefined) {
    return (
      <Alert tone="danger" title="Could not load the feedback">
        {first.error.message}
      </Alert>
    );
  }
  if (first.data === undefined) {
    return (
      <div className="flex flex-col gap-2" aria-busy="true">
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
      </div>
    );
  }
  const items = [...first.data.items, ...(more?.items ?? [])];
  const nextCursor = more === null ? first.data.nextCursor : more.nextCursor;
  if (items.length === 0) {
    return <EmptyState title="Nothing here" description="No feedback matches these choices yet." />;
  }

  async function loadMore(cursor: string) {
    setLoadingMore(true);
    setMoreError(null);
    try {
      const page = await api.get<Page<FeedbackEntry>>(
        `${path}&cursor=${encodeURIComponent(cursor)}`,
      );
      setMore((value) => ({
        items: [...(value?.items ?? []), ...page.items],
        nextCursor: page.nextCursor,
      }));
    } catch (failure) {
      setMoreError(failure instanceof Error ? failure.message : 'Could not load more.');
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <>
      <Card>
        <ul className="divide-y divide-line/60 px-3.5">
          {items.map((entry) => (
            <Entry key={entry.id} entry={entry} timeZone={zoneOf(entry.locationId)} />
          ))}
        </ul>
      </Card>
      {moreError === null ? null : (
        <Alert tone="danger" title="Could not load more">
          {moreError}
        </Alert>
      )}
      {nextCursor === null ? null : (
        <Button
          variant="secondary"
          className="self-center"
          loading={loadingMore}
          onClick={() => void loadMore(nextCursor)}
        >
          Show more
        </Button>
      )}
    </>
  );
}

/** The business's private feedback inbox (M09, QB-115): what customers said after playing. */
export default function FeedbackPage() {
  const { tenantId } = useParams<{ tenantId: string }>();
  const { state, api } = useSession();
  const membership =
    state.status === 'signed-in'
      ? state.session.memberships.find((m) => m.tenantId === tenantId)
      : undefined;
  const canRead = membership !== undefined && roleHasPermission(membership.role, 'feedback.read');
  const [filters, setFilters] = useState<FeedbackFilters>({
    period: '30d',
    locationId: '',
    campaignId: '',
  });
  const [chosenCampaign, setChosenCampaign] = useState<{ id: string; name: string } | null>(null);
  const [rating, setRating] = useState(0);
  const [withComment, setWithComment] = useState(false);

  // The branches this person can see (branch managers get only theirs).
  const locations = useResource(canRead ? `locations:${tenantId}` : null, () =>
    api.get<Page<Location>>(`/v1/tenants/${tenantId}/locations?limit=100`),
  );
  const query = summaryQuery(filters);
  const summary = useResource(canRead ? `feedback-summary:${tenantId}:${query}` : null, () =>
    api.get<FeedbackSummary>(`/v1/tenants/${tenantId}/feedback/summary?${query}`),
  );

  const header = (
    <PageHeader
      title="Feedback"
      description="What customers tell you after they play. Private to your team."
    />
  );
  if (!canRead) {
    return (
      <>
        {header}
        <Alert tone="info" title="Not part of your role">
          Feedback is for owners, admins, marketers, analysts and branch managers.
        </Alert>
      </>
    );
  }

  const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const zones = new Map((locations.data?.items ?? []).map((l) => [l.id, l.timezone]));
  const zoneOf = (locationId: string) => zones.get(locationId) ?? browserZone;
  // Campaigns with feedback in the period, keeping the chosen one listed while it reloads.
  const listed = summary.data?.campaigns ?? [];
  const campaignChoices =
    chosenCampaign !== null && !listed.some((choice) => choice.id === chosenCampaign.id)
      ? [chosenCampaign, ...listed]
      : listed;
  const data = summary.data;

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      {header}
      <div
        role="group"
        aria-label="Period"
        className="flex gap-1 rounded-xl bg-surface-sunken p-1 sm:self-start"
      >
        {FEEDBACK_PERIODS.map((item) => {
          const on = filters.period === item.value;
          return (
            <button
              key={item.value}
              type="button"
              aria-pressed={on}
              onClick={() => setFilters((value) => ({ ...value, period: item.value }))}
              className={`flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-lg px-3 text-sm whitespace-nowrap sm:flex-none sm:px-5 ${
                on
                  ? 'bg-surface font-bold text-ink shadow-sm'
                  : 'font-semibold text-ink-muted hover:text-ink'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:max-w-xl">
        <Select
          label="Branch"
          value={filters.locationId}
          onChange={(value) => setFilters((current) => ({ ...current, locationId: value }))}
        >
          <option value="">All branches</option>
          {(locations.data?.items ?? []).map((location) => (
            <option key={location.id} value={location.id}>
              {location.name}
            </option>
          ))}
        </Select>
        <Select
          label="Campaign"
          value={filters.campaignId}
          onChange={(value) => {
            setChosenCampaign(campaignChoices.find((choice) => choice.id === value) ?? null);
            setFilters((current) => ({ ...current, campaignId: value }));
          }}
        >
          <option value="">All campaigns</option>
          {campaignChoices.map((choice) => (
            <option key={choice.id} value={choice.id}>
              {choice.name}
            </option>
          ))}
        </Select>
      </div>

      {summary.error !== undefined ? (
        <Alert tone="danger" title="Could not load the feedback">
          {summary.error.message}
        </Alert>
      ) : data === undefined ? (
        <div className="flex flex-col gap-3" aria-busy="true">
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
        </div>
      ) : data.count === 0 ? (
        <EmptyState
          title="No feedback yet"
          description={
            filters.period === 'all' && filters.locationId === '' && filters.campaignId === ''
              ? 'After playing, customers can rate their visit. What they say appears here.'
              : 'No feedback for these choices. Try a longer period or all branches.'
          }
        />
      ) : (
        <>
          <StarsCard summary={data} />
          <RecommendCard summary={data} />

          <div className="mt-2 flex items-center justify-between gap-3">
            <h2 className="text-[17px] font-extrabold text-ink">What they said</h2>
            <span className="text-[13px] font-bold text-ink-muted">
              {data.withComment.toLocaleString('en-IN')} with a comment
            </span>
          </div>
          <div role="group" aria-label="Stars" className="flex flex-wrap gap-1.5">
            <Toggle pressed={rating === 0} onClick={() => setRating(0)}>
              All
            </Toggle>
            {[5, 4, 3, 2, 1].map((star) => (
              <Toggle key={star} pressed={rating === star} onClick={() => setRating(star)}>
                <span aria-hidden="true">{star}★</span>
                <span className="sr-only">
                  {star} {star === 1 ? 'star' : 'stars'}
                </span>
              </Toggle>
            ))}
          </div>
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 self-start text-sm font-bold text-ink">
            <input
              type="checkbox"
              checked={withComment}
              onChange={(event) => setWithComment(event.target.checked)}
              className="size-5 accent-brand"
            />
            Only ones with a comment
          </label>
          <FeedbackList
            key={listQuery(filters, rating, withComment)}
            tenantId={tenantId}
            query={listQuery(filters, rating, withComment)}
            zoneOf={zoneOf}
          />
        </>
      )}
      <p className="text-xs leading-normal text-ink-muted">
        Customers give no name or phone number. Nobody can edit or delete what they wrote. Branch
        managers see only their own branches.
      </p>
    </div>
  );
}
