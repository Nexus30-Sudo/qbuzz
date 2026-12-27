/**
 * The list of results shared by chance games that hide their outcome until a reveal (Scratch & Win,
 * Mystery Box): each result has words to show, odds in basis points and an optional prize. The
 * server draws one with the shared engine; the reveal only shows it.
 */
import {
  resolveChanceOutcome,
  validateChanceSlots,
  type AssignedOutcome,
  type ConfigIssue,
  type ResolveContext,
} from '@qbuzz/game-sdk';
import { z } from 'zod';
import { TOTAL_BASIS_POINTS } from './spin-win/definition.js';

export const ChanceResult = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,31}$/, 'Use lower-case letters, digits and hyphens'),
  /** Shown when revealed, e.g. "Free filter coffee" or "Better luck next time". */
  label: z.string().trim().min(1).max(40),
  /** Announced to screen readers when revealed. */
  accessibleLabel: z.string().trim().min(1).max(120),
  weightBasisPoints: z.int().min(0).max(TOTAL_BASIS_POINTS),
  /** Reward rule id; null = no prize. */
  prizeId: z.uuid().nullable(),
});
export type ChanceResult = z.infer<typeof ChanceResult>;

export function validateResults(
  results: readonly ChanceResult[],
  fallbackResultId: string,
): ConfigIssue[] {
  return validateChanceSlots({
    slots: results.map((result) => ({
      id: result.id,
      weight: result.weightBasisPoints,
      prizeId: result.prizeId,
    })),
    fallbackSlotId: fallbackResultId,
    total: TOTAL_BASIS_POINTS,
    noun: 'result',
    listPath: 'results',
    fallbackPath: 'fallbackResultId',
  });
}

/** Odds are disclosed (plan §4: no concealed odds); prize ids and the drawn result stay server-side. */
export function publicResults(results: readonly ChanceResult[]) {
  return results.map((result) => ({
    id: result.id,
    label: result.label,
    accessibleLabel: result.accessibleLabel,
    oddsPercent: result.weightBasisPoints / 100,
    isPrize: result.prizeId !== null,
  }));
}

export function assignResult(
  results: readonly ChanceResult[],
  fallbackResultId: string,
  context: ResolveContext,
): AssignedOutcome {
  const resolution = resolveChanceOutcome({
    slots: results.map((result) => ({
      id: result.id,
      weight: result.weightBasisPoints,
      prizeId: result.prizeId,
    })),
    fallbackSlotId: fallbackResultId,
    hasStock: context.hasStock,
    random: context.random,
  });
  return {
    display: {
      resultId: resolution.slotId,
      resultIndex: results.findIndex((result) => result.id === resolution.slotId),
      drawnResultId: resolution.drawnSlotId,
    },
    prizeId: resolution.prizeId,
    fallbackApplied: resolution.fallbackApplied,
  };
}
