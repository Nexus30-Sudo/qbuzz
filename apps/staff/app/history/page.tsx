'use client';

import type { Redemption, VoidRequest } from '@qbuzz/contracts';
import { Alert, Button, Skeleton } from '@qbuzz/ui';
import { ApiError, type ApiClient } from '@qbuzz/ui/api';
import { useSession } from '@qbuzz/ui/session';
import { useEffect, useState } from 'react';
import { CounterShell, type ReadyCounter } from '../../components/counter-shell';
import { UndoSheet } from '../../components/undo-sheet';
import { dayHeading, dayOf, firstName, isToday, timeLabel } from '../../lib/format';

interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

const PILLS = {
  redeemed: { label: 'Redeemed', className: 'bg-success-soft text-success' },
  waiting: { label: 'Undo waiting', className: 'bg-warning-soft text-warning' },
  undone: { label: 'Undone', className: 'bg-surface-sunken text-ink-muted' },
} as const;

function stateOf(item: Redemption): keyof typeof PILLS {
  if (item.status === 'voided') return 'undone';
  return item.voidRequest?.status === 'pending' ? 'waiting' : 'redeemed';
}

function whoLine(item: Redemption): string {
  const by = `by ${firstName(item.redeemedBy.name)}`;
  const request = item.voidRequest;
  if (item.status === 'voided' && request !== null && request.decidedBy !== null) {
    return `${by} · undone by ${firstName(request.decidedBy.name)}`;
  }
  if (request?.status === 'rejected') return `${by} · undo rejected`;
  return by;
}

function Row({
  item,
  timeZone,
  last,
  onUndo,
}: {
  item: Redemption;
  timeZone: string;
  last: boolean;
  onUndo?: () => void;
}) {
  const pill = PILLS[stateOf(item)];
  const body = (
    <>
      <span className="w-[62px] flex-none text-[13px] font-bold text-ink-muted">
        {timeLabel(item.redeemedAt, timeZone)}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-px text-left">
        <span className="text-[15px] font-bold text-ink">{item.prizeName}</span>
        <span className="text-xs font-semibold text-ink-muted">{whoLine(item)}</span>
      </span>
      <span
        className={`flex-none rounded-full px-2.5 py-1 text-xs font-extrabold ${pill.className}`}
      >
        {pill.label}
      </span>
    </>
  );
  const line = last ? '' : 'border-b border-surface-sunken';
  return (
    <li className={line}>
      {onUndo === undefined ? (
        <div className="flex min-h-[62px] items-center gap-3">{body}</div>
      ) : (
        <button
          type="button"
          onClick={onUndo}
          aria-label={`${item.prizeName} at ${timeLabel(item.redeemedAt, timeZone)}: ask to undo`}
          className="flex min-h-[62px] w-full cursor-pointer items-center gap-3 rounded-lg hover:bg-canvas"
        >
          {body}
        </button>
      )}
    </li>
  );
}

