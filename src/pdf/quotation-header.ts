import { readFileSync } from 'node:fs';
import type { LabelledText } from '../quotations/quotation-pdf.logic.js';
import {
  COLOURS,
  heightOf,
  mm,
  widestOf,
  type Line,
  type PdfText,
  type TextStyle,
} from './pdf-text.js';
import { PAGE, RIGHT, STYLES, type QuotationPage } from './quotation-page.js';

/** M9-10, design D: the photo header of page 1 and the guest card over its edge. */

const HEADER_HEIGHT = mm(92);
const STRIP = mm(2);
const CARD_TOP = mm(78);
const CARD_PADDING = { x: mm(6), y: mm(4.5) };
const COLUMN_GAP = mm(5);
const TITLE = { width: mm(165), top: mm(40), bottom: mm(69) };
const TITLE_SIZES = [30, 26, 23, 20, 17, 14, 12];

let logo: Buffer | undefined;

function logoOnDark(): Buffer {
  logo ??= readFileSync(new URL('./assets/logo-on-dark.png', import.meta.url));
  return logo;
}

export function drawFirstHeader(page: QuotationPage, photo: Buffer): void {
  const { doc } = page;
  // Ends inside the amber strip, so no dark line shows below it.
  doc.image(photo, 0, 0, { width: PAGE.width, height: HEADER_HEIGHT - 1 });
  doc.rect(0, HEADER_HEIGHT - STRIP, PAGE.width, STRIP).fill(COLOURS.amber);
  doc.image(logoOnDark(), PAGE.left, mm(11), { height: mm(27) });
  drawReference(page);
  drawTitle(page);
  page.y = drawGuestCard(page) + mm(5);
}

/** Top right: "Quotation", its number, the day and, unless sent, its status. */
function drawReference({ text, view }: QuotationPage): void {
  const white: TextStyle = { ...STYLES.body, colour: COLOURS.white };
  const amber: TextStyle = { ...STYLES.strong, colour: COLOURS.amber };
  const parts = [
    { text: 'Quotation', style: { ...amber, font: 'bold' as const, size: 14, leading: 19 } },
    { text: view.number, style: white },
    { text: `Issued ${view.issuedOn}`, style: white },
    ...(view.statusLabel === null ? [] : [{ text: view.statusLabel, style: amber }]),
  ];
  let y = mm(11.5);
  for (const line of parts.flatMap((part) => text.wrap([part], mm(90)))) {
    text.draw(line, RIGHT - line.width, y);
    y += line.height;
  }
}

/** Bottom left of the photo; a long title gets smaller letters, never cut. */
function drawTitle({ text, view }: QuotationPage): void {
  const styles = TITLE_SIZES.map((size) => ({
    font: 'serif' as const,
    size,
    leading: size * 1.12,
    colour: COLOURS.white,
  }));
  const lines = balance(text, text.fit(view.title, styles, TITLE.width, TITLE.bottom - TITLE.top));
  text.drawAll(lines, PAGE.left, TITLE.bottom - heightOf(lines));
}

/** Narrows the text while the number of lines stays the same, so they end up even. */
function balance(text: PdfText, lines: Line[]): Line[] {
  let best = lines;
  const run = lines[0]?.pieces[0]?.run;
  if (run === undefined || lines.length < 2) return lines;
  for (let width = widestOf(lines) - 4; width > TITLE.width / 3; width -= 4) {
    const next = text.wrap([run], width);
    if (next.length > lines.length) break;
    best = next;
  }
  return best;
}

type Column = { label: Line[]; value: Line[]; width: number };

/** Returns the bottom of the card. */
function drawGuestCard(page: QuotationPage): number {
  const { text, view } = page;
  const inner = PAGE.content - CARD_PADDING.x * 2;
  const columns = guestColumns(text, view.guestDetails, inner);
  const rowHeight = Math.max(
    ...columns.map((column) => heightOf(column.label) + heightOf(column.value)),
  );
  const height = rowHeight + CARD_PADDING.y * 2;
  drawShadow(page, height);
  page.doc.roundedRect(PAGE.left, CARD_TOP, PAGE.content, height, mm(3)).fill(COLOURS.card);

  const used = columns.reduce((sum, column) => sum + column.width, 0);
  const gap = columns.length > 1 ? (inner - used) / (columns.length - 1) : 0;
  let x = PAGE.left + CARD_PADDING.x;
  for (const { label, value, width } of columns) {
    const below = text.drawAll(label, x, CARD_TOP + CARD_PADDING.y);
    text.drawAll(value, x, below);
    x += width + gap;
  }
  return CARD_TOP + height;
}

/** Columns as wide as their text; when they do not fit, the widest ones wrap. */
function guestColumns(text: PdfText, details: readonly LabelledText[], inner: number): Column[] {
  const label = { ...STYLES.muted, size: 10, leading: 14.5 };
  const wrapTo = (detail: LabelledText, width: number): Column => {
    const lines = {
      label: text.wrap([{ text: detail.label, style: label }], width),
      value: text.wrap([{ text: detail.value, style: STYLES.strong }], width),
    };
    return { ...lines, width: Math.max(widestOf(lines.label), widestOf(lines.value)) };
  };
  const room = inner - COLUMN_GAP * (details.length - 1);
  let widest = inner;
  let columns = details.map((detail) => wrapTo(detail, widest));
  while (columns.reduce((sum, column) => sum + column.width, 0) > room) {
    widest = Math.max(...columns.map((column) => column.width)) - 2;
    columns = details.map((detail) => wrapTo(detail, widest));
  }
  return columns;
}

/** PDF has no blur, so the soft shadow is a stack of faint, growing shapes. */
function drawShadow({ doc }: QuotationPage, height: number): void {
  doc.save();
  for (let spread = mm(4.5); spread >= 0; spread -= mm(0.5)) {
    doc
      .roundedRect(
        PAGE.left - spread,
        CARD_TOP + mm(2) - spread / 2,
        PAGE.content + spread * 2,
        height + spread * 1.5,
        mm(3) + spread,
      )
      .fillOpacity(0.035)
      .fill(COLOURS.ink);
  }
  doc.restore();
  doc.fillOpacity(1);
}
