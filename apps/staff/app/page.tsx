'use client';

import {
  formatVoucherCode,
  normaliseVoucherCode,
  type Redemption,
  type VoidRequest,
  type VoucherPreview,
} from '@qbuzz/contracts';
import { Alert } from '@qbuzz/ui';
import { ApiError, type ApiClient } from '@qbuzz/ui/api';
import { useSession } from '@qbuzz/ui/session';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { CodeScanner } from '../components/code-scanner';
import { CounterShell, type ReadyCounter } from '../components/counter-shell';
import { UndoSheet } from '../components/undo-sheet';
import { dateLabel, firstName, formatCodeInput, lastValidDay, momentLabel } from '../lib/format';

const CODE_FONT = "'Space Grotesk', ui-monospace, monospace";

type Step =
  | { kind: 'scan'; note?: string }
  | { kind: 'checking'; code: string }
  | { kind: 'preview'; code: string; preview: VoucherPreview; key: string }
  | { kind: 'not-found'; code: string }
  | { kind: 'done'; redemption: Redemption; undo?: 'pending' | 'undone' };

function problemMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'location_archived') return 'This branch is archived, so it can’t redeem.';
    if (error.status === 429) return 'Too many tries in a minute. Wait a moment, then try again.';
    return error.message;
  }
  return 'Can’t reach QBUZZ. Check the connection and try again.';
}

function useHeadingFocus(key: string) {
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    heading.current?.focus();
  }, [key]);
  return heading;
}

function Icon({ d, size = 22, width = 2 }: { d: string; size?: number; width?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

const CHECK = 'M20 6 9 17l-5-5';
const BACK = 'M15 18l-6-6 6-6';
const INFO = 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8h.01M11 12h1v5h1';

function PrimaryButton({
  children,
  onClick,
  busy = false,
  type = 'button',
}: {
  children: ReactNode;
  onClick?: () => void;
  busy?: boolean;
  type?: 'button' | 'submit';
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={busy}
      aria-busy={busy || undefined}
      className="min-h-14 w-full cursor-pointer rounded-[14px] bg-brand text-[17px] font-extrabold text-on-brand shadow-[0_8px_18px_rgba(86,52,230,0.28)] hover:bg-brand-hover disabled:cursor-default disabled:opacity-70"
    >
      {children}
    </button>
  );
}

function TextButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="min-h-12 w-full cursor-pointer rounded-[14px] text-[15px] font-bold text-brand-ink hover:bg-surface-sunken"
    >
      {children}
    </button>
  );
}

function StepHeader({
  title,
  onBack,
  heading,
}: {
  title: string;
  onBack: () => void;
  heading: Ref<HTMLHeadingElement>;
}) {
  return (
    <div className="-ml-2.5 flex items-center gap-1">
      <button
        type="button"
        onClick={onBack}
        aria-label="Back"
        className="flex size-11 cursor-pointer items-center justify-center rounded-xl text-ink hover:bg-surface-sunken"
      >
        <Icon d={BACK} />
      </button>
      <h1 ref={heading} tabIndex={-1} className="text-[19px] font-extrabold outline-none">
        {title}
      </h1>
    </div>
  );
}

function DemoNote({ children }: { children: ReactNode }) {
  return (
    <p
      role="note"
      className="flex items-start gap-2.5 rounded-[14px] border border-honey-300 bg-warning-soft px-3.5 py-3 text-sm leading-snug font-bold text-warning"
    >
      <Icon d={INFO} size={20} />
      <span>{children}</span>
    </p>
  );
}

// ── Steps ─────────────────────────────────────────────────────────────────────────────────────

