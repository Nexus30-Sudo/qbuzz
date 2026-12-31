import type { Campaign, CampaignStatus, GameType } from '@qbuzz/contracts';
import type { Tone } from '@qbuzz/ui';
import { parseMoney } from './money';

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export const STATUS_LABELS: Record<CampaignStatus, string> = {
  draft: 'Draft',
  published: 'Live',
  paused: 'Paused',
  ended: 'Ended',
};

export const STATUS_TONES: Record<CampaignStatus, Tone> = {
  draft: 'neutral',
  published: 'success',
  paused: 'warning',
  ended: 'neutral',
};

/** Shown to customers on every demo campaign (all campaigns until real rewards ship). */
export const DEMO_NOTICE = 'Demo campaign: vouchers are for practice, not real rewards.';

/** How each game is named to owners and staff. */
export const GAME_NAMES: Record<GameType, string> = {
  'spin-win': 'Spin & Win',
  'scratch-win': 'Scratch & Win',
  'mystery-box': 'Mystery Box',
};

/** The game picker's cards, in order (approved mockup "Dashboard · new campaign: choose the game"). */
export const GAME_CHOICES: readonly { game: GameType; description: string; isNew: boolean }[] = [
  { game: 'spin-win', description: 'Customers spin a wheel of prizes.', isNew: false },
  {
    game: 'scratch-win',
    description: 'Customers scratch a card with a finger to see their prize.',
    isNew: true,
  },
  {
    game: 'mystery-box',
    description: 'Customers pick one of 3 to 8 boxes and open it.',
    isNew: true,
  },
];

/** How much of a scratch card is scratched before it clears, as offered to owners. */
export const REVEAL_CHOICES = [40, 60, 80] as const;
export const MIN_BOXES = 3;
export const MAX_BOXES = 8;
/** Scratch & Win and Mystery Box take 2 to 12 results. */
export const MIN_RESULTS = 2;
export const MAX_RESULTS = 12;

/** A campaign that plays Spin & Win. */
export type SpinCampaign = Extract<Campaign, { gameType: 'spin-win' }>;

/** One row of a campaign's odds: a wheel slice, or a Scratch & Win or Mystery Box result. */
export interface OddsRow {
  id: string;
  label: string;
  weightBasisPoints: number;
  prizeId: string | null;
}

/** What a campaign can show in its odds table, whichever game it plays. */
export function oddsOf(campaign: Campaign): {
  heading: string;
  rows: readonly OddsRow[];
  fallbackId: string;
} {
  switch (campaign.gameType) {
    case 'spin-win':
      return {
        heading: 'Slice',
        rows: campaign.spinWin.slices,
        fallbackId: campaign.spinWin.fallbackSliceId,
      };
    case 'scratch-win':
      return {
        heading: 'Result',
        rows: campaign.scratchWin.results,
        fallbackId: campaign.scratchWin.fallbackResultId,
      };
    case 'mystery-box':
      return {
        heading: 'Result',
        rows: campaign.mysteryBox.results,
        fallbackId: campaign.mysteryBox.fallbackResultId,
      };
  }
}

/** Where customers land after scanning. */
export function customerUrl(code: string): string {
  const base = process.env.NEXT_PUBLIC_CUSTOMER_URL ?? 'http://localhost:3000';
  return `${base.replace(/\/$/, '')}/q/${code}`;
}

/** Slice colours from the QBUZZ palette; no-prize slices stay neutral so they read differently. */
const PRIZE_COLORS = ['#5634e6', '#ffb020', '#36209a', '#ffd36b', '#8e72f9'];
const NO_PRIZE_COLOR = '#e2dfec';

/**
 * One editable row of a chance game. Chance is a percentage with up to two decimals; cost is what
 * one prize costs the business, in rupees as typed (QB-111).
 */
export interface SliceDraft {
  id: string;
  label: string;
  chance: string;
  prizeName: string;
  stock: string;
  cost: string;
}

let nextSlice = 0;
export function newSliceId(): string {
  nextSlice += 1;
  return `s${Date.now().toString(36)}${nextSlice}`;
}

