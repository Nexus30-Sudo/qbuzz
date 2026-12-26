import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/** 256-bit random token, URL-safe. Used for sessions, invitations and (later) vouchers. */
export function generateToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

/** Tokens are stored only as SHA-256 hashes, so a database leak does not expose live tokens. */
export function hashToken(token: string): Buffer {
  return createHash('sha256').update(token, 'utf8').digest();
}

export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

/**
 * CSRF token bound to a session: HMAC(secret, sessionId). Nothing extra is stored; rotating the
 * secret invalidates all CSRF tokens (sessions must then re-read GET /v1/auth/session).
 */
export function csrfTokenFor(sessionId: string, secret: string): string {
  return createHmac('sha256', secret).update(`csrf:${sessionId}`, 'utf8').digest('base64url');
}

export function verifyCsrfToken(
  sessionId: string,
  secret: string,
  candidate: string | undefined,
): boolean {
  if (candidate === undefined || candidate.length === 0) return false;
  return safeEqual(csrfTokenFor(sessionId, secret), candidate);
}

/** Masks an e-mail for display to someone who holds an invitation token: "pr****@example.com". */
export function maskEmail(email: string): string {
  const [local = '', domain = ''] = email.split('@');
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${'*'.repeat(Math.max(local.length - visible.length, 1))}@${domain}`;
}
