import { checkConfig, cryptoRandom, seededRandom, type GameDefinition } from '@qbuzz/game-sdk';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  createGameRegistry,
  mysteryBox,
  scratchWin,
  type MysteryBoxConfig,
  type ScratchWinConfig,
} from '../src/index.js';

const PRIZE_A = '0192f1a4-7b3c-7d2e-8f00-00000000000a';
const PRIZE_B = '0192f1a4-7b3c-7d2e-8f00-00000000000b';

const results = () => [
  {
    id: 'coffee',
    label: 'Free filter coffee',
    accessibleLabel: 'You won a free filter coffee',
    weightBasisPoints: 1000,
    prizeId: PRIZE_A,
  },
  {
    id: 'vada',
    label: 'Free vada',
    accessibleLabel: 'You won a free vada',
    weightBasisPoints: 2000,
    prizeId: PRIZE_B,
  },
  {
    id: 'next-time',
    label: 'Better luck next time',
    accessibleLabel: 'No prize this time',
    weightBasisPoints: 7000,
    prizeId: null,
  },
];

const games: [string, GameDefinition<ScratchWinConfig> | GameDefinition<MysteryBoxConfig>][] = [
  ['G02 Scratch & Win', scratchWin],
  ['G04 Mystery Box', mysteryBox],
];

describe.each(games)('%s (server-assigned, revealed by the customer)', (_name, game) => {
  const card = (overrides: Record<string, unknown> = {}) => ({
    results: results(),
    fallbackResultId: 'next-time',
    ...overrides,
  });

  it('checks the results like every chance game', () => {
    const issueCodes = (input: unknown) => {
      const checked = checkConfig<unknown>(game, input);
      return checked.ok ? [] : checked.issues.map((issue) => issue.code);
    };
    expect(issueCodes(card())).toEqual([]);
    const lopsided = results();
    lopsided[0] = { ...lopsided[0]!, weightBasisPoints: 900 };
    expect(issueCodes(card({ results: lopsided }))).toEqual(['weights_not_100_percent']);
    expect(issueCodes(card({ fallbackResultId: 'coffee' }))).toEqual(['fallback_has_prize']);
    expect(issueCodes(card({ fallbackResultId: 'nope' }))).toEqual(['fallback_missing']);
    const twins = results();
    twins[1] = { ...twins[1]!, id: 'coffee' };
    expect(issueCodes(card({ results: twins }))).toContain('duplicate_result_id');
    const noPrize = results().map((result) => ({ ...result, prizeId: null }));
    expect(issueCodes(card({ results: noPrize }))).toContain('no_winnable_prize');
    expect(issueCodes(card({ results: results().slice(0, 1) }))).toContain('too_small');
  });

  it('discloses odds but never prize ids or the drawn result', () => {
    const checked = checkConfig<unknown>(game, card());
    if (!checked.ok) throw new Error('fixture invalid');
    const view = (game as GameDefinition<unknown>).publicView(checked.config);
    expect(JSON.stringify(view)).not.toContain(PRIZE_A);
    expect(view.results).toEqual([
      expect.objectContaining({ id: 'coffee', oddsPercent: 10, isPrize: true }),
      expect.objectContaining({ id: 'vada', oddsPercent: 20, isPrize: true }),
      expect.objectContaining({ id: 'next-time', oddsPercent: 70, isPrize: false }),
    ]);
  });

  it('always reveals a configured result whose index matches its id', async () => {
    const checked = checkConfig<unknown>(game, card());
    if (!checked.ok) throw new Error('fixture invalid');
    await fc.assert(
      fc.property(fc.string(), (seed) => {
        const outcome = (game as GameDefinition<unknown>).assignOutcome?.(checked.config, {
          random: seededRandom(seed),
          hasStock: () => true,
        });
        return (
          outcome !== undefined &&
          results()[outcome.display.resultIndex]?.id === outcome.display.resultId
        );
      }),
    );
  });

  it('falls back to the no-prize result when stock runs out, and awards at the set rate otherwise', () => {
    const checked = checkConfig<unknown>(game, card());
    if (!checked.ok) throw new Error('fixture invalid');
    const assign = (game as GameDefinition<unknown>).assignOutcome;
    for (let play = 0; play < 300; play += 1) {
      const outcome = assign?.(checked.config, { random: cryptoRandom, hasStock: () => false });
      expect(outcome?.prizeId).toBeNull();
      if (outcome?.fallbackApplied === true) expect(outcome.display.resultId).toBe('next-time');
    }
    const random = seededRandom(`full-stock-${game.type}`);
    let vada = 0;
    const plays = 20_000;
    for (let play = 0; play < plays; play += 1) {
      if (assign?.(checked.config, { random, hasStock: () => true }).prizeId === PRIZE_B) vada += 1;
    }
    expect(Math.abs(vada / plays - 0.2)).toBeLessThan(0.01);
  });
});

describe('G02 Scratch & Win settings', () => {
  it('reveals the rest of the card at 60% by default, and between 30% and 90%', () => {
    const parsed = checkConfig(scratchWin, { results: results(), fallbackResultId: 'next-time' });
    expect(parsed.ok && parsed.config.revealPercent).toBe(60);
    for (const revealPercent of [29, 91]) {
      const out = checkConfig(scratchWin, {
        results: results(),
        fallbackResultId: 'next-time',
        revealPercent,
      });
      expect(out.ok).toBe(false);
    }
    expect(scratchWin.choiceCount).toBeUndefined();
  });
});

describe('G04 Mystery Box settings', () => {
  it('offers 4 boxes by default, 3 to 8 allowed, and asks the customer to pick one', () => {
    const parsed = checkConfig(mysteryBox, { results: results(), fallbackResultId: 'next-time' });
    if (!parsed.ok) throw new Error('fixture invalid');
    expect(parsed.config.boxCount).toBe(4);
    expect(mysteryBox.choiceCount?.(parsed.config)).toBe(4);
    expect(mysteryBox.publicView(parsed.config).boxCount).toBe(4);
    for (const boxCount of [2, 9]) {
      expect(
        checkConfig(mysteryBox, { results: results(), fallbackResultId: 'next-time', boxCount }).ok,
      ).toBe(false);
    }
  });
});

describe('registry', () => {
  it('registers all three pilot games', () => {
    const registry = createGameRegistry();
    expect(
      ['spin-win', 'scratch-win', 'mystery-box'].map((type) => registry.latest(type)?.catalogId),
    ).toEqual(['G01', 'G02', 'G04']);
  });
});
