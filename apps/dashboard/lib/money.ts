import type { Campaign } from '@qbuzz/contracts';

/**
 * Money in the dashboard: owners type rupees ("3,000" or "40.50"); the API takes whole minor units
 * (paise). Prize budgets and costs are in the business's currency, INR for now (QB-111).
 */

/** Typed rupees → paise. Empty → null; anything that is not a sum of money → NaN. */
export function parseMoney(text: string): number | null {
  const cleaned = text.replace(/[₹,\s]/g, '');
  if (cleaned === '') return null;
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return Number.NaN;
  const [whole = '0', fraction = ''] = cleaned.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

/** Paise → "₹3,000" or "₹40.50", grouped the Indian way (₹1,00,000). */
export function formatMoney(minor: number, currency = 'INR'): string {
  const whole = minor % 100 === 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(minor / 100);
}

/** Paise → what goes back in a field ("3000", "40.5" → "40.50"). */
export function moneyText(minor: number | null): string {
  if (minor === null) return '';
  return minor % 100 === 0 ? String(minor / 100) : (minor / 100).toFixed(2);
}

/** What a typed cost field says is wrong, if anything. */
export function costProblem(text: string, required: boolean): string | undefined {
  const value = parseMoney(text);
  if (value === null) {
    return required ? 'Add what this prize costs you, so the budget can be counted' : undefined;
  }
  if (Number.isNaN(value)) return 'Type the cost in rupees, like 40 or 40.50';
  if (value > 10_000_000) return 'A prize can cost at most ₹1,00,000';
  return undefined;
}

/** What a typed budget says is wrong, if anything. */
export function budgetProblem(text: string): string | undefined {
  const value = parseMoney(text);
  if (value === null) return 'Type the most you’ll spend on prizes';
  if (Number.isNaN(value)) return 'Type the budget in rupees, like 3000';
  if (value < 100) return 'The budget must be at least ₹1';
  if (value > 1_000_000_000) return 'The budget can be at most ₹1,00,00,000';
  return undefined;
}

export interface StockLine {
  stock: number;
  costMinor: number;
}

/**
 * What all the prizes in stock are worth, for the estimate under the budget: null until every
 * prize has a stock and a cost.
 */
export function stockWorth(
  rows: readonly { prizeName: string; stock: string; cost: string }[],
): { lines: StockLine[]; totalMinor: number } | null {
  const prized = rows.filter((row) => row.prizeName.trim() !== '');
  if (prized.length === 0) return null;
  const lines: StockLine[] = [];
  for (const row of prized) {
    const stock = Number(row.stock);
    const costMinor = parseMoney(row.cost);
    if (!Number.isInteger(stock) || stock < 0 || costMinor === null || Number.isNaN(costMinor)) {
      return null;
    }
    lines.push({ stock, costMinor });
  }
  return { lines, totalMinor: lines.reduce((sum, line) => sum + line.stock * line.costMinor, 0) };
}

/** How a running campaign's budget stands: the share used, and whether no prize fits any more. */
export function budgetStanding(campaign: {
  budget: Campaign['budget'];
  prizes: readonly Campaign['prizes'][number][];
}): {
  usedPercent: number;
  usedUp: boolean;
} | null {
  const { budget } = campaign;
  if (budget === null) return null;
  const usedPercent = Math.min(100, Math.round((budget.spentMinor / budget.totalMinor) * 100));
  // Used up: none of the prizes still in stock fits in what is left.
  const inStock = campaign.prizes.filter((prize) => prize.stockRemaining > 0);
  const usedUp = !inStock.some((prize) => (prize.unitCostMinor ?? 0) <= budget.remainingMinor);
  return { usedPercent, usedUp: inStock.length > 0 && usedUp };
}
