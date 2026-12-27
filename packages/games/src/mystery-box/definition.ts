/**
 * G04 Mystery Box — server rules (release R1). Plan §4: select among 3–8 themed boxes; reveal
 * animation; the first valid choice finalises the server-assigned outcome, and concurrent taps
 * cannot issue more than one prize.
 *
 * Which box the customer opens is stored but never changes the outcome: the server draws it with
 * the same engine whichever box is picked. So the screens must not show what the other boxes
 * "had": that would suggest the pick mattered.
 */
import type { GameDefinition } from '@qbuzz/game-sdk';
import { z } from 'zod';
import { assignResult, ChanceResult, publicResults, validateResults } from '../chance-results.js';

export const DEFAULT_BOX_COUNT = 4;
export const MAX_BOXES = 8;

export const MysteryBoxConfig = z.object({
  results: z.array(ChanceResult).min(2).max(12),
  /** Shown when the drawn prize has no stock left. Must be a no-prize result. */
  fallbackResultId: z.string(),
  boxCount: z.int().min(3).max(MAX_BOXES).default(DEFAULT_BOX_COUNT),
});
export type MysteryBoxConfig = z.infer<typeof MysteryBoxConfig>;

export const mysteryBox: GameDefinition<MysteryBoxConfig> = {
  type: 'mystery-box',
  catalogId: 'G04',
  schemaVersion: 1,
  outcomeMode: 'assigned-chance',
  configSchema: MysteryBoxConfig,
  validateConfig: (config) => validateResults(config.results, config.fallbackResultId),

  publicView(config) {
    return { boxCount: config.boxCount, results: publicResults(config.results) };
  },

  assignOutcome(config, context) {
    return assignResult(config.results, config.fallbackResultId, context);
  },

  choiceCount: (config) => config.boxCount,
};
