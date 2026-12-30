import type { QuotationPdfDay, QuotationPdfView } from '../quotations/quotation-pdf.logic.js';
import { COLOURS, heightOf, mm, type Line, type Run } from './pdf-text.js';
import { PAGE, rowsHeight, STYLES, type DocumentPage, type Row } from './document-page.js';

/**
 * M9-10, design D: the day-by-day plan as an amber timeline. A long day runs
 * over the page end; its title always keeps the start of its text (AC-11).
 */

type QuotationPage = DocumentPage<QuotationPdfView>;

const CIRCLE = mm(10);
const RAIL = { x: PAGE.left + mm(5), width: mm(0.8) };
const TEXT_X = PAGE.left + mm(14);
const TEXT_WIDTH = PAGE.content - mm(14);
const DAY_GAP = mm(5);
/** Rows that stay with the title when a day is split. */
const ROWS_WITH_TITLE = 3;
/** A day up to this part of a page moves to the next page as a whole. */
const WHOLE_DAY = 0.35;

type DayBlock = { title: Line[]; body: Row[]; facts: Row[] };

export function drawDays(page: QuotationPage): void {
  if (page.view.days.length === 0) return;
  page.y += DAY_GAP;
  /** Where the line from the last circle starts, or `null` at the top of a page. */
  let railFrom: number | null = null;
  page.view.days.forEach((day, index) => {
    const block = toBlock(page, day);
    if (startsNewPage(page, block)) {
      page.next();
      railFrom = null;
    }
    if (railFrom !== null) drawRail(page, railFrom, page.y);
    railFrom = drawDay(page, day.number, block);
    if (index < page.view.days.length - 1) page.y += DAY_GAP;
  });
}

function toBlock(page: QuotationPage, day: QuotationPdfDay): DayBlock {
  const heading: Run[] = [{ text: day.title, style: STYLES.dayTitle }];
  if (day.date !== null) {
    heading.push({ text: day.date, style: STYLES.date, gap: mm(4), whole: true });
  }
  const facts = day.facts.flatMap(({ label, value }): Run[] => [
    { text: label, style: STYLES.strong, gap: mm(5) },
    { text: ` ${value}`, style: STYLES.muted },
  ]);
  const factLines = page.text.wrap(facts, TEXT_WIDTH);
  return {
    title: page.text.wrap(heading, TEXT_WIDTH),
    body: page.rows(day.lines, TEXT_WIDTH),
    facts: factLines.map((line) => ({ line, indent: 0, after: 0 })),
  };
}

function startsNewPage(page: QuotationPage, { title, body, facts }: DayBlock): boolean {
  const rows = [...body, ...facts];
  const whole = heightOf(title) + rowsHeight(rows);
  if (whole <= page.room) return false;
  if (whole <= page.fullRoom * WHOLE_DAY) return true;
  return heightOf(title) + rowsHeight(rows.slice(0, ROWS_WITH_TITLE)) > page.room;
}

/** Draws one day and returns where the line to the next circle starts. */
function drawDay(page: QuotationPage, number: string, { title, body, facts }: DayBlock): number {
  const top = page.y;
  drawCircle(page, number);
  let railFrom = top + CIRCLE;
  let isSplit = false;
  page.y = page.text.drawAll(title, TEXT_X, page.y);

  const rows = [...body, ...facts];
  rows.forEach((row, index) => {
    // The meals and night line goes along with the last line of text.
    const together = index === body.length - 1 ? [row, ...facts] : [row];
    if (rowsHeight(together) - row.after > page.room) {
      drawRail(page, railFrom, page.y);
      page.next();
      railFrom = page.y;
      isSplit = true;
    }
    page.y = page.drawRow(row, TEXT_X, page.y);
  });

  if (isSplit) {
    drawRail(page, railFrom, page.y);
    return page.y;
  }
  page.y = Math.max(page.y, top + CIRCLE);
  return railFrom;
}

function drawRail({ doc }: QuotationPage, from: number, to: number): void {
  if (to <= from) return;
  doc.rect(RAIL.x - RAIL.width / 2, from, RAIL.width, to - from).fill(COLOURS.amber);
}

function drawCircle({ doc, text, y }: QuotationPage, number: string): void {
  doc.circle(RAIL.x, y + CIRCLE / 2, CIRCLE / 2).fill(COLOURS.amber);
  const style = { ...STYLES.strong, font: 'bold' as const, size: 13, leading: CIRCLE };
  const [line] = text.wrap([{ text: number, style }], CIRCLE);
  text.draw(line, RAIL.x - line.width / 2, y);
}
