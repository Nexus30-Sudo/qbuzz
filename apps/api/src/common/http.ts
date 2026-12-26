import type { ClientApp } from '@qbuzz/contracts';
import { CLIENT_APPS } from '@qbuzz/contracts';

export const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function headerValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function parseClient(value: string | string[] | undefined): ClientApp | undefined {
  const candidate = headerValue(value);
  return (CLIENT_APPS as readonly string[]).includes(candidate ?? '')
    ? (candidate as ClientApp)
    : undefined;
}

/**
 * Session cookie name per client. In production (Secure cookies) the __Host- prefix makes the
 * browser enforce Secure, Path=/ and no Domain attribute.
 */
export function sessionCookieName(client: ClientApp, secure: boolean): string {
  return `${secure ? '__Host-' : ''}qbz_${client}_session`;
}

/** Opaque, http-only device cookie used by public play (participation limits, resuming). */
export function deviceCookieName(secure: boolean): string {
  return `${secure ? '__Host-' : ''}qbz_device`;
}

/** Parses If-Match values like "3", W/"3" or 3 into a version number. */
export function parseIfMatch(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const match = /^(?:W\/)?"?(\d{1,9})"?$/.exec(value.trim());
  return match?.[1] === undefined ? undefined : Number(match[1]);
}

export function truncate(value: string | undefined, max = 512): string | null {
  if (value === undefined) return null;
  return value.length > max ? value.slice(0, max) : value;
}
