'use client';

import type { VoidRequest } from '@qbuzz/contracts';
import { Alert, Badge, Button, Card, EmptyState, Skeleton } from '@qbuzz/ui';
import { ApiError } from '@qbuzz/ui/api';
import { useResource, useSession } from '@qbuzz/ui/session';
import { useState } from 'react';
import { useRewards } from '../../../../../components/rewards-context';
import type { Page } from '../../../../../lib/campaigns';
import { momentLabel } from '../../../../../lib/rewards';

const WEEK_MS = 7 * 86_400_000;

const firstName = (name: string) => name.split(' ')[0] ?? name;

function decisionProblem(failure: unknown): string {
  if (failure instanceof ApiError) {
    if (failure.status === 409 || failure.status === 412) {
      return 'Someone decided this request a moment ago. The list is up to date now.';
    }
    if (failure.status === 404) return 'This request is at a branch you don’t approve for.';
    return failure.message;
  }
  return 'Can’t reach QBUZZ. Check the connection and try again.';
}

export default function UndoRequestsPage() {
  const rewards = useRewards();
  const { api } = useSession();
  // "The last 7 days" counts back from when the page was opened.
  const [now] = useState(() => Date.now());
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const decided = useResource(
    rewards.canApprove ? `void-requests:decided:${rewards.tenantId}` : null,
    () =>
      api.get<Page<VoidRequest>>(
        `/v1/tenants/${rewards.tenantId}/void-requests?status=decided&limit=25`,
      ),
  );

  if (!rewards.canApprove) {
    return (
      <Alert tone="info" title="Undo approvals are not part of your role">
        Branch managers, finance and the owner approve undo requests.
      </Alert>
    );
  }

  async function decide(request: VoidRequest, decision: 'approve' | 'reject') {
    setBusy(`${request.id}:${decision}`);
    setMessage(null);
    try {
      await api.post(
        `/v1/tenants/${rewards.tenantId}/locations/${request.redemption.location.id}/void-requests/${request.id}/${decision}`,
        {},
        { ifMatch: request.version },
      );
      setMessage({
        tone: 'success',
        text:
          decision === 'approve'
            ? 'Undone. The customer can use the voucher again.'
            : `Rejected. The redemption at ${request.redemption.location.name} stands.`,
      });
    } catch (failure) {
      setMessage({ tone: 'danger', text: decisionProblem(failure) });
    } finally {
      setBusy(null);
      rewards.pending.reload();
      decided.reload();
    }
  }

  const pending = rewards.pending.data?.items ?? [];
  const recent = (decided.data?.items ?? []).filter(
    (request) => request.decidedAt !== null && now - Date.parse(request.decidedAt) <= WEEK_MS,
  );

  return (
    <div className="flex max-w-3xl flex-col gap-3.5">
      <p className="text-[13px] leading-normal text-ink-muted">
        Requests from every branch you approve for. Approving gives the customer the voucher back.
      </p>
      {message === null ? null : (
        <Alert tone={message.tone} title={message.tone === 'success' ? 'Done' : 'Not decided'}>
          {message.text}
        </Alert>
      )}

      {rewards.pending.error !== undefined ? (
        <Alert tone="danger" title="Could not load undo requests">
          {rewards.pending.error.message}
        </Alert>
      ) : rewards.pending.data === undefined ? (
        <div className="flex flex-col gap-3" aria-busy="true">
          <Skeleton className="h-48" />
        </div>
      ) : pending.length === 0 ? (
        <EmptyState
          title="No undo requests waiting"
          description="When a cashier asks to undo a redemption, it shows up here."
        />
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3.5 p-0">
          {pending.map((request) => {
            const zone = rewards.zoneOf(request.redemption.location.id);
            return (
              <li key={request.id}>
                <Card className="rounded-2xl p-4">
                  <article
                    aria-label={`${request.redemption.prizeName}, ${request.redemption.location.name}`}
                  >
                    <div className="flex items-center justify-between gap-2.5">
                      <h2 className="text-[17px] font-extrabold text-ink">
                        {request.redemption.prizeName}
                      </h2>
                      <Badge>{request.redemption.location.name}</Badge>
                    </div>
                    <p className="mt-0.5 text-[13px] font-semibold text-ink-muted">
                      Redeemed {momentLabel(request.redemption.redeemedAt, zone)} by{' '}
                      {firstName(request.redemption.redeemedBy.name)}
                    </p>
                    <p className="mt-2.5 rounded-xl bg-surface-sunken px-3 py-2.5 text-[15px] font-bold text-ink">
                      “{request.reason}”
                    </p>
                    <p className="mt-1.5 text-xs font-semibold text-ink-muted">
                      Asked by {firstName(request.requestedBy.name)}{' '}
                      {momentLabel(request.requestedAt, zone)}
                    </p>
                    <div className="mt-3 grid grid-cols-2 gap-2.5">
                      <Button
                        variant="secondary"
                        size="lg"
                        className="px-3 whitespace-nowrap"
                        disabled={busy !== null}
                        loading={busy === `${request.id}:reject`}
                        onClick={() => void decide(request, 'reject')}
                      >
                        Reject
                      </Button>
                      <Button
                        size="lg"
                        className="px-3 whitespace-nowrap"
                        disabled={busy !== null}
                        loading={busy === `${request.id}:approve`}
                        onClick={() => void decide(request, 'approve')}
                      >
                        Approve undo
                      </Button>
                    </div>
                  </article>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <h2 className="mt-1.5 text-[13px] font-extrabold tracking-[0.06em] text-ink-muted uppercase">
        Decided in the last 7 days
      </h2>
      {decided.error !== undefined ? (
        <Alert tone="danger" title="Could not load decided requests">
          {decided.error.message}
        </Alert>
      ) : decided.data === undefined ? (
        <Skeleton className="h-16" />
      ) : recent.length === 0 ? (
        <p className="text-sm text-ink-muted">Nothing decided in the last 7 days.</p>
      ) : (
        <Card>
          <ul className="m-0 list-none divide-y divide-line/60 px-3.5 py-0">
            {recent.map((request) => {
              const zone = rewards.zoneOf(request.redemption.location.id);
              const by =
                request.decidedBy === null
                  ? ''
                  : request.decidedBy.name === rewards.userName
                    ? 'you'
                    : firstName(request.decidedBy.name);
              return (
                <li key={request.id} className="flex min-h-[60px] items-center gap-2.5 py-2">
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-[15px] font-bold text-ink">
                      {request.redemption.prizeName} · {request.redemption.location.name}
                    </span>
                    <span className="text-xs font-semibold text-ink-muted">
                      “{request.reason}” · by {by}
                      {request.decidedAt === null
                        ? ''
                        : `, ${momentLabel(request.decidedAt, zone)}`}
                    </span>
                  </span>
                  <Badge tone="neutral" className="flex-none">
                    {request.status === 'approved' ? 'Undone' : 'Rejected'}
                  </Badge>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
