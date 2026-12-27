import type { Doc } from './pdf-layout.js';
import { COLOURS, mm, type PdfText, type TextStyle } from './pdf-text.js';
import { PAGE, RIGHT, STYLES, type QuotationPage } from './quotation-page.js';

/**
 * M9-10, design D: mountains, then a navy band with the company's contacts, the
 * quotation number and "Page 1 of 2". The shapes are the design's own drawings.
 */

const BAND_TOP = mm(282.7);
const RIDGE_HEIGHT = mm(9);
const ICON = mm(4.2);

/** Drawn on a 210 x 9 field. */
const FAR_RIDGE =
  'M0 9V6L14 3l9 2.500L40 1l13 4 12-2 17 3.500L101 2l15 4 14-3.500L149 6l16-4.500L180 ' +
  '5l13-3 17 4v3z';
const NEAR_RIDGE =
  'M0 9V7.500l18-2 14 2L52 4l15 3 19-1.500 16 2L121 5l17 2.500 18-3L172 7l19-2 19 ' + '2.500V9z';

/** Drawn on a 24 x 24 field. */
const PHONE =
  'M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8' +
  ' 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 ' +
  '1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 ' +
  '2.81.7A2 2 0 0 1 22 16.92z';
const WHATSAPP =
  'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-' +
  '.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-' +
  '.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-' +
  '.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-' +
  '2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 ' +
  '0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 ' +
  '3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 ' +
  '1.871.118.571-.085 1.758-.719 ' +
  '2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 ' +
  '7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86' +
  ' 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 ' +
  '2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 ' +
  '9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 ' +
  '2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 ' +
  '1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z';
const ENVELOPE_FLAP = 'm22 7-10 6L2 7';

/** Draws the footer of every page; call it when all pages exist. */
export function drawFooters(page: QuotationPage): void {
  const { start, count } = page.doc.bufferedPageRange();
  for (let index = 0; index < count; index += 1) {
    page.doc.switchToPage(start + index);
    drawRidges(page.doc);
    drawContacts(page);
    drawPageNumber(page, `Page ${index + 1} of ${count}`);
  }
}

function drawRidges(doc: Doc): void {
  doc.rect(0, BAND_TOP, PAGE.width, PAGE.height - BAND_TOP).fill(COLOURS.navy);
  // A hair lower than the band's top, so no light line shows between them.
  const top = BAND_TOP - RIDGE_HEIGHT + 0.5;
  doc
    .save()
    .translate(0, top)
    .scale(PAGE.width / 210, RIDGE_HEIGHT / 9);
  doc.path(FAR_RIDGE).fillOpacity(0.28).fill(COLOURS.navy);
  doc.path(NEAR_RIDGE).fillOpacity(1).fill(COLOURS.navy);
  doc.restore();
}

const WHITE: TextStyle = { ...STYLES.body, size: 10, leading: 14, colour: COLOURS.white };
const TEXT_TOP = BAND_TOP + mm(4.2);

function drawIn(text: PdfText, value: string, x: number, style = WHITE): number {
  const [line] = text.wrap([{ text: value, style }], PAGE.content);
  text.draw(line, x, TEXT_TOP);
  return x + line.width;
}

function drawContacts({ doc, text, view }: QuotationPage): void {
  const contacts = [
    { icon: drawPhone, value: view.company.phone },
    { icon: drawWhatsapp, value: view.company.whatsapp },
    { icon: drawEnvelope, value: view.company.email },
  ];
  let x: number = PAGE.left;
  for (const { icon, value } of contacts) {
    doc
      .save()
      .translate(x, TEXT_TOP + (WHITE.leading - ICON) / 2)
      .scale(ICON / 24);
    icon(doc);
    doc.restore();
    x = drawIn(text, value, x + ICON + mm(2)) + mm(7);
  }
}

function drawPageNumber({ text, view }: QuotationPage, pageNumber: string): void {
  const amber: TextStyle = { ...WHITE, font: 'semibold', colour: COLOURS.amber };
  const numberX = RIGHT - text.widthOf(pageNumber, amber);
  drawIn(text, view.number, numberX - mm(4) - text.widthOf(view.number, WHITE));
  drawIn(text, pageNumber, numberX, amber);
}

function outline(doc: Doc): Doc {
  return doc.lineWidth(2).lineCap('round').lineJoin('round').strokeColor(COLOURS.amber);
}

function drawPhone(doc: Doc): void {
  outline(doc).path(PHONE).stroke();
}

function drawWhatsapp(doc: Doc): void {
  doc.path(WHATSAPP).fill(COLOURS.amber);
}

function drawEnvelope(doc: Doc): void {
  outline(doc).roundedRect(2, 4, 20, 16, 2).stroke();
  outline(doc).path(ENVELOPE_FLAP).stroke();
}
