/**
 * The one place role names and the section 7 permission matrix live. Controllers
 * and services never mention a role; they ask for a permission key.
 *
 * Pure module on purpose (no Nest, no Prisma, no I/O) so the matrix is unit
 * tested in a millisecond.
 */

export const ROLES = [
  'super_admin',
  'admin',
  'sales',
  'operations',
  'accounts',
  'customer',
] as const;
export type Role = (typeof ROLES)[number];

/** Everyone who may open the admin area (everyone except customers). */
export const STAFF_ROLES = ['super_admin', 'admin', 'sales', 'operations', 'accounts'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

/**
 * Metadata key set by `@RequirePermission()` and read by the guard and the
 * route-audit test. It stays here so the pure module has no Nest import.
 */
export const PERMISSION_METADATA_KEY = 'required-permission';

const SA: readonly Role[] = ['super_admin'];
const ADMIN_AND_SA: readonly Role[] = ['super_admin', 'admin'];
const SALES_ADMIN_AND_SA: readonly Role[] = ['super_admin', 'admin', 'sales'];
const OPS_AND_SA: readonly Role[] = ['super_admin', 'operations'];
// M4-12: admins add, edit and archive content like operations (Q1 A).
const CONTENT_WRITERS: readonly Role[] = ['super_admin', 'admin', 'operations'];
const BOOKING_WRITERS: readonly Role[] = ['super_admin', 'admin', 'sales', 'operations'];
const ALL_STAFF: readonly Role[] = ['super_admin', 'admin', 'sales', 'operations', 'accounts'];
const FINANCE_READ: readonly Role[] = ['super_admin', 'admin', 'accounts'];
const FINANCE_WRITE: readonly Role[] = ['super_admin', 'accounts'];
const EXPENSE_WRITERS: readonly Role[] = ['super_admin', 'accounts', 'operations'];
const CUSTOMER: readonly Role[] = ['customer'];
const EVERYONE: readonly Role[] = [...ROLES];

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
  'content:create': CONTENT_WRITERS,
  'content:update': CONTENT_WRITERS,
  'content:delete': CONTENT_WRITERS,

  // Gallery (M9-04 Q3 A): hiding is for admins, removing for good for the owner.
  'media:read': CONTENT_WRITERS,
  'media:create': CONTENT_WRITERS,
  'media:hide': ADMIN_AND_SA,
  'media:delete': SA,

  // Vendors and rates (cost price is owner-only, decision 30). Vendors stay with
  // operations and the super admin (M4-12 Q2 C).
  'vendors:read': ALL_STAFF,
  'vendors:create': OPS_AND_SA,
  'vendors:update': OPS_AND_SA,
  'vendors:delete': OPS_AND_SA,

  // Vendor bank accounts: changing where money is sent is a fraud risk
  // (owner, November 15th, 2026)
  'vendor-bank-accounts:read': ['super_admin', 'operations', 'accounts'],
  'vendor-bank-accounts:update': FINANCE_WRITE,
  'rates:cost-price': SA,

  // Trip cost calculator (M9-01): costs are for the owner only
  'trip-costs:read': SA,
  'trip-costs:create': SA,
  'trip-costs:update': SA,
  'trip-costs:delete': SA,

  // Leads. `leads:read:all` sees every lead; `leads:read` without it sees only
  // the leads assigned to the caller. `leads:assign` may send `assignedToId`.
  'leads:read': SALES_ADMIN_AND_SA,
  'leads:create': SALES_ADMIN_AND_SA,
  'leads:update': SALES_ADMIN_AND_SA,
  'leads:delete': SALES_ADMIN_AND_SA,
  'leads:read:all': ADMIN_AND_SA,
  'leads:assign': ADMIN_AND_SA,

  // Google Contacts (M9-03): sales only for their own leads. The link opens the
  // company's Google account, so only the owner gets it.
  'google-contacts:read': SALES_ADMIN_AND_SA,
  'google-contacts:update': SALES_ADMIN_AND_SA,
  'google-contacts:link': SA,

  // Quotations
  'quotations:read': ALL_STAFF,
  'quotations:create': SALES_ADMIN_AND_SA,
  'quotations:update': SALES_ADMIN_AND_SA,
  'quotations:delete': SALES_ADMIN_AND_SA,
  // M4-03: every quotation. Without it (sales) only the quotations of leads
  // assigned to the caller; operations and accounts read all (section 7: R).
  'quotations:read:all': ['super_admin', 'admin', 'operations', 'accounts'],
  'quotations:read:own': CUSTOMER,

  // Booking requests
  'booking-requests:read': ALL_STAFF,
  'booking-requests:create': BOOKING_WRITERS,
  'booking-requests:update': BOOKING_WRITERS,
  'booking-requests:delete': SA,
  'booking-requests:create:own': CUSTOMER,
  'booking-requests:read:own': CUSTOMER,
  // M5-04: a customer cancels their own pending request
  'booking-requests:update:own': CUSTOMER,

  // Reviews (moderate = reviews:update)
  'reviews:read': ['super_admin', 'admin', 'sales', 'operations'],
  'reviews:update': SALES_ADMIN_AND_SA,
  'reviews:create': SA,
  'reviews:delete': SA,
  'reviews:create:own': CUSTOMER,
  'reviews:read:own': CUSTOMER,
  'reviews:update:own': CUSTOMER,
  'reviews:delete:own': CUSTOMER,

  // Itineraries: the customer's booked trips (M5-02)
  'itineraries:read:own': CUSTOMER,

  // Trip runs
  'trip-runs:read': ALL_STAFF,
  'trip-runs:create': OPS_AND_SA,
  'trip-runs:update': OPS_AND_SA,
  'trip-runs:delete': OPS_AND_SA,

  // Expenses (M6-02, as leads): without `expenses:read:all` (operations) only the
  // runs assigned to the caller; without `expenses:update:all` only the caller's
  // own expenses, until 24 hours after the trip ends.
  'expenses:create': EXPENSE_WRITERS,
  // admin reads expenses but never changes them (section 7: Expenses R)
  'expenses:read': [...FINANCE_READ, 'operations'],
  'expenses:read:all': FINANCE_READ,
  'expenses:update': EXPENSE_WRITERS,
  'expenses:update:all': FINANCE_WRITE,
  'expenses:delete': FINANCE_WRITE,
  'expense-categories:read': ['super_admin', 'admin', 'operations', 'accounts'],
  'expense-categories:create': FINANCE_WRITE,
  'expense-categories:update': FINANCE_WRITE,

  // Payments (operations has none, decision 29)
  'payments:read': ['super_admin', 'admin', 'sales', 'accounts'],
  // M6-03 Q2 B: without it (sales) only runs from quotations of the caller's leads
  'payments:read:all': FINANCE_READ,
  'payments:create': FINANCE_WRITE,
  'payments:update': FINANCE_WRITE,
  'payments:delete': FINANCE_WRITE,
  'payments:read:own': CUSTOMER,
  // M9-11: opening the owner's signed stamp; the receipts themselves need no key for it
  'receipt-stamp:read': ADMIN_AND_SA,

  // Reports
  'reports:read': FINANCE_READ,
  'reports:read:trip': ['super_admin', 'admin', 'operations', 'accounts'],

  // Audit log
  'audit-log:read': ADMIN_AND_SA,

  // Visitor log (M7-08)
  'visits:read': ADMIN_AND_SA,

  // Refused requests and IP blocks (M7-09)
  'ip-blocks:read': ADMIN_AND_SA,
  'ip-blocks:update': ADMIN_AND_SA,

  // Extra keys from the M2 milestone: /me is any logged-in user, dashboard is staff
  'profile:read:own': EVERYONE,
  'profile:update:own': EVERYONE,
  'dashboard:read': ALL_STAFF,
} as const satisfies Record<string, readonly Role[]>;

export type PermissionKey = keyof typeof PERMISSIONS;

/** True for one of the six known role names. */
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
