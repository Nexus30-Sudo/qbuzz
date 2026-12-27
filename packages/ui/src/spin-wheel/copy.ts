import type { GameType } from '@qbuzz/contracts';

/** One row of Chances & rules: a wheel slice, or a scratch card's or box's result. */
export interface ChanceRow {
  id: string;
  label: string;
  /** Chance in percent. */
  oddsPercent: number;
}

/** The words that change from game to game on the customer's screens. */
export interface GameCopy {
  /** The main button on "Your vouchers" while today's play is ready. */
  play: string;
  ready: string;
  used: string;
  /** Under a no-prize result. */
  tomorrow: string;
  /** Beside Chances & rules before playing. */
  freeToday: string;
  rules: string;
  /** Caption of the chances table, for screen readers. */
  chancesCaption: string;
}

const FREE =
  'Free promotional game: no purchase, payment or bet is needed, and nothing can be cashed out.';

export const PLAY_RULES = `${FREE} One spin per phone per day. Our server decides the result when you tap Spin; when a prize runs out, the wheel lands on a no-prize slice instead.`;

export const GAME_COPY: Record<GameType, GameCopy> = {
  'spin-win': {
    play: 'Spin the wheel',
    ready: 'One spin a day. Today’s spin is ready.',
    used: 'You have used today’s spin. Come back tomorrow.',
    tomorrow: 'Come back tomorrow for another spin.',
    freeToday: '1 free spin today',
    rules: PLAY_RULES,
    chancesCaption: 'Chance of landing on each slice',
  },
  'scratch-win': {
    play: 'Scratch today’s card',
    ready: 'One card a day. Today’s card is ready.',
    used: 'You have scratched today’s card. Come back tomorrow.',
    tomorrow: 'Come back tomorrow for another card.',
    freeToday: '1 free card today',
    rules: `${FREE} One card per phone per day. Our server decides the result when you start scratching; scratching only shows it. When a prize runs out, the card shows a no-prize result instead.`,
    chancesCaption: 'Chance of each result on the card',
  },
  'mystery-box': {
    play: 'Pick a box',
    ready: 'One box a day. Today’s boxes are ready.',
    used: 'You have opened today’s box. Come back tomorrow.',
    tomorrow: 'Come back tomorrow for another box.',
    freeToday: '1 free box today',
    rules: `${FREE} One box per phone per day. Every box has the same chances: our server decides the result when you open one, whichever you pick. When a prize runs out, the box holds a no-prize result instead.`,
    chancesCaption: 'Chance of each result in a box',
  },
};
