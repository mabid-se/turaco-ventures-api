import { applyDecorators, Logger } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsString, MinLength, ValidateBy } from 'class-validator';
import {
  cleanRichText,
  countImages,
  MAX_TEXT_PHOTOS,
  readableLength,
  RICH_TEXT_LIMITS,
} from './rich-text.logic.js';

export { RICH_TEXT_LIMITS };

type RichTextRule = { label: string; textMax: number; htmlMax: number; required: boolean };

const logger = new Logger('RichText');
const count = new Intl.NumberFormat('en-US');

/** Cleans a sent value; a log line says how much markup went, never the text itself. */
function clean(value: unknown, field: string): unknown {
  if (typeof value !== 'string') return value;
  const { html, removed } = cleanRichText(value);
  if (removed > 0) logger.log(`Cleaned ${field}: ${removed} removed`);
  return html;
}

/**
 * A long text saved as HTML (spec M7-11): cleaned before validation, so the limits apply to what is stored (AC-5);
 * at most 10 photos (AC-3); a required field holding only empty markup is refused (AC-8).
 */
export function RichText({ label, textMax, htmlMax, required }: RichTextRule): PropertyDecorator {
  const tooLong = `${label} is too long (${count.format(textMax)} characters at most)`;
  const fits = (value: unknown) =>
    typeof value !== 'string' || (readableLength(value) <= textMax && value.length <= htmlMax);
  const fewPhotos = (value: unknown) =>
    typeof value !== 'string' || countImages(value) <= MAX_TEXT_PHOTOS;
  return applyDecorators(
    Transform(({ value, key }) => clean(value, key)),
    IsString(),
    ...(required ? [MinLength(1, { message: `Enter the ${label.toLowerCase()}` })] : []),
    ValidateBy({
      name: 'richTextLength',
      validator: { validate: fits, defaultMessage: () => tooLong },
    }),
    ValidateBy({
      name: 'richTextPhotos',
      validator: {
        validate: fewPhotos,
        defaultMessage: () => `${label} has too many photos (${MAX_TEXT_PHOTOS} at most)`,
      },
    }),
  );
}

/** What the OpenAPI document says about a rich text field. */
export const richTextDoc = (textMax: number, htmlMax: number) => ({
  maxLength: htmlMax,
  description: `HTML from the editor, cleaned on save (spec M7-11): at most ${count.format(textMax)} readable characters and ${MAX_TEXT_PHOTOS} photos`,
});
