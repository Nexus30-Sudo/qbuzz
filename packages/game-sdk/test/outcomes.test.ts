import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  cryptoRandom,
  pickWeighted,
  resolveChanceOutcome,
  seededRandom,
  type ChanceSlot,
} from '../src/index.js';

describe('random sources', () => {
  it('stay within bounds', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 1, max: 1_000_000 }), fc.string(), (max, seed) => {
        const fromSeed = seededRandom(seed).int(max);
        const fromCrypto = cryptoRandom.int(max);
        return fromSeed >= 0 && fromSeed < max && fromCrypto >= 0 && fromCrypto < max;
      }),
    );
  });

  it('makes seeded sequences reproducible and seed-dependent', () => {
    const a = seededRandom('seed-a');
    const again = seededRandom('seed-a');
    const b = seededRandom('seed-b');
    const seqA = Array.from({ length: 20 }, () => a.int(1000));
    expect(Array.from({ length: 20 }, () => again.int(1000))).toEqual(seqA);
    expect(Array.from({ length: 20 }, () => b.int(1000))).not.toEqual(seqA);
  });

  it('rejects invalid bounds', () => {
    expect(() => cryptoRandom.int(0)).toThrow(RangeError);
    expect(() => cryptoRandom.int(1.5)).toThrow(RangeError);
  });
});

describe('pickWeighted', () => {
  it('never picks a zero-weight option', async () => {
    await fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 100 }), { minLength: 1, maxLength: 12 }),
        fc.string(),
        (weights, seed) => {
          fc.pre(weights.some((weight) => weight > 0));
          const random = seededRandom(seed);
          const options = weights.map((weight, index) => ({ value: index, weight }));
          for (let draw = 0; draw < 50; draw += 1) {
            if (weights[pickWeighted(options, random)] === 0) return false;
          }
          return true;
        },
      ),
    );
  });

  it('matches the configured odds over many draws (seeded, tolerance 1.5 percentage points)', () => {
    const random = seededRandom('distribution-check');
    const options = [
      { value: 'big', weight: 500 },
      { value: 'small', weight: 2500 },
      { value: 'none', weight: 7000 },
    ];
    const counts = { big: 0, small: 0, none: 0 };
    const draws = 40_000;
    for (let draw = 0; draw < draws; draw += 1)
      counts[pickWeighted(options, random) as keyof typeof counts] += 1;
    expect(Math.abs(counts.big / draws - 0.05)).toBeLessThan(0.015);
    expect(Math.abs(counts.small / draws - 0.25)).toBeLessThan(0.015);
    expect(Math.abs(counts.none / draws - 0.7)).toBeLessThan(0.015);
  });

  it('rejects fractional, negative and all-zero weights', () => {
    expect(() => pickWeighted([{ value: 1, weight: 0.5 }], cryptoRandom)).toThrow(RangeError);
    expect(() => pickWeighted([{ value: 1, weight: -1 }], cryptoRandom)).toThrow(RangeError);
    expect(() => pickWeighted([{ value: 1, weight: 0 }], cryptoRandom)).toThrow(RangeError);
  });
});

describe('resolveChanceOutcome', () => {
  const slots: ChanceSlot[] = [
    { id: 'gold', weight: 1000, prizeId: 'prize-gold' },
    { id: 'silver', weight: 3000, prizeId: 'prize-silver' },
    { id: 'thanks', weight: 6000, prizeId: null },
  ];

  it('uses the declared fallback when the drawn prize is out of stock — never re-rolls', () => {
    const random = seededRandom('stock');
    let fallbacks = 0;
    for (let draw = 0; draw < 2000; draw += 1) {
      const result = resolveChanceOutcome({
        slots,
        fallbackSlotId: 'thanks',
        hasStock: (prizeId) => prizeId !== 'prize-gold',
        random,
      });
      expect(result.prizeId).not.toBe('prize-gold');
      if (result.drawnSlotId === 'gold') {
        expect(result).toMatchObject({ slotId: 'thanks', prizeId: null, fallbackApplied: true });
        fallbacks += 1;
      }
    }
    // Gold keeps its 10% share of draws; those draws fall back instead of being re-rolled into silver.
    expect(fallbacks / 2000).toBeGreaterThan(0.07);
    expect(fallbacks / 2000).toBeLessThan(0.13);
  });

  it('awards the drawn prize while stock lasts', () => {
    const result = resolveChanceOutcome({
      slots,
      fallbackSlotId: 'thanks',
      hasStock: () => true,
      random: seededRandom('x'),
    });
    expect(result.fallbackApplied).toBe(false);
    expect(result.slotId).toBe(result.drawnSlotId);
  });

  it('refuses a fallback that would itself award a prize', () => {
    expect(() =>
      resolveChanceOutcome({
        slots,
        fallbackSlotId: 'silver',
        hasStock: () => true,
        random: cryptoRandom,
      }),
    ).toThrow('must not award a prize');
  });
});
