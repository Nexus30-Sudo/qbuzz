/**
 * G01 Spin & Win — server rules (release R1). Plan §4: 4–12 slices; labels, art, weights,
 * prize/no-prize; the server chooses an eligible outcome and the wheel stops on the assigned
 * slice; retries return the same stored result; full and exhausted stock are tested.
 *
 * Status: demo-playable (Sprint 1). Sessions, participation limits, simulated stock and the wheel
 * UI use this definition; real reward issuance comes with the reward engine (QB-111).
 */
import { resolveChanceOutcome, type ConfigIssue, type GameDefinition } from '@qbuzz/game-sdk';
import { z } from 'zod';

/** Odds are integer basis points: 10,000 = 100%. Integers keep odds exact and auditable. */
export const TOTAL_BASIS_POINTS = 10_000;

const Slice = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,31}$/, 'Use lower-case letters, digits and hyphens'),
  label: z.string().trim().min(1).max(40),
  /** Text alternative announced to screen readers when the wheel stops. */
  accessibleLabel: z.string().trim().min(1).max(120),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a #RRGGBB colour'),
  weightBasisPoints: z.int().min(0).max(TOTAL_BASIS_POINTS),
  /** Reward rule id; null = "no prize" slice. */
  prizeId: z.uuid().nullable(),
});

export const SpinWinConfig = z.object({
  slices: z.array(Slice).min(4).max(12),
  /** Slice shown when the drawn prize has no stock left. Must be a no-prize slice. */
  fallbackSliceId: z.string(),
  spinDurationMs: z.int().min(1500).max(8000).default(4000),
});
export type SpinWinConfig = z.infer<typeof SpinWinConfig>;

function validate(config: SpinWinConfig): ConfigIssue[] {
  const issues: ConfigIssue[] = [];
  const ids = config.slices.map((slice) => slice.id);
  if (new Set(ids).size !== ids.length) {
    issues.push({
      path: 'slices',
      message: 'Each slice needs a unique id',
      code: 'duplicate_slice_id',
    });
  }
  const total = config.slices.reduce((sum, slice) => sum + slice.weightBasisPoints, 0);
  if (total !== TOTAL_BASIS_POINTS) {
    issues.push({
      path: 'slices',
      message: `Odds must total exactly 100% (currently ${(total / 100).toFixed(2)}%)`,
      code: 'weights_not_100_percent',
    });
  }
  const fallback = config.slices.find((slice) => slice.id === config.fallbackSliceId);
  if (fallback === undefined) {
    issues.push({
      path: 'fallbackSliceId',
      message: 'Choose one of the slices as the fallback',
      code: 'fallback_missing',
    });
  } else if (fallback.prizeId !== null) {
    issues.push({
      path: 'fallbackSliceId',
      message: 'The fallback slice must be a no-prize slice',
      code: 'fallback_has_prize',
    });
  }
  if (!config.slices.some((slice) => slice.prizeId !== null && slice.weightBasisPoints > 0)) {
    issues.push({
      path: 'slices',
      message: 'At least one prize slice needs a chance above 0%',
      code: 'no_winnable_prize',
    });
  }
  return issues;
}

export const spinWin: GameDefinition<SpinWinConfig> = {
  type: 'spin-win',
  catalogId: 'G01',
  schemaVersion: 1,
  outcomeMode: 'assigned-chance',
  configSchema: SpinWinConfig,
  validateConfig: validate,

  /** Odds are disclosed (no concealed odds, plan §4); prize ids stay server-side. */
  publicView(config) {
    return {
      spinDurationMs: config.spinDurationMs,
      slices: config.slices.map((slice) => ({
        id: slice.id,
        label: slice.label,
        accessibleLabel: slice.accessibleLabel,
        color: slice.color,
        oddsPercent: slice.weightBasisPoints / 100,
        isPrize: slice.prizeId !== null,
      })),
    };
  },

  assignOutcome(config, context) {
    const resolution = resolveChanceOutcome({
      slots: config.slices.map((slice) => ({
        id: slice.id,
        weight: slice.weightBasisPoints,
        prizeId: slice.prizeId,
      })),
      fallbackSlotId: config.fallbackSliceId,
      hasStock: context.hasStock,
      random: context.random,
    });
    const sliceIndex = config.slices.findIndex((slice) => slice.id === resolution.slotId);
    return {
      display: { sliceId: resolution.slotId, sliceIndex, drawnSliceId: resolution.drawnSlotId },
      prizeId: resolution.prizeId,
      fallbackApplied: resolution.fallbackApplied,
    };
  },
};
