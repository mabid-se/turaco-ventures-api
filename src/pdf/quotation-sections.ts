import { bullets, drawAmount, drawCards } from './document-sections.js';
import { COLOURS, heightOf, mm, type Run, type TextStyle } from './pdf-text.js';
import { PAGE, STYLES, type DocumentPage } from './document-page.js';
import type { QuotationPdfView } from '../quotations/quotation-pdf.logic.js';

/** M9-10, design D: the quotation's text around the days, down to the closing words. */

type QuotationPage = DocumentPage<QuotationPdfView>;

export function drawWelcome(page: QuotationPage): void {
  const lines = page.text.wrap([{ text: page.view.welcome, style: STYLES.body }], PAGE.content);
  page.y = page.text.drawAll(lines, PAGE.left, page.y);
}

export function drawLists(page: QuotationPage): void {
  const { included, excluded } = page.view;
  const lists = [
    { heading: 'Included', texts: included },
    { heading: 'Not included', texts: excluded },
  ].filter((list) => list.texts.length > 0);
  drawCards(
    page,
    lists.map(({ heading, texts }) => ({ heading, rows: bullets(page, texts) })),
  );
}

export function drawTotal(page: QuotationPage): void {
  const { total, totalFor } = page.view;
  drawAmount(page, { label: 'Total price', amount: total, side: totalFor });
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
