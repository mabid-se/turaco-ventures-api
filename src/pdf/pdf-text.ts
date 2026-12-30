import { readFileSync } from 'node:fs';
import { toPrintable } from './printable.logic.js';

/**
 * M9-10: text for the new PDF design. It measures and wraps text into lines
 * first, and draws them later, so a page break never cuts a line. All sizes are
 * PDF points; `mm()` converts the design's millimetres.
 */

export type Doc = PDFKit.PDFDocument;

export const mm = (value: number): number => (value * 72) / 25.4;

export const COLOURS = {
  ink: '#032331',
  navy: '#053c50',
  amber: '#f9a93a',
  ocean: '#0c5d82',
  muted: '#3f545f',
  page: '#ece4d3',
  card: '#f8f3e7',
  white: '#ffffff',
} as const;

/** The website's fonts (SIL Open Font Licence, see assets/fonts). */
const FONT_FILES = {
  regular: 'Barlow-Regular.ttf',
  semibold: 'Barlow-SemiBold.ttf',
  bold: 'Barlow-Bold.ttf',
  serif: 'Fraunces-SemiBold.ttf',
} as const;
type FontName = keyof typeof FONT_FILES;

/** `leading` is the height of one line. */
export type TextStyle = { font: FontName; size: number; leading: number; colour: string };

/**
 * A piece of text in one style. `gap` is the space before it when it follows
 * another run; `whole` keeps its words together on one line; `link` opens a page.
 */
export type Run = { text: string; style: TextStyle; gap?: number; whole?: boolean; link?: string };

type Piece = { run: Run; text: string; x: number; width: number };
export type Line = { pieces: Piece[]; width: number; height: number };
/** A text in a table line; give one of the two places. */
export type Cell = { text: string; style: TextStyle; from?: number; to?: number };
/** `before` is the space in front of the word; `null` joins it to the last word. */
type Word = { run: Run; text: string; before: number | null };

/**
 * Switches off joined letters ("fi" as one shape), which some readers copy and
 * search wrongly. fontkit takes this object; pdfkit's types only know a list.
 */
const NO_JOINED_LETTERS = {
  liga: false,
  clig: false,
} as unknown as PDFKit.Mixins.OpenTypeFeatures[];

const fontBytes = new Map<FontName, Buffer>();

/** Read once; the build copies `assets/` next to this file (nest-cli.json). */
function fontFile(name: FontName): Buffer {
  const saved = fontBytes.get(name);
  if (saved !== undefined) return saved;
  const bytes = readFileSync(new URL(`./assets/fonts/${FONT_FILES[name]}`, import.meta.url));
  fontBytes.set(name, bytes);
  return bytes;
}

export class PdfText {
  private readonly widths = new Map<string, number>();

  constructor(private readonly doc: Doc) {
    for (const name of Object.keys(FONT_FILES) as FontName[]) {
      doc.registerFont(name, fontFile(name));
    }
  }

  widthOf(text: string, style: TextStyle): number {
    const key = `${style.font} ${style.size} ${text}`;
    let width = this.widths.get(key);
    if (width === undefined) {
      width = this.doc
        .font(style.font)
        .fontSize(style.size)
        .widthOfString(text, { features: NO_JOINED_LETTERS });
      this.widths.set(key, width);
    }
    return width;
  }

  /** Runs as lines no wider than `width`; a word that is too long is split. */
  wrap(runs: readonly Run[], width: number): Line[] {
    const lines: Line[] = [{ pieces: [], width: 0, height: 0 }];
    for (const word of this.words(runs)) this.place(lines, word, width);
    return lines.filter((line) => line.pieces.length > 0);
  }

  /** The largest style that fits the text in `maxLines`; the last one is used if none does. */
  fit(text: string, styles: readonly TextStyle[], width: number, maxHeight: number): Line[] {
    let lines: Line[] = [];
    for (const style of styles) {
      lines = this.wrap([{ text, style }], width);
      if (heightOf(lines) <= maxHeight) break;
    }
    return lines;
  }

