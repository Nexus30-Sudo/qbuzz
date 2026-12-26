import { checkConfig, type ConfigIssue } from '@qbuzz/game-sdk';
import { campaignPrizes, newId } from '@qbuzz/db';
import { spinWin, type SpinWinConfig } from '@qbuzz/games';
import { problem } from '../../common/problem.js';

/** The dashboard's wheel description (prizes inline on their slices), after schema validation. */
export interface SpinWinSetupInput {
  slices: {
    id: string;
    label: string;
    accessibleLabel: string;
    color: string;
    weightBasisPoints: number;
    prize: { name: string; stock: number } | null;
  }[];
  fallbackSliceId: string;
  spinDurationMs: number;
}

type PrizeRow = typeof campaignPrizes.$inferInsert;

/**
 * Turns the dashboard's wheel into the stored game config plus demo prize rows, and validates it
 * with the game definition (odds total 100%, no-prize fallback, a winnable prize, unique ids).
 */
export function buildSpinWin(
  setup: SpinWinSetupInput,
  owner: { tenantId: string; campaignId: string },
): { config: SpinWinConfig; prizes: PrizeRow[] } {
  const prizes: PrizeRow[] = [];
  const slices = setup.slices.map(({ prize, ...slice }) => {
    if (prize === null) return { ...slice, prizeId: null };
    const id = newId();
    prizes.push({
      id,
      tenantId: owner.tenantId,
      campaignId: owner.campaignId,
      name: prize.name,
      stockTotal: prize.stock,
      stockRemaining: prize.stock,
    });
    return { ...slice, prizeId: id };
  });

  const checked = checkConfig(spinWin, {
    slices,
    fallbackSliceId: setup.fallbackSliceId,
    spinDurationMs: setup.spinDurationMs,
  });
  const issues: ConfigIssue[] = checked.ok ? [] : [...checked.issues];
  const stocked = setup.slices.some(
    (slice) => slice.prize !== null && slice.prize.stock > 0 && slice.weightBasisPoints > 0,
  );
  if (checked.ok && !stocked) {
    issues.push({
      path: 'slices',
      message: 'At least one prize with a chance above 0% needs stock',
      code: 'no_prize_stock',
    });
  }
  if (!checked.ok || issues.length > 0) {
    throw problem.validation(
      issues.map((issue) => ({
        path: issue.path === '' ? 'body.spinWin' : `body.spinWin.${issue.path}`,
        message: issue.message,
        code: issue.code,
      })),
      'The wheel is not valid yet.',
    );
  }
  return { config: checked.config, prizes };
}

/** Stored configs were validated on write; parsing again keeps the types honest. */
export function readSpinWinConfig(value: unknown): SpinWinConfig {
  return spinWin.configSchema.parse(value);
}
