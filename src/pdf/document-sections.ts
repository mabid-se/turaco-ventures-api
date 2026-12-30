import { COLOURS, heightOf, mm, type TextStyle } from './pdf-text.js';
import { PAGE, RIGHT, rowsHeight, STYLES, type DocumentPage, type Row } from './document-page.js';

/** M9-10, design D: the cards and the amber box that quotations and receipts share. */

/** The space above a card or the amber box. */
const GAP = mm(7);
const PADDING = mm(5);
const CARD_GAP = mm(8);
const HEADING_HEIGHT = STYLES.heading.leading + mm(1.5);
/** The height of a card without its rows. */
const FRAME = PADDING * 2 + HEADING_HEIGHT;

export type Card = { heading: string; x: number; width: number; rows: Row[] };
/** `rows` gets the width inside the card. */
export type CardContent = { heading: string; rows: (width: number) => Row[] };

/** Bullets, one for each text. */
export function bullets(page: DocumentPage, texts: readonly string[]): CardContent['rows'] {
  return (width) =>
    page.rows(
      texts.map((text) => ({ bullet: true, text })),
      width,
    );
}

export function toCard({ heading, rows }: CardContent, x: number, width: number): Card {
  return { heading, x, width, rows: rows(width - PADDING * 2) };
}

function toCards(contents: readonly CardContent[]): Card[] {
  if (contents.length === 1) return [toCard(contents[0], PAGE.left, PAGE.content)];
  // Side by side the first card is a little wider, as in the design.
  const wide = ((PAGE.content - CARD_GAP) * 1.25) / 2.25;
  const narrow = PAGE.content - CARD_GAP - wide;
  return contents.map((content, index) =>
    index === 0 ? toCard(content, PAGE.left, wide) : toCard(content, RIGHT - narrow, narrow),
  );
}

/** One card, or two side by side; long ones go on in new cards on the next page. */
export function drawCards(page: DocumentPage, contents: readonly CardContent[], gap = GAP): void {
  if (contents.length === 0) return;
  let cards = toCards(contents);
  page.y += gap;
  const tallest = (rows: (card: Card) => Row[]) =>
    Math.max(...cards.map((card) => rowsHeight(rows(card))));
  const whole = FRAME + tallest((card) => card.rows);
  const start = FRAME + tallest((card) => card.rows.slice(0, 3));
  page.ensure(whole <= page.fullRoom ? whole : start);

  while (cards.length > 0) {
    const parts = cards.map((card) => {
      const count = rowsThatFit(card.rows, page.room - FRAME);
      return { card, now: card.rows.slice(0, count), later: card.rows.slice(count) };
    });
    const height = FRAME + Math.max(...parts.map((part) => rowsHeight(part.now)));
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

export function cardHeight(rows: readonly Row[]): number {
  return FRAME + rowsHeight(rows);
}

export function drawCard(
  page: DocumentPage,
  card: Card,
  rows: readonly Row[],
  height: number,
): void {
  page.doc.roundedRect(card.x, page.y, card.width, height, mm(3)).fill(COLOURS.card);
  const x = card.x + PADDING;
  const heading = [{ text: card.heading, style: STYLES.heading }];
  page.text.drawAll(page.text.wrap(heading, card.width - PADDING * 2), x, page.y + PADDING);
  let y = page.y + PADDING + HEADING_HEIGHT;
  for (const row of rows) y = page.drawRow(row, x, y);
}

export type AmountContent = { label: string; amount: string; side: readonly string[] };
export type AmountSpace = { above: number; inside: number };

/** The amber box: an amount on the left, a few words about it on the right. */
export function drawAmount(
  page: DocumentPage,
  content: AmountContent,
  space: AmountSpace = { above: GAP, inside: mm(6) },
): void {
  const { doc, text } = page;
  const padding = mm(7);
  const inner = PAGE.content - padding * 2;
  const label: TextStyle = { ...STYLES.strong, size: 12, leading: 17 };
  const side = content.side.flatMap((part) =>
    text.wrap([{ text: part, style: { ...STYLES.strong, size: 13, leading: 17 } }], inner / 2),
  );
  const sideWidth = Math.max(0, ...side.map((line) => line.width));
  const amounts = [30, 26, 22, 18].map((size): TextStyle => {
    return { font: 'serif', size, leading: size * 1.1, colour: COLOURS.ink };
  });
  const amount = text.fit(content.amount, amounts, inner - sideWidth - mm(6), 34);
  const height = Math.max(label.leading + heightOf(amount), heightOf(side)) + space.inside * 2;

  page.y += space.above;
  page.ensure(height);
  doc.roundedRect(PAGE.left, page.y, PAGE.content, height, mm(3)).fill(COLOURS.amber);
  const left = PAGE.left + padding;
  const title = text.wrap([{ text: content.label, style: label }], inner);
  text.drawAll(amount, left, text.drawAll(title, left, page.y + space.inside));
  let y = page.y + (height - heightOf(side)) / 2;
  for (const line of side) {
    text.draw(line, RIGHT - padding - line.width, y);
    y += line.height;
  }
  page.y += height;
}