  /** One line of a table: each text starts at `from`, or ends at `to`. Nothing wraps. */
  tableLine(cells: readonly Cell[]): Line {
    const result: Line = { pieces: [], width: 0, height: 0 };
    for (const { text, style, from, to } of cells) {
      const printable = toPrintable(text);
      const width = this.widthOf(printable, style);
      const x = from ?? (to ?? width) - width;
      result.pieces.push({ run: { text, style }, text: printable, x, width });
      result.width = Math.max(result.width, x + width);
      result.height = Math.max(result.height, style.leading);
    }
    return result;
  }

  draw(line: Line, x: number, top: number): void {
    for (const { run, text, x: offset, width } of line.pieces) {
      const { font, size, colour } = run.style;
      // 0.35 of the size puts the middle of the letters in the middle of the line.
      const baseline = top + line.height / 2 + size * 0.35;
      this.doc.font(font).fontSize(size).fillColor(colour);
      this.doc.text(text, x + offset, baseline, {
        lineBreak: false,
        baseline: 'alphabetic',
        features: NO_JOINED_LETTERS,
      });
      if (run.link !== undefined) {
        this.doc.link(x + offset, top, width, line.height, run.link);
      }
    }
  }

  /** Draws lines under each other and returns where the next one starts. */
  drawAll(lines: readonly Line[], x: number, top: number): number {
    let y = top;
    for (const line of lines) {
      this.draw(line, x, y);
      y += line.height;
    }
    return y;
  }

  private words(runs: readonly Run[]): Word[] {
    const words: Word[] = [];
    for (const run of runs) {
      const text = toPrintable(run.text);
      const startsWithSpace = /^\s/.test(text);
      const parts = run.whole === true ? [text.trim()] : text.trim().split(/\s+/);
      const space = this.widthOf(' ', run.style);
      parts.forEach((part, index) => {
        if (part.length === 0) return;
        const first = run.gap ?? (startsWithSpace ? space : null);
        words.push({ run, text: part, before: index === 0 ? first : space });
      });
    }
    return words;
  }

  private place(lines: Line[], word: Word, width: number): void {
    const line = lines[lines.length - 1];
    const wordWidth = this.widthOf(word.text, word.run.style);
    const before = line.pieces.length === 0 ? 0 : (word.before ?? 0);
    const mayBreak = line.pieces.length > 0 && word.before !== null;
    if (line.width + before + wordWidth <= width || (!mayBreak && wordWidth <= width)) {
      this.append(line, word, before, wordWidth);
      return;
    }
    if (mayBreak) {
      lines.push({ pieces: [], width: 0, height: 0 });
      this.place(lines, word, width);
      return;
    }
    this.placeSplit(lines, word, width);
  }

  /** A single word wider than the line goes on in pieces, so no letter is lost. */
  private placeSplit(lines: Line[], word: Word, width: number): void {
    let part = '';
    let partWidth = 0;
    for (const letter of word.text) {
      const letterWidth = this.widthOf(letter, word.run.style);
      if (part.length > 0 && partWidth + letterWidth > width) {
        this.append(lines[lines.length - 1], { ...word, text: part }, 0, partWidth);
        lines.push({ pieces: [], width: 0, height: 0 });
        part = '';
        partWidth = 0;
      }
      part += letter;
      partWidth += letterWidth;
    }
    this.append(lines[lines.length - 1], { ...word, text: part }, 0, partWidth);
  }

  private append(line: Line, word: Word, before: number, width: number): void {
    const last = line.pieces.at(-1);
    if (last !== undefined && last.run === word.run) {
      last.text += ` ${word.text}`;
      last.width += before + width;
    } else {
      line.pieces.push({ run: word.run, text: word.text, x: line.width + before, width });
    }
    line.width += before + width;
    line.height = Math.max(line.height, word.run.style.leading);
  }
}

export function heightOf(lines: readonly Line[]): number {
  return lines.reduce((sum, line) => sum + line.height, 0);
}

export function widestOf(lines: readonly Line[]): number {
  return Math.max(0, ...lines.map((line) => line.width));
}
