import type { ConfigIssue } from './definition.js';
import type { RandomSource } from './random.js';

export interface WeightedOption<T> {
  value: T;
  /** Non-negative integer weight (auditable; no floating-point odds). */
  weight: number;
}

/** Picks one option with probability weight / total using integer arithmetic only. */
export function pickWeighted<T>(options: readonly WeightedOption<T>[], random: RandomSource): T {
  let total = 0;
  for (const option of options) {
    if (!Number.isSafeInteger(option.weight) || option.weight < 0) {
      throw new RangeError(`Weights must be non-negative integers, got ${option.weight}`);
    }
    total += option.weight;
  }
  if (total <= 0) throw new RangeError('At least one option needs a positive weight');
  let ticket = random.int(total);
  for (const option of options) {
    if (ticket < option.weight) return option.value;
    ticket -= option.weight;
  }
  throw new Error('unreachable: ticket outside the weight range');
}

export interface ChanceSlot {
  id: string;
  weight: number;
  /** Reward rule awarded by this slot; null means "no prize". */
  prizeId: string | null;
}

export interface ChanceResolution {
  /** The slot the client must display (e.g. the wheel stops here). */
  slotId: string;
  prizeId: string | null;
  /** The slot drawn by weight before any stock fallback. */
  drawnSlotId: string;
  fallbackApplied: boolean;
}

/**
 * Resolves a chance outcome exactly as the plan requires (§4 shared engine contract):
 * draw once by configured integer weights with a CSPRNG; if the drawn prize has no stock left,
 * use the explicitly declared fallback slot. Never re-roll and never silently re-weight the
 * remaining prizes, because that would change the promised odds.
 */
export function resolveChanceOutcome(input: {
  slots: readonly ChanceSlot[];
  fallbackSlotId: string;
  hasStock: (prizeId: string) => boolean;
  random: RandomSource;
}): ChanceResolution {
  const fallback = input.slots.find((slot) => slot.id === input.fallbackSlotId);
  if (fallback === undefined)
    throw new Error(`Fallback slot ${input.fallbackSlotId} is not configured`);
  if (fallback.prizeId !== null) throw new Error('The fallback slot must not award a prize');

  const drawn = pickWeighted(
    input.slots.map((slot) => ({ value: slot, weight: slot.weight })),
    input.random,
  );
  if (drawn.prizeId !== null && !input.hasStock(drawn.prizeId)) {
    return { slotId: fallback.id, prizeId: null, drawnSlotId: drawn.id, fallbackApplied: true };
  }
  return {
    slotId: drawn.id,
    prizeId: drawn.prizeId,
    drawnSlotId: drawn.id,
    fallbackApplied: false,
  };
}

/**
 * The checks every chance game makes on its list of results: unique ids, odds that total exactly
 * the configured whole, a declared no-prize fallback, and at least one prize that can be won.
 * `noun` names one item in messages and codes ("slice" for a wheel, "result" for a card or box).
 */
export function validateChanceSlots(input: {
  slots: readonly ChanceSlot[];
  fallbackSlotId: string;
  /** What the weights must add up to, e.g. 10,000 basis points = 100%. */
  total: number;
  noun: string;
  listPath: string;
  fallbackPath: string;
}): ConfigIssue[] {
  const { slots, noun } = input;
  const issues: ConfigIssue[] = [];
  const ids = slots.map((slot) => slot.id);
  if (new Set(ids).size !== ids.length) {
    issues.push({
      path: input.listPath,
      message: `Each ${noun} needs a unique id`,
      code: `duplicate_${noun}_id`,
    });
  }
  const total = slots.reduce((sum, slot) => sum + slot.weight, 0);
  if (total !== input.total) {
    issues.push({
      path: input.listPath,
      message: `Odds must total exactly 100% (currently ${((total / input.total) * 100).toFixed(2)}%)`,
      code: 'weights_not_100_percent',
    });
  }
  const fallback = slots.find((slot) => slot.id === input.fallbackSlotId);
  if (fallback === undefined) {
    issues.push({
      path: input.fallbackPath,
      message: `Choose one of the ${noun}s as the fallback`,
      code: 'fallback_missing',
    });
  } else if (fallback.prizeId !== null) {
    issues.push({
      path: input.fallbackPath,
      message: `The fallback ${noun} must be a no-prize ${noun}`,
      code: 'fallback_has_prize',
    });
  }
  if (!slots.some((slot) => slot.prizeId !== null && slot.weight > 0)) {
    issues.push({
      path: input.listPath,
      message: `At least one prize ${noun} needs a chance above 0%`,
      code: 'no_winnable_prize',
    });
  }
  return issues;
}
