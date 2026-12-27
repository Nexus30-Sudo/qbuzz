import { createHmac, timingSafeEqual } from 'node:crypto';
import { VOUCHER_CODE_ALPHABET, VOUCHER_CODE_LENGTH, formatVoucherCode } from '@qbuzz/contracts';

interface KeyPair {
  /** Derives a voucher's code from its id. */
  code: Buffer;
  /** Hashes a code for storage and lookup. */
  lookup: Buffer;
}

function hmac(key: Buffer | string, message: string): Buffer {
  return createHmac('sha256', key).update(message, 'utf8').digest();
}

function keyPair(secret: string): KeyPair {
  return {
    code: hmac(secret, 'qbuzz/voucher-code/v1'),
    lookup: hmac(secret, 'qbuzz/voucher-lookup/v1'),
  };
}

/** Reads `bytes` five bits at a time into Crockford base32 characters. */
export function toCrockford(bytes: Uint8Array, length: number): string {
  let output = '';
  let buffer = 0;
  let bits = 0;
  let index = 0;
  while (output.length < length) {
    if (bits < 5) {
      const next = bytes[index];
      if (next === undefined) throw new Error('Not enough bytes for the requested length');
      buffer = (buffer << 8) | next;
      bits += 8;
      index += 1;
    }
    bits -= 5;
    output += VOUCHER_CODE_ALPHABET[(buffer >> bits) & 31];
    buffer &= (1 << bits) - 1;
  }
  return output;
}

/**
 * Voucher codes without storing them. A voucher's code is HMAC(key, voucher id) as 12 Crockford
 * characters (60 bits): unpredictable without the server key, and the same every time it is
 * computed, so the winner's phone can show it again after a reload or on another day. Only a second
 * keyed hash of the code is stored, so a copy of the database alone reveals no usable code and gives
 * nothing to brute-force offline.
 *
 * Rotation: with a previous key configured, codes issued under it still verify (lookup tries both
 * keys) and can still be shown (the stored hash says which key made the code).
 */
export class VoucherCodes {
  private readonly current: KeyPair;
  private readonly previous: KeyPair | undefined;

  constructor(secrets: { current: string; previous?: string }) {
    this.current = keyPair(secrets.current);
    this.previous = secrets.previous === undefined ? undefined : keyPair(secrets.previous);
  }

  /** The canonical code for a new voucher and the hash to store. */
  issue(voucherId: string): { code: string; hash: Buffer } {
    const code = this.derive(this.current, voucherId);
    return { code, hash: hmac(this.current.lookup, code) };
  }

  /** Hashes to search for when staff enter a canonical code: current key first. */
  lookupHashes(code: string): Buffer[] {
    const hashes = [hmac(this.current.lookup, code)];
    if (this.previous !== undefined) hashes.push(hmac(this.previous.lookup, code));
    return hashes;
  }

  /**
   * The code to show the winner again ("ABCD-EFGH-JKMN"), or null if no configured key produced
   * the stored hash (the key it was issued under has been retired).
   */
  reveal(voucherId: string, storedHash: Buffer): string | null {
    for (const keys of this.previous === undefined
      ? [this.current]
      : [this.current, this.previous]) {
      const code = this.derive(keys, voucherId);
      const hash = hmac(keys.lookup, code);
      if (hash.length === storedHash.length && timingSafeEqual(hash, storedHash)) {
        return formatVoucherCode(code);
      }
    }
    return null;
  }

  private derive(keys: KeyPair, voucherId: string): string {
    return toCrockford(hmac(keys.code, voucherId.toLowerCase()), VOUCHER_CODE_LENGTH);
  }
}
