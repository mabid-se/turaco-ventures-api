import { marked } from 'marked';
import sanitizeHtml from 'sanitize-html';

/**
 * Rich text (spec M7-11): the long description fields hold HTML from the web's editor. Every value is cleaned
 * against one allow-list before it is stored, so only safe markup is ever served. Pure: no Nest, no I/O.
 */

/** Photos inside one text (AC-3). */
export const MAX_TEXT_PHOTOS = 10;

/** The four fields' limits (spec table): readable characters, and the stored HTML as a whole. */
export const RICH_TEXT_LIMITS = {
  description: { textMax: 10_000, htmlMax: 60_000 },
  vehicleDescription: { textMax: 1_000, htmlMax: 6_000 },
  dayDetails: { textMax: 5_000, htmlMax: 30_000 },
} as const;

const ALIGN = ['text-left', 'text-center', 'text-right', 'text-justify'];
// Text colors readable on a card in light and dark (DESIGN.md contrast table): Ocean, Pine, Chilli, Muted.
export const TEXT_COLORS = [
  'text-info',
  'text-success',
  'text-destructive',
  'text-muted-foreground',
];
// Highlights keep the ink text: Amber, Pine, Ocean, Glacier.
export const HIGHLIGHTS = ['bg-primary/30', 'bg-success/20', 'bg-info/20', 'bg-accent'];

// Blocks, then marks, then tables and photos.
const TAGS = [
  'p',
  'h2',
  'h3',
  'blockquote',
  'hr',
  'ul',
  'ol',
  'li',
  'br',
  'strong',
  'em',
  'u',
  's',
  'a',
  'span',
  'mark',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'img',
];

const RULES: sanitizeHtml.IOptions = {
  allowedTags: TAGS,
  allowedAttributes: {
    a: ['href', 'target', 'rel'],
    img: ['src', 'alt'],
    th: ['colspan', 'rowspan'],
    td: ['colspan', 'rowspan'],
  },
  allowedClasses: { p: ALIGN, h2: ALIGN, h3: ALIGN, span: TEXT_COLORS, mark: HIGHLIGHTS },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  // Photos only from an https address, as the photo galleries (AC-3).
  allowedSchemesByTag: { img: ['https'] },
  allowProtocolRelative: false,
  disallowedTagsMode: 'discard',
  transformTags: {
    h1: 'h2',
    h4: 'h3',
    h5: 'h3',
    h6: 'h3',
    b: 'strong',
    i: 'em',
    strike: 's',
    a: (tagName, attribs) => ({
      tagName,
      attribs: { ...attribs, target: '_blank', rel: 'noopener noreferrer' },
    }),
  },
  // A photo whose address was refused goes as a whole.
  exclusiveFilter: (frame) => frame.tag === 'img' && !frame.attribs.src,
};

const TEXT_ONLY: sanitizeHtml.IOptions = { allowedTags: [], allowedAttributes: {} };

const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&nbsp;': ' ',
};

const tagCount = (html: string) => (html.match(/<[a-z][^>]*>/gi) ?? []).length;

/** The text a reader sees, without tags. */
const readableText = (html: string) =>
  sanitizeHtml(html, TEXT_ONLY).replace(
    /&(amp|lt|gt|quot|#39|nbsp);/g,
    (entity) => ENTITIES[entity] ?? entity,
  );

/** How many characters a reader sees: the text limit counts these (AC-5). */
export const readableLength = (html: string): number => readableText(html).length;

/** How many photos the text holds (AC-3). */
export const countImages = (html: string): number => (html.match(/<img\b/gi) ?? []).length;

/**
 * Cleans a value against the allow-list (AC-1 to AC-4). `removed` counts what went, for the log line; markup with no
 * text and no photo answers '' (AC-8).
 */
export function cleanRichText(input: string): { html: string; removed: number } {
  // sanitize-html writes `<br />`; the editor writes `<br>`, so stored values keep one form.
  const html = sanitizeHtml(input, RULES).replace(/\s*\/>/g, '>');
  const isEmpty = readableText(html).trim().length === 0 && countImages(html) === 0;
  const dropped = Math.max(tagCount(input) - tagCount(html), 0);
  const removed = dropped === 0 && html !== input.trim() ? 1 : dropped;
  return { html: isEmpty ? '' : html, removed: html === input ? 0 : removed };
}

/** A value already saved as HTML (from the editor or an earlier conversion), so the conversion leaves it. */
export const isRichTextHtml = (value: string): boolean =>
  /^\s*<(p|h[1-6]|ul|ol|blockquote|table|hr|img)\b/i.test(value);

/** Turns a Markdown or plain-text value from the old editor into clean HTML (AC-7). */
export function markdownToHtml(markdown: string): string {
  const html = marked.parse(markdown, { async: false, gfm: true, breaks: false });
  return cleanRichText(html.replace(/>\s*\n\s*</g, '><').trim()).html;
}

/**
 * The one-time conversion of a saved value (AC-7): the new HTML, or null when there is nothing to change (empty, or
 * already HTML), so a second run writes nothing.
 */
export function convertRichTextValue(value: string): string | null {
  if (value.trim().length === 0 || isRichTextHtml(value)) return null;
  return markdownToHtml(value);
}
