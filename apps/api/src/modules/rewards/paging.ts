import { decodeCursor, encodeCursor } from '@qbuzz/contracts';
import { problem } from '../../common/problem.js';

export type Page<T> = { items: T[]; nextCursor: string | null };

/** The id a cursor points past; 400 invalid_cursor when it was not one of ours. */
export function afterCursor(cursor: string | undefined): string | undefined {
  if (cursor === undefined) return undefined;
  const id = decodeCursor(cursor);
  if (id === null) throw problem.badRequest('invalid_cursor', 'The cursor is not valid.');
  return id;
}

/** Callers fetch one row more than the limit, so a full page knows whether another follows. */
export function pageOf<T>(items: T[], limit: number, idOf: (item: T) => string): Page<T> {
  const page = items.slice(0, limit);
  const last = page.at(-1);
  return {
    items: page,
    nextCursor: items.length > limit && last !== undefined ? encodeCursor(idOf(last)) : null,
  };
}
