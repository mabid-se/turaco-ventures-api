import type { ReceiptPdfPayment, ReceiptPdfView } from '../payments/receipt.logic.js';
import { drawFirstHeader } from './document-header.js';
import { PAGE, RIGHT, STYLES, type DocumentPage, type Row } from './document-page.js';
import {
  bullets,
  cardHeight,
  drawAmount,
  drawCard,
  drawCards,
  toCard,
} from './document-sections.js';
import { renderDocument } from './document.template.js';
import { heightOf, mm, type TextStyle } from './pdf-text.js';

/**
 * M9-11: the booking receipt in the quotation's design. Layout only: every word
 * and amount comes ready from the view (payments/receipt.logic.ts); nothing is
 * calculated here.
 */

type ReceiptPage = DocumentPage<ReceiptPdfView>;
export type ReceiptPictures = { photo: Buffer; stamp: Buffer };

const GAP = mm(4);
const STAMP = mm(38);
/** The room beside the stamp. */
const BESIDE_STAMP = PAGE.content - STAMP - mm(6);

export function renderReceiptPdf(
  view: ReceiptPdfView,
  { photo, stamp }: ReceiptPictures,
): Promise<Buffer> {
  return renderDocument(view, (page) => {
    drawFirstHeader(page, {
      photo,
      kind: 'Booking receipt',
      date: `Paid ${view.paidOn}`,
      status: null,
      details: view.details,
      detailsPerRow: 4,
    });
    // The header already leaves a gap under its card.
    const received = { label: 'Amount received', amount: view.amount, side: view.paidWith };
    drawAmount(page, received, { above: 0, inside: mm(4) });
    drawCards(page, [{ heading: 'Payments so far', rows: (width) => moneyRows(page, width) }], GAP);
    drawEnd(page, stamp);
  });
}

/** The payments, then the totals under their amounts; the last total stands out. */
function moneyRows(page: ReceiptPage, width: number): Row[] {
  const { payments, totals } = page.view;
  const row = (line: Row['line'], after = mm(0.5)): Row => ({ line, indent: 0, after });
  const paymentRow = (payment: ReceiptPdfPayment, index: number): Row =>
    row(
      page.text.tableLine([
        { text: payment.date, style: STYLES.body, from: 0 },
        { text: payment.receiptNumber, style: STYLES.body, from: width * 0.28 },
        { text: payment.method, style: STYLES.body, from: width * 0.52 },
        { text: payment.amount, style: STYLES.body, to: width },
      ]),
      index === payments.length - 1 ? mm(3) : mm(0.5),
    );
  const bold: TextStyle = { ...STYLES.strong, font: 'bold' };
  const totalRows = totals.map(({ label, value }, index) => {
    const style = index === totals.length - 1 ? bold : STYLES.strong;
    return row(
      page.text.tableLine([
        { text: label, style, from: width * 0.52 },
        { text: value, style, to: width },
      ]),
    );
  });
  return [...payments.map(paymentRow), ...totalRows];
}

/**
 * What is included with the stamp beside it, moved to the next page as a whole
 * when needed. Only a list longer than a page flows on, with the stamp after it.
 */
function drawEnd(page: ReceiptPage, stamp: Buffer): void {
  const { included, closing } = page.view;
  if (included.length > 0) {
    const content = { heading: 'Included', rows: bullets(page, included) };
    const card = toCard(content, PAGE.left, BESIDE_STAMP);
    const height = Math.max(cardHeight(card.rows), STAMP);
    const thanks = closingLines(page, closing, PAGE.content);
    const block = height + GAP + heightOf(thanks);
    if (block <= page.fullRoom) {
      page.y += GAP;
      page.ensure(block);
      drawCard(page, card, card.rows, height);
      drawStamp(page, stamp, height);
      page.y = page.text.drawAll(thanks, PAGE.left, page.y + height + GAP);
      return;
    }
    drawCards(page, [content], GAP);
  }
  const thanks = closingLines(page, closing, BESIDE_STAMP);
  const height = Math.max(heightOf(thanks), STAMP);
  page.y += GAP;
  page.ensure(height);
  drawStamp(page, stamp, height);
  page.text.drawAll(thanks, PAGE.left, page.y + (height - heightOf(thanks)) / 2);
  page.y += height;
}

/** The first line thanks the customer; the others are small print. */
function closingLines(page: ReceiptPage, closing: readonly string[], width: number) {
  return closing.flatMap((text, index) =>
    page.text.wrap([{ text, style: index === 0 ? STYLES.strong : STYLES.terms }], width),
  );
}

/** On the right, in the middle of the block that starts at `page.y`. */
function drawStamp(page: ReceiptPage, stamp: Buffer, height: number): void {
  page.doc.image(stamp, RIGHT - STAMP, page.y + (height - STAMP) / 2, { width: STAMP });
}
