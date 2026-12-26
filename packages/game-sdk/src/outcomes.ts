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
