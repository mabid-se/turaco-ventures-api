import type { CompanyDetails } from '../common/company/company.constants.js';
import type { TextLine } from '../quotations/quotation-pdf.logic.js';
import {
  COLOURS,
  heightOf,
  mm,
  type Doc,
  type Line,
  type PdfText,
  type Run,
  type TextStyle,
} from './pdf-text.js';

/**
 * M9-10, M9-11: the page a quotation or receipt flows down. It knows how much
 * room is left, starts a new page with its small header, and draws rows of text.
 */

/** What every page prints: the company, the document's number and its title. */
export type DocumentView = { company: Readonly<CompanyDetails>; number: string; title: string };

export const PAGE = { width: mm(210), height: mm(297), left: mm(16), content: mm(178) } as const;
export const RIGHT = PAGE.left + PAGE.content;
/** Text stops here; the footer's mountains start below it. */
const BOTTOM = mm(270);
const NEXT_PAGE_TOP = mm(24);

const style = (
  font: TextStyle['font'],
  size: number,
  leading: number,
  colour: string = COLOURS.ink,
): TextStyle => ({ font, size, leading, colour });

export const STYLES = {
  body: style('regular', 11, 15.6),
  strong: style('semibold', 11, 15.6),
  muted: style('regular', 11, 15.6, COLOURS.muted),
  date: style('semibold', 11, 15.6, COLOURS.ocean),
  heading: style('serif', 14, 19),
  dayTitle: style('serif', 13, 16.5),
  terms: style('regular', 10, 13.5, COLOURS.muted),
} as const;

/** One printed line, with what stands in front of it. */
export type Row = { line: Line; indent: number; marker?: 'dot' | Line; after: number };

const BULLET_INDENT = mm(4.5);

export class DocumentPage<View extends DocumentView = DocumentView> {
  y = 0;

  constructor(
    readonly doc: Doc,
    readonly text: PdfText,
    readonly view: View,
  ) {}

  /** The sand background; the footer is drawn at the end, when the page count is known. */
  start(): void {
    this.doc.addPage({ size: 'A4', margin: 0 });
    this.doc.rect(0, 0, PAGE.width, PAGE.height).fill(COLOURS.page);
  }

  next(): void {
    this.start();
    const height = mm(16);
    this.doc.rect(0, 0, PAGE.width, height).fill(COLOURS.navy);
    this.doc.rect(0, height, PAGE.width, mm(1.2)).fill(COLOURS.amber);
    const white = (font: TextStyle['font'], size: number) =>
      style(font, size, size * 1.25, COLOURS.white);
    const [name] = this.text.wrap(
      [{ text: this.view.company.name, style: white('bold', 11) }],
      PAGE.content,
    );
    this.text.draw(name, PAGE.left, (height - name.height) / 2);
    const title = this.text.fit(
      this.view.title,
      [white('regular', 11), white('regular', 9), white('regular', 7)],
      PAGE.content - name.width - mm(10),
      mm(9),
    );
    let y = (height - heightOf(title)) / 2;
    for (const line of title) {
      this.text.draw(line, RIGHT - line.width, y);
      y += line.height;
    }
    this.y = NEXT_PAGE_TOP;
  }

  get room(): number {
    return BOTTOM - this.y;
  }

  /** The room on a page that holds nothing else yet. */
  get fullRoom(): number {
    return BOTTOM - NEXT_PAGE_TOP;
  }

  /** Starts a new page when this height does not fit on the current one. */
  ensure(height: number): void {
    if (height > this.room) this.next();
  }

  /** Paragraphs and bullets as rows. */
  rows(lines: readonly TextLine[], width: number, base: TextStyle = STYLES.body): Row[] {
    return lines.flatMap(({ bullet, text }) =>
      this.markedRows([{ text, style: base }], width, bullet ? 'dot' : undefined),
    );
  }

  /** A text whose first line has a dot or a number in front of it. */
  markedRows(runs: readonly Run[], width: number, marker?: Row['marker']): Row[] {
    const indent = marker === undefined ? 0 : BULLET_INDENT + mm(0.5);
    const wrapped = this.text.wrap(runs, width - indent);
    return wrapped.map((line, index) => ({
      line,
      indent,
      marker: index === 0 ? marker : undefined,
      after: marker !== undefined && index === wrapped.length - 1 ? mm(0.8) : 0,
    }));
  }

  /** Draws one row at a place and returns where the next one starts. */
  drawRow(row: Row, x: number, top: number): number {
    if (row.marker === 'dot') {
      this.doc.circle(x + mm(1), top + row.line.height / 2 + 0.3, 2).fill(COLOURS.ink);
    } else if (row.marker !== undefined) {
      this.text.draw(row.marker, x + mm(4) - row.marker.width, top);
    }
    this.text.draw(row.line, x + row.indent, top);
    return top + row.line.height + row.after;
  }

  /** A heading and its rows over as many pages as needed; the heading keeps two rows with it. */
  section(heading: string, rows: readonly Row[]): void {
    const title = this.text.wrap([{ text: heading, style: STYLES.heading }], PAGE.content);
    this.y += mm(7);
    this.ensure(heightOf(title) + mm(1.5) + rowsHeight(rows.slice(0, 2)));
    this.y = this.text.drawAll(title, PAGE.left, this.y) + mm(1.5);
    for (const row of rows) {
      this.ensure(row.line.height);
      this.y = this.drawRow(row, PAGE.left, this.y);
    }
  }
}

export function rowsHeight(rows: readonly Row[]): number {
  return rows.reduce((sum, row) => sum + row.line.height + row.after, 0);
}
