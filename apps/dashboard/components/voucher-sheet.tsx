'use client';

import type { TenantVoucher, VoucherCancelReason } from '@qbuzz/contracts';
import { Alert, Badge, Button } from '@qbuzz/ui';
import { ApiError } from '@qbuzz/ui/api';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import {
  CANCEL_REASONS,
  cancelReasonLabel,
  dateLabel,
  lastValidInstant,
  momentLabel,
  VOUCHER_STATUS,
} from '../lib/rewards';

function Row({ term, children }: { term: string; children: ReactNode }) {
  return (
    <>
      <dt className="font-semibold text-ink-muted">{term}</dt>
      <dd className="m-0 text-right font-bold text-ink">{children}</dd>
    </>
  );
}

function cancelProblem(failure: unknown): string {
  if (failure instanceof ApiError) {
    if (failure.status === 412) {
      return 'Someone changed this voucher a moment ago. Close this and open it again to see it as it is now.';
    }
    return failure.message;
  }
  return 'Can’t reach QBUZZ. Check the connection and try again.';
}

/** Details and, for the owner and admins, the cancel form. Remounted per voucher (key). */
function SheetBody({
  voucher,
  canManage,
  justCancelled,
  onClose,
  onCancel,
}: {
  voucher: TenantVoucher;
  canManage: boolean;
  justCancelled: boolean;
  onClose: () => void;
  onCancel: (reason: VoucherCancelReason, note: string | undefined) => Promise<void>;
}) {
  const titleId = useId();
  const noteId = useId();
  const [reason, setReason] = useState<VoucherCancelReason>('misuse');
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const zone = voucher.location.timeZone;
  const status = VOUCHER_STATUS[voucher.status];
  const cancellable = voucher.status === 'issued';

  async function submit() {
    const trimmed = note.trim();
    if (reason === 'other' && trimmed === '') {
      setError('Say why, in a few words.');
      return;
    }
    setSending(true);
    setError(null);
    try {
      await onCancel(reason, trimmed === '' ? undefined : trimmed);
    } catch (failure) {
      setError(cancelProblem(failure));
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex flex-col px-5 pt-2.5 pb-5">
      <span aria-hidden="true" className="mx-auto h-1 w-10 rounded-full bg-line-strong sm:hidden" />
      <div className="mt-3.5 flex items-center justify-between gap-3">
        <h2 id={titleId} className="text-[21px] font-extrabold text-ink">
          {voucher.prizeName}
        </h2>
        <Badge tone={status.tone}>{status.label}</Badge>
      </div>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
        <Row term="Campaign">{voucher.campaign.name}</Row>
        <Row term="Won">
          {dateLabel(voucher.wonAt, zone)}, {voucher.location.name}
        </Row>
        {voucher.redeemed !== null ? (
          <Row term="Redeemed">
            {momentLabel(voucher.redeemed.at, zone)}, {voucher.redeemed.location.name}, by{' '}
            {voucher.redeemed.by.name}
          </Row>
        ) : voucher.cancelled !== null ? (
          <>
            <Row term="Cancelled">
              {momentLabel(voucher.cancelled.at, zone)} by {voucher.cancelled.by.name}
            </Row>
            <Row term="Why">{cancelReasonLabel(voucher.cancelled.reason)}</Row>
            {voucher.cancelled.note === null ? null : (
              <Row term="Details">{voucher.cancelled.note}</Row>
            )}
          </>
        ) : (
          <Row term={voucher.status === 'expired' ? 'Last day was' : 'Valid until'}>
            {dateLabel(lastValidInstant(voucher.expiresAt), zone)}
          </Row>
        )}
      </dl>
      {voucher.demo ? (
        <p className="mt-3 text-xs font-semibold text-warning">
          Demo campaign: a practice voucher, not a real reward.
        </p>
      ) : null}

      {justCancelled ? (
        <Alert tone="success" title="Voucher cancelled" className="mt-4">
          The customer now sees it as cancelled, and no counter can redeem it.
        </Alert>
      ) : null}

      {cancellable && canManage ? (
        <>
          <div aria-hidden="true" className="mt-3.5 mb-3 h-px bg-line/60" />
          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="mb-2 p-0 text-base font-extrabold text-ink">
              Cancel this voucher
              <span className="mt-1 block text-[13px] font-bold text-ink-muted">Why?</span>
            </legend>
            {CANCEL_REASONS.map((item) => (
              <label
                key={item.value}
                className={`flex min-h-[46px] cursor-pointer items-center gap-3 rounded-2xl border px-3.5 text-[15px] ${
                  reason === item.value
                    ? 'border-2 border-brand bg-brand-soft font-bold'
                    : 'border-line font-semibold'
                }`}
              >
                <input
                  type="radio"
                  name="cancel-reason"
                  value={item.value}
                  checked={reason === item.value}
                  onChange={() => setReason(item.value)}
                  className="size-5 accent-brand"
                />
                {item.label}
              </label>
            ))}
          </fieldset>
          <label htmlFor={noteId} className="mt-3 text-[13px] font-bold text-ink-muted">
            {reason === 'other' ? 'What happened?' : 'More details (optional)'}
          </label>
          <textarea
            id={noteId}
            rows={2}
            maxLength={300}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="e.g. Posted on a coupon group"
            className="mt-1.5 resize-none rounded-2xl border border-line-strong bg-surface px-3.5 py-2.5 text-[15px] text-ink focus:border-brand focus:ring-2 focus:ring-brand/25 focus:outline-none"
          />
          <p
            role="note"
            className="mt-3 rounded-xl border border-[#f3b4b8] bg-danger-soft px-3 py-2.5 text-[13px] leading-normal font-bold text-danger"
          >
            The customer will see it as cancelled and no counter can redeem it. This can&apos;t be
            undone.
          </p>
          {error === null ? null : (
            <Alert tone="danger" title="Not cancelled" className="mt-3">
              {error}
            </Alert>
          )}
          <Button
            variant="danger"
            size="lg"
            className="mt-3.5"
            loading={sending}
            onClick={() => void submit()}
          >
            Cancel voucher
          </Button>
          <Button variant="ghost" size="lg" className="mt-1 text-brand" onClick={onClose}>
            Keep it
          </Button>
        </>
      ) : (
        <>
          {cancellable ? (
            <p className="mt-4 text-sm text-ink-muted">
              Only the owner and admins can cancel vouchers.
            </p>
          ) : null}
          <Button variant="secondary" size="lg" className="mt-4" onClick={onClose}>
            Close
          </Button>
        </>
      )}
    </div>
  );
}

/**
 * One voucher in a sheet: a bottom sheet on phones, a dialog on wider screens. The native dialog
 * keeps focus inside and closes on Escape.
 */
export function VoucherSheet({
  voucher,
  canManage,
  justCancelled,
  onClose,
  onCancel,
}: {
  /** The voucher to show; null closes the sheet. */
  voucher: TenantVoucher | null;
  canManage: boolean;
  justCancelled: boolean;
  onClose: () => void;
  onCancel: (reason: VoucherCancelReason, note: string | undefined) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const open = voucher !== null;

  useEffect(() => {
    const element = dialog.current;
    if (element === null) return;
    if (open && !element.open) {
      if (typeof element.showModal === 'function') element.showModal();
      else element.setAttribute('open', '');
    }
    if (!open && element.open) {
      if (typeof element.close === 'function') element.close();
      else element.removeAttribute('open');
    }
  }, [open]);

  return (
    <dialog
      ref={dialog}
      aria-label={voucher === null ? 'Voucher' : voucher.prizeName}
      onClose={onClose}
      className="mx-auto mt-auto mb-0 max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border-0 bg-surface p-0 text-ink shadow-lg backdrop:bg-[rgba(17,14,28,0.58)] sm:my-auto sm:rounded-3xl"
    >
      {voucher === null ? null : (
        <SheetBody
          key={voucher.id}
          voucher={voucher}
          canManage={canManage}
          justCancelled={justCancelled}
          onClose={onClose}
          onCancel={onCancel}
        />
      )}
    </dialog>
  );
}