export function defaultSlices(): SliceDraft[] {
  const row = (label: string, chance: string, prizeName = '', stock = '') => ({
    id: newSliceId(),
    label,
    chance,
    prizeName,
    stock,
    cost: '',
  });
  return [
    row('Free coffee', '10', 'Free coffee', '20'),
    row('10% off', '20', '10% off your bill', '50'),
    row('Try again', '20'),
    row('Free cookie', '10', 'Free cookie', '30'),
    row('5% off', '30', '5% off your bill', '100'),
    row('Next time', '10'),
  ];
}

/** A scratch card's or a box's results to start from: two prizes and a no-prize result. */
export function defaultResults(): SliceDraft[] {
  const row = (label: string, chance: string, prizeName = '', stock = '') => ({
    id: newSliceId(),
    label,
    chance,
    prizeName,
    stock,
    cost: '',
  });
  return [
    row('Free filter coffee', '20', 'Free filter coffee', '50'),
    row('10% off your bill', '30', '10% off your bill', '100'),
    row('Better luck next time', '50'),
  ];
}

/** Percentage text → basis points (10,000 = 100%), or NaN when it is not a number. */
export function toBasisPoints(chance: string): number {
  const value = Number(chance.replace(',', '.'));
  return Number.isFinite(value) ? Math.round(value * 100) : Number.NaN;
}

export function sliceColors(slices: readonly SliceDraft[]): string[] {
  let prizeIndex = 0;
  return slices.map((slice) => {
    if (slice.prizeName.trim() === '') return NO_PRIZE_COLOR;
    const color = PRIZE_COLORS[prizeIndex % PRIZE_COLORS.length] ?? PRIZE_COLORS[0]!;
    prizeIndex += 1;
    return color;
  });
}

/** A row's demo prize for the API: its name, stock and, when typed, its cost in paise. */
function prizeOf(row: SliceDraft) {
  const name = row.prizeName.trim();
  if (name === '') return null;
  const cost = parseMoney(row.cost);
  return {
    name,
    stock: Number(row.stock || 0),
    ...(cost === null || Number.isNaN(cost) ? {} : { unitCostMinor: cost }),
  };
}

/** The request body for the API's Spin & Win setup. */
export function toSpinWinSetup(slices: readonly SliceDraft[], fallbackSliceId: string) {
  const colors = sliceColors(slices);
  return {
    fallbackSliceId,
    slices: slices.map((slice, index) => {
      const label = slice.label.trim();
      const prize = prizeOf(slice);
      const accessibleLabel = (
        prize === null ? `${label}: no prize this time` : `${label}: you win ${prize.name}`
      ).slice(0, 120);
      return {
        id: slice.id,
        label,
        accessibleLabel,
        color: colors[index] ?? NO_PRIZE_COLOR,
        weightBasisPoints: toBasisPoints(slice.chance),
        prize,
      };
    }),
  };
}

/** The fallback a draft uses: the chosen no-prize row, or the first one. */
export function fallbackOf(rows: readonly SliceDraft[], chosen: string): string {
  const empty = rows.filter((row) => row.prizeName.trim() === '');
  return empty.some((row) => row.id === chosen) ? chosen : (empty[0]?.id ?? '');
}

/** Chances in basis points; 10,000 is 100%. */
export function totalOf(rows: readonly SliceDraft[]): number {
  return rows.reduce((sum, row) => sum + (toBasisPoints(row.chance) || 0), 0);
}

/** The request body for Scratch & Win's or Mystery Box's results (spread into its settings). */
export function toResultsSetup(results: readonly SliceDraft[], fallbackResultId: string) {
  return {
    fallbackResultId,
    results: results.map((result) => {
      const label = result.label.trim();
      const prize = prizeOf(result);
      const accessibleLabel = (
        prize === null ? `${label}: no prize this time` : `${label}: you win ${prize.name}`
      ).slice(0, 120);
      return {
        id: result.id,
        label,
        accessibleLabel,
        weightBasisPoints: toBasisPoints(result.chance),
        prize,
      };
    }),
  };
}

/** The chances of a draft's rows, as Chances & rules shows them in the phone preview. */
export function previewChances(rows: readonly SliceDraft[]) {
  return rows.map((row) => ({
    id: row.id,
    label: row.label || '…',
    oddsPercent: (toBasisPoints(row.chance) || 0) / 100,
    prizeName: row.prizeName.trim() === '' ? null : row.prizeName.trim(),
  }));
}

export function formatPercent(basisPoints: number): string {
  return `${(basisPoints / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}%`;
}

export type { Campaign };
