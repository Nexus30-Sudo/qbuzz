import { describe, expect, it } from 'vitest';
import { toResultsSetup, toSpinWinSetup, type SliceDraft } from '../lib/campaigns';
import {
  budgetProblem,
  budgetStanding,
  costProblem,
  formatMoney,
  moneyText,
  parseMoney,
  stockWorth,
} from '../lib/money';

const row = (prizeName: string, stock: string, cost: string): SliceDraft => ({
  id: prizeName || 'none',
  label: prizeName || 'Better luck next time',
  chance: '50',
  prizeName,
  stock,
  cost,
});

describe('money in the dashboard', () => {
  it('reads rupees as typed, into paise', () => {
    expect(parseMoney('3,000')).toBe(300_000);
    expect(parseMoney('₹ 40')).toBe(4_000);
    expect(parseMoney('40.5')).toBe(4_050);
    expect(parseMoney('40.50')).toBe(4_050);
    expect(parseMoney('')).toBeNull();
    expect(parseMoney('  ')).toBeNull();
    expect(parseMoney('forty')).toBeNaN();
    expect(parseMoney('40.505')).toBeNaN();
    expect(parseMoney('-5')).toBeNaN();
  });

  it('writes paise as rupees, grouped the Indian way', () => {
    expect(formatMoney(300_000)).toBe('₹3,000');
    expect(formatMoney(4_050)).toBe('₹40.50');
    expect(formatMoney(10_000_000)).toBe('₹1,00,000');
    expect(moneyText(4_000)).toBe('40');
    expect(moneyText(4_050)).toBe('40.50');
    expect(moneyText(null)).toBe('');
  });

  it('says what is wrong with a cost or a budget, in plain words', () => {
    expect(costProblem('', false)).toBeUndefined();
    expect(costProblem('', true)).toBe(
      'Add what this prize costs you, so the budget can be counted',
    );
    expect(costProblem('abc', false)).toBe('Type the cost in rupees, like 40 or 40.50');
    expect(costProblem('100001', false)).toBe('A prize can cost at most ₹1,00,000');
    expect(costProblem('40', true)).toBeUndefined();
    expect(budgetProblem('')).toBe('Type the most you’ll spend on prizes');
    expect(budgetProblem('0.5')).toBe('The budget must be at least ₹1');
    expect(budgetProblem('3000')).toBeUndefined();
  });

  it('adds up what all the prizes in stock are worth, once every prize has a cost', () => {
    const rows = [
      row('Free filter coffee', '50', '40'),
      row('Free cookie', '100', '25'),
      row('', '', ''),
    ];
    expect(stockWorth(rows)).toEqual({
      lines: [
        { stock: 50, costMinor: 4_000 },
        { stock: 100, costMinor: 2_500 },
      ],
      totalMinor: 450_000,
    });
    expect(stockWorth([row('Free filter coffee', '50', '')])).toBeNull();
    expect(stockWorth([row('', '', '')])).toBeNull();
  });

  it('sends a cost only when one is typed', () => {
    const rows = [
      row('Free filter coffee', '50', '40'),
      row('Free cookie', '100', ''),
      row('', '', ''),
    ];
    const results = toResultsSetup(rows, 'none').results;
    expect(results[0]?.prize).toEqual({
      name: 'Free filter coffee',
      stock: 50,
      unitCostMinor: 4_000,
    });
    expect(results[1]?.prize).toEqual({ name: 'Free cookie', stock: 100 });
    expect(results[2]?.prize).toBeNull();
    const slices = toSpinWinSetup(rows, 'none').slices;
    expect(slices[0]?.prize).toEqual({
      name: 'Free filter coffee',
      stock: 50,
      unitCostMinor: 4_000,
    });
  });

  it('tells when a running budget is used up: no prize in stock fits in what is left', () => {
    const prize = (stockRemaining: number, unitCostMinor: number | null) => ({
      id: `p${stockRemaining}${unitCostMinor}`,
      name: 'Prize',
      stockTotal: 50,
      stockRemaining,
      unitCostMinor,
    });
    const budget = (spentMinor: number) => ({
      currency: 'INR',
      totalMinor: 300_000,
      spentMinor,
      remainingMinor: 300_000 - spentMinor,
    });
    expect(budgetStanding({ budget: budget(240_000), prizes: [prize(20, 4_000)] })).toEqual({
      usedPercent: 80,
      usedUp: false,
    });
    // ₹10 left: neither the ₹40 coffee nor the ₹25 cookie fits.
    expect(
      budgetStanding({ budget: budget(299_000), prizes: [prize(9, 4_000), prize(46, 2_500)] }),
    ).toEqual({ usedPercent: 100, usedUp: true });
    // Out of stock, not out of budget.
    expect(budgetStanding({ budget: budget(299_000), prizes: [prize(0, 4_000)] })?.usedUp).toBe(
      false,
    );
    expect(budgetStanding({ budget: null, prizes: [] })).toBeNull();
  });
});
