import { GameRegistry } from '@qbuzz/game-sdk';
import { spinWin } from './spin-win/definition.js';

export * from './catalog.js';
export { spinWin, SpinWinConfig, TOTAL_BASIS_POINTS } from './spin-win/definition.js';

/** Registers every implemented game module. New games are added here — no core changes. */
export function createGameRegistry(): GameRegistry {
  return new GameRegistry().register(spinWin);
}
