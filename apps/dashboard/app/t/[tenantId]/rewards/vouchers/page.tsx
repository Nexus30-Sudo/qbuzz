'use client';

import {
  normaliseVoucherCode,
  type TenantVoucher,
  type VoucherCancelReason,
  type VoucherListStatus,
} from '@qbuzz/contracts';
import { Alert, Badge, Button, Card, EmptyState, Skeleton } from '@qbuzz/ui';
import { ApiError } from '@qbuzz/ui/api';
import { useResource, useSession } from '@qbuzz/ui/session';
import { useState, type FormEvent } from 'react';
import { useRewards } from '../../../../../components/rewards-context';
import { VoucherSheet } from '../../../../../components/voucher-sheet';
import type { Page } from '../../../../../lib/campaigns';
import {
  dayLabel,
  formatCodeInput,
  lastValidInstant,
  VOUCHER_FILTERS,
  VOUCHER_STATUS,
} from '../../../../../lib/rewards';

const CODE_FONT = "'Space Grotesk', ui-monospace, monospace";

function statusPill(voucher: TenantVoucher) {
  if (voucher.status === 'issued') {
    return {
      label: `Until ${dayLabel(lastValidInstant(voucher.expiresAt), voucher.location.timeZone)}`,
      tone: VOUCHER_STATUS.issued.tone,
    };
  }
  return VOUCHER_STATUS[voucher.status];
}

