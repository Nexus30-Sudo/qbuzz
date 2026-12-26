import { checkConfig, cryptoRandom, seededRandom } from '@qbuzz/game-sdk';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createGameRegistry, GAME_CATALOG, spinWin, type SpinWinConfig } from '../src/index.js';

const PRIZE_A = '0192f1a4-7b3c-7d2e-8f00-00000000000a';
const PRIZE_B = '0192f1a4-7b3c-7d2e-8f00-00000000000b';

function config(overrides: Partial<SpinWinConfig> = {}): unknown {
  return {
    slices: [
      {
        id: 'coffee',
        label: 'Free coffee',
        accessibleLabel: 'You won a free coffee',
        color: '#5B3DF5',
        weightBasisPoints: 1000,
        prizeId: PRIZE_A,
      },
      {
        id: 'ten-off',
        label: '10% off',
        accessibleLabel: 'You won ten percent off',
        color: '#FFB020',
        weightBasisPoints: 2000,
        prizeId: PRIZE_B,
      },
      {
        id: 'try-1',
        label: 'Try again',
        accessibleLabel: 'No prize this time',
        color: '#E8E6F7',
        weightBasisPoints: 3500,
        prizeId: null,
      },
      {
        id: 'try-2',
        label: 'So close',
        accessibleLabel: 'No prize this time',
        color: '#D9D5F5',
        weightBasisPoints: 3500,
        prizeId: null,
      },
    ],
    fallbackSliceId: 'try-1',
    ...overrides,
  };
}

describe('G01 Spin & Win configuration', () => {
  it('accepts a valid wheel and fills defaults', () => {
    const result = checkConfig(spinWin, config());
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.config.spinDurationMs).toBe(4000);
  });

  it('requires odds to total exactly 100%', () => {
    const base = config() as SpinWinConfig;
    const off = {
      ...base,
      slices: base.slices.map((slice, index) =>
        index === 0 ? { ...slice, weightBasisPoints: 999 } : slice,
      ),
    };
    const result = checkConfig(spinWin, off);
    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(result.issues.map((issue) => issue.code)).toContain('weights_not_100_percent');
  });

  it('enforces 4–12 slices, unique ids, and a no-prize fallback', () => {
    const base = config() as SpinWinConfig;
    expect(checkConfig(spinWin, { ...base, slices: base.slices.slice(0, 3) }).ok).toBe(false);
    const duplicate = checkConfig(spinWin, {
      ...base,
      slices: base.slices.map((slice) => ({ ...slice, id: 'same' })),
    });
    expect(
      !duplicate.ok && duplicate.issues.some((issue) => issue.code === 'duplicate_slice_id'),
    ).toBe(true);
    const prizeFallback = checkConfig(spinWin, { ...base, fallbackSliceId: 'coffee' });
    expect(
      !prizeFallback.ok &&
        prizeFallback.issues.some((issue) => issue.code === 'fallback_has_prize'),
    ).toBe(true);
    const missing = checkConfig(spinWin, { ...base, fallbackSliceId: 'nope' });
    expect(!missing.ok && missing.issues.some((issue) => issue.code === 'fallback_missing')).toBe(
      true,
    );
  });

  it('discloses odds publicly but never prize ids', () => {
    const result = checkConfig(spinWin, config());
    if (!result.ok) throw new Error('fixture invalid');
    const view = spinWin.publicView(result.config);
    expect(JSON.stringify(view)).not.toContain(PRIZE_A);
    expect((view.slices as { oddsPercent: number }[]).map((slice) => slice.oddsPercent)).toEqual([
      10, 20, 35, 35,
    ]);
  });
});

describe('G01 Spin & Win outcomes (server-assigned)', () => {
  const parsed = checkConfig(spinWin, config());
  if (!parsed.ok) throw new Error('fixture invalid');
  const wheel = parsed.config;

  it('always stops on a configured slice whose index matches its id', async () => {
    await fc.assert(
      fc.property(fc.string(), (seed) => {
        const outcome = spinWin.assignOutcome?.(wheel, {
          random: seededRandom(seed),
          hasStock: () => true,
        });
        if (outcome === undefined) return false;
        const index = outcome.display.sliceIndex as number;
        return wheel.slices[index]?.id === outcome.display.sliceId;
      }),
    );
  });

  it('falls back to the no-prize slice when stock is exhausted (exhausted stock test)', () => {
    for (let spin = 0; spin < 500; spin += 1) {
      const outcome = spinWin.assignOutcome?.(wheel, {
        random: cryptoRandom,
        hasStock: () => false,
      });
      expect(outcome?.prizeId).toBeNull();
      if (outcome?.fallbackApplied === true) expect(outcome.display.sliceId).toBe('try-1');
    }
  });

  it('awards prizes at the configured rate when stock is full (full stock test)', () => {
    const random = seededRandom('full-stock');
    let coffee = 0;
    const spins = 20_000;
    for (let spin = 0; spin < spins; spin += 1) {
      if (spinWin.assignOutcome?.(wheel, { random, hasStock: () => true }).prizeId === PRIZE_A)
        coffee += 1;
    }
    expect(Math.abs(coffee / spins - 0.1)).toBeLessThan(0.01);
  });
});

describe('game catalogue and registry', () => {
  it('lists all 18 plan entries with unique ids and types', () => {
    expect(GAME_CATALOG).toHaveLength(18);
    expect(new Set(GAME_CATALOG.map((entry) => entry.id)).size).toBe(18);
    expect(new Set(GAME_CATALOG.map((entry) => entry.type)).size).toBe(18);
    expect(GAME_CATALOG.filter((entry) => entry.release === 'R1').map((entry) => entry.id)).toEqual(
      ['G01', 'G02', 'G04'],
    );
  });

  it('registers implemented games and refuses duplicates', () => {
    const registry = createGameRegistry();
    expect(registry.latest('spin-win')?.catalogId).toBe('G01');
    expect(() => registry.register(spinWin)).toThrow('already registered');
    const implemented = GAME_CATALOG.filter((entry) => entry.status !== 'planned').map(
      (entry) => entry.type,
    );
    expect(
      registry
        .list()
        .map((definition) => definition.type)
        .sort(),
    ).toEqual(implemented.sort());
  });
});
