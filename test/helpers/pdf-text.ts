import { inflateSync } from 'node:zlib';
import type { Response } from 'supertest';

/**
 * Reads the text a PDF shows, for tests only (no PDF reader dependency).
 * pdfkit compresses each page's drawing commands; we inflate every stream and
 * collect the hex strings inside its text operators (`[<48656c6c6f> 20 <21>] TJ`).
 * One operator is roughly one printed line, so the result is a list of lines.
 */
export function pdfTextLines(pdf: Buffer): string[] {
  const lines: string[] = [];
  for (const stream of pdfStreams(pdf)) {
    for (const match of stream.matchAll(/\[([^\]]*)\]\s*TJ/g)) {
      const hexParts = [...match[1].matchAll(/<([0-9a-fA-F]*)>/g)].map((part) => part[1]);
      lines.push(Buffer.from(hexParts.join(''), 'hex').toString('latin1'));
    }
  }
  return lines;
}

/** All printed text as one string, lines joined by a newline. */
export function pdfText(pdf: Buffer): string {
  return pdfTextLines(pdf).join('\n');
}

function pdfStreams(pdf: Buffer): string[] {
  const streams: string[] = [];
  let from = 0;
  for (;;) {
    const start = pdf.indexOf('stream', from, 'latin1');
    if (start === -1) return streams;
    const bodyStart = pdf[start + 6] === 0x0d ? start + 8 : start + 7;
    const end = pdf.indexOf('endstream', bodyStart, 'latin1');
    if (end === -1) return streams;
    streams.push(inflateOrRaw(pdf.subarray(bodyStart, end)));
    from = end + 9;
  }
}

function inflateOrRaw(body: Buffer): string {
  try {
    return inflateSync(body).toString('latin1');
  } catch {
    // Not a compressed stream (or an image): keep the raw bytes.
    return body.toString('latin1');
  }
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
