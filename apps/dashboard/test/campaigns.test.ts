import { CreateCampaignRequest, DEFAULT_BOX_COUNT, DEFAULT_REVEAL_PERCENT } from '@qbuzz/contracts';
import { describe, expect, it } from 'vitest';
import {
  defaultResults,
  defaultSlices,
  fallbackOf,
  GAME_CHOICES,
  previewChances,
  REVEAL_CHOICES,
  toResultsSetup,
  toSpinWinSetup,
  totalOf,
  type SliceDraft,
} from '../lib/campaigns';

const base = { name: 'Margazhi Scratch', locationId: '0190a8b0-5b1c-7000-8000-000000000001' };

function draft(label: string, chance: string, prizeName = '', stock = '', cost = ''): SliceDraft {
  return {
    id: label.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    label,
    chance,
    prizeName,
    stock,
    cost,
  };
}

describe('game setup in the dashboard', () => {
  it('offers the three games, wheel first, and the recommended reveal share', () => {
    expect(GAME_CHOICES.map((choice) => choice.game)).toEqual([
      'spin-win',
      'scratch-win',
      'mystery-box',
    ]);
    expect(REVEAL_CHOICES).toContain(DEFAULT_REVEAL_PERCENT);
  });

  it('starts every game with chances that total 100% and a no-prize fallback', () => {
    for (const rows of [defaultSlices(), defaultResults()]) {
      expect(totalOf(rows)).toBe(10_000);
      expect(fallbackOf(rows, '')).not.toBe('');
    }
  });

  it('keeps a chosen fallback only while it is a no-prize row', () => {
    const rows = [
      draft('Coffee', '40', 'Free coffee', '5'),
      draft('None', '30'),
      draft('Oops', '30'),
    ];
    expect(fallbackOf(rows, 'oops')).toBe('oops');
    expect(fallbackOf(rows, 'coffee')).toBe('none');
    expect(fallbackOf([draft('Coffee', '100', 'Free coffee', '5')], '')).toBe('');
  });

  it('sends results the API accepts for Scratch & Win and Mystery Box', () => {
    const results = defaultResults();
    const chances = toResultsSetup(results, fallbackOf(results, ''));
    expect(chances.results[0]).toMatchObject({
      label: 'Free filter coffee',
      accessibleLabel: 'Free filter coffee: you win Free filter coffee',
      weightBasisPoints: 2000,
      prize: { name: 'Free filter coffee', stock: 50 },
    });
    expect(chances.results[2]?.prize).toBeNull();
    const scratch = CreateCampaignRequest.safeParse({
      ...base,
      gameType: 'scratch-win',
      scratchWin: { ...chances, revealPercent: 80 },
    });
    expect(scratch.success).toBe(true);
    const boxes = CreateCampaignRequest.safeParse({
      ...base,
      gameType: 'mystery-box',
      mysteryBox: { ...chances, boxCount: DEFAULT_BOX_COUNT },
    });
    expect(boxes.success).toBe(true);
    const wheel = CreateCampaignRequest.safeParse({
      ...base,
      gameType: 'spin-win',
      spinWin: toSpinWinSetup(defaultSlices(), fallbackOf(defaultSlices(), '')),
    });
    expect(wheel.success).toBe(true);
  });

  it('trims names and keeps decimals of a percent', () => {
    const setup = toResultsSetup(
      [draft(' Half off ', '12.5', ' 50% off ', '3'), draft('No', '87.5')],
      'no',
    );
    expect(setup.results[0]).toMatchObject({
      label: 'Half off',
      weightBasisPoints: 1250,
      prize: { name: '50% off', stock: 3 },
    });
  });

  it('sends each prize’s typed cost in paise, for the wheel as for the cards and boxes', () => {
    const slices = [
      draft('Coffee', '40', 'Free coffee', '20', '40.50'),
      draft('Cookie', '30', 'Free cookie', '30', ''),
      draft('Tea', '10', 'Free tea', '5', 'abc'),
      draft('Next time', '20'),
    ];
    const wheel = toSpinWinSetup(slices, 'next-time');
    expect(wheel.slices[0]?.prize).toEqual({ name: 'Free coffee', stock: 20, unitCostMinor: 4050 });
    // No cost typed, or one that is not a sum of money: nothing is sent (the page stops the second).
    expect(wheel.slices[1]?.prize).toEqual({ name: 'Free cookie', stock: 30 });
    expect(wheel.slices[2]?.prize).toEqual({ name: 'Free tea', stock: 5 });
    expect(wheel.slices[3]?.prize).toBeNull();
    const parsed = CreateCampaignRequest.safeParse({
      ...base,
      gameType: 'spin-win',
      prizeBudgetMinor: 300_000,
      spinWin: wheel,
    });
    expect(parsed.success).toBe(true);

    const cards = toResultsSetup(
      [draft('Dinner', '10', 'Dinner for two', '2', '₹1,250'), draft('No', '90')],
      'no',
    );
    expect(cards.results[0]?.prize).toEqual({
      name: 'Dinner for two',
      stock: 2,
      unitCostMinor: 125_000,
    });
  });

  it('describes a draft’s chances for the phone preview', () => {
    expect(previewChances([draft('', '25', 'Tea', '1'), draft('Next time', '75')])).toEqual([
      { id: '', label: '…', oddsPercent: 25, prizeName: 'Tea' },
      { id: 'next-time', label: 'Next time', oddsPercent: 75, prizeName: null },
    ]);
  });
});
