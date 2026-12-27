import { randomBytes, randomUUID } from 'node:crypto';
import { VOUCHER_CODE_ALPHABET, normaliseVoucherCode } from '@qbuzz/contracts';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { VoucherCodes, toCrockford } from '../src/modules/rewards/voucher-codes.js';

const secret = () => randomBytes(32).toString('base64url');

describe('voucher codes', () => {
  it('derives 12 Crockford characters, the same every time for the same voucher', () => {
    const codes = new VoucherCodes({ current: secret() });
    const id = randomUUID();
    const first = codes.issue(id);
    expect(first.code).toMatch(new RegExp(`^[${VOUCHER_CODE_ALPHABET}]{12}$`));
    expect(codes.issue(id)).toEqual(first);
    expect(first.hash).toHaveLength(32);
  });

  it('shows the code again only for the hash it was stored with', () => {
    const codes = new VoucherCodes({ current: secret() });
    const id = randomUUID();
    const { code, hash } = codes.issue(id);
    expect(codes.reveal(id, hash)).toBe(`${code.slice(0, 4)}-${code.slice(4, 8)}-${code.slice(8)}`);
    expect(codes.reveal(randomUUID(), hash)).toBeNull();
  });

  it('gives unrelated codes and hashes under another key', () => {
    const id = randomUUID();
    const a = new VoucherCodes({ current: secret() }).issue(id);
    const b = new VoucherCodes({ current: secret() }).issue(id);
    expect(a.code).not.toBe(b.code);
    expect(a.hash.equals(b.hash)).toBe(false);
  });

  it('keeps vouchers from before a key rotation usable and visible', () => {
    const old = secret();
    const id = randomUUID();
    const before = new VoucherCodes({ current: old }).issue(id);
    const rotated = new VoucherCodes({ current: secret(), previous: old });
    expect(rotated.lookupHashes(before.code).some((hash) => hash.equals(before.hash))).toBe(true);
    expect(normaliseVoucherCode(rotated.reveal(id, before.hash) ?? '')).toBe(before.code);
    // Once the old key is removed, the code can no longer be found or shown.
    const retired = new VoucherCodes({ current: secret() });
    expect(retired.lookupHashes(before.code).some((hash) => hash.equals(before.hash))).toBe(false);
    expect(retired.reveal(id, before.hash)).toBeNull();
  });

  it('round-trips through what staff type, whatever the case and dashes', async () => {
    const codes = new VoucherCodes({ current: secret() });
    await fc.assert(
      fc.property(fc.uuid(), (id) => {
        const { code, hash } = codes.issue(id);
        const shown = codes.reveal(id, hash);
        expect(shown).not.toBeNull();
        const typed = (shown ?? '').toLowerCase().replaceAll('-', ' ');
        expect(normaliseVoucherCode(typed)).toBe(code);
      }),
      { numRuns: 200 },
    );
  });

  it('encodes bits in order, five at a time', () => {
    // The 40 bits 00000 00001 00010 … 00111 are the bytes 0x00 0x44 0x32 0x14 0xc7.
    expect(toCrockford(Uint8Array.from([0x00, 0x44, 0x32, 0x14, 0xc7]), 8)).toBe('01234567');
    expect(toCrockford(Uint8Array.from([0xff, 0xff, 0xff, 0xff, 0xff]), 8)).toBe('ZZZZZZZZ');
    expect(() => toCrockford(Uint8Array.from([0xff]), 2)).toThrow();
  });
});
