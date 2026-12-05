import PDFDocument from 'pdfkit';
import type { QuotationPdfLine, QuotationPdfView } from '../quotations/quotation-pdf.logic.js';
import {
  BRAND,
  CONTENT_WIDTH,
  MARGIN,
  MUTED,
  collect,
  drawCompanyHeader,
  type Doc,
} from './pdf-layout.js';

/**
 * M4-05 layout only: the printable words in, PDF bytes out. Every word and
 * amount comes ready from the view (quotation-pdf.logic.ts); nothing is
 * calculated here. Shared header and page settings live in pdf-layout.ts.
 */

/** Table columns: description, quantity, unit price, amount. */
const COLUMNS = [
  { x: MARGIN, width: 245, align: 'left' },
  { x: 300, width: 40, align: 'right' },
  { x: 345, width: 95, align: 'right' },
  { x: 445, width: CONTENT_WIDTH + MARGIN - 445, align: 'right' },
] as const;

export function renderQuotationPdf(view: QuotationPdfView): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'A4',
    margin: MARGIN,
    info: { Title: `Quotation ${view.number}`, Author: view.company.name },
  });
  const done = collect(doc);

  drawCompanyHeader(doc, view.company);
  drawSummary(doc, view);
  drawLines(doc, view.lines);
  drawTotals(doc, view);
  drawNotesAndTerms(doc, view);

  doc.end();
  return done;
}

function drawSummary(doc: Doc, view: QuotationPdfView): void {
  doc.x = MARGIN;
  doc.font('Helvetica-Bold').fontSize(18).fillColor('black');
  doc.text(`Quotation ${view.number}`);
  if (view.statusLabel !== null) {
    doc.font('Helvetica-Bold').fontSize(11).fillColor('#b03a2e').text(view.statusLabel);
  }

  doc.moveDown(0.5).font('Helvetica').fontSize(10).fillColor('black');
  doc.text(`Issued on ${view.issuedOn}`);
  doc.text(view.validUntil);
  doc.moveDown(0.5);
  doc.text(`Prepared for: ${view.customerName}`);
  doc.text(`Quote type: ${view.typeLabel}`);
  if (view.travelStart !== null) {
    doc.text(`Travel starts: ${view.travelStart}`);
  }
  doc.moveDown(1);
}

function drawRow(doc: Doc, cells: readonly string[], y: number): number {
  let height = 0;
  cells.forEach((cell, index) => {
    const { x, width, align } = COLUMNS[index];
    doc.text(cell, x, y, { width, align });
    height = Math.max(height, doc.heightOfString(cell, { width }));
  });
  return y + height + 6;
}

function drawTableHeader(doc: Doc, y: number): number {
  doc.font('Helvetica-Bold').fontSize(10).fillColor(BRAND);
  const next = drawRow(doc, ['Description', 'Qty', 'Unit price', 'Amount'], y);
  doc
    .moveTo(MARGIN, next - 3)
    .lineTo(MARGIN + CONTENT_WIDTH, next - 3)
    .strokeColor(BRAND)
    .stroke();
  doc.font('Helvetica').fillColor('black');
  return next + 2;
}

/** A row that would run past the page bottom starts a new page with the header again. */
function drawLines(doc: Doc, lines: readonly QuotationPdfLine[]): void {
  const bottom = doc.page.height - MARGIN;
  let y = drawTableHeader(doc, doc.y);
  for (const line of lines) {
    const height = doc.heightOfString(line.description, { width: COLUMNS[0].width }) + 6;
    if (y + height > bottom) {
      doc.addPage();
      y = drawTableHeader(doc, MARGIN);
    }
    y = drawRow(doc, [line.description, line.quantity, line.unitPrice, line.lineTotal], y);
  }
  doc
    .moveTo(MARGIN, y)
    .lineTo(MARGIN + CONTENT_WIDTH, y)
    .strokeColor('#cccccc')
    .stroke();
  doc.y = y + 8;
}

function drawTotals(doc: Doc, view: QuotationPdfView): void {
  if (doc.y + view.totals.length * 18 > doc.page.height - MARGIN) {
    doc.addPage();
  }
  for (const [index, row] of view.totals.entries()) {
    const isTotal = index === view.totals.length - 1;
    doc.font(isTotal ? 'Helvetica-Bold' : 'Helvetica').fontSize(isTotal ? 12 : 10);
    const y = doc.y;
    doc.text(row.label, COLUMNS[2].x, y, { width: COLUMNS[2].width, align: 'right' });
    doc.text(row.amount, COLUMNS[3].x, y, { width: COLUMNS[3].width, align: 'right' });
    doc.y = y + (isTotal ? 18 : 15);
  }
  doc.moveDown(1);
}

function drawNotesAndTerms(doc: Doc, view: QuotationPdfView): void {
  doc.x = MARGIN;
  const flow = { width: CONTENT_WIDTH };
  if (view.notes !== null) {
    doc.font('Helvetica-Bold').fontSize(11).fillColor(BRAND).text('Notes', flow);
    doc.font('Helvetica').fontSize(10).fillColor('black').text(view.notes, flow);
    doc.moveDown(1);
  }
  doc.font('Helvetica-Bold').fontSize(11).fillColor(BRAND).text('Terms', flow);
  doc.font('Helvetica').fontSize(9).fillColor(MUTED);
  view.terms.forEach((term, index) => {
    doc.text(`${index + 1}. ${term}`, flow);
  });
}
