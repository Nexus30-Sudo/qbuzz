import { hash, verify, type Algorithm } from '@node-rs/argon2';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@qbuzz/contracts';

/**
 * @node-rs/argon2 ships `Algorithm` as an ambient const enum, which cannot be read under
 * verbatimModuleSyntax/isolatedModules. 2 is Algorithm.Argon2id in that enum.
 */
const ARGON2ID = 2 as Algorithm;

/**
 * Argon2id with OWASP's minimum recommended cost (19 MiB, 2 iterations, 1 lane).
 * Raise memoryCost when production hardware is known; existing hashes keep verifying because the
 * parameters are encoded in each hash string.
 */
const ARGON2_OPTIONS = {
  algorithm: ARGON2ID,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
  outputLen: 32,
} as const;

export async function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
}

let dummyHash: Promise<string> | undefined;

/**
 * Verifies against a throwaway hash so that "unknown e-mail" takes about as long as "wrong
 * password", which makes account enumeration by timing harder.
 */
export async function burnPasswordCheck(password: string): Promise<void> {
  dummyHash ??= hashPassword('qbuzz-timing-equaliser-not-a-real-password');
  await verifyPassword(await dummyHash, password);
}

export type PasswordProblem = 'too_short' | 'too_long' | 'too_common' | 'contains_email';

/** Small deny-list of very common choices. Breached-password screening is a Phase 1 backlog item. */
const COMMON_PASSWORDS = new Set([
  '123456789012',
  'password1234',
  'password12345',
  'qwertyuiop12',
  'iloveyou1234',
  'administrator',
  'welcome12345',
  'letmein12345',
  'qbuzzqbuzz12',
  'changeme1234',
]);

/**
 * NIST SP 800-63B style policy: length over composition rules. Length is counted in Unicode code
 * points so Tamil and other scripts are measured fairly.
 */
export function checkPasswordPolicy(password: string, email?: string): PasswordProblem[] {
  const problems: PasswordProblem[] = [];
  const length = [...password].length;
  if (length < PASSWORD_MIN_LENGTH) problems.push('too_short');
  if (length > PASSWORD_MAX_LENGTH) problems.push('too_long');
  const lowered = password.toLowerCase();
  if (COMMON_PASSWORDS.has(lowered) || /^(.)\1+$/.test(password)) problems.push('too_common');
  if (email !== undefined) {
    const localPart = email.split('@')[0]?.toLowerCase() ?? '';
    if (localPart.length >= 4 && lowered.includes(localPart)) problems.push('contains_email');
  }
  return problems;
}

export const PASSWORD_PROBLEM_MESSAGES: Record<PasswordProblem, string> = {
  too_short: `Use at least ${PASSWORD_MIN_LENGTH} characters`,
  too_long: `Use at most ${PASSWORD_MAX_LENGTH} characters`,
  too_common: 'This password is too common',
  contains_email: 'Do not use your e-mail name in the password',
};
