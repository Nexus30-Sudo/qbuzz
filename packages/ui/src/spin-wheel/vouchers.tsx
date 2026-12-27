'use client';

import type { CustomerVoucher } from '@qbuzz/contracts';
import QRCode from 'qrcode';
import { useEffect, useMemo, useRef, useState } from 'react';
import { luminance, mixHex, readableOn } from './color';
import { stageChipStyle } from './play-stage';
import type { StageTheme } from './themes';

const CODE_FONT = "'Space Grotesk Variable', 'Space Grotesk', ui-monospace, monospace";

// ── Dates ─────────────────────────────────────────────────────────────────────────────────────

function dayKey(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, dateStyle: 'short' }).format(at);
}

/** The last day a voucher can be used: expiresAt is the first instant it no longer can. */
export function lastValidDay(voucher: Pick<CustomerVoucher, 'expiresAt'>, timeZone: string) {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(Date.parse(voucher.expiresAt) - 1));
}

/** "27 Dec", in the branch's time zone. */
function dayLabel(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-IN', { timeZone, day: 'numeric', month: 'short' }).format(
    new Date(iso),
  );
}

/** "today, 4:05 pm" or "22 Dec, 4:05 pm", in the branch's time zone. */
export function momentLabel(iso: string, timeZone: string, now: Date = new Date()): string {
  const at = new Date(iso);
  const time = new Intl.DateTimeFormat('en-IN', {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
  }).format(at);
  if (dayKey(at, timeZone) === dayKey(now, timeZone)) return `today, ${time}`;
  const day = new Intl.DateTimeFormat('en-IN', { timeZone, day: 'numeric', month: 'short' }).format(
    at,
  );
  return `${day}, ${time}`;
}

// ── Colours ───────────────────────────────────────────────────────────────────────────────────

/** Ticket colours from the style's result card, with a readable pill and a dark QR. */
export function ticketColors(stage: StageTheme) {
  const [background, text, border] = stage.card;
  return {
    background,
    text,
    border,
    pillBackground: text,
    pillText: readableOn(text, border.startsWith('#') ? border : undefined),
    // QR codes scan best dark on light, whatever the style: modules are near-black on a white tile.
    qrDark: luminance(text) < 0.2 ? mixHex(text, '#000000', 0.45) : '#14121c',
    line: `color-mix(in srgb, ${text} 38%, transparent)`,
  };
}

// ── QR code ───────────────────────────────────────────────────────────────────────────────────

/** Dark modules of the QR code for `value` (error correction M), as rows of booleans. */
export function qrMatrix(value: string): boolean[][] {
  const { modules } = QRCode.create(value, { errorCorrectionLevel: 'M' });
  return Array.from({ length: modules.size }, (_, row) =>
    Array.from({ length: modules.size }, (_, column) => modules.get(row, column) === 1),
  );
}

/** One SVG path that draws every dark module of the matrix, one unit per module. */
export function qrPath(matrix: readonly (readonly boolean[])[]): string {
  let path = '';
  matrix.forEach((cells, row) => {
    cells.forEach((dark, column) => {
      if (dark) path += `M${column} ${row}h1v1h-1z`;
    });
  });
  return path;
}

/** Quiet zone around the code, in modules. */
const QR_MARGIN = 3;

export function VoucherQr({
  value,
  label,
  color = '#14121c',
  size = 168,
}: {
  value: string;
  label: string;
  color?: string;
  size?: number;
}) {
  const matrix = useMemo(() => qrMatrix(value), [value]);
  const span = matrix.length + QR_MARGIN * 2;
  return (
    <div
      className="rounded-[14px] bg-white p-1.5 shadow-[0_1px_0_rgba(0,0,0,0.12)]"
      style={{ width: size, height: size, boxSizing: 'border-box' }}
    >
      <svg
        viewBox={`${-QR_MARGIN} ${-QR_MARGIN} ${span} ${span}`}
        width="100%"
        height="100%"
        shapeRendering="crispEdges"
        role="img"
        aria-label={label}
      >
        <path d={qrPath(matrix)} fill={color} />
      </svg>
    </div>
  );
}

