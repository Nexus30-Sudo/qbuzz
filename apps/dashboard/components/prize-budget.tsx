'use client';

import type { CampaignPrize, CampaignBudget } from '@qbuzz/contracts';
import { Card, CardHeader, cn } from '@qbuzz/ui';
import { useId } from 'react';
import type { SliceDraft } from '../lib/campaigns';
import { budgetStanding, formatMoney, parseMoney, stockWorth } from '../lib/money';
import { MoneyField } from './money-field';

function InfoIcon() {
  return (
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
      className="mt-px flex-none"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8v.01" />
    </svg>
  );
}

/** "50 × ₹40 + 100 × ₹25 = ₹4,500", and whether the budget runs out before the stock. */
function Estimate({ rows, budgetText }: { rows: readonly SliceDraft[]; budgetText: string }) {
  const worth = stockWorth(rows);
  if (worth === null) {
    return (
      <p className="text-sm text-ink-muted">
        Add each prize’s stock and cost to see what all the prizes are worth.
      </p>
    );
  }
  const budget = parseMoney(budgetText);
  const sum = worth.lines
    .map((line) => `${line.stock.toLocaleString('en-IN')} × ${formatMoney(line.costMinor)}`)
    .join(' + ');
  const fits =
    budget === null || Number.isNaN(budget)
      ? null
      : budget >= worth.totalMinor
        ? `That fits in your budget of ${formatMoney(budget)}.`
        : `Your budget of ${formatMoney(budget)} runs out first, so some stock will be left.`;
  return (
    <div className="flex items-start gap-2.5 rounded-lg border border-brand/20 bg-brand-soft p-3 text-sm leading-relaxed text-brand-ink">
      <InfoIcon />
      <p>
        If every prize in stock is won: {sum} ={' '}
        <strong className="font-bold">{formatMoney(worth.totalMinor)}</strong>.
        {fits === null ? null : <> {fits}</>}
      </p>
    </div>
  );
}

/**
 * The prize budget when setting up a game (QB-111, approved mockup "Dashboard · prize costs and
 * the budget"): off by default; on, every prize needs its cost.
 */
export function PrizeBudgetCard({
  on,
  onToggle,
  budget,
  onBudgetChange,
  error,
  rows,
}: {
  on: boolean;
  onToggle: (on: boolean) => void;
  budget: string;
  onBudgetChange: (value: string) => void;
  error?: string | undefined;
  rows: readonly SliceDraft[];
}) {
  const id = useId();
  return (
    <Card>
      <div className="flex flex-col gap-3 p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 id={`${id}-title`} className="text-base font-semibold text-ink">
            Prize budget
          </h2>
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-bold text-ink">
            <input
              type="checkbox"
              role="switch"
              checked={on}
              aria-labelledby={`${id}-title`}
              onChange={(event) => onToggle(event.target.checked)}
              className="peer sr-only"
            />
            <span
              aria-hidden="true"
              className={cn(
                'relative inline-block h-[26px] w-11 rounded-full transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand',
                on ? 'bg-brand' : 'bg-line-strong',
              )}
            >
              <span
                className={cn(
                  'absolute top-[3px] size-5 rounded-full bg-white shadow transition-[left]',
                  on ? 'left-[21px]' : 'left-[3px]',
                )}
              />
            </span>
            <span aria-hidden="true">{on ? 'On' : 'Off'}</span>
          </label>
        </div>
        <p className="-mt-2 text-sm text-ink-muted">
          Optional. The most your prizes may cost you in all.
        </p>
        {on ? (
          <>
            <MoneyField
              label="The most you’ll spend on prizes"
              value={budget}
              error={error}
              onChange={onBudgetChange}
            />
            <p className="text-sm text-ink-muted">
              When the next prize would take you over this, customers get “Better luck next time”,
              as when stock runs out.
            </p>
            <Estimate rows={rows} budgetText={budget} />
          </>
        ) : null}
      </div>
    </Card>
  );
}

/**
 * A running campaign's budget (approved mockups "Dashboard · the budget while the campaign runs"
 * and "… the budget used up").
 */
export function BudgetStatusCard({
  budget,
  prizes,
}: {
  budget: CampaignBudget;
  prizes: readonly CampaignPrize[];
}) {
  const standing = budgetStanding({ budget, prizes });
  const usedPercent = standing?.usedPercent ?? 0;
  const usedUp = standing?.usedUp ?? false;
  const left = formatMoney(budget.remainingMinor, budget.currency);
  return (
    <Card>
      <CardHeader
        title="Prize budget"
        actions={
          <span className={cn('text-sm font-bold', usedUp ? 'text-[#7a4204]' : 'text-ink-muted')}>
            {usedUp ? 'Used up' : `${usedPercent}% used`}
          </span>
        }
      />
      <div className="flex flex-col gap-3 p-5">
        <p className="text-[15px] font-bold text-ink">
          <span className="text-2xl tabular-nums">
            {formatMoney(budget.spentMinor, budget.currency)}
          </span>{' '}
          of {formatMoney(budget.totalMinor, budget.currency)} used
        </p>
        <div
          role="img"
          aria-label={`${usedPercent}% of the budget used`}
          className="h-3 overflow-hidden rounded-full bg-surface-sunken"
        >
          <span
            className={cn('block h-full rounded-full', usedUp ? 'bg-[#d97706]' : 'bg-brand')}
            style={{ width: `${usedPercent}%` }}
          />
        </div>
        {usedUp ? (
          <p className="rounded-lg border border-[#f6d7a8] bg-[#fff4e5] px-3 py-2.5 text-sm leading-normal font-bold text-[#7a4204]">
            Budget used up: the {left} left is not enough for any prize, so customers now get
            “Better luck next time”. To give more prizes, end this campaign and start a new one with
            a bigger budget.
          </p>
        ) : (
          <p className="text-sm leading-normal text-ink-muted">
            {left} left. A prize’s cost is counted when its voucher is issued; a cancelled voucher
            stays counted.
          </p>
        )}
      </div>
    </Card>
  );
}
