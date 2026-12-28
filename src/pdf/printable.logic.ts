/**
 * M9-10: the PDF fonts hold the Latin letters of the website's fonts. Common
 * characters outside them are swapped or left out, because a font prints an
 * empty box for a character it does not have. Pure.
 */

const ARROWS = /[\u2190-\u2193\u21D2\u2794\u279C\u279D\u279E\u27A1]\uFE0F?/gu;
/** Emoji; the copyright and trademark signs are in the fonts. */
const EMOJI = /(?![©®™])\p{Extended_Pictographic}|\p{Regional_Indicator}|\p{Emoji_Modifier}/gu;
const EMOJI_JOINERS = /\u200D|\uFE0F/g;
/** Latin letters with marks that the fonts leave out (ı, Œ and œ are in them). */
const RARE_LATIN = /[\u0100-\u0130\u0132-\u0151\u0154-\u024F\u1E00-\u1EFF]/g;

export function toPrintable(text: string): string {
  return text
    .normalize('NFC')
    .replace(ARROWS, '-')
    .replace(EMOJI, '')
    .replace(EMOJI_JOINERS, '')
    .replace(RARE_LATIN, (letter) => letter.normalize('NFD').replace(/\p{M}/gu, ''));
}
