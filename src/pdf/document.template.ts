import PDFDocument from 'pdfkit';
import { drawFooters } from './document-footer.js';
import { DocumentPage, type DocumentView } from './document-page.js';
import { PdfText, type Doc } from './pdf-text.js';

/**
 * Makes one PDF: `draw` fills the pages, starting on an empty first one. Every
 * footer is drawn last, because "Page 1 of 4" needs the number of pages.
 */
export function renderDocument<View extends DocumentView>(
  view: View,
  draw: (page: DocumentPage<View>) => void,
): Promise<Buffer> {
  const doc = new PDFDocument({
    autoFirstPage: false,
    bufferPages: true,
    lang: 'en',
    info: { Title: `${view.title} (${view.number})`, Author: view.company.name },
  });
  const done = collect(doc);
  const page = new DocumentPage(doc, new PdfText(doc), view);
  page.start();
  draw(page);
  drawFooters(page);
  doc.end();
  return done;
}

/** Resolves with the whole file once `doc.end()` has been called. */
function collect(doc: Doc): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
}