// ── Icons ─────────────────────────────────────────────────────────────────────────────────────

function Icon({ d, size = 18, width = 2 }: { d: string; size?: number; width?: number }) {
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

const COPY_ICON =
  'M9 9h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2zM5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1';
const CHECK_ICON = 'M20 6 9 17l-5-5';
const CLOCK_ICON = 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2';
const QR_ICON = 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3';
const CROSS_ICON = 'M7 7l10 10M17 7 7 17';

const RECORD = {
  redeemed: { icon: CHECK_ICON, title: 'Redeemed', pill: 'Used' },
  expired: { icon: CLOCK_ICON, title: 'Expired', pill: 'Expired' },
  cancelled: { icon: CROSS_ICON, title: 'Cancelled', pill: 'Cancelled' },
} as const;

/** How a voucher that can no longer be used is shown: used, expired or cancelled. */
function recordOf(voucher: CustomerVoucher) {
  return RECORD[voucher.status === 'issued' ? 'expired' : voucher.status];
}

// ── Ticket ────────────────────────────────────────────────────────────────────────────────────

export interface VoucherTicketProps {
  voucher: CustomerVoucher;
  businessName: string;
  /** The branch's time zone: dates are shown as the shop sees them. */
  timeZone: string;
  stage: StageTheme;
  now?: Date;
}

/** The voucher as a ticket: QR code and code while it can be used; a record once it can't be. */
export function VoucherTicket({ voucher, businessName, timeZone, stage, now }: VoucherTicketProps) {
  const colors = ticketColors(stage);
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );

  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard can be blocked; the code stays on screen to read out.
    }
  }

  const usable = voucher.status === 'issued' && voucher.code !== null;
  const record = recordOf(voucher);
  return (
    <section
      aria-label="Your voucher"
      className="w-full overflow-hidden rounded-[20px] border-[1.5px] shadow-[0_18px_40px_rgba(0,0,0,0.36)]"
      style={{ background: colors.background, color: colors.text, borderColor: colors.border }}
    >
      <div className="flex flex-col items-center gap-3 px-[18px] pt-4 pb-4">
        <div className="flex w-full items-center justify-between gap-3">
          <span className="text-xs font-extrabold tracking-[0.12em] uppercase">Your voucher</span>
          {voucher.demo ? (
            <span
              className="rounded-full px-2.5 py-1 text-[11px] font-bold"
              style={{ background: colors.pillBackground, color: colors.pillText }}
            >
              Demo · practice only
            </span>
          ) : null}
        </div>

        {usable ? (
          <>
            <VoucherQr
              value={voucher.code ?? ''}
              color={colors.qrDark}
              label={`QR code for voucher ${voucher.code ?? ''}`}
            />
            <p
              className="text-[28px] leading-none font-bold tracking-[0.06em]"
              style={{ fontFamily: CODE_FONT }}
            >
              {voucher.code}
            </p>
            <button
              type="button"
              onClick={() => void copy(voucher.code ?? '')}
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border-[1.5px] bg-transparent px-[18px] text-sm font-bold"
              style={{ borderColor: colors.line, color: colors.text }}
            >
              <Icon d={copied ? CHECK_ICON : COPY_ICON} />
              {copied ? 'Copied' : 'Copy code'}
            </button>
            <span role="status" className="sr-only">
              {copied ? 'Code copied' : ''}
            </span>
          </>
        ) : (
          <div className="flex flex-col items-center gap-2 py-4 text-center">
            <span
              className="flex size-14 items-center justify-center rounded-full"
              style={{ background: colors.pillBackground, color: colors.pillText }}
            >
              <Icon d={record.icon} size={28} width={2.6} />
            </span>
            <p className="text-2xl font-extrabold">{record.title}</p>
            <p className="text-sm font-semibold text-balance">
              {voucher.status === 'redeemed' && voucher.redeemedAt !== null
                ? `Used ${momentLabel(voucher.redeemedAt, timeZone, now)}`
                : voucher.status === 'cancelled' && voucher.cancelledAt !== null
                  ? `${businessName} cancelled this voucher on ${dayLabel(voucher.cancelledAt, timeZone)}.`
                  : `Its last day was ${lastValidDay(voucher, timeZone)}`}
            </p>
          </div>
        )}
      </div>
      <div
        aria-hidden="true"
        className="mx-[18px] border-t-2 border-dashed"
        style={{ borderColor: colors.line }}
      />
      <div className="flex flex-col gap-1 px-[18px] pt-3.5 pb-[18px] text-center">
        {usable ? (
          <>
            <p className="text-[17px] font-extrabold">Show this at the counter</p>
            <p className="text-[13px] leading-normal font-semibold">
              Valid until {lastValidDay(voucher, timeZone)}
              <br />
              One use, at any {businessName} branch
            </p>
          </>
        ) : (
          <p className="text-[15px] font-bold">
            {voucher.status === 'redeemed'
              ? `Thanks for visiting ${businessName}!`
              : voucher.status === 'cancelled'
                ? 'Questions? Ask at the counter.'
                : 'This voucher can no longer be used.'}
          </p>
        )}
      </div>
    </section>
  );
}

