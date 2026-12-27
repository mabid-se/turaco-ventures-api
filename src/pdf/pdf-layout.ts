import { readFileSync } from 'node:fs';
import type { CompanyDetails } from '../common/company/company.constants.js';

/**
 * Layout pieces of the receipt (M6-04); the quotation only uses `collect` since M9-10:
 * page size, colours, the logo and company header, and collecting the bytes.
 * Helvetica is built into PDF readers, so no font file ships.
 */

export type Doc = PDFKit.PDFDocument;

export const MARGIN = 50;
export const PAGE_WIDTH = 595.28; // A4
export const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
export const BRAND = '#1f5f4a';
export const MUTED = '#555555';

let logo: Buffer | undefined;

/** Read once; the build copies `assets/` next to this file (nest-cli.json). */
function logoImage(): Buffer {
  logo ??= readFileSync(new URL('./assets/logo.png', import.meta.url));
  return logo;
}

/** Resolves with the whole file once `doc.end()` has been called. */
export function collect(doc: Doc): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
}

/** The logo on the left, the company's details on the right. */
export function drawCompanyHeader(doc: Doc, company: Readonly<CompanyDetails>): void {
  const top = MARGIN;
  doc.image(logoImage(), MARGIN, top, { fit: [80, 70] });

  const right = { width: CONTENT_WIDTH - 100, align: 'right' as const };
  doc.font('Helvetica-Bold').fontSize(14).fillColor(BRAND);
  doc.text(company.name, MARGIN + 100, top, right);
  doc.font('Helvetica').fontSize(9).fillColor(MUTED);
  doc.text(`Phone: ${company.phone}`, right);
  doc.text(`WhatsApp: ${company.whatsapp}`, right);
  doc.text(company.email, right);
  doc.text(company.address, right);

  doc.y = Math.max(doc.y, top + 70) + 20;
}
