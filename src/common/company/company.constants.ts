/**
 * The one place for the company's public details and the standard quote terms
 * (M4-05 Q2 A, Q3 A). Change them here; quotation PDFs use them now, and the
 * WhatsApp text (M4-07) and payment receipts (M6) will use the same values.
 */

export type CompanyDetails = {
  name: string;
  phone: string;
  whatsapp: string;
  email: string;
  address: string;
};

export const COMPANY: Readonly<CompanyDetails> = Object.freeze({
  name: 'Turaco Ventures',
  phone: '+92 330 5978097',
  whatsapp: '+92 305 3554532',
  email: 'turacoventures@gmail.com',
  address: 'D17, Sir Syed Street, Iqbal Boulevard, Sector D, DHA Phase II, Islamabad, Pakistan',
});

/**
 * Printed under every quotation. Taken from the owner's "Terms Online & print"
 * paper (items 4, 5, 6, 8 and 11); conduct rules stay on the form signed at the
 * start of the trip.
 */
export const QUOTATION_TERMS: readonly string[] = Object.freeze([
  'Prices are valid until the date shown; after it they may change.',
  'The host may cancel the trip for any reason; registered members then get a full refund.',
  'Bad weather, road closures or traffic jams may change the schedule.',
  'Turaco Ventures is not responsible for theft, loss or damage of personal belongings, or for accidents.',
  'Cancellation by the member: 7 days or more before the trip, 10% is kept; 3 days or more, 30%; 48 hours or less, 50%; 24 hours or less, 100%.',
  'Full terms are signed at the start of the trip.',
]);
