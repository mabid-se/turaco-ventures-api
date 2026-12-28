import PDFDocument from 'pdfkit';
import type { QuotationPdfView } from '../quotations/quotation-pdf.logic.js';
import { collect } from './pdf-layout.js';
import { PdfText } from './pdf-text.js';
import { drawDays } from './quotation-days.js';
import { drawFooters } from './quotation-footer.js';
import { drawFirstHeader } from './quotation-header.js';
import { QuotationPage } from './quotation-page.js';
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
  const doc = new PDFDocument({
    autoFirstPage: false,
    // Pages stay open until the end, so each footer can say "Page 1 of 4".
    bufferPages: true,
    lang: 'en',
    info: { Title: `${view.title} (${view.number})`, Author: view.company.name },
  });
  const done = collect(doc);
  const page = new QuotationPage(doc, new PdfText(doc), view);

  page.start();
  drawFirstHeader(page, photo);
  drawWelcome(page);
  drawDays(page);
  drawLists(page);
  drawTotal(page);
  drawNotes(page);
  drawTerms(page);
  drawClosing(page);
  drawFooters(page);

  doc.end();
  return done;
}
