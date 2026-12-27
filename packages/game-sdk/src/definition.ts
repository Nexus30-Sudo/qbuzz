import type { z } from 'zod';
import type { RandomSource } from './random.js';

/**
 * How a game's result is decided (plan §4):
 * - assigned-chance: the server assigns the outcome when the session completes; the animation only
 *   reveals it (Spin & Win, Scratch & Win, Mystery Box, Lucky Envelope, Balloon Pop, Symbol Match).
 * - skill-validated: the server issues a challenge/seed, validates the action transcript and
 *   computes the score (Memory, Quiz, puzzles, Tap, Reaction, Rock Paper Scissors, Tic-Tac-Toe…).
 * - check-in: repeat-engagement mechanics such as Daily Streaks.
 */
export type OutcomeMode = 'assigned-chance' | 'skill-validated' | 'check-in';

export interface ConfigIssue {
  path: string;
  message: string;
  code: string;
}

export interface ResolveContext {
  random: RandomSource;
  /** Whether a prize still has stock/budget (checked again transactionally when issuing). */
  hasStock: (prizeId: string) => boolean;
}

/**
 * What every chance game reveals: the result the server picked (a wheel slice, a scratch card's
 * result, what is in the box), its position in the configured list, and the result drawn before
 * any out-of-stock fallback.
 */
export interface ResultDisplay {
  resultId: string;
  resultIndex: number;
  drawnResultId: string;
}

export interface AssignedOutcome {
  display: ResultDisplay;
  prizeId: string | null;
  fallbackApplied: boolean;
}

/**
 * Contract every game module implements. Games never touch wallets, coupons or the database:
 * the platform engine creates sessions, enforces participation limits, and issues rewards in a
 * transaction based on what the definition returns. Adding a game = adding a definition.
 */
export interface GameDefinition<TConfig = unknown> {
  /** Stable machine id, e.g. "spin-win". */
  readonly type: string;
  /** Master Development Plan catalogue id, e.g. "G01". */
  readonly catalogId: string;
  readonly schemaVersion: number;
  readonly outcomeMode: OutcomeMode;
  readonly configSchema: z.ZodType<TConfig>;
  /** Semantic checks beyond the schema (e.g. weights total 100%). Empty array = valid. */
  validateConfig(config: TConfig): ConfigIssue[];
  /** What the browser may see: art, labels, disclosed odds. Never hidden answers or outcomes. */
  publicView(config: TConfig): Record<string, unknown>;
  /** Required for assigned-chance games. */
  assignOutcome?(config: TConfig, context: ResolveContext): AssignedOutcome;
  /**
   * For games where the customer picks one of several things before the reveal (Mystery Box: a
   * box). The platform requires a pick between 0 and this count minus one and stores it; the pick
   * never changes the outcome, which the server assigns either way (plan §4). Absent: no pick.
   */
  choiceCount?(config: TConfig): number;
}

/** Parses then semantically validates a config. */
export function checkConfig<TConfig>(
  definition: GameDefinition<TConfig>,
  input: unknown,
): { ok: true; config: TConfig } | { ok: false; issues: ConfigIssue[] } {
  const parsed = definition.configSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map((issue) => ({
        path: issue.path.map(String).join('.'),
        message: issue.message,
        code: issue.code,
      })),
    };
  }
  const issues = definition.validateConfig(parsed.data);
  return issues.length === 0 ? { ok: true, config: parsed.data } : { ok: false, issues };
}
