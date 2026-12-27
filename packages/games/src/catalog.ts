import type { OutcomeMode } from '@qbuzz/game-sdk';

export type Release = 'R1' | 'R2' | 'R3';

/**
 * Status of a game module in this repository:
 * - planned: listed in the Master Development Plan, not started;
 * - rules-prototype: server-side rules and tests exist, possibly playable through the API, but no
 *   customer screens yet;
 * - demo-playable: customers can play end to end with simulated stock (no real rewards yet);
 * - playable: full engine integration, UI, analytics and tests (none yet).
 */
export type ImplementationStatus = 'planned' | 'rules-prototype' | 'demo-playable' | 'playable';

export interface CatalogEntry {
  id: `G${string}`;
  type: string;
  name: string;
  release: Release;
  outcomeMode: OutcomeMode;
  /** Chance-based promotional mechanics need regional promotional-rules review before launch. */
  chanceBased: boolean;
  status: ImplementationStatus;
}

/** The 18 catalogue entries from the Master Development Plan §4 (working names, not brands). */
export const GAME_CATALOG: readonly CatalogEntry[] = [
  {
    id: 'G01',
    type: 'spin-win',
    name: 'Spin & Win',
    release: 'R1',
    outcomeMode: 'assigned-chance',
    chanceBased: true,
    status: 'demo-playable',
  },
  {
    id: 'G02',
    type: 'scratch-win',
    name: 'Scratch & Win',
    release: 'R1',
    outcomeMode: 'assigned-chance',
    chanceBased: true,
    status: 'rules-prototype',
  },
  {
    id: 'G03',
    type: 'memory',
    name: 'Memory Games',
    release: 'R2',
    outcomeMode: 'skill-validated',
    chanceBased: false,
    status: 'planned',
  },
  {
    id: 'G04',
    type: 'mystery-box',
    name: 'Mystery Box',
    release: 'R1',
    outcomeMode: 'assigned-chance',
    chanceBased: true,
    status: 'rules-prototype',
  },
  {
    id: 'G05',
    type: 'quiz',
    name: 'Quiz Challenge',
    release: 'R2',
    outcomeMode: 'skill-validated',
    chanceBased: false,
    status: 'planned',
  },
  {
    id: 'G06',
    type: 'daily-streak',
    name: 'Daily Streaks',
    release: 'R2',
    outcomeMode: 'check-in',
    chanceBased: false,
    status: 'planned',
  },
  {
    id: 'G07',
    type: 'symbol-match',
    name: 'Symbol Match (slot-style)',
    release: 'R3',
    outcomeMode: 'assigned-chance',
    chanceBased: true,
    status: 'planned',
  },
  {
    id: 'G08',
    type: 'tap-challenge',
    name: 'Tap Challenge',
    release: 'R3',
    outcomeMode: 'skill-validated',
    chanceBased: false,
    status: 'planned',
  },
  {
    id: 'G09',
    type: 'jigsaw',
    name: 'Jigsaw Puzzle',
    release: 'R3',
    outcomeMode: 'skill-validated',
    chanceBased: false,
    status: 'planned',
  },
  {
    id: 'G10',
    type: 'word-search',
    name: 'Word Search',
    release: 'R3',
    outcomeMode: 'skill-validated',
    chanceBased: false,
    status: 'planned',
  },
  {
    id: 'G11',
    type: 'treasure-hunt',
    name: 'Treasure Hunt',
    release: 'R3',
    outcomeMode: 'skill-validated',
    chanceBased: false,
    status: 'planned',
  },
  {
    id: 'G12',
    type: 'lucky-envelope',
    name: 'Lucky Envelope',
    release: 'R3',
    outcomeMode: 'assigned-chance',
    chanceBased: true,
    status: 'planned',
  },
  {
    id: 'G13',
    type: 'balloon-pop',
    name: 'Balloon Pop',
    release: 'R3',
    outcomeMode: 'assigned-chance',
    chanceBased: true,
    status: 'planned',
  },
  {
    id: 'G14',
    type: 'rock-paper-scissors',
    name: 'Rock Paper Scissors',
    release: 'R3',
    outcomeMode: 'skill-validated',
    chanceBased: true,
    status: 'planned',
  },
  {
    id: 'G15',
    type: 'guess-the-product',
    name: 'Guess the Product',
    release: 'R3',
    outcomeMode: 'skill-validated',
    chanceBased: false,
    status: 'planned',
  },
  {
    id: 'G16',
    type: 'sliding-puzzle',
    name: 'Sliding Puzzle',
    release: 'R3',
    outcomeMode: 'skill-validated',
    chanceBased: false,
    status: 'planned',
  },
  {
    id: 'G17',
    type: 'reaction',
    name: 'Reaction Challenge',
    release: 'R3',
    outcomeMode: 'skill-validated',
    chanceBased: false,
    status: 'planned',
  },
  {
    id: 'G18',
    type: 'tic-tac-toe',
    name: 'Tic-Tac-Toe',
    release: 'R3',
    outcomeMode: 'skill-validated',
    chanceBased: false,
    status: 'planned',
  },
];
