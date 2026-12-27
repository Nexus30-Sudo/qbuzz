import type {
  RedemptionExportRow,
  TenantVoucher,
  VoucherCancelReason,
  VoucherListStatus,
  VoucherStatus,
} from '@qbuzz/contracts';
import type { Tone } from '@qbuzz/ui';

// ── Days and times, always in a branch's own time zone ────────────────────────────────────────

/** YYYY-MM-DD for an instant, in a time zone. */
export function dayIn(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at);
}

/** "16:05", 24-hour, for spreadsheets. */
export function clockIn(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(at);
}

/** "27 Dec". */
export function dayLabel(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-IN', { timeZone, day: 'numeric', month: 'short' }).format(
    new Date(iso),
  );
}

/** "27 Dec 2026". */
export function dateLabel(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso));
}

/** "today, 4:05 pm", "yesterday, 4:05 pm" or "22 Dec, 4:05 pm". */
export function momentLabel(iso: string, timeZone: string, now: Date = new Date()): string {
  const at = new Date(iso);
  const time = new Intl.DateTimeFormat('en-IN', {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
  }).format(at);
  const day = dayIn(at, timeZone);
  if (day === dayIn(now, timeZone)) return `today, ${time}`;
  if (day === shiftDay(dayIn(now, timeZone), -1)) return `yesterday, ${time}`;
  return `${dayLabel(iso, timeZone)}, ${time}`;
}

/** The last day a voucher can be used: expiresAt is the first instant it no longer can. */
export function lastValidInstant(expiresAt: string): string {
  return new Date(Date.parse(expiresAt) - 1).toISOString();
}

/** A calendar day moved by whole days (no time zone involved: days are labels here). */
export function shiftDay(day: string, days: number): string {
  const at = new Date(`${day}T00:00:00Z`);
  at.setUTCDate(at.getUTCDate() + days);
  return at.toISOString().slice(0, 10);
}

// ── Report periods ────────────────────────────────────────────────────────────────────────────

export const PERIODS = [
  { value: 'last7', label: 'Last 7 days' },
  { value: 'today', label: 'Today' },
  { value: 'thisMonth', label: 'This month' },
  { value: 'lastMonth', label: 'Last month' },
  { value: 'custom', label: 'Choose dates…' },
] as const;
export type Period = (typeof PERIODS)[number]['value'];

/** First and last day (inclusive) of a period ending today. */
export function periodRange(
  period: Exclude<Period, 'custom'>,
  today: string,
): { from: string; to: string } {
  const monthStart = `${today.slice(0, 8)}01`;
  switch (period) {
    case 'today':
      return { from: today, to: today };
    case 'last7':
      return { from: shiftDay(today, -6), to: today };
    case 'thisMonth':
      return { from: monthStart, to: today };
    case 'lastMonth': {
      const lastDay = shiftDay(monthStart, -1);
      return { from: `${lastDay.slice(0, 8)}01`, to: lastDay };
    }
  }
}

/** "21–27 Dec 2026", "27 Dec 2026" or "28 Nov – 4 Dec 2026", for headings and file names. */
export function rangeLabel(from: string, to: string): string {
  const format = (day: string, parts: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', ...parts }).format(
      new Date(`${day}T00:00:00Z`),
    );
  const full = { day: 'numeric', month: 'short', year: 'numeric' } as const;
  if (from === to) return format(to, full);
  if (from.slice(0, 7) === to.slice(0, 7)) {
    return `${format(from, { day: 'numeric' })}–${format(to, full)}`;
  }
  if (from.slice(0, 4) === to.slice(0, 4)) {
    return `${format(from, { day: 'numeric', month: 'short' })} – ${format(to, full)}`;
  }
  return `${format(from, full)} – ${format(to, full)}`;
}

// ── Labels ────────────────────────────────────────────────────────────────────────────────────

export const CANCEL_REASONS: readonly { value: VoucherCancelReason; label: string }[] = [
  { value: 'misuse', label: 'Shared online or misused' },
  { value: 'mistake', label: 'Campaign was set up by mistake' },
  { value: 'customer_request', label: 'The customer asked' },
  { value: 'other', label: 'Something else' },
];

export function cancelReasonLabel(reason: VoucherCancelReason): string {
  return CANCEL_REASONS.find((item) => item.value === reason)?.label ?? reason;
}

export const VOUCHER_FILTERS: readonly { value: VoucherListStatus; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'redeemed', label: 'Redeemed' },
  { value: 'expired', label: 'Expired' },
  { value: 'cancelled', label: 'Cancelled' },
];

