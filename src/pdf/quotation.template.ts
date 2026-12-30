import type { QuotationPdfView } from '../quotations/quotation-pdf.logic.js';
import { drawFirstHeader } from './document-header.js';
import { renderDocument } from './document.template.js';
import { drawDays } from './quotation-days.js';
import {
  drawClosing,
  drawLists,
  drawNotes,
  drawTerms,
  drawTotal,
  drawWelcome,
} from './quotation-sections.js';

/**
 * M9-10, design D (docs/design/quotation-pdf/design-d.pdf): layout only, the
 * printable words and the header photo in, PDF bytes out. Every word and amount
 * comes ready from the view (quotation-pdf.logic.ts); nothing is calculated here.
 */
export function renderQuotationPdf(view: QuotationPdfView, photo: Buffer): Promise<Buffer> {
  return renderDocument(view, (page) => {
    drawFirstHeader(page, {
      photo,
      kind: 'Quotation',
      date: `Issued ${view.issuedOn}`,
      status: view.statusLabel,
      details: view.guestDetails,
      detailsPerRow: view.guestDetails.length,
    });
    drawWelcome(page);
    drawDays(page);
    drawLists(page);
    drawTotal(page);
    drawNotes(page);
    drawTerms(page);
    drawClosing(page);
  });
}
