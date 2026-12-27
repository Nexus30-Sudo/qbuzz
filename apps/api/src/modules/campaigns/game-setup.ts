import type { CreateCampaignRequest, GameType } from '@qbuzz/contracts';
import { checkConfig, type ConfigIssue, type GameDefinition } from '@qbuzz/game-sdk';
import { campaignPrizes, newId } from '@qbuzz/db';
import {
  mysteryBox,
  scratchWin,
  spinWin,
  type MysteryBoxConfig,
  type ScratchWinConfig,
  type SpinWinConfig,
} from '@qbuzz/games';
import { problem } from '../../common/problem.js';

type PrizeRow = typeof campaignPrizes.$inferInsert;
type Prize = { name: string; stock: number } | null;

/** A game's settings as the dashboard sends them (prizes written inline), after schema validation. */
export type GameSetup =
  | {
      gameType: 'spin-win';
      setup: Extract<CreateCampaignRequest, { gameType: 'spin-win' }>['spinWin'];
    }
  | {
      gameType: 'scratch-win';
      setup: Extract<CreateCampaignRequest, { gameType: 'scratch-win' }>['scratchWin'];
    }
  | {
      gameType: 'mystery-box';
      setup: Extract<CreateCampaignRequest, { gameType: 'mystery-box' }>['mysteryBox'];
    };

/** A stored game config, typed by its game. */
export type StoredGame =
  | { gameType: 'spin-win'; config: SpinWinConfig }
  | { gameType: 'scratch-win'; config: ScratchWinConfig }
  | { gameType: 'mystery-box'; config: MysteryBoxConfig };

/** Where each game's settings sit in requests and responses. */
export const SETUP_FIELD = {
  'spin-win': 'spinWin',
  'scratch-win': 'scratchWin',
  'mystery-box': 'mysteryBox',
} as const satisfies Record<GameType, string>;

const DEFINITIONS = {
  'spin-win': spinWin,
  'scratch-win': scratchWin,
  'mystery-box': mysteryBox,
} as const;

/** The game definition (rules, public view, outcome assignment) for a campaign's game. */
export function definitionOf(gameType: GameType): GameDefinition<unknown> {
  return DEFINITIONS[gameType];
}

/** Splits inline prizes into demo prize rows, leaving their new ids on the items. */
function extractPrizes<T extends { prize: Prize }>(
  items: readonly T[],
  owner: { tenantId: string; campaignId: string },
  prizes: PrizeRow[],
): (Omit<T, 'prize'> & { prizeId: string | null })[] {
  return items.map(({ prize, ...item }) => {
    if (prize === null) return { ...item, prizeId: null };
    const id = newId();
    prizes.push({
      id,
      tenantId: owner.tenantId,
      campaignId: owner.campaignId,
      name: prize.name,
      stockTotal: prize.stock,
      stockRemaining: prize.stock,
    });
    return { ...item, prizeId: id };
  });
}

/**
 * Turns the dashboard's settings into the stored game config plus demo prize rows, and validates
 * them with the game definition (odds total 100%, no-prize fallback, a winnable prize, unique ids)
 * and one platform rule: a prize that can be won needs stock.
 */
export function buildGame(
  game: GameSetup,
  owner: { tenantId: string; campaignId: string },
): { config: unknown; schemaVersion: number; prizes: PrizeRow[]; size: number } {
  const prizes: PrizeRow[] = [];
  let input: unknown;
  let stocked: boolean;
  let size: number;
  if (game.gameType === 'spin-win') {
    const { setup } = game;
    input = {
      slices: extractPrizes(setup.slices, owner, prizes),
      fallbackSliceId: setup.fallbackSliceId,
      spinDurationMs: setup.spinDurationMs,
    };
    stocked = setup.slices.some(
      (slice) => slice.prize !== null && slice.prize.stock > 0 && slice.weightBasisPoints > 0,
    );
    size = setup.slices.length;
  } else {
    const { setup } = game;
    const results = extractPrizes(setup.results, owner, prizes);
    input =
      game.gameType === 'scratch-win'
        ? {
            results,
            fallbackResultId: game.setup.fallbackResultId,
            revealPercent: game.setup.revealPercent,
          }
        : { results, fallbackResultId: game.setup.fallbackResultId, boxCount: game.setup.boxCount };
    stocked = setup.results.some(
      (result) => result.prize !== null && result.prize.stock > 0 && result.weightBasisPoints > 0,
    );
    size = setup.results.length;
  }

  const definition = definitionOf(game.gameType);
  const checked = checkConfig(definition, input);
  const issues: ConfigIssue[] = checked.ok ? [] : [...checked.issues];
  if (checked.ok && !stocked) {
    issues.push({
      path: game.gameType === 'spin-win' ? 'slices' : 'results',
      message: 'At least one prize with a chance above 0% needs stock',
      code: 'no_prize_stock',
    });
  }
  if (!checked.ok || issues.length > 0) {
    const field = `body.${SETUP_FIELD[game.gameType]}`;
    throw problem.validation(
      issues.map((issue) => ({
        path: issue.path === '' ? field : `${field}.${issue.path}`,
        message: issue.message,
        code: issue.code,
      })),
      game.gameType === 'spin-win' ? 'The wheel is not valid yet.' : 'The game is not valid yet.',
    );
  }
  return { config: checked.config, schemaVersion: definition.schemaVersion, prizes, size };
}

/** Stored configs were validated on write; parsing again keeps the types honest. */
export function readGame(row: { gameType: GameType; config: unknown }): StoredGame {
  switch (row.gameType) {
    case 'spin-win':
      return { gameType: row.gameType, config: spinWin.configSchema.parse(row.config) };
    case 'scratch-win':
      return { gameType: row.gameType, config: scratchWin.configSchema.parse(row.config) };
    case 'mystery-box':
      return { gameType: row.gameType, config: mysteryBox.configSchema.parse(row.config) };
  }
}
