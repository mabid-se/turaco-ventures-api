/**
 * Pure cost-price rule shared by hotel and vehicle rates (M3-03, M3-04).
 * The cost price is what the vendor charges us; only the super admin may see
 * or send it (decision 30).
 */

import { hasPermission } from '../../auth/permissions.js';

export const COST_PRICE_FORBIDDEN_MESSAGE = 'Only the super admin can set the cost price';

export function canSeeCostPrice(role: string): boolean {
  return hasPermission(role, 'rates:cost-price');
}

/**
 * A body that carries `costPrice` at all (even `null`) needs the permission.
 * DTO instances can hold the key as `undefined` when it was not sent, so the
 * check is on the value, not on the key.
 */
export function costPriceForbidden(role: string, body: object): boolean {
  const sent = (body as { costPrice?: unknown }).costPrice !== undefined;
  return sent && !canSeeCostPrice(role);
}
