import { COLOURS, heightOf, mm, type Run, type TextStyle } from './pdf-text.js';
import { PAGE, RIGHT, rowsHeight, STYLES, type QuotationPage, type Row } from './quotation-page.js';

/** M9-10, design D: what comes after the days, down to the closing words. */

const PADDING = mm(5);
const CARD_GAP = mm(8);
const HEADING_HEIGHT = STYLES.heading.leading + mm(1.5);

type Card = { heading: string; x: number; width: number; rows: Row[] };

export function drawWelcome(page: QuotationPage): void {
  const lines = page.text.wrap([{ text: page.view.welcome, style: STYLES.body }], PAGE.content);
  page.y = page.text.drawAll(lines, PAGE.left, page.y);
}

function toCards(page: QuotationPage): Card[] {
  const { included, excluded } = page.view;
  const lists = [
    { heading: 'Included', texts: included },
    { heading: 'Not included', texts: excluded },
  ].filter((list) => list.texts.length > 0);
  // Side by side the first card is a little wider, as in the design.
  const wide = ((PAGE.content - CARD_GAP) * 1.25) / 2.25;
  const widths = lists.length === 2 ? [wide, PAGE.content - CARD_GAP - wide] : [PAGE.content];
  return lists.map(({ heading, texts }, index) => {
    const width = widths[index];
    const lines = texts.map((text) => ({ bullet: true, text }));
    const x = index === 0 ? PAGE.left : RIGHT - width;
    return { heading, x, width, rows: page.rows(lines, width - PADDING * 2) };
  });
}

/** Included and not included side by side; long lists go on in new cards on the next page. */
export function drawLists(page: QuotationPage): void {
  let cards = toCards(page);
  if (cards.length === 0) return;
  page.y += mm(7);
  const frame = PADDING * 2 + HEADING_HEIGHT;
  const tallest = (rows: (card: Card) => Row[]) =>
    Math.max(...cards.map((card) => rowsHeight(rows(card))));
  const whole = frame + tallest((card) => card.rows);
  const start = frame + tallest((card) => card.rows.slice(0, 3));
  page.ensure(whole <= page.fullRoom ? whole : start);

  while (cards.length > 0) {
    const parts = cards.map((card) => {
      const count = rowsThatFit(card.rows, page.room - frame);
      return { card, now: card.rows.slice(0, count), later: card.rows.slice(count) };
    });
    const height = frame + Math.max(...parts.map((part) => rowsHeight(part.now)));
    for (const { card, now } of parts) drawCard(page, card, now, height);
    page.y += height;
    cards = parts
      .filter((part) => part.later.length > 0)
      .map(({ card, later }) => ({
        ...card,
        heading: card.heading.replace(/( \(continued\))?$/, ' (continued)'),
        rows: later,
      }));
    if (cards.length > 0) page.next();
  }
}

/** At least one row, so the loop always moves on. */
function rowsThatFit(rows: readonly Row[], room: number): number {
  let used = 0;
  const end = rows.findIndex((row) => {
    used += row.line.height + row.after;
    return used > room;
  });
  return end === -1 ? rows.length : Math.max(1, end);
}

function drawCard(page: QuotationPage, card: Card, rows: readonly Row[], height: number): void {
  page.doc.roundedRect(card.x, page.y, card.width, height, mm(3)).fill(COLOURS.card);
  const x = card.x + PADDING;
  const heading = [{ text: card.heading, style: STYLES.heading }];
  page.text.drawAll(page.text.wrap(heading, card.width - PADDING * 2), x, page.y + PADDING);
  let y = page.y + PADDING + HEADING_HEIGHT;
  for (const row of rows) y = page.drawRow(row, x, y);
}

export function drawTotal(page: QuotationPage): void {
  const { doc, text, view } = page;
  const padding = mm(7);
  const inner = PAGE.content - padding * 2;
  const label: TextStyle = { ...STYLES.strong, size: 12, leading: 17 };
  const persons = view.totalFor.flatMap((part) =>
    text.wrap([{ text: part, style: { ...STYLES.strong, size: 13, leading: 17 } }], inner / 2),
  );
  const personsWidth = Math.max(0, ...persons.map((line) => line.width));
  const amounts = [30, 26, 22, 18].map((size): TextStyle => {
    return { font: 'serif', size, leading: size * 1.1, colour: COLOURS.ink };
  });
  const amount = text.fit(view.total, amounts, inner - personsWidth - mm(6), 34);
  const height = label.leading + heightOf(amount) + mm(12);

  page.y += mm(7);
  page.ensure(height);
  doc.roundedRect(PAGE.left, page.y, PAGE.content, height, mm(3)).fill(COLOURS.amber);
  const left = PAGE.left + padding;
  const title = text.wrap([{ text: 'Total price', style: label }], inner);
  text.drawAll(amount, left, text.drawAll(title, left, page.y + mm(6)));
  let y = page.y + (height - heightOf(persons)) / 2;
  for (const line of persons) {
    text.draw(line, RIGHT - padding - line.width, y);
    y += line.height;
  }
  page.y += height;
}

export function drawNotes(page: QuotationPage): void {
  if (page.view.notes.length > 0) {
    page.section('Notes', page.rows(page.view.notes, PAGE.content));
  }
}

export function drawTerms(page: QuotationPage): void {
  const rows = page.view.terms.flatMap(({ text, link }, index) => {
    const [number] = page.text.wrap([{ text: `${index + 1}.`, style: STYLES.terms }], mm(10));
    return page.markedRows(linkedRuns(text, link), PAGE.content, number);
  });
  page.section('Terms', rows);
}

/** The text in up to three runs, so only the address opens the page. */
function linkedRuns(text: string, link: { text: string; url: string } | null): Run[] {
  const style = STYLES.terms;
  if (link === null) return [{ text, style }];
  const at = text.indexOf(link.text);
  return [
    { text: text.slice(0, at), style },
    { text: link.text, style: { ...style, colour: COLOURS.ocean }, link: link.url, gap: 2.5 },
    { text: text.slice(at + link.text.length), style },
  ].filter((run) => run.text.length > 0);
}

export function drawClosing(page: QuotationPage): void {
  const { closing, signOff } = page.view;
  const bold: TextStyle = { ...STYLES.strong, font: 'bold' };
  const lines = [
    ...page.text.wrap([{ text: closing, style: STYLES.body }], PAGE.content),
    ...page.text.wrap([{ text: signOff, style: bold }], PAGE.content),
  ];
  page.y += mm(6);
  page.ensure(heightOf(lines));
  page.y = page.text.drawAll(lines, PAGE.left, page.y);
}
