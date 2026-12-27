import type { Campaign, CampaignStatus } from '@qbuzz/contracts';
import type { Tone } from '@qbuzz/ui';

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
export const GAME_NAMES: Record<Campaign['gameType'], string> = {
  'spin-win': 'Spin & Win',
  'scratch-win': 'Scratch & Win',
  'mystery-box': 'Mystery Box',
};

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

/** One editable row of the wheel builder. Chance is a percentage with up to two decimals. */
export interface SliceDraft {
  id: string;
  label: string;
  chance: string;
  prizeName: string;
  stock: string;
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

/** The request body for the API's Spin & Win setup. */
export function toSpinWinSetup(slices: readonly SliceDraft[], fallbackSliceId: string) {
  const colors = sliceColors(slices);
  return {
    fallbackSliceId,
    slices: slices.map((slice, index) => {
      const label = slice.label.trim();
      const prizeName = slice.prizeName.trim();
      const prize = prizeName === '' ? null : { name: prizeName, stock: Number(slice.stock || 0) };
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

export function formatPercent(basisPoints: number): string {
  return `${(basisPoints / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}%`;
}

export type { Campaign };
