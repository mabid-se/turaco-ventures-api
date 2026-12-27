/**
 * M9-10: a trip day's formatted text (clean HTML, spec M7-11) as the plain text
 * a quotation keeps. Pure. List items become "- " or "1. " lines, a table row
 * one line, and photos are left out.
 */

const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&nbsp;': ' ',
};

const BLOCKS = new Set(['p', 'h2', 'h3', 'blockquote', 'br', 'hr', 'table', 'tr']);

function decode(text: string): string {
  return text.replace(/&(?:amp|lt|gt|quot|#39|nbsp);/g, (entity) => ENTITIES[entity]);
}

/** Collects lines while the tags go by. */
class PlainTextWriter {
  private readonly lines: string[] = [];
  /** Open lists: `null` for bullets, the last number for a numbered list. */
  private readonly lists: Array<number | null> = [];
  private marker = '';
  private line = '';
  private cells = 0;

  text(value: string): void {
    this.line += decode(value);
  }

  tag(name: string, isClosing: boolean): void {
    if (name === 'td' || name === 'th') {
      if (!isClosing) this.startCell();
    } else if (name === 'ul' || name === 'ol') {
      this.changeList(name, isClosing);
    } else if (name === 'li') {
      this.changeItem(isClosing);
    } else if (BLOCKS.has(name)) {
      this.endBlock(name);
    }
  }

  finish(): string {
    this.endLine();
    return this.lines.join('\n');
  }

  private startCell(): void {
    if (this.cells > 0) this.line += ' | ';
    this.cells += 1;
  }

  private changeList(name: 'ul' | 'ol', isClosing: boolean): void {
    this.endLine();
    if (isClosing) this.lists.pop();
    else this.lists.push(name === 'ol' ? 0 : null);
  }

  private changeItem(isClosing: boolean): void {
    this.endLine();
    this.marker = isClosing ? '' : this.nextMarker();
  }

  private nextMarker(): string {
    const last = this.lists.at(-1);
    if (typeof last !== 'number') return '- ';
    this.lists[this.lists.length - 1] = last + 1;
    return `${last + 1}. `;
  }

  private endBlock(name: string): void {
    if (name === 'tr') this.cells = 0;
    // A paragraph inside a table cell stays on the row's line.
    if (this.cells > 0) this.line += ' ';
    else this.endLine();
  }

  /** An empty line is dropped, but a marker waits for its text (`<li><p>`). */
  private endLine(): void {
    const line = this.line.replace(/\s+/g, ' ').trim();
    this.line = '';
    if (line.length === 0) return;
    this.lines.push(`${this.marker}${line}`);
    this.marker = '';
  }
}

export function htmlToPlainText(html: string): string {
  if (!/<[a-z][^>]*>/i.test(html)) return decode(html).trim();
  const writer = new PlainTextWriter();
  for (const part of html.split(/(<[^>]*>)/)) {
    const tag = /^<(\/?)([a-z][a-z0-9]*)/i.exec(part);
    if (tag === null) writer.text(part);
    else writer.tag(tag[2].toLowerCase(), tag[1] === '/');
  }
  return writer.finish();
}
