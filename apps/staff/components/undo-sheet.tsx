'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { timeLabel, undoReason, UNDO_REASONS, type UndoReason } from '../lib/format';

export interface UndoTarget {
  prizeName: string;
  redeemedAt: string;
  redeemedBy: string;
}

/**
 * "Ask a manager to undo this": a bottom sheet with the reason. Someone who may approve undos at
 * this branch sees "Undo now" instead, because their own request takes effect at once.
 */
export function UndoSheet({
  target,
  timeZone,
  canApprove,
  onClose,
  onSubmit,
}: {
  /** The redemption to undo; null closes the sheet. */
  target: UndoTarget | null;
  timeZone: string;
  canApprove: boolean;
  onClose: () => void;
  /** Resolves when the server accepted it; rejects with a message to show. */
  onSubmit: (reason: string) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const detailsId = useId();
  const [choice, setChoice] = useState<UndoReason>(UNDO_REASONS[0]);
  const [details, setDetails] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const element = dialog.current;
    if (element === null) return;
    if (target !== null && !element.open) {
      setChoice(UNDO_REASONS[0]);
      setDetails('');
      setError(null);
      if (typeof element.showModal === 'function') element.showModal();
      else element.setAttribute('open', '');
    }
    if (target === null && element.open) {
      if (typeof element.close === 'function') element.close();
      else element.removeAttribute('open');
    }
  }, [target]);

  async function submit() {
    const reason = undoReason(choice, details);
    if (reason === null) {
      setError('Say what happened, in a few words.');
      return;
    }
    setSending(true);
    setError(null);
    try {
      await onSubmit(reason);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Something went wrong. Try again.');
    } finally {
      setSending(false);
    }
  }

  const other = choice === 'Something else';
  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={onClose}
      className="mx-auto mt-auto mb-0 w-full max-w-md rounded-t-3xl border-0 bg-surface p-0 text-ink shadow-lg backdrop:bg-[rgba(17,14,28,0.58)]"
    >
      <div className="flex flex-col px-5 pt-2.5 pb-6">
        <span aria-hidden="true" className="h-1 w-10 self-center rounded-full bg-line-strong" />
        <h2 id={titleId} className="mt-4 text-[21px] leading-tight font-extrabold">
          {canApprove ? 'Undo this redemption?' : 'Ask a manager to undo this'}
        </h2>
        {target === null ? null : (
          <p className="mt-1 text-sm font-semibold text-ink-muted">
            {target.prizeName} · redeemed {timeLabel(target.redeemedAt, timeZone)} by{' '}
            {target.redeemedBy}
          </p>
        )}

        <fieldset className="mt-4 flex flex-col gap-2">
          <legend className="mb-2 text-[13px] font-bold text-ink-muted">What happened?</legend>
          {UNDO_REASONS.map((reason) => (
            <label
              key={reason}
              className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-[14px] px-3.5 text-[15px] ${choice === reason ? 'border-2 border-brand bg-brand-soft font-bold' : 'border-[1.5px] border-line font-semibold'}`}
            >
              <input
                type="radio"
                name="undo-reason"
                value={reason}
                checked={choice === reason}
                onChange={() => setChoice(reason)}
                className="size-5 accent-brand"
              />
              {reason}
            </label>
          ))}
        </fieldset>

        <label htmlFor={detailsId} className="mt-3.5 text-[13px] font-bold text-ink-muted">
          {other ? 'Tell us what happened' : 'More details (optional)'}
        </label>
        <textarea
          id={detailsId}
          rows={2}
          maxLength={280}
          value={details}
          onChange={(event) => setDetails(event.target.value)}
          placeholder="e.g. Customer showed a friend’s phone"
          className="mt-1.5 resize-none rounded-[14px] border-[1.5px] border-line-strong px-3.5 py-2.5 text-[15px] font-medium text-ink"
        />

        <p className="mt-3 flex items-start gap-2 text-[13px] leading-normal font-medium text-ink-muted">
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
            className="mt-px flex-none"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M12 8h.01M11 12h1v5h1" />
          </svg>
          <span>
            {canApprove
              ? 'It happens at once and is recorded as your decision. The customer can use the voucher again.'
              : 'A manager approves it on their phone. Once approved, the customer can use the voucher again.'}
          </span>
        </p>

        {error === null ? null : (
          <p
            role="alert"
            className="mt-3 rounded-xl bg-danger-soft px-3.5 py-2.5 text-sm font-semibold text-danger"
          >
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={() => void submit()}
          disabled={sending}
          aria-busy={sending || undefined}
          className="mt-3.5 min-h-14 cursor-pointer rounded-[14px] bg-brand text-[17px] font-extrabold text-on-brand shadow-[0_8px_18px_rgba(86,52,230,0.28)] disabled:cursor-default disabled:opacity-70"
        >
          {sending ? 'Sending…' : canApprove ? 'Undo now' : 'Send to manager'}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="mt-1 min-h-12 cursor-pointer rounded-[14px] text-[15px] font-bold text-brand-ink"
        >
          Keep it redeemed
        </button>
      </div>
    </dialog>
  );
}