function ScanStep({
  note,
  checking,
  error,
  onCode,
  heading,
}: {
  note?: string;
  checking: boolean;
  error: string | null;
  onCode: (raw: string, typed: boolean) => void;
  heading: Ref<HTMLHeadingElement>;
}) {
  const inputId = useId();
  const helpId = useId();
  const [value, setValue] = useState('');
  const [invalid, setInvalid] = useState(false);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (normaliseVoucherCode(value) === null) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    onCode(value, true);
  }

  return (
    <>
      <h1
        ref={heading}
        tabIndex={-1}
        className="text-[26px] leading-tight font-extrabold outline-none"
      >
        Redeem a voucher
      </h1>
      {note === undefined ? null : (
        <div className="mt-3">
          <Alert tone="warning" title="That isn’t a voucher">
            {note}
          </Alert>
        </div>
      )}
      <div className="mt-3.5">
        <CodeScanner onCode={(text) => onCode(text, false)} />
      </div>
      <div className="my-4 flex items-center gap-3 text-[13px] font-semibold text-ink-muted">
        <span aria-hidden="true" className="h-px flex-1 bg-line-strong" />
        or type the code
        <span aria-hidden="true" className="h-px flex-1 bg-line-strong" />
      </div>
      <form onSubmit={submit} noValidate className="flex flex-col">
        <label htmlFor={inputId} className="text-[13px] font-bold text-ink-muted">
          Voucher code
        </label>
        <input
          id={inputId}
          value={value}
          onChange={(event) => {
            setValue(formatCodeInput(event.target.value));
            setInvalid(false);
          }}
          inputMode="text"
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="ABCD-EFGH-JKMN"
          aria-invalid={invalid || undefined}
          aria-describedby={helpId}
          className={`mt-1.5 h-14 rounded-[14px] border-2 bg-surface px-4 text-[22px] font-bold tracking-[0.08em] text-ink outline-none placeholder:text-ink-subtle focus:border-brand ${invalid ? 'border-danger' : 'border-line-strong'}`}
          style={{ fontFamily: CODE_FONT }}
        />
        <p
          id={helpId}
          className={`mt-1.5 text-xs font-medium ${invalid ? 'font-bold text-danger' : 'text-ink-muted'}`}
        >
          {invalid
            ? 'A voucher code has 12 letters and digits, like ABCD-EFGH-JKMN.'
            : '12 letters and digits. Dashes are added for you.'}
        </p>
        {error === null ? null : (
          <div className="mt-3">
            <Alert tone="danger" title="Couldn’t check the voucher">
              {error}
            </Alert>
          </div>
        )}
        <div className="mt-4">
          <PrimaryButton type="submit" busy={checking}>
            {checking ? 'Checking…' : 'Check voucher'}
          </PrimaryButton>
        </div>
      </form>
    </>
  );
}

function ValidStep({
  preview,
  timeZone,
  redeeming,
  error,
  onRedeem,
  onCancel,
  heading,
}: {
  preview: VoucherPreview;
  timeZone: string;
  redeeming: boolean;
  error: string | null;
  onRedeem: () => void;
  onCancel: () => void;
  heading: Ref<HTMLHeadingElement>;
}) {
  return (
    <div className="flex flex-1 flex-col gap-3">
      <StepHeader title="Check voucher" onBack={onCancel} heading={heading} />
      <section className="flex items-center gap-3.5 rounded-[20px] border-[1.5px] border-[#9fd8b8] bg-success-soft px-[18px] py-4">
        <span className="flex size-12 flex-none items-center justify-center rounded-full bg-success text-white">
          <Icon d={CHECK} size={26} width={3} />
        </span>
        <div className="flex flex-col gap-0.5">
          <span className="text-2xl leading-tight font-extrabold text-success">Valid</span>
          <span className="text-sm font-semibold text-ink">Ready to redeem</span>
        </div>
      </section>
      <section className="rounded-[20px] border border-line bg-surface p-[18px]">
        <p className="text-xs font-extrabold tracking-[0.1em] text-ink-muted">PRIZE</p>
        <p className="mt-1.5 text-[28px] leading-tight font-extrabold">{preview.prizeName}</p>
        <p className="mt-1 text-[15px] font-semibold text-ink-muted">{preview.campaignName}</p>
        <div aria-hidden="true" className="mt-3.5 mb-2.5 h-px bg-surface-sunken" />
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          <dt className="font-semibold text-ink-muted">Won</dt>
          <dd className="text-right font-bold">{dateLabel(preview.issuedAt, timeZone)}</dd>
          <dt className="font-semibold text-ink-muted">Valid until</dt>
          <dd className="text-right font-bold">{lastValidDay(preview.expiresAt, timeZone)}</dd>
          <dt className="font-semibold text-ink-muted">Use</dt>
          <dd className="text-right font-bold">Once, at any branch</dd>
        </dl>
      </section>
      {preview.demo ? (
        <DemoNote>Demo voucher: practice only. Don’t hand over a real reward.</DemoNote>
      ) : null}
      {error === null ? null : (
        <Alert tone="danger" title="Not redeemed">
          {error}
        </Alert>
      )}
      <div className="mt-auto flex flex-col gap-2 pt-3">
        <PrimaryButton onClick={onRedeem} busy={redeeming}>
          {redeeming ? 'Redeeming…' : 'Redeem now'}
        </PrimaryButton>
        <TextButton onClick={onCancel}>Cancel</TextButton>
        <p className="text-center text-xs font-medium text-ink-muted">
          Only a manager can undo a redemption.
        </p>
      </div>
    </div>
  );
}

