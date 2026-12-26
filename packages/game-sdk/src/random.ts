import { createHmac, randomInt } from 'node:crypto';

/** Uniform integers in [0, maxExclusive). */
export interface RandomSource {
  int(maxExclusive: number): number;
}

function assertBound(maxExclusive: number): void {
  if (!Number.isSafeInteger(maxExclusive) || maxExclusive < 1 || maxExclusive > 2 ** 48) {
    throw new RangeError(`maxExclusive must be an integer between 1 and 2^48, got ${maxExclusive}`);
  }
}

/**
 * Cryptographically secure source (node:crypto randomInt, unbiased). The ONLY source allowed for
 * chance outcomes in production (plan §4: server-side cryptographic RNG).
 */
export const cryptoRandom: RandomSource = {
  int(maxExclusive) {
    assertBound(maxExclusive);
    return randomInt(maxExclusive);
  },
};

/**
 * Deterministic source (HMAC-SHA256 counter mode with rejection sampling). For reproducible
 * puzzle boards/challenges derived from a server-held seed and for tests. Never use it to decide
 * prizes: chance outcomes are drawn once with cryptoRandom and stored, not re-derived.
 */
export function seededRandom(seed: string): RandomSource {
  let counter = 0;
  const LIMIT = 2 ** 48;
  return {
    int(maxExclusive) {
      assertBound(maxExclusive);
      const ceiling = LIMIT - (LIMIT % maxExclusive);
      for (;;) {
        const block = createHmac('sha256', seed).update(String(counter)).digest();
        counter += 1;
        const value = block.readUIntBE(0, 6);
        if (value < ceiling) return value % maxExclusive;
      }
    },
  };
}
