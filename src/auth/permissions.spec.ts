import { hasPermission, PERMISSIONS, ROLES, type Role } from './permissions.js';

/**
 * The section 7 matrix, written out by hand from the approved spec so this test
 * is an independent check of `permissions.ts` and not a copy of its code.
 * SA = super_admin, AD = admin, S = sales, O = operations, A = accounts,
 * C = customer.
 */
const EXPECTED: Record<string, Role[]> = {
  // Staff and roles
  'staff:create': ['super_admin'],
  'staff:read': ['super_admin'],
  'staff:update': ['super_admin'],
  'staff:delete': ['super_admin'],

  // Destinations, trips, hotels, vehicles
  'content:read': ['super_admin', 'admin', 'sales', 'operations', 'accounts'],
  // M4-12: admins manage content too (Q1 A: archive included)
  'content:create': ['super_admin', 'admin', 'operations'],
  'content:update': ['super_admin', 'admin', 'operations'],
  'content:delete': ['super_admin', 'admin', 'operations'],

  // Vendors and rates
  'vendors:read': ['super_admin', 'admin', 'sales', 'operations', 'accounts'],
  'vendors:create': ['super_admin', 'operations'],
  'vendors:update': ['super_admin', 'operations'],
  'vendors:delete': ['super_admin', 'operations'],
  'vendor-bank-accounts:read': ['super_admin', 'operations', 'accounts'],
  'vendor-bank-accounts:update': ['super_admin', 'accounts'],
  'rates:cost-price': ['super_admin'],

  // Trip cost calculator (M9-01 AC-9): the owner only
  'trip-costs:read': ['super_admin'],
  'trip-costs:create': ['super_admin'],
  'trip-costs:update': ['super_admin'],
  'trip-costs:delete': ['super_admin'],

  // Gallery (M9-04 Q3 A): hiding is for admins, removing for good for the owner
  'media:read': ['super_admin', 'admin', 'operations'],
  'media:create': ['super_admin', 'admin', 'operations'],
  'media:hide': ['super_admin', 'admin'],
  'media:delete': ['super_admin'],

  // Leads
  'leads:read': ['super_admin', 'admin', 'sales'],
  'leads:create': ['super_admin', 'admin', 'sales'],
  'leads:update': ['super_admin', 'admin', 'sales'],
  'leads:delete': ['super_admin', 'admin', 'sales'],
  'leads:read:all': ['super_admin', 'admin'],
  'leads:assign': ['super_admin', 'admin'],
  // Google Contacts (M9-03 Q4 A); the link into Google is the owner's (AC-7)
  'google-contacts:read': ['super_admin', 'admin', 'sales'],
  'google-contacts:update': ['super_admin', 'admin', 'sales'],
  'google-contacts:link': ['super_admin'],

  // Quotations
  'quotations:read': ['super_admin', 'admin', 'sales', 'operations', 'accounts'],
  'quotations:create': ['super_admin', 'admin', 'sales'],
  'quotations:update': ['super_admin', 'admin', 'sales'],
  'quotations:delete': ['super_admin', 'admin', 'sales'],
  // M4-03: every quotation; without it sales see only their leads' quotations
  'quotations:read:all': ['super_admin', 'admin', 'operations', 'accounts'],
  'quotations:read:own': ['customer'],

  // Booking requests
  'booking-requests:read': ['super_admin', 'admin', 'sales', 'operations', 'accounts'],
  'booking-requests:create': ['super_admin', 'admin', 'sales', 'operations'],
  'booking-requests:update': ['super_admin', 'admin', 'sales', 'operations'],
  'booking-requests:delete': ['super_admin'],
  'booking-requests:create:own': ['customer'],
  'booking-requests:read:own': ['customer'],
  'booking-requests:update:own': ['customer'],

  // Reviews
  'reviews:read': ['super_admin', 'admin', 'sales', 'operations'],
  'reviews:update': ['super_admin', 'admin', 'sales'],
  'reviews:create': ['super_admin'],
  'reviews:delete': ['super_admin'],
  'reviews:create:own': ['customer'],
  'reviews:read:own': ['customer'],
  'reviews:update:own': ['customer'],
  'reviews:delete:own': ['customer'],

  // Trip runs
  // M5-02
  'itineraries:read:own': ['customer'],

  'trip-runs:read': ['super_admin', 'admin', 'sales', 'operations', 'accounts'],
  'trip-runs:create': ['super_admin', 'operations'],
  'trip-runs:update': ['super_admin', 'operations'],
  'trip-runs:delete': ['super_admin', 'operations'],

  // Expenses (M6-02): without the :all keys, operations works only on runs assigned to it
  'expenses:create': ['super_admin', 'accounts', 'operations'],
  'expenses:read': ['super_admin', 'admin', 'accounts', 'operations'],
  'expenses:read:all': ['super_admin', 'admin', 'accounts'],
  // admin reads expenses only (section 7: Expenses R)
  'expenses:update': ['super_admin', 'accounts', 'operations'],
  'expenses:update:all': ['super_admin', 'accounts'],
  'expenses:delete': ['super_admin', 'accounts'],
  'expense-categories:read': ['super_admin', 'admin', 'operations', 'accounts'],
  'expense-categories:create': ['super_admin', 'accounts'],
  'expense-categories:update': ['super_admin', 'accounts'],

  // Payments
  'payments:read': ['super_admin', 'admin', 'sales', 'accounts'],
  'payments:read:all': ['super_admin', 'admin', 'accounts'],
  'payments:create': ['super_admin', 'accounts'],
  'payments:update': ['super_admin', 'accounts'],
  'payments:delete': ['super_admin', 'accounts'],
  'payments:read:own': ['customer'],
  // M9-11 AC-12: opening the owner's signed stamp
  'receipt-stamp:read': ['super_admin', 'admin'],

  // Reports
  'reports:read': ['super_admin', 'admin', 'accounts'],
  'reports:read:trip': ['super_admin', 'admin', 'operations', 'accounts'],

  // Audit log
  'audit-log:read': ['super_admin', 'admin'],

  // Visitor log (M7-08)
  'visits:read': ['super_admin', 'admin'],

  // Refused requests and IP blocks (M7-09)
  'ip-blocks:read': ['super_admin', 'admin'],
  'ip-blocks:update': ['super_admin', 'admin'],

  // Extra keys (milestone M2: /me is any logged-in user, dashboard is staff)
  'profile:read:own': ['super_admin', 'admin', 'sales', 'operations', 'accounts', 'customer'],
  'profile:update:own': ['super_admin', 'admin', 'sales', 'operations', 'accounts', 'customer'],
  'dashboard:read': ['super_admin', 'admin', 'sales', 'operations', 'accounts'],
};

const CELLS = ROLES.flatMap((role) =>
  Object.entries(EXPECTED).map(([key, allowedRoles]) => ({
    role,
    key,
    allowed: allowedRoles.includes(role),
  })),
);

describe('permission matrix', () => {
  it('has exactly the keys in the section 7 matrix', () => {
    expect(Object.keys(PERMISSIONS).sort()).toEqual(Object.keys(EXPECTED).sort());
  });

  it('has the six documented roles, admin second after super admin', () => {
    expect([...ROLES]).toEqual([
      'super_admin',
      'admin',
      'sales',
      'operations',
      'accounts',
      'customer',
    ]);
  });

  it.each(CELLS)(
    'hasPermission matches the section 7 matrix for $role / $key',
    ({ role, key, allowed }) => {
      expect(hasPermission(role, key)).toBe(allowed);
    },
  );

  it('hasPermission returns false for an unknown role or key', () => {
    expect(hasPermission('unknown_role', 'leads:read')).toBe(false);
    expect(hasPermission('super_admin', 'not:a:key')).toBe(false);
    expect(hasPermission(null, 'leads:read')).toBe(false);
    expect(hasPermission(undefined, 'leads:read')).toBe(false);
  });
});
