import type { SessionUser } from '../auth/auth.types.js';
import { hasPermission } from '../auth/permissions.js';
import type { Prisma } from '../generated/prisma/client.js';

/**
 * M6-03 Q2 B: the trip runs whose payments the caller may see. Without
 * `payments:read:all` (sales) only runs made from quotations of leads assigned
 * to the caller, as quotations do. Archived runs are never included.
 */
export function runScope(actor: SessionUser): Prisma.TripRunWhereInput {
  return hasPermission(actor.role, 'payments:read:all')
    ? { deletedAt: null }
    : { deletedAt: null, quotation: { lead: { assignedToId: actor.id } } };
}

/**
 * M5-03: the customer's own live runs. A run is hers through its own account
 * or, when it was made before her lead was linked (M5-06), its quotation's (Q1 A).
 */
export function customerRunScope(customerId: string): Prisma.TripRunWhereInput {
  return {
    deletedAt: null,
    OR: [{ userId: customerId }, { quotation: { userId: customerId } }],
  };
}
