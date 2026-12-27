import { GameRegistry } from '@qbuzz/game-sdk';
import { mysteryBox } from './mystery-box/definition.js';
import { scratchWin } from './scratch-win/definition.js';
import { spinWin } from './spin-win/definition.js';

export * from './catalog.js';
export { ChanceResult } from './chance-results.js';
export {
  DEFAULT_BOX_COUNT,
  MAX_BOXES,
  mysteryBox,
  MysteryBoxConfig,
} from './mystery-box/definition.js';
export { DEFAULT_REVEAL_PERCENT, scratchWin, ScratchWinConfig } from './scratch-win/definition.js';
export { spinWin, SpinWinConfig, TOTAL_BASIS_POINTS } from './spin-win/definition.js';

/** Registers every implemented game module. New games are added here — no core changes. */
export function createGameRegistry(): GameRegistry {
  return new GameRegistry().register(spinWin).register(scratchWin).register(mysteryBox);
}