function ProblemStep({
  kind,
  preview,
  code,
  timeZone,
  onAgain,
  heading,
}: {
  kind: 'redeemed' | 'expired' | 'cancelled' | 'not-found';
  preview?: VoucherPreview;
  code: string;
  timeZone: string;
  onAgain: () => void;
  heading: Ref<HTMLHeadingElement>;
}) {
  const look = {
    redeemed: {
      title: 'Already redeemed',
      box: 'border-honey-300 bg-warning-soft',
      badge: 'bg-warning',
      ink: 'text-warning',
      icon: 'M12 8v5M12 16.5h.01',
    },
    expired: {
      title: 'Expired',
      box: 'border-[#f3b4b8] bg-danger-soft',
      badge: 'bg-danger',
      ink: 'text-danger',
      icon: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4l2.5 1.5',
    },
    cancelled: {
      title: 'Cancelled',
      box: 'border-[#f3b4b8] bg-danger-soft',
      badge: 'bg-danger',
      ink: 'text-danger',
      icon: 'M7 7l10 10M17 7 7 17',
    },
    'not-found': {
      title: 'No voucher found',
      box: 'border-line-strong bg-surface',
      badge: 'bg-ink-muted',
      ink: 'text-ink',
      icon: 'M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zm9 15-4.5-4.5',
    },
  }[kind];
  return (
    <div className="flex flex-1 flex-col gap-3">
      <StepHeader title="Check voucher" onBack={onAgain} heading={heading} />
      <section className={`rounded-[20px] border-[1.5px] px-[18px] py-4 ${look.box}`}>
        <div className="flex items-center gap-3">
          <span
            className={`flex size-10 flex-none items-center justify-center rounded-full text-white ${look.badge}`}
          >
            <Icon d={look.icon} width={2.5} />
          </span>
          <h2 className={`text-xl font-extrabold ${look.ink}`}>{look.title}</h2>
        </div>
        {preview === undefined ? (
          <p className="mt-2.5 text-sm leading-normal font-semibold text-ink-muted">
            No voucher matches{' '}
            <span style={{ fontFamily: CODE_FONT }}>{formatVoucherCode(code)}</span>. Check the code
            on the customer’s phone and type it again.
          </p>
        ) : (
          <>
            <p className="mt-2.5 text-base font-extrabold">{preview.prizeName}</p>
            <p className="mt-0.5 text-sm font-semibold text-ink-muted">
              {kind === 'redeemed' && preview.redeemed !== null
                ? `${momentLabel(preview.redeemed.at, timeZone)} at ${preview.redeemed.locationName}`
                : kind === 'cancelled' && preview.cancelled !== null
                  ? `Cancelled by the business on ${dateLabel(preview.cancelled.at, timeZone)}`
                  : `Its last day was ${lastValidDay(preview.expiresAt, timeZone)}`}
            </p>
            <p className="mt-2 text-[13px] leading-normal font-semibold text-ink-muted">
              {kind === 'redeemed'
                ? 'Don’t hand over the reward. If the customer disagrees, call a manager.'
                : kind === 'cancelled'
                  ? 'Don’t hand over the reward. If the customer has questions, call a manager.'
                  : 'It can’t be redeemed any more.'}
            </p>
          </>
        )}
      </section>
      <div className="mt-auto pt-3">
        <PrimaryButton onClick={onAgain}>Check another code</PrimaryButton>
      </div>
    </div>
  );
}

