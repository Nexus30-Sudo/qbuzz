import { describe, expect, it } from 'vitest';
import { VoucherCodeRequest, formatVoucherCode, normaliseVoucherCode } from '../src/vouchers.js';

describe('voucher codes as people type them', () => {
  it('ignores case, spaces and dashes, and reads I and L as 1 and O as 0', () => {
    expect(normaliseVoucherCode('abcd-efgh-jkmn')).toBe('ABCDEFGHJKMN');
    expect(normaliseVoucherCode(' 7Q2M 9XKD 4TWP ')).toBe('7Q2M9XKD4TWP');
    expect(normaliseVoucherCode('ILO0-1234-5678')).toBe('11001234' + '5678');
  });

  it('rejects anything that cannot be a code', () => {
    expect(normaliseVoucherCode('ABCD-EFGH-JKM')).toBeNull(); // 11 characters
    expect(normaliseVoucherCode('ABCD-EFGH-JKMNP')).toBeNull(); // 13 characters
    expect(normaliseVoucherCode('ABCD-EFGH-JKMU')).toBeNull(); // U is not in the alphabet
    expect(normaliseVoucherCode('ABCD_EFGH_JKMN')).toBeNull();
  });

  it('formats codes in groups of four for reading aloud', () => {
    expect(formatVoucherCode('ABCDEFGHJKMN')).toBe('ABCD-EFGH-JKMN');
  });

  it('parses a request into the canonical code, with a helpful message otherwise', () => {
    expect(VoucherCodeRequest.parse({ code: 'abcd efgh jkmn' })).toEqual({ code: 'ABCDEFGHJKMN' });
    const result = VoucherCodeRequest.safeParse({ code: 'not a code' });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toMatch(/12 letters and digits/);
  });
});
