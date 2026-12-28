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

/** M9-10 Q1 A: the same fixed words on every quotation. */
export const QUOTATION_WELCOME = `Thank you for choosing ${COMPANY.name}. Here is the plan we have prepared for you, with everything it includes and what it costs. Tell us if you would like to change anything.`;
export const QUOTATION_CLOSING =
  'We look forward to travelling with you. For any question or change, message or call us.';
/** M9-10 Q3 A: the name under every quotation. */
export const QUOTATION_SIGN_OFF = `Team ${COMPANY.name}`;

/** The website's terms page: its address, and how the PDF prints it (no `https://`). */
export function termsPage(webUrl: string): { text: string; url: string } {
  const url = `${webUrl.replace(/\/+$/, '')}/terms`;
  return { text: url.replace(/^https?:\/\//, ''), url };
}

/**
 * Printed under every quotation. Taken from the owner's "Terms Online & print"
 * paper (items 4, 5, 6, 8 and 11); conduct rules stay on the form signed at the
 * start of the trip. The cancellation steps are those of the `/terms` page
 * (M9-10); change both together.
 */
export function quotationTerms(webUrl: string): string[] {
  return [
    'Prices are valid until the date shown; after it they may change.',
    'The host may cancel the trip for any reason; registered members then get a full refund.',
    'Bad weather, road closures or traffic jams may change the schedule.',
    'Turaco Ventures is not responsible for theft, loss or damage of personal belongings, or for accidents.',
    'If you cancel, we keep a share of the registration fee: 10% at 7 days or more before the trip; 30% at 3 to 6 days; 50% at less than 3 days but more than 24 hours; 100% at 24 hours or less, or if you do not show up.',
    `Full terms: ${termsPage(webUrl).text}. They are signed at the start of the trip.`,
  ];
}
