import { describe, expect, it } from 'vitest';
import {
  burnPasswordCheck,
  checkPasswordPolicy,
  csrfTokenFor,
  generateToken,
  hashPassword,
  hashToken,
  maskEmail,
  safeEqual,
  verifyCsrfToken,
  verifyPassword,
} from '../src/index.js';

describe('password hashing', () => {
  it('hashes with argon2id and verifies only the right password', async () => {
    const stored = await hashPassword('correct horse battery staple');
    expect(stored.startsWith('$argon2id$')).toBe(true);
    expect(await verifyPassword(stored, 'correct horse battery staple')).toBe(true);
    expect(await verifyPassword(stored, 'Correct horse battery staple')).toBe(false);
  });

  it('treats a corrupt hash as a failed check instead of throwing', async () => {
    expect(await verifyPassword('not-a-hash', 'anything')).toBe(false);
  });

  it('can burn a check for unknown accounts', async () => {
    await expect(burnPasswordCheck('whatever')).resolves.toBeUndefined();
  });
});

describe('password policy', () => {
  it('accepts long passphrases, including non-Latin scripts', () => {
    expect(checkPasswordPolicy('tea at the corner shop 42')).toEqual([]);
    expect(checkPasswordPolicy('வணக்கம்நண்பர்களேஇன்று')).toEqual([]);
  });

  it('rejects short, repeated, common and e-mail-based passwords', () => {
    expect(checkPasswordPolicy('short')).toContain('too_short');
    expect(checkPasswordPolicy('aaaaaaaaaaaaaa')).toContain('too_common');
    expect(checkPasswordPolicy('Password1234')).toContain('too_common');
    expect(checkPasswordPolicy('priya-secret-2026', 'priya@example.com')).toContain(
      'contains_email',
    );
  });
});

describe('tokens', () => {
  it('generates distinct 256-bit URL-safe tokens', () => {
    const first = generateToken();
    const second = generateToken();
    expect(first).not.toBe(second);
    expect(first).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('hashes tokens deterministically to 32 bytes', () => {
    expect(hashToken('abc').equals(hashToken('abc'))).toBe(true);
    expect(hashToken('abc')).toHaveLength(32);
  });

  it('binds CSRF tokens to a session and secret', () => {
    const token = csrfTokenFor('session-1', 'secret-a');
    expect(verifyCsrfToken('session-1', 'secret-a', token)).toBe(true);
    expect(verifyCsrfToken('session-2', 'secret-a', token)).toBe(false);
    expect(verifyCsrfToken('session-1', 'secret-b', token)).toBe(false);
    expect(verifyCsrfToken('session-1', 'secret-a', undefined)).toBe(false);
  });

  it('compares in constant time and handles different lengths', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abcd')).toBe(false);
  });

  it('masks e-mail addresses', () => {
    expect(maskEmail('priya@example.com')).toBe('pr***@example.com');
    expect(maskEmail('a@example.com')).toBe('a*@example.com');
  });
});