/** One filter's list, page by page. Remounted when the filter changes, so its pages start over. */
function VoucherList({
  filter,
  replaced,
  onOpen,
}: {
  filter: VoucherListStatus;
  /** Vouchers changed in this session (e.g. just cancelled), shown as they are now. */
  replaced: ReadonlyMap<string, TenantVoucher>;
  onOpen: (voucher: TenantVoucher) => void;
}) {
  const { tenantId } = useRewards();
  const { api } = useSession();
  const path = `/v1/tenants/${tenantId}/vouchers?status=${filter}&limit=25`;
  const first = useResource(`vouchers:${tenantId}:${filter}`, () =>
    api.get<Page<TenantVoucher>>(path),
  );
  const [more, setMore] = useState<{ items: TenantVoucher[]; nextCursor: string | null } | null>(
    null,
  );
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);

  if (first.error !== undefined) {
    return (
      <Alert tone="danger" title="Could not load vouchers">
        {first.error.message}
      </Alert>
    );
  }
  if (first.data === undefined) {
    return (
      <div className="flex flex-col gap-2" aria-busy="true">
        <Skeleton className="h-16" />
        <Skeleton className="h-16" />
        <Skeleton className="h-16" />
      </div>
    );
  }
  const items = [...first.data.items, ...(more?.items ?? [])].map(
    (voucher) => replaced.get(voucher.id) ?? voucher,
  );
  const nextCursor = more === null ? first.data.nextCursor : more.nextCursor;
  if (items.length === 0) {
    return (
      <EmptyState
        title={filter === 'all' ? 'No vouchers yet' : `No ${filter} vouchers`}
        description="Vouchers appear here as customers win them."
      />
    );
  }

  async function loadMore(cursor: string) {
    setLoadingMore(true);
    setMoreError(null);
    try {
      const page = await api.get<Page<TenantVoucher>>(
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
          {items.map((voucher) => {
            const pill = statusPill(voucher);
            return (
              <li key={voucher.id}>
                <button
                  type="button"
                  onClick={() => onOpen(voucher)}
                  className="flex min-h-[70px] w-full cursor-pointer items-center gap-2.5 bg-transparent py-2 text-left"
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-[15px] font-bold text-ink">{voucher.prizeName}</span>
                    <span className="text-xs font-semibold text-ink-muted">
                      {voucher.campaign.name} · won{' '}
                      {dayLabel(voucher.wonAt, voucher.location.timeZone)} at{' '}
                      {voucher.location.name}
                    </span>
                  </span>
                  <Badge tone={pill.tone} className="flex-none font-extrabold">
                    {pill.label}
                  </Badge>
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    className="flex-none text-ink-subtle"
                  >
                    <path d="m9 6 6 6-6 6" />
                  </svg>
                </button>
              </li>
            );
          })}
        </ul>
      </Card>
      {nextCursor === null ? null : (
        <Button
          variant="ghost"
          className="self-center text-brand"
          loading={loadingMore}
          onClick={() => void loadMore(nextCursor)}
        >
          Show more
        </Button>
      )}
      {moreError === null ? null : (
        <Alert tone="danger" title="Could not load more">
          {moreError}
        </Alert>
      )}
    </>
  );
}

export default function VouchersPage() {
  const rewards = useRewards();
  const { api } = useSession();
  const [filter, setFilter] = useState<VoucherListStatus>('open');
  const [code, setCode] = useState('');
  const [finding, setFinding] = useState(false);
  const [findError, setFindError] = useState<string | null>(null);
  const [open, setOpen] = useState<TenantVoucher | null>(null);
  const [justCancelled, setJustCancelled] = useState(false);
  const [replaced, setReplaced] = useState<ReadonlyMap<string, TenantVoucher>>(new Map());
  const [round, setRound] = useState(0);

  if (!rewards.canRead) {
    return (
      <Alert tone="info" title="Vouchers are not part of your role">
        Ask the owner if you need to see them.
      </Alert>
    );
  }

  async function find(event: FormEvent) {
    event.preventDefault();
    const canonical = normaliseVoucherCode(code);
    if (canonical === null) {
      setFindError('A voucher code has 12 letters and digits, like ABCD-EFGH-JKMN.');
      return;
    }
    setFinding(true);
    setFindError(null);
    try {
      const voucher = await api.post<TenantVoucher>(
        `/v1/tenants/${rewards.tenantId}/vouchers/find`,
        {
          code: canonical,
        },
      );
      setJustCancelled(false);
      setOpen(voucher);
    } catch (failure) {
      setFindError(
        failure instanceof ApiError && failure.code === 'voucher_not_found'
          ? `No voucher matches ${formatCodeInput(canonical)}. Check the code and try again.`
          : failure instanceof Error
            ? failure.message
            : 'Could not search. Try again.',
      );
    } finally {
      setFinding(false);
    }
  }

  async function cancel(reason: VoucherCancelReason, note: string | undefined) {
    if (open === null) return;
    try {
      const updated = await api.post<TenantVoucher>(
        `/v1/tenants/${rewards.tenantId}/vouchers/${open.id}/cancel`,
        note === undefined ? { reason } : { reason, note },
        { ifMatch: open.version },
      );
      setReplaced((value) => new Map(value).set(updated.id, updated));
      setOpen(updated);
      setJustCancelled(true);
    } catch (failure) {
      // Stale or already decided: the list reloads behind the sheet so it shows the truth.
      if (failure instanceof ApiError && (failure.status === 409 || failure.status === 412)) {
        setRound((value) => value + 1);
      }
      throw failure;
    }
  }

  return (
    <div className="flex max-w-3xl flex-col gap-3.5">
      <form onSubmit={(event) => void find(event)} className="flex flex-col gap-1.5" noValidate>
        <label htmlFor="find-code" className="text-[13px] font-bold text-ink-muted">
          Find a voucher by its code
        </label>
        <div className="flex gap-2">
          <input
            id="find-code"
            value={code}
            onChange={(event) => setCode(formatCodeInput(event.target.value))}
            placeholder="ABCD-EFGH-JKMN"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            aria-invalid={findError === null ? undefined : true}
            aria-describedby={findError === null ? undefined : 'find-code-error'}
            className="h-12 min-w-0 flex-1 rounded-xl border-[1.5px] border-line-strong bg-surface px-3.5 text-[17px] font-bold tracking-[0.06em] text-ink focus:border-brand focus:ring-2 focus:ring-brand/25 focus:outline-none"
            style={{ fontFamily: CODE_FONT }}
          />
          <Button type="submit" size="lg" loading={finding}>
            Find
          </Button>
        </div>
        {findError === null ? null : (
          <p id="find-code-error" role="alert" className="text-sm font-semibold text-danger">
            {findError}
          </p>
        )}
      </form>

      <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
        {VOUCHER_FILTERS.map((item) => (
          <button
            key={item.value}
            type="button"
            aria-pressed={filter === item.value}
            onClick={() => setFilter(item.value)}
            className={`min-h-9 cursor-pointer rounded-full border-[1.5px] px-3.5 text-[13px] font-bold ${
              filter === item.value
                ? 'border-brand bg-brand-soft text-brand-ink'
                : 'border-line bg-surface text-ink-muted hover:text-ink'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <VoucherList
        key={`${filter}-${round}`}
        filter={filter}
        replaced={replaced}
        onOpen={(voucher) => {
          setJustCancelled(false);
          setOpen(voucher);
        }}
      />
      <p className="text-xs leading-normal text-ink-muted">
        Codes aren&apos;t shown here: only the customer&apos;s phone has them. Type a code to find
        one voucher.
      </p>

      <VoucherSheet
        voucher={open}
        canManage={rewards.canManage}
        justCancelled={justCancelled}
        onClose={() => setOpen(null)}
        onCancel={cancel}
      />
    </div>
  );
}