// ── List ──────────────────────────────────────────────────────────────────────────────────────

export interface VoucherListProps {
  vouchers: readonly CustomerVoucher[];
  timeZone: string;
  stage: StageTheme;
  onShow: (index: number) => void;
  now?: Date;
}

/** "Your vouchers": usable ones look like tickets with Show code; the rest stay as a record. */
export function VoucherList({ vouchers, timeZone, stage, onShow, now }: VoucherListProps) {
  const colors = ticketColors(stage);
  const chip = stageChipStyle(stage);
  return (
    <ul className="flex flex-col gap-2.5">
      {vouchers.map((voucher, index) => {
        const usable = voucher.status === 'issued' && voucher.code !== null;
        const key = `${voucher.issuedAt}-${index}`;
        if (usable) {
          return (
            <li
              key={key}
              className="flex items-center gap-3 rounded-2xl border-[1.5px] py-3.5 pr-3.5 pl-4 shadow-[0_10px_24px_rgba(0,0,0,0.28)]"
              style={{
                background: colors.background,
                color: colors.text,
                borderColor: colors.border,
              }}
            >
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-base font-extrabold">{voucher.prizeName}</span>
                <span className="text-[13px] font-semibold">
                  Valid until {lastValidDay(voucher, timeZone)}
                </span>
                {voucher.demo ? (
                  <span
                    className="mt-1 self-start rounded-full px-2 py-0.5 text-[11px] font-bold"
                    style={{ background: colors.pillBackground, color: colors.pillText }}
                  >
                    Demo · practice only
                  </span>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => onShow(index)}
                aria-label={`Show code for ${voucher.prizeName}`}
                className="inline-flex min-h-11 flex-none cursor-pointer items-center gap-1.5 rounded-full px-4 text-sm font-extrabold"
                style={{ background: colors.pillBackground, color: colors.pillText }}
              >
                <Icon d={QR_ICON} />
                Show code
              </button>
            </li>
          );
        }
        const record = recordOf(voucher);
        return (
          <li
            key={key}
            className="flex items-center gap-3 rounded-2xl border px-4 py-3.5"
            style={chip}
          >
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-base font-bold">{voucher.prizeName}</span>
              <span className="text-[13px] font-semibold" style={{ color: stage.subtext }}>
                {voucher.status === 'redeemed' && voucher.redeemedAt !== null
                  ? `Redeemed ${momentLabel(voucher.redeemedAt, timeZone, now)}`
                  : voucher.status === 'cancelled' && voucher.cancelledAt !== null
                    ? `Cancelled ${dayLabel(voucher.cancelledAt, timeZone)}`
                    : `Expired ${lastValidDay(voucher, timeZone)}`}
              </span>
            </div>
            <span
              className="inline-flex flex-none items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-bold"
              style={chip}
            >
              {voucher.status === 'expired' ? null : <Icon d={record.icon} size={14} width={2.5} />}
              {record.pill}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