function DoneStep({
  redemption,
  undo,
  timeZone,
  onNext,
  onUndo,
  heading,
}: {
  redemption: Redemption;
  undo?: 'pending' | 'undone';
  timeZone: string;
  onNext: () => void;
  onUndo: () => void;
  heading: Ref<HTMLHeadingElement>;
}) {
  return (
    <div className="flex flex-1 flex-col items-center pt-5">
      <span
        aria-hidden="true"
        className="flex size-32 items-center justify-center rounded-full bg-success-soft"
      >
        <span className="flex size-24 items-center justify-center rounded-full bg-success text-white shadow-[0_10px_24px_rgba(15,122,74,0.3)]">
          <Icon d={CHECK} size={52} width={3} />
        </span>
      </span>
      <h1
        ref={heading}
        tabIndex={-1}
        className="mt-4 text-[30px] leading-tight font-extrabold text-success outline-none"
      >
        Redeemed
      </h1>
      <p className="mt-1 text-center text-[22px] leading-tight font-extrabold">
        {redemption.prizeName}
      </p>
      {redemption.demo ? (
        <span className="mt-2.5 rounded-full border border-honey-300 bg-warning-soft px-3 py-1 text-xs font-bold text-warning">
          Demo · nothing to hand over
        </span>
      ) : null}
      <dl className="mt-5 grid w-full grid-cols-[auto_1fr] gap-x-4 gap-y-2.5 rounded-[20px] border border-line bg-surface px-[18px] py-3.5 text-sm">
        <dt className="font-semibold text-ink-muted">Time</dt>
        <dd className="text-right font-bold">{momentLabel(redemption.redeemedAt, timeZone)}</dd>
        <dt className="font-semibold text-ink-muted">By</dt>
        <dd className="text-right font-bold">{firstName(redemption.redeemedBy.name)}</dd>
        <dt className="font-semibold text-ink-muted">Branch</dt>
        <dd className="text-right font-bold">{redemption.location.name}</dd>
        <dt className="font-semibold text-ink-muted">Campaign</dt>
        <dd className="text-right font-bold">{redemption.campaignName}</dd>
      </dl>
      {undo === undefined ? null : (
        <p
          role="status"
          className="mt-3 w-full rounded-[14px] bg-surface-sunken px-3.5 py-2.5 text-center text-sm font-bold text-ink"
        >
          {undo === 'pending'
            ? 'Undo sent to a manager. The customer gets the voucher back once they approve.'
            : 'Undone. The customer can use the voucher again.'}
        </p>
      )}
      <div className="mt-auto flex w-full flex-col gap-1.5 pt-4">
        <PrimaryButton onClick={onNext}>Next customer</PrimaryButton>
        {undo === undefined ? (
          <TextButton onClick={onUndo}>Made a mistake? Ask to undo</TextButton>
        ) : null}
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────────────────────

function RedeemScreen({ counter, api }: { counter: ReadyCounter; api: ApiClient }) {
  const base = `/v1/tenants/${counter.membership.tenantId}/locations/${counter.branch.id}`;
  const timeZone = counter.branch.timezone;
  const [step, setStep] = useState<Step>({ kind: 'scan' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [scanRound, setScanRound] = useState(0);
  const [undoOpen, setUndoOpen] = useState(false);
  const heading = useHeadingFocus(`${step.kind}-${scanRound}`);

  function restart(note?: string) {
    setError(null);
    setBusy(false);
    setScanRound((value) => value + 1);
    setStep(note === undefined ? { kind: 'scan' } : { kind: 'scan', note });
  }

  async function check(raw: string, typed: boolean) {
    const code = normaliseVoucherCode(raw);
    if (code === null) {
      // A scanned QR code that isn't a voucher (e.g. the shop's own campaign code).
      if (!typed)
        restart('That QR code isn’t a QBUZZ voucher. Ask the customer to open their voucher.');
      return;
    }
    setError(null);
    setStep({ kind: 'checking', code });
    try {
      const preview = await api.post<VoucherPreview>(`${base}/redemptions/validate`, { code });
      setStep({ kind: 'preview', code, preview, key: api.newIdempotencyKey() });
    } catch (failure) {
      if (failure instanceof ApiError && failure.code === 'voucher_not_found') {
        setStep({ kind: 'not-found', code });
        return;
      }
      setError(problemMessage(failure));
      setStep({ kind: 'scan' });
    }
  }

  async function redeem(current: Extract<Step, { kind: 'preview' }>) {
    setBusy(true);
    setError(null);
    try {
      // The same key on a retry: if the first try reached the server, it is not redeemed twice.
      const redemption = await api.post<Redemption>(
        `${base}/redemptions`,
        { code: current.code },
        { idempotencyKey: current.key },
      );
      setStep({ kind: 'done', redemption });
    } catch (failure) {
      if (
        failure instanceof ApiError &&
        (failure.code === 'already_redeemed' ||
          failure.code === 'voucher_expired' ||
          failure.code === 'voucher_cancelled')
      ) {
        await check(current.code, true);
        return;
      }
      setError(problemMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  async function requestUndo(redemption: Redemption, reason: string) {
    try {
      const request = await api.post<VoidRequest>(
        `${base}/redemptions/${redemption.id}/void-requests`,
        { reason },
        { idempotencyKey: api.newIdempotencyKey() },
      );
      setUndoOpen(false);
      setStep({
        kind: 'done',
        redemption,
        undo: request.status === 'approved' ? 'undone' : 'pending',
      });
    } catch (failure) {
      if (failure instanceof ApiError && failure.code === 'void_already_requested') {
        throw new Error('Someone has already asked to undo this. A manager will decide.');
      }
      if (failure instanceof ApiError && failure.code === 'redemption_voided') {
        throw new Error('This redemption has already been undone.');
      }
      throw new Error(problemMessage(failure));
    }
  }

  if (step.kind === 'scan' || step.kind === 'checking') {
    return (
      <ScanStep
        key={scanRound}
        {...(step.kind === 'scan' && step.note !== undefined ? { note: step.note } : {})}
        checking={step.kind === 'checking'}
        error={error}
        onCode={(raw, typed) => void check(raw, typed)}
        heading={heading}
      />
    );
  }
  if (step.kind === 'not-found') {
    return (
      <ProblemStep
        kind="not-found"
        code={step.code}
        timeZone={timeZone}
        onAgain={() => restart()}
        heading={heading}
      />
    );
  }
  if (step.kind === 'preview') {
    if (step.preview.status !== 'valid') {
      return (
        <ProblemStep
          kind={step.preview.status}
          preview={step.preview}
          code={step.code}
          timeZone={timeZone}
          onAgain={() => restart()}
          heading={heading}
        />
      );
    }
    return (
      <ValidStep
        preview={step.preview}
        timeZone={timeZone}
        redeeming={busy}
        error={error}
        onRedeem={() => void redeem(step)}
        onCancel={() => restart()}
        heading={heading}
      />
    );
  }
  return (
    <>
      <DoneStep
        redemption={step.redemption}
        {...(step.undo === undefined ? {} : { undo: step.undo })}
        timeZone={timeZone}
        onNext={() => restart()}
        onUndo={() => setUndoOpen(true)}
        heading={heading}
      />
      <UndoSheet
        target={
          undoOpen
            ? {
                prizeName: step.redemption.prizeName,
                redeemedAt: step.redemption.redeemedAt,
                redeemedBy: firstName(step.redemption.redeemedBy.name),
              }
            : null
        }
        timeZone={timeZone}
        canApprove={counter.canApprove}
        onClose={() => setUndoOpen(false)}
        onSubmit={(reason) => requestUndo(step.redemption, reason)}
      />
    </>
  );
}

/** The counter: scan or type a voucher, check it, redeem it once. */
export default function CounterPage() {
  const { api } = useSession();
  return <CounterShell>{(counter) => <RedeemScreen counter={counter} api={api} />}</CounterShell>;
}
