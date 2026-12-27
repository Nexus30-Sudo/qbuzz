'use client';

import {
  REWARDS_REPORT_MAX_DAYS,
  type RedemptionExportRow,
  type RewardsReport,
  type TenantVoucher,
} from '@qbuzz/contracts';
import { Alert, Button, Card, Skeleton, TextField } from '@qbuzz/ui';
import { useResource, useSession } from '@qbuzz/ui/session';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { useRewards } from '../../../../components/rewards-context';
import type { Page } from '../../../../lib/campaigns';
import {
  dayIn,
  PERIODS,
  periodRange,
  rangeLabel,
  redemptionRows,
  shiftDay,
  toCsv,
  voucherRows,
  type Period,
} from '../../../../lib/rewards';

const SELECT =
  'h-11 w-full appearance-none rounded-lg border border-line-strong bg-surface pr-9 pl-3 text-sm font-semibold text-ink shadow-sm focus:border-brand focus:ring-2 focus:ring-brand/25 focus:outline-none';

function Chevron() {
  return (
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
  const id = `report-${label.toLowerCase()}`;
  return (
    <div className="flex flex-col gap-1">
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
        <Chevron />
      </div>
    </div>
  );
}

const CARDS = [
  { key: 'won', label: 'Won', hint: 'Vouchers issued', ink: 'text-ink' },
  { key: 'redeemed', label: 'Redeemed', hint: 'Used at a counter', ink: 'text-success' },
  { key: 'open', label: 'Still open', hint: 'Can still be used', ink: 'text-brand-ink' },
  { key: 'expired', label: 'Expired', hint: 'Never used', ink: 'text-ink-muted' },
  { key: 'undone', label: 'Undone', hint: 'Redemptions reversed', ink: 'text-warning' },
  { key: 'cancelled', label: 'Cancelled', hint: 'By the business', ink: 'text-danger' },
] as const;

const DOWNLOAD_ICON = (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M12 4v11m0 0 4-4m-4 4-4-4M5 19h14" />
  </svg>
);

/** Downloads stop here rather than run for ever: 200 pages of 500 rows. */
const MAX_EXPORT_PAGES = 200;

function saveCsv(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function dayCount(from: string, to: string) {
  return (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000 + 1;
}

export default function RewardsReportPage() {
  const rewards = useRewards();
  const { api } = useSession();
  const today = dayIn(new Date(), rewards.defaultZone);
  const [period, setPeriod] = useState<Period>('last7');
  const [custom, setCustom] = useState({ from: shiftDay(today, -6), to: today });
  const [campaign, setCampaign] = useState<{ id: string; name: string } | null>(null);
  const [download, setDownload] = useState<{ kind: string; rows: number } | null>(null);
  const [downloadNotice, setDownloadNotice] = useState<{
    tone: 'danger' | 'warning';
    title: string;
    text: string;
  } | null>(null);

  const range = period === 'custom' ? custom : periodRange(period, today);
  const days = dayCount(range.from, range.to);
  const rangeError =
    range.from === '' || range.to === ''
      ? 'Choose both days.'
      : days < 1
        ? 'The last day is before the first.'
        : days > REWARDS_REPORT_MAX_DAYS
          ? `Choose at most ${REWARDS_REPORT_MAX_DAYS} days.`
          : null;
  const filter = { from: range.from, to: range.to, campaignId: campaign?.id };
  const query = new URLSearchParams({
    from: range.from,
    to: range.to,
    ...(campaign === null ? {} : { campaignId: campaign.id }),
  }).toString();
  const report = useResource(
    rewards.canRead && rangeError === null ? `rewards-report:${rewards.tenantId}:${query}` : null,
    () => api.get<RewardsReport>(`/v1/tenants/${rewards.tenantId}/reports/rewards?${query}`),
  );

  if (!rewards.canRead) {
    return (
      <Alert tone="info" title="Nothing to report for your role">
        You can approve undo requests.{' '}
        <Link href={`/t/${rewards.tenantId}/rewards/undo-requests`} className="font-semibold">
          Open undo requests
        </Link>
      </Alert>
    );
  }

  // The period's campaigns, keeping the chosen one listed while the report reloads or if it has
  // no vouchers in a new period.
  const listed = report.data?.campaigns ?? [];
  const campaignChoices =
    campaign !== null && !listed.some((choice) => choice.id === campaign.id)
      ? [campaign, ...listed]
      : listed;
  const data = report.data;

  async function exportAll(kind: 'redemptions' | 'vouchers') {
    setDownloadNotice(null);
    setDownload({ kind, rows: 0 });
    try {
      const path = `/v1/tenants/${rewards.tenantId}/reports/rewards/${kind}/export`;
      const rows: (RedemptionExportRow | TenantVoucher)[] = [];
      let cursor: string | null = null;
      for (let page = 0; page < MAX_EXPORT_PAGES; page += 1) {
        const body: Record<string, string> = { from: filter.from, to: filter.to };
        if (filter.campaignId !== undefined) body.campaignId = filter.campaignId;
        if (cursor !== null) body.cursor = cursor;
        const result = await api.post<Page<RedemptionExportRow | TenantVoucher>>(path, body);
        rows.push(...result.items);
        setDownload({ kind, rows: rows.length });
        cursor = result.nextCursor;
        if (cursor === null) break;
      }
      const table =
        kind === 'redemptions'
          ? redemptionRows(rows as RedemptionExportRow[])
          : voucherRows(rows as TenantVoucher[]);
      const scope = campaign === null ? '' : `-${campaign.name.replace(/[^\p{L}\p{N}]+/gu, '-')}`;
      saveCsv(`qbuzz-${kind}${scope}-${filter.from}-to-${filter.to}.csv`, toCsv(table));
      if (cursor !== null) {
        setDownloadNotice({
          tone: 'warning',
          title: 'Part of the period only',
          text: `The file stops at ${rows.length.toLocaleString('en-IN')} rows. Choose a shorter period for the rest.`,
        });
      }
    } catch (failure) {
      setDownloadNotice({
        tone: 'danger',
        title: 'The download failed',
        text: failure instanceof Error ? failure.message : 'Something went wrong. Try again.',
      });
    } finally {
      setDownload(null);
    }
  }

  return (
    <div className="flex max-w-4xl flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-[repeat(2,minmax(0,16rem))]">
        <Select label="Period" value={period} onChange={(value) => setPeriod(value as Period)}>
          {PERIODS.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </Select>
        <Select
          label="Campaign"
          value={campaign?.id ?? ''}
          onChange={(value) =>
            setCampaign(campaignChoices.find((choice) => choice.id === value) ?? null)
          }
        >
          <option value="">All campaigns</option>
          {campaignChoices.map((choice) => (
            <option key={choice.id} value={choice.id}>
              {choice.name}
            </option>
          ))}
        </Select>
      </div>
      {period === 'custom' ? (
        <div className="grid grid-cols-2 gap-3 sm:max-w-md">
          <TextField
            label="First day"
            type="date"
            value={custom.from}
            max={today}
            onChange={(event) => setCustom((value) => ({ ...value, from: event.target.value }))}
          />
          <TextField
            label="Last day"
            type="date"
            value={custom.to}
            max={today}
            onChange={(event) => setCustom((value) => ({ ...value, to: event.target.value }))}
          />
        </div>
      ) : null}

      {rangeError !== null ? (
        <Alert tone="warning" title="Check the dates">
          {rangeError}
        </Alert>
      ) : report.error !== undefined ? (
        <Alert tone="danger" title="Could not load the report">
          {report.error.message}
        </Alert>
      ) : data === undefined ? (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3" aria-busy="true">
          {CARDS.map((card) => (
            <Skeleton key={card.key} className="h-24" />
          ))}
        </div>
      ) : (
        <>
          <p className="text-sm font-semibold text-ink-muted" aria-live="polite">
            {rangeLabel(data.from, data.to)}
            {campaign === null ? '' : ` · ${campaign.name}`}
          </p>
          {data.demoVouchers > 0 ? (
            <p
              role="note"
              className="rounded-xl border border-[#ffd36b] bg-warning-soft px-3 py-2.5 text-sm font-bold text-warning"
            >
              {data.demoVouchers === data.totals.won
                ? 'Demo campaigns only: these are practice vouchers, not real rewards.'
                : `${data.demoVouchers} of these ${data.totals.won} vouchers are from demo campaigns: practice, not real rewards.`}
            </p>
          ) : null}

          <section aria-label="Totals" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {CARDS.map((card) => (
              <div
                key={card.key}
                className="flex flex-col gap-0.5 rounded-2xl border border-line bg-surface p-3.5"
              >
                <span className={`text-[28px] leading-tight font-extrabold ${card.ink}`}>
                  {data.totals[card.key].toLocaleString('en-IN')}
                </span>
                <span className="text-sm font-bold text-ink">{card.label}</span>
                <span className="text-xs font-medium text-ink-muted">{card.hint}</span>
              </div>
            ))}
          </section>

          <Card className="overflow-hidden">
            <h2 className="px-4 pt-3.5 pb-2.5 text-[15px] font-extrabold text-ink">By branch</h2>
            {data.byBranch.length === 0 ? (
              <p className="px-4 pb-4 text-sm text-ink-muted">No vouchers won in this period.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="bg-canvas text-right text-xs text-ink-muted">
                      <th scope="col" className="px-4 py-2 text-left font-bold">
                        Branch
                      </th>
                      <th scope="col" className="px-2 py-2 font-bold">
                        Won
                      </th>
                      <th scope="col" className="px-2 py-2 font-bold">
                        Redeemed
                      </th>
                      <th scope="col" className="px-2 py-2 font-bold">
                        Open
                      </th>
                      <th scope="col" className="hidden px-2 py-2 font-bold sm:table-cell">
                        Expired
                      </th>
                      <th scope="col" className="hidden px-2 py-2 font-bold sm:table-cell">
                        Cancelled
                      </th>
                      <th scope="col" className="hidden px-4 py-2 font-bold sm:table-cell">
                        Undone
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      ...data.byBranch.map((row) => ({
                        name: row.location.name,
                        row,
                        total: false,
                      })),
                      ...(data.byBranch.length > 1
                        ? [{ name: 'Total', row: data.totals, total: true }]
                        : []),
                    ].map(({ name, row, total }) => (
                      <tr
                        key={name + String(total)}
                        className={`border-t text-right ${total ? 'border-line font-extrabold' : 'border-line/60'}`}
                      >
                        <th scope="row" className="px-4 py-2.5 text-left font-bold">
                          {name}
                        </th>
                        <td className="px-2 py-2.5">{row.won}</td>
                        <td className="px-2 py-2.5">{row.redeemed}</td>
                        <td className="px-2 py-2.5">{row.open}</td>
                        <td className="hidden px-2 py-2.5 sm:table-cell">{row.expired}</td>
                        <td className="hidden px-2 py-2.5 sm:table-cell">{row.cancelled}</td>
                        <td className="hidden px-4 py-2.5 sm:table-cell">{row.undone}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="border-t border-line/60 px-4 py-2.5 text-xs text-ink-muted">
              Counted at the branch where each voucher was won, on that branch&apos;s own days.
            </p>
          </Card>
        </>
      )}

      {rewards.canReconcile ? (
        <Card className="flex flex-col gap-2.5 p-4">
          <div>
            <h2 className="text-[15px] font-extrabold text-ink">Download for your accounts</h2>
            <p className="mt-1 text-[13px] leading-normal text-ink-muted">
              Spreadsheet files (CSV) for the period above.{' '}
              <strong className="font-semibold text-ink">Redemptions</strong>: every redemption made
              in the period, undone ones included and marked.{' '}
              <strong className="font-semibold text-ink">Vouchers won</strong>: every voucher won in
              the period and what happened to it. Times are in each branch&apos;s time zone.
            </p>
          </div>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <Button
              size="lg"
              leadingIcon={DOWNLOAD_ICON}
              disabled={rangeError !== null || download !== null}
              loading={download?.kind === 'redemptions'}
              onClick={() => void exportAll('redemptions')}
            >
              Redemptions (CSV)
            </Button>
            <Button
              size="lg"
              variant="secondary"
              leadingIcon={DOWNLOAD_ICON}
              disabled={rangeError !== null || download !== null}
              loading={download?.kind === 'vouchers'}
              onClick={() => void exportAll('vouchers')}
            >
              Vouchers won (CSV)
            </Button>
          </div>
          <p className="text-xs text-ink-muted" aria-live="polite">
            {download === null
              ? ''
              : `Preparing the file… ${download.rows.toLocaleString('en-IN')} rows so far`}
          </p>
          {downloadNotice === null ? null : (
            <Alert tone={downloadNotice.tone} title={downloadNotice.title}>
              {downloadNotice.text}
            </Alert>
          )}
        </Card>
      ) : null}
    </div>
  );
}
