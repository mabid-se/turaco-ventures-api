import { describe, expect, it } from 'vitest';
import {
  canSeeCostPrice,
  COST_PRICE_FORBIDDEN_MESSAGE,
  costPriceForbidden,
} from './cost-price.logic.js';

const OTHER_ROLES = ['admin', 'sales', 'operations', 'accounts', 'customer'];

describe('cost price rule (hotel and vehicle rates)', () => {
  it('shows the cost price to the super admin only', () => {
    expect(canSeeCostPrice('super_admin')).toBe(true);
    for (const role of OTHER_ROLES) expect(canSeeCostPrice(role)).toBe(false);
  });

  it('forbids a cost price in the body for every role but the super admin', () => {
    for (const role of OTHER_ROLES) {
      expect(costPriceForbidden(role, { costPrice: null })).toBe(true);
      expect(costPriceForbidden(role, { costPrice: undefined, pricePerDay: 1 })).toBe(false);
    }
    expect(costPriceForbidden('super_admin', { costPrice: 14_000 })).toBe(false);
    expect(COST_PRICE_FORBIDDEN_MESSAGE).toBe('Only the super admin can set the cost price');
  });
});