function History({ counter, api }: { counter: ReadyCounter; api: ApiClient }) {
  const base = `/v1/tenants/${counter.membership.tenantId}/locations/${counter.branch.id}`;
  const timeZone = counter.branch.timezone;
  const [items, setItems] = useState<Redemption[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showEarlier, setShowEarlier] = useState(false);
  const [undoing, setUndoing] = useState<Redemption | null>(null);

  function fetchPage(after: string | null) {
    return api
      .get<Page<Redemption>>(
        `${base}/redemptions?limit=25${after === null ? '' : `&cursor=${encodeURIComponent(after)}`}`,
      )
      .then(
        (page) => {
          setItems((current) => (after === null ? page.items : [...current, ...page.items]));
          setCursor(page.nextCursor);
          setError(null);
        },
        (failure: unknown) => {
          setError(failure instanceof ApiError ? failure.message : 'Can’t reach QBUZZ right now.');
        },
      )
      .finally(() => setLoading(false));
  }

  function loadMore(after: string) {
    setLoading(true);
    void fetchPage(after);
  }

  useEffect(() => {
    void fetchPage(null);
    // Loaded once per branch: the screen is mounted again when the branch changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function requestUndo(item: Redemption, reason: string) {
    try {
      const request = await api.post<VoidRequest>(
        `${base}/redemptions/${item.id}/void-requests`,
        { reason },
        { idempotencyKey: api.newIdempotencyKey() },
      );
      const { redemption, ...summary } = request;
      setItems((current) =>
        current.map((row) =>
          row.id === item.id
            ? {
                ...row,
                status: redemption.status,
                voidedAt: redemption.voidedAt,
                voidRequest: summary,
              }
            : row,
        ),
      );
      setUndoing(null);
    } catch (failure) {
      if (failure instanceof ApiError && failure.code === 'void_already_requested') {
        throw new Error('Someone has already asked to undo this. A manager will decide.');
      }
      throw new Error(
        failure instanceof ApiError ? failure.message : 'Can’t reach QBUZZ right now.',
      );
    }
  }

  const today = items.filter((item) => isToday(item.redeemedAt, timeZone));
  const earlier = items.filter((item) => !isToday(item.redeemedAt, timeZone));
  const days: { key: string; heading: string; rows: Redemption[] }[] = [];
  for (const item of earlier) {
    const key = dayOf(item.redeemedAt, timeZone);
    const day = days.at(-1);
    if (day?.key === key) day.rows.push(item);
    else days.push({ key, heading: dayHeading(item.redeemedAt, timeZone), rows: [item] });
  }
  const canUndo = (item: Redemption) =>
    item.status === 'completed' && item.voidRequest?.status !== 'pending';

  function list(rows: Redemption[]) {
    return (
      <ul className="rounded-[20px] border border-line bg-surface px-4">
        {rows.map((item, index) => (
          <Row
            key={item.id}
            item={item}
            timeZone={timeZone}
            last={index === rows.length - 1}
            {...(canUndo(item) ? { onUndo: () => setUndoing(item) } : {})}
          />
        ))}
      </ul>
    );
  }

  return (
    <>
      <h1 className="text-[26px] leading-tight font-extrabold">Today’s redemptions</h1>
      {items.some((item) => item.demo) ? (
        <p className="mt-3 rounded-xl border border-honey-300 bg-warning-soft px-3 py-2.5 text-[13px] font-bold text-warning">
          Demo campaign: practice redemptions, no real rewards.
        </p>
      ) : null}
      {error === null ? null : (
        <div className="mt-3">
          <Alert tone="danger" title="Couldn’t load redemptions">
            {error}
          </Alert>
        </div>
      )}
      <div className="mt-3">
        {loading && items.length === 0 ? (
          <Skeleton className="h-64" />
        ) : today.length === 0 ? (
          <p className="rounded-[20px] border border-line bg-surface px-4 py-6 text-center text-sm font-semibold text-ink-muted">
            No redemptions yet today.
          </p>
        ) : (
          list(today)
        )}
      </div>
      {showEarlier
        ? days.map((day) => (
            <section key={day.key} className="mt-5">
              <h2 className="mb-2 text-[13px] font-extrabold tracking-[0.06em] text-ink-muted uppercase">
                {day.heading}
              </h2>
              {list(day.rows)}
            </section>
          ))
        : null}
      {(!showEarlier && (earlier.length > 0 || cursor !== null)) ||
      (showEarlier && cursor !== null) ? (
        <Button
          variant="ghost"
          className="mt-3 min-h-11 self-center font-bold text-brand-ink"
          loading={loading && items.length > 0}
          onClick={() => {
            if (!showEarlier) {
              setShowEarlier(true);
              if (earlier.length === 0 && cursor !== null) loadMore(cursor);
            } else if (cursor !== null) loadMore(cursor);
          }}
        >
          {showEarlier ? 'Load more' : 'Show earlier days'}
        </Button>
      ) : null}
      {today.some(canUndo) ? (
        <p className="mt-3 text-center text-xs font-medium text-ink-muted">
          Tap a redemption to ask for it to be undone.
        </p>
      ) : null}
      <UndoSheet
        target={
          undoing === null
            ? null
            : {
                prizeName: undoing.prizeName,
                redeemedAt: undoing.redeemedAt,
                redeemedBy: firstName(undoing.redeemedBy.name),
              }
        }
        timeZone={timeZone}
        canApprove={counter.canApprove}
        onClose={() => setUndoing(null)}
        onSubmit={(reason) => (undoing === null ? Promise.resolve() : requestUndo(undoing, reason))}
      />
    </>
  );
}

export default function HistoryPage() {
  const { api } = useSession();
  return <CounterShell>{(counter) => <History counter={counter} api={api} />}</CounterShell>;
}
