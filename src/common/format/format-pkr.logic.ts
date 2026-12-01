/**
 * Money in words a person reads (PDFs, receipts, WhatsApp text): `PKR 12,500`.
 * Money is always whole rupees, so a fraction is a bug and is refused.
 */

const GROUPS = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

export function formatPkr(amount: number): string {
  if (!Number.isInteger(amount)) {
    throw new RangeError('Money must be whole rupees');
  }
  return `PKR ${GROUPS.format(amount)}`;
}
