import { inflateSync } from 'node:zlib';
import type { Response } from 'supertest';

/**
 * Reads the text a PDF shows, for tests only (no PDF reader dependency).
 * pdfkit compresses each page's drawing commands; we inflate them and collect
 * the hex strings inside its text operators (`[<48656c6c6f> 20 <21>] TJ`).
 * A built-in font writes plain characters; an embedded font (M9-10) writes
 * glyph numbers, which its `ToUnicode` table turns back into characters.
 * One operator is roughly one printed line, so the result is a list of lines.
 */
export function pdfTextLines(pdf: Buffer): string[] {
  return pageLines(pdf).flat();
}

/** All printed text as one string, lines joined by a newline. */
export function pdfText(pdf: Buffer): string {
  return pdfTextLines(pdf).join('\n');
}

/** The text of each page as running words, in page order (M9-10). */
export function pdfPages(pdf: Buffer): string[] {
  return pageLines(pdf).map((lines) => lines.join(' ').replace(/\s+/g, ' '));
}

/** Printed shapes that stand for several letters (ligatures); they often copy wrongly. */
export function joinedLetters(pdf: Buffer): string[] {
  const glyphs = [...fontTables(pdfObjects(pdf)).values()].flat();
  return glyphs.filter((letters) => [...letters].length > 1);
}

type PdfObject = { head: string; body: Buffer | null };

function pageLines(pdf: Buffer): string[][] {
  const objects = pdfObjects(pdf);
  const fonts = fontTables(objects);
  const kids = [...objects.values()].find((object) => /\/Type \/Pages\b/.test(object.head));
  const pageIds = [...(kids?.head.match(/\/Kids \[([^\]]*)\]/)?.[1] ?? '').matchAll(/(\d+) 0 R/g)];
  return pageIds.map(([, id]) => {
    const contents = objects.get(id)?.head.match(/\/Contents (\d+) 0 R/)?.[1] ?? '';
    return streamLines(streamText(objects.get(contents)), fonts);
  });
}

function pdfObjects(pdf: Buffer): Map<string, PdfObject> {
  const objects = new Map<string, PdfObject>();
  const text = pdf.toString('latin1');
  const start = /(?:^|\n)(\d+) 0 obj\n/g;
  for (let match = start.exec(text); match !== null; match = start.exec(text)) {
    const from = match.index + match[0].length;
    const headEnd = text.indexOf('endobj', from);
    const stream = text.indexOf('stream\n', from);
    if (stream === -1 || stream > headEnd) {
      objects.set(match[1], { head: text.slice(from, headEnd), body: null });
      start.lastIndex = headEnd;
      continue;
    }
    const head = text.slice(from, stream);
    const length = Number(/\/Length (\d+)/.exec(head)?.[1] ?? 0);
    const body = pdf.subarray(stream + 7, stream + 7 + length);
    objects.set(match[1], { head, body });
    start.lastIndex = stream + 7 + length;
  }
  return objects;
}

function streamText(object: PdfObject | undefined): string {
  if (object === undefined || object.body === null) return '';
  return object.head.includes('/FlateDecode')
    ? inflateSync(object.body).toString('latin1')
    : object.body.toString('latin1');
}

/** Font name on the page (`F1`) to its glyph table; a built-in font has none. */
function fontTables(objects: Map<string, PdfObject>): Map<string, string[]> {
  const tables = new Map<string, string[]>();
  for (const { head } of objects.values()) {
    for (const [, name, id] of head.matchAll(/\/(F\d+) (\d+) 0 R/g)) {
      const unicodeId = objects.get(id)?.head.match(/\/ToUnicode (\d+) 0 R/)?.[1];
      if (unicodeId === undefined || tables.has(name)) continue;
      const map = streamText(objects.get(unicodeId));
      const ranges = [...map.matchAll(/> \[(.*)\]/g)].map((range) => range[1]).join(' ');
      const glyphs = [...ranges.matchAll(/<([0-9a-fA-F ]*)>/g)].map(([, codes]) =>
        Buffer.from(codes.replace(/ /g, ''), 'hex').swap16().toString('utf16le'),
      );
      tables.set(name, glyphs);
    }
  }
  return tables;
}

function streamLines(stream: string, fonts: Map<string, string[]>): string[] {
  const lines: string[] = [];
  let glyphs: string[] | undefined;
  for (const match of stream.matchAll(/\/(F\d+) [\d.]+ Tf|\[([^\]]*)\]\s*TJ/g)) {
    if (match[1] !== undefined) {
      glyphs = fonts.get(match[1]);
      continue;
    }
    const hex = [...match[2].matchAll(/<([0-9a-fA-F]*)>/g)].map((part) => part[1]).join('');
    lines.push(
      glyphs === undefined
        ? Buffer.from(hex, 'hex').toString('latin1')
        : (hex.match(/.{4}/g) ?? []).map((id) => glyphs?.[parseInt(id, 16)] ?? '?').join(''),
    );
  }
  return lines;
}

/** Supertest parser that keeps a binary body as a Buffer. */
export function binaryParser(
  response: Response,
  callback: (error: Error | null, body: Buffer) => void,
): void {
  const chunks: Buffer[] = [];
  response.on('data', (chunk: Buffer) => chunks.push(chunk));
  response.on('end', () => callback(null, Buffer.concat(chunks)));
}
