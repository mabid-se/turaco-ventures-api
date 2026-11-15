/**
 * The one place role names and the section 7 permission matrix live. Controllers
 * and services never mention a role; they ask for a permission key.
 *
 * Pure module on purpose (no Nest, no Prisma, no I/O) so the matrix is unit
 * tested in a millisecond.
 */

export const ROLES = ['super_admin', 'sales', 'operations', 'accounts', 'customer'] as const;
export type Role = (typeof ROLES)[number];

/** Everyone who may open the admin area (everyone except customers). */
export const STAFF_ROLES = ['super_admin', 'sales', 'operations', 'accounts'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

/**
 * Metadata key set by `@RequirePermission()` and read by the guard and the
 * route-audit test. It stays here so the pure module has no Nest import.
 */
export const PERMISSION_METADATA_KEY = 'required-permission';

const SA: readonly Role[] = ['super_admin'];
const OPS_AND_SA: readonly Role[] = ['super_admin', 'operations'];
const SALES_AND_SA: readonly Role[] = ['super_admin', 'sales'];
const BOOKING_WRITERS: readonly Role[] = ['super_admin', 'sales', 'operations'];
const ALL_STAFF: readonly Role[] = ['super_admin', 'sales', 'operations', 'accounts'];
const FINANCE: readonly Role[] = ['super_admin', 'accounts'];
const CUSTOMER: readonly Role[] = ['customer'];

/**
 * Permission key (`<resource>:<action>`, `:own` when a later service checks
 * ownership) to the roles that hold it. `super_admin` is listed explicitly on
 * every full key and gets no customer/operations `:own` key because the full
 * key already covers it.
 */
export const PERMISSIONS = {
  // Staff and roles
  'staff:create': SA,
  'staff:read': SA,
  'staff:update': SA,
  'staff:delete': SA,

  // Destinations, trips, hotels, vehicles
  'content:read': ALL_STAFF,
  'content:create': OPS_AND_SA,
  'content:update': OPS_AND_SA,
  'content:delete': OPS_AND_SA,

  // Vendors and rates (cost price is owner-only, decision 30)
  'vendors:read': ALL_STAFF,
  'vendors:create': OPS_AND_SA,
  'vendors:update': OPS_AND_SA,
  'vendors:delete': OPS_AND_SA,

  // Vendor bank accounts: changing where money is sent is a fraud risk
  // (owner, November 15th, 2026)
  'vendor-bank-accounts:read': ['super_admin', 'operations', 'accounts'],
  'vendor-bank-accounts:update': FINANCE,
  'rates:cost-price': SA,

  // Leads
  'leads:read': ALL_STAFF,
  'leads:create': SALES_AND_SA,
  'leads:update': SALES_AND_SA,
  'leads:delete': SALES_AND_SA,

  // Quotations
  'quotations:read': ALL_STAFF,
  'quotations:create': SALES_AND_SA,
  'quotations:update': SALES_AND_SA,
  'quotations:delete': SALES_AND_SA,
  'quotations:read:own': CUSTOMER,

  // Booking requests
  'booking-requests:read': ALL_STAFF,
  'booking-requests:create': BOOKING_WRITERS,
  'booking-requests:update': BOOKING_WRITERS,
  'booking-requests:delete': SA,
  'booking-requests:create:own': CUSTOMER,
  'booking-requests:read:own': CUSTOMER,

  // Reviews (moderate = reviews:update)
  'reviews:read': ['super_admin', 'sales', 'operations'],
  'reviews:update': SALES_AND_SA,
  'reviews:create': SA,
  'reviews:delete': SA,
  'reviews:create:own': CUSTOMER,
  'reviews:read:own': CUSTOMER,
  'reviews:update:own': CUSTOMER,
  'reviews:delete:own': CUSTOMER,

  // Trip runs
  'trip-runs:read': ALL_STAFF,
  'trip-runs:create': OPS_AND_SA,
  'trip-runs:update': OPS_AND_SA,
  'trip-runs:delete': OPS_AND_SA,

  // Expenses (operations may only add, read and update their own)
  'expenses:create': ['super_admin', 'accounts', 'operations'],
  'expenses:read': FINANCE,
  'expenses:update': FINANCE,
  'expenses:delete': FINANCE,
  'expenses:read:own': ['operations'],
  'expenses:update:own': ['operations'],

  // Payments (operations has none, decision 29)
  'payments:read': ['super_admin', 'sales', 'accounts'],
  'payments:create': FINANCE,
  'payments:update': FINANCE,
  'payments:delete': FINANCE,
  'payments:read:own': CUSTOMER,

  // Reports
  'reports:read': FINANCE,
  'reports:read:trip': ['super_admin', 'operations', 'accounts'],

  // Audit log
  'audit-log:read': SA,

  // Extra keys from the M2 milestone: /me is any logged-in user, dashboard is staff
  'profile:read:own': ['super_admin', 'sales', 'operations', 'accounts', 'customer'],
  'profile:update:own': ['super_admin', 'sales', 'operations', 'accounts', 'customer'],
  'dashboard:read': ALL_STAFF,
} as const satisfies Record<string, readonly Role[]>;

export type PermissionKey = keyof typeof PERMISSIONS;

/** True for one of the five known role names. */
export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}

/**
 * The one check the guard makes. Unknown roles and unknown keys answer false,
 * so a new key must be added here before any route can use it.
 */
export function hasPermission(role: string | null | undefined, key: string): boolean {
  if (role === null || role === undefined) {
    return false;
  }
  if (!Object.hasOwn(PERMISSIONS, key)) {
    return false;
  }
  const allowed: readonly Role[] = (PERMISSIONS as Record<string, readonly Role[]>)[key];
  return (allowed as readonly string[]).includes(role);
}
