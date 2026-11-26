import type { Prisma } from '../generated/prisma/client.js';
import type { TripTypeValue } from './trips.logic.js';

export type LockedTrip = { durationDays: number; type: TripTypeValue };

/**
 * Locks an active trip's row until the transaction ends, so two saves on the
 * same trip (two itinerary replaces, two departure edits) run one after the
 * other instead of overwriting or double-checking each other. Null when the
 * trip does not exist or is archived.
 */
export async function lockActiveTrip(
  tx: Prisma.TransactionClient,
  tripId: string,
): Promise<LockedTrip | null> {
  const rows = await tx.$queryRaw<Array<{ duration_days: number; type: TripTypeValue }>>`
    SELECT duration_days, type::text AS type FROM trip
    WHERE id = ${tripId}::uuid AND deleted_at IS NULL
    FOR UPDATE`;
  const row = rows[0];
  return row === undefined ? null : { durationDays: row.duration_days, type: row.type };
}
