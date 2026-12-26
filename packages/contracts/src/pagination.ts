/**
 * Opaque keyset cursors. Lists are ordered by UUIDv7 id (time-ordered), so the cursor is the last
 * id of the previous page, wrapped so clients do not depend on its format.
 * Uses btoa/atob so the module works in Node and browsers.
 */
const PREFIX = 'v1:';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function encodeCursor(id: string): string {
  return btoa(`${PREFIX}${id}`).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

/** Returns the id inside a cursor, or null when the cursor is malformed. */
export function decodeCursor(cursor: string): string | null {
  if (!/^[A-Za-z0-9_-]+$/.test(cursor)) return null;
  let decoded: string;
  try {
    decoded = atob(cursor.replaceAll('-', '+').replaceAll('_', '/'));
  } catch {
    return null;
  }
  if (!decoded.startsWith(PREFIX)) return null;
  const id = decoded.slice(PREFIX.length);
  return UUID_PATTERN.test(id) ? id.toLowerCase() : null;
}
