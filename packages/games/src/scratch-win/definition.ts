/**
 * G02 Scratch & Win — server rules (release R1). Plan §4: scratch layer, artwork, reveal threshold,
 * tap alternative; the server assigns the hidden outcome once, the reveal cannot change the prize,
 * and the reveal is accessible and survives a reload.
 *
 * The card's result is decided when the customer starts to reveal it (the play API's complete
 * call), with the same engine, stock rules and vouchers as Spin & Win.
 */
import type { GameDefinition } from '@qbuzz/game-sdk';
import { z } from 'zod';
import { assignResult, ChanceResult, publicResults, validateResults } from '../chance-results.js';

/** Share of the card a customer scratches before the rest clears by itself. */
export const DEFAULT_REVEAL_PERCENT = 60;

export const ScratchWinConfig = z.object({
  results: z.array(ChanceResult).min(2).max(12),
  /** Shown when the drawn prize has no stock left. Must be a no-prize result. */
  fallbackResultId: z.string(),
  revealPercent: z.int().min(30).max(90).default(DEFAULT_REVEAL_PERCENT),
});
export type ScratchWinConfig = z.infer<typeof ScratchWinConfig>;

export const scratchWin: GameDefinition<ScratchWinConfig> = {
  type: 'scratch-win',
  catalogId: 'G02',
  schemaVersion: 1,
  outcomeMode: 'assigned-chance',
  configSchema: ScratchWinConfig,
  validateConfig: (config) => validateResults(config.results, config.fallbackResultId),

  publicView(config) {
    return { revealPercent: config.revealPercent, results: publicResults(config.results) };
  },

  assignOutcome(config, context) {
    return assignResult(config.results, config.fallbackResultId, context);
  },
};