export const VOUCHER_STATUS: Record<VoucherStatus, { label: string; tone: Tone }> = {
  issued: { label: 'Open', tone: 'brand' },
  redeemed: { label: 'Redeemed', tone: 'success' },
  expired: { label: 'Expired', tone: 'neutral' },
  cancelled: { label: 'Cancelled', tone: 'danger' },
};

/** Groups of four as someone types: "abcd efgh" → "ABCD-EFGH". */
export function formatCodeInput(value: string): string {
  const compact = value
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    .slice(0, 12);
  return compact.match(/.{1,4}/g)?.join('-') ?? '';
}

// ── CSV for the accounts ──────────────────────────────────────────────────────────────────────

/**
 * One spreadsheet cell. Text that starts like a formula is prefixed with an apostrophe, so a prize
 * name or a note typed as "=HYPERLINK(...)" stays text when the file is opened (CSV injection).
 */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** UTF-8 with a byte-order mark (so Excel reads Tamil and other scripts), CRLF line ends. */
export function toCsv(rows: readonly (readonly string[])[]): string {
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}\r\n`;
}

const yesNo = (value: boolean) => (value ? 'Yes' : 'No');

export const REDEMPTION_COLUMNS = [
  'Redeemed date',
  'Redeemed time',
  'Branch',
  'Prize',
  'Campaign',
  'Redeemed by',
  'Status',
  'Undone date',
  'Undone time',
  'Undo reason',
  'Undo asked by',
  'Undo approved by',
  'Voucher won date',
  'Won at branch',
  'Demo',
  'Redemption ID',
  'Voucher ID',
] as const;

/** Redemptions, with each time in the time zone of the branch where it happened. */
export function redemptionRows(rows: readonly RedemptionExportRow[]): string[][] {
  return [
    [...REDEMPTION_COLUMNS],
    ...rows.map((row) => {
      const zone = row.location.timeZone;
      const redeemed = new Date(row.redeemedAt);
      const undone = row.undo === null ? null : new Date(row.undo.at);
      return [
        dayIn(redeemed, zone),
        clockIn(redeemed, zone),
        row.location.name,
        row.prizeName,
        row.campaignName,
        row.redeemedBy.name,
        row.status === 'voided' ? 'Undone' : 'Redeemed',
        undone === null ? '' : dayIn(undone, zone),
        undone === null ? '' : clockIn(undone, zone),
        row.undo?.reason ?? '',
        row.undo?.requestedBy.name ?? '',
        row.undo?.approvedBy.name ?? '',
        dayIn(new Date(row.voucher.wonAt), row.voucher.location.timeZone),
        row.voucher.location.name,
        yesNo(row.demo),
        row.id,
        row.voucher.id,
      ];
    }),
  ];
}

export const VOUCHER_COLUMNS = [
  'Won date',
  'Won time',
  'Won at branch',
  'Prize',
  'Campaign',
  'Status',
  'Valid until',
  'Redeemed date',
  'Redeemed time',
  'Redeemed at branch',
  'Redeemed by',
  'Cancelled date',
  'Cancelled by',
  'Cancel reason',
  'Cancel note',
  'Demo',
  'Voucher ID',
] as const;

/** Vouchers won and what happened to them, in the time zone of the branch where each was won. */
export function voucherRows(rows: readonly TenantVoucher[]): string[][] {
  return [
    [...VOUCHER_COLUMNS],
    ...rows.map((row) => {
      const zone = row.location.timeZone;
      const won = new Date(row.wonAt);
      const redeemed = row.redeemed === null ? null : new Date(row.redeemed.at);
      const cancelled = row.cancelled === null ? null : new Date(row.cancelled.at);
      return [
        dayIn(won, zone),
        clockIn(won, zone),
        row.location.name,
        row.prizeName,
        row.campaign.name,
        VOUCHER_STATUS[row.status].label,
        dayIn(new Date(lastValidInstant(row.expiresAt)), zone),
        redeemed === null ? '' : dayIn(redeemed, zone),
        redeemed === null ? '' : clockIn(redeemed, zone),
        row.redeemed?.location.name ?? '',
        row.redeemed?.by.name ?? '',
        cancelled === null ? '' : dayIn(cancelled, zone),
        row.cancelled?.by.name ?? '',
        row.cancelled === null ? '' : cancelReasonLabel(row.cancelled.reason),
        row.cancelled?.note ?? '',
        yesNo(row.demo),
        row.id,
      ];
    }),
  ];
}
