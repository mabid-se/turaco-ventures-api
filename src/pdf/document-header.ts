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
import { PAGE, RIGHT, STYLES, type DocumentPage } from './document-page.js';

/** M9-10, design D: the photo header of page 1 and the details card over its edge. */

export type HeaderContent = {
  photo: Buffer;
  /** Top right beside the amber line, for example "Quotation". */
  kind: string;
  date: string;
  /** Printed under the date, or `null` for nothing. */
  status: string | null;
  details: readonly LabelledText[];
  /** How many details stand next to each other in the card. */
  detailsPerRow: number;
};

const HEADER_HEIGHT = mm(92);
const STRIP = mm(2);
/** The logo card hangs from the top edge; the details are level with it (AC-12). */
const LOGO_CARD = { width: mm(32), height: mm(27), padding: mm(2.5) };
const DETAILS = { top: mm(4), line: mm(1), gap: mm(5) };
const CARD_TOP = mm(78);
const CARD_PADDING = { x: mm(6), y: mm(4.5) };
const COLUMN_GAP = mm(5);
const ROW_GAP = mm(2.5);
const TITLE = { width: mm(165), top: mm(40), bottom: mm(69) };
const TITLE_SIZES = [30, 26, 23, 20, 17, 14, 12];

let logo: Buffer | undefined;

function logoImage(): Buffer {
  logo ??= readFileSync(new URL('./assets/logo.png', import.meta.url));
  return logo;
}

export function drawFirstHeader(page: DocumentPage, content: HeaderContent): void {
  const { doc } = page;
  // Ends inside the amber strip, so no dark line shows below it.
  doc.image(content.photo, 0, 0, { width: PAGE.width, height: HEADER_HEIGHT - 1 });
  doc.rect(0, HEADER_HEIGHT - STRIP, PAGE.width, STRIP).fill(COLOURS.amber);
  drawLogo(page);
  drawReference(page, content);
  drawTitle(page);
  page.y = drawDetailsCard(page, content) + mm(5);
}

/** The full-colour logo on a cream card, so its dark letters are readable on any photo. */
function drawLogo({ doc }: DocumentPage): void {
  const { width, height, padding } = LOGO_CARD;
  const corner = mm(3);
  // Starts above the page, so only the bottom corners are round.
  doc
    .roundedRect(PAGE.left, -corner, width, height + corner, corner)
    .fill(COLOURS.card)
    .image(logoImage(), PAGE.left + padding, padding, {
      fit: [width - padding * 2, height - padding * 2],
      align: 'center',
      valign: 'center',
    });
}

/** Top right: what it is, its number, the day and its status, beside an amber line. */
function drawReference(
  { doc, text, view }: DocumentPage,
  { kind, date, status }: HeaderContent,
): void {
  const style = (font: 'semibold' | 'bold', size: number, colour: string): TextStyle => ({
    font,
    size,
    leading: size * 1.32,
    colour,
  });
  const parts = [
    { text: kind, style: style('bold', 10.5, COLOURS.amber) },
    { text: view.number, style: style('bold', 14, COLOURS.white) },
    { text: date, style: style('semibold', 10, COLOURS.white) },
    ...(status === null ? [] : [{ text: status, style: style('bold', 10, COLOURS.amber) }]),
  ];
  const lines = parts.flatMap((part) => text.wrap([part], mm(90)));
  const height = LOGO_CARD.height - DETAILS.top;
  doc.rect(RIGHT - DETAILS.line, DETAILS.top, DETAILS.line, height).fill(COLOURS.amber);
  let y = DETAILS.top + (height - heightOf(lines)) / 2;
  for (const line of lines) {
    text.draw(line, RIGHT - DETAILS.gap - line.width, y);
    y += line.height;
  }
}

/** Bottom left of the photo; a long title gets smaller letters, never cut. */
function drawTitle({ text, view }: DocumentPage): void {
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

type Cell = { label: Line[]; value: Line[] };
type Grid = { rows: Cell[][]; widths: number[] };

const cellHeight = (cell: Cell): number => heightOf(cell.label) + heightOf(cell.value);

/** Returns the bottom of the card. */
function drawDetailsCard(page: DocumentPage, content: HeaderContent): number {
  const { text } = page;
  const inner = PAGE.content - CARD_PADDING.x * 2;
  const { rows, widths } = detailsGrid(text, content, inner);
  const heights = rows.map((row) => Math.max(...row.map(cellHeight)));
  const height = sum(heights) + ROW_GAP * (rows.length - 1) + CARD_PADDING.y * 2;
  drawShadow(page, height);
  page.doc.roundedRect(PAGE.left, CARD_TOP, PAGE.content, height, mm(3)).fill(COLOURS.card);

  const gap = widths.length > 1 ? (inner - sum(widths)) / (widths.length - 1) : 0;
  let y = CARD_TOP + CARD_PADDING.y;
  rows.forEach((row, rowIndex) => {
    let x = PAGE.left + CARD_PADDING.x;
    row.forEach(({ label, value }, column) => {
      text.drawAll(value, x, text.drawAll(label, x, y));
      x += widths[column] + gap;
    });
    y += heights[rowIndex] + ROW_GAP;
  });
  return CARD_TOP + height;
}

/** Columns as wide as their text; when they do not fit, the widest ones wrap. */
function detailsGrid(
  text: PdfText,
  { details, detailsPerRow }: HeaderContent,
  inner: number,
): Grid {
  const label = { ...STYLES.muted, size: 10, leading: 14.5 };
  const wrapTo = (width: number): Grid => {
    const cells = details.map((detail) => ({
      label: text.wrap([{ text: detail.label, style: label }], width),
      value: text.wrap([{ text: detail.value, style: STYLES.strong }], width),
    }));
    const rows: Cell[][] = [];
    for (let at = 0; at < cells.length; at += detailsPerRow) {
      rows.push(cells.slice(at, at + detailsPerRow));
    }
    const widths = rows[0].map((_, column) =>
      Math.max(
        ...rows
          .flatMap((row) => row.slice(column, column + 1))
          .map((cell) => Math.max(widestOf(cell.label), widestOf(cell.value))),
      ),
    );
    return { rows, widths };
  };
  let grid = wrapTo(inner);
  const room = inner - COLUMN_GAP * (grid.widths.length - 1);
  while (sum(grid.widths) > room) grid = wrapTo(Math.max(...grid.widths) - 2);
  return grid;
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

/** PDF has no blur, so the soft shadow is a stack of faint, growing shapes. */
function drawShadow({ doc }: DocumentPage, height: number): void {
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
