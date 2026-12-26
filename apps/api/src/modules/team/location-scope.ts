import { locations, type Transaction } from '@qbuzz/db';
import { and, eq, inArray } from 'drizzle-orm';
import { problem } from '../../common/problem.js';

/** Ensures every id is an active location of the current tenant (RLS limits the lookup). */
export async function assertActiveLocations(
  tx: Transaction,
  tenantId: string,
  ids: readonly string[],
  path = 'body.locationIds',
): Promise<string[]> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return unique;
  const found = await tx
    .select({ id: locations.id })
    .from(locations)
    .where(
      and(
        eq(locations.tenantId, tenantId),
        inArray(locations.id, unique),
        eq(locations.status, 'active'),
      ),
    );
  if (found.length !== unique.length) {
    throw problem.validation([
      {
        path,
        message: 'One or more locations do not exist or are archived',
        code: 'invalid_location',
      },
    ]);
  }
  return unique;
}
