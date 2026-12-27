'use client';

import type { VoidRequest } from '@qbuzz/contracts';
import { Alert, Skeleton } from '@qbuzz/ui';
import { ApiError, type ApiClient } from '@qbuzz/ui/api';
import { useSession } from '@qbuzz/ui/session';
import { useEffect, useState } from 'react';
import { CounterShell, type ReadyCounter } from '../../components/counter-shell';
import { firstName, isToday, timeLabel } from '../../lib/format';

interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

function RequestCard({
  request,
  timeZone,
  busy,
  onDecide,
}: {
  request: VoidRequest;
  timeZone: string;
  busy: boolean;
  onDecide: (decision: 'approve' | 'reject') => void;
}) {
  const asker = firstName(request.requestedBy.name);
  return (
    <article
      aria-label={`${request.redemption.prizeName}, redeemed ${timeLabel(request.redemption.redeemedAt, timeZone)}`}
      className="rounded-[20px] border border-line bg-surface p-4"
    >
      <p className="text-[17px] font-extrabold">{request.redemption.prizeName}</p>
      <p className="mt-0.5 text-[13px] font-semibold text-ink-muted">
        Redeemed {timeLabel(request.redemption.redeemedAt, timeZone)} by{' '}
        {firstName(request.redemption.redeemedBy.name)}
        {request.redemption.demo ? ' · demo' : ''}
      </p>
      <p className="mt-2.5 rounded-xl bg-canvas px-3 py-2.5 text-[15px] font-bold">
        “{request.reason}”
      </p>
      <p className="mt-1.5 text-xs font-semibold text-ink-muted">
        Asked by {asker} at {timeLabel(request.requestedAt, timeZone)}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={busy}
          onClick={() => onDecide('reject')}
          className="min-h-12 cursor-pointer rounded-xl border-[1.5px] border-line-strong bg-surface text-[15px] font-bold text-ink hover:bg-surface-sunken disabled:cursor-default disabled:opacity-60"
        >
          Reject
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => onDecide('approve')}
          className="min-h-12 cursor-pointer rounded-xl bg-brand text-[15px] font-extrabold text-on-brand hover:bg-brand-hover disabled:cursor-default disabled:opacity-60"
        >
          Approve undo
        </button>
      </div>
    </article>
  );
}

function UndoRequests({ counter, api }: { counter: ReadyCounter; api: ApiClient }) {
  const tenant = `/v1/tenants/${counter.membership.tenantId}`;
  const timeZone = counter.branch.timezone;
  const [pending, setPending] = useState<VoidRequest[] | null>(null);
  const [decided, setDecided] = useState<VoidRequest[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const list = (status: string) =>
      api.get<Page<VoidRequest>>(
        `${tenant}/void-requests?status=${status}&locationId=${counter.branch.id}&limit=100`,
      );
    Promise.all([list('pending'), list('approved'), list('rejected')]).then(
      ([waiting, approved, rejected]) => {
        if (cancelled) return;
        setPending(waiting.items);
        setDecided(
          [...approved.items, ...rejected.items]
            .filter((item) => item.decidedAt !== null && isToday(item.decidedAt, timeZone))
            .sort((a, b) => (b.decidedAt ?? '').localeCompare(a.decidedAt ?? '')),
        );
        setError(null);
      },
      (failure: unknown) => {
        if (!cancelled)
          setError(failure instanceof ApiError ? failure.message : 'Can’t reach QBUZZ right now.');
      },
    );
    return () => {
      cancelled = true;
    };
  }, [api, tenant, counter.branch.id, timeZone, version]);

  async function decide(request: VoidRequest, decision: 'approve' | 'reject') {
    setBusyId(request.id);
    setNotice(null);
    try {
      const updated = await api.post<VoidRequest>(
        `${tenant}/locations/${counter.branch.id}/void-requests/${request.id}/${decision}`,
        {},
        { ifMatch: request.version },
      );
      setPending((current) => (current ?? []).filter((item) => item.id !== request.id));
      setDecided((current) => [updated, ...current]);
      setNotice(
        decision === 'approve'
          ? `Undone: ${updated.redemption.prizeName}. The customer can use the voucher again.`
          : `Rejected: ${updated.redemption.prizeName} stays redeemed.`,
      );
      counter.refreshPending();
    } catch (failure) {
      if (
        failure instanceof ApiError &&
        (failure.status === 412 || failure.code === 'void_request_decided')
      ) {
        setNotice('Someone else decided that request. The list is up to date now.');
        setVersion((value) => value + 1);
        counter.refreshPending();
      } else {
        setError(failure instanceof ApiError ? failure.message : 'Can’t reach QBUZZ right now.');
      }
    } finally {
      setBusyId(null);
    }
  }

  const you = counter.userName;
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-[26px] leading-tight font-extrabold">Undo requests</h1>
        {pending !== null && pending.length > 0 ? (
          <span className="rounded-full bg-violet-100 px-2.5 py-1 text-[13px] font-extrabold text-brand-ink">
            {pending.length} waiting
          </span>
        ) : null}
      </div>
      <p
        role="status"
        className={
          notice === null
            ? 'sr-only'
            : 'mt-3 rounded-xl bg-success-soft px-3.5 py-2.5 text-sm font-bold text-success'
        }
      >
        {notice ?? ''}
      </p>
      {error === null ? null : (
        <div className="mt-3">
          <Alert tone="danger" title="Something went wrong">
            {error}
          </Alert>
        </div>
      )}
      <div className="mt-3.5 flex flex-col gap-3">
        {pending === null ? (
          <Skeleton className="h-52" />
        ) : pending.length === 0 ? (
          <p className="rounded-[20px] border border-line bg-surface px-4 py-6 text-center text-sm font-semibold text-ink-muted">
            No undo requests waiting.
          </p>
        ) : (
          pending.map((request) => (
            <RequestCard
              key={request.id}
              request={request}
              timeZone={timeZone}
              busy={busyId !== null}
              onDecide={(decision) => void decide(request, decision)}
            />
          ))
        )}
      </div>

      {decided.length === 0 ? null : (
        <section className="mt-5">
          <h2 className="mb-2 text-[13px] font-extrabold tracking-[0.06em] text-ink-muted uppercase">
            Decided today
          </h2>
          <ul className="flex flex-col gap-2">
            {decided.map((request) => (
              <li
                key={request.id}
                className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-3.5 py-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-bold">{request.redemption.prizeName}</p>
                  <p className="mt-0.5 text-xs font-semibold text-ink-muted">
                    “{request.reason}” · by{' '}
                    {request.decidedBy?.name === you
                      ? 'you'
                      : firstName(request.decidedBy?.name ?? '')}
                    {request.decidedAt === null
                      ? ''
                      : `, ${timeLabel(request.decidedAt, timeZone)}`}
                  </p>
                </div>
                <span
                  className={`flex-none rounded-full px-2.5 py-1 text-xs font-bold ${request.status === 'approved' ? 'bg-surface-sunken text-ink-muted' : 'bg-surface-sunken text-ink'}`}
                >
                  {request.status === 'approved' ? 'Undone' : 'Rejected'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

export default function UndoRequestsPage() {
  const { api } = useSession();
  return (
    <CounterShell>
      {(counter) =>
        counter.canApprove ? (
          <UndoRequests counter={counter} api={api} />
        ) : (
          <Alert tone="info" title="For managers">
            Only branch managers and owners decide undo requests.
          </Alert>
        )
      }
    </CounterShell>
  );
}
