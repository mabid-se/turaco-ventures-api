/** Pure helpers for generating, validating and reserving URL slugs. */

const MAX_SLUG_LENGTH = 80;
/** Room left for an ending such as `-2` (M9-02). */
const SUFFIX_ROOM = 10;
/** `/admin/hotels/new` is a page and `/admin/hotels/creators` a route (M9-02 AC-9). */
const RESERVED_SLUGS: readonly string[] = ['new', 'creators'];

export const RESERVED_SLUG_MESSAGE = 'This word is reserved. Choose another slug';

export function slugify(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/g, '');
}

export function isValidSlug(value: string): boolean {
  return (
    value.length >= 1 && value.length <= MAX_SLUG_LENGTH && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)
  );
}

export function isReservedSlug(value: string): boolean {
  return RESERVED_SLUGS.includes(value);
}

/** The name as a slug, or the word for a name without English letters or numbers. */
export function slugOrWord(name: string, word: string): string {
  return slugify(name) || word;
}

/** What every slug `pickFreeSlug` can make from this base starts with. */
export function slugSearchPrefix(base: string): string {
  return base.slice(0, MAX_SLUG_LENGTH - SUFFIX_ROOM);
}

/** The base, else the lowest free number; a reserved word always gets a number. */
export function pickFreeSlug(base: string, takenSlugs: readonly string[]): string {
  const taken = new Set([...RESERVED_SLUGS, ...takenSlugs]);
  if (!taken.has(base)) return base;

  for (let suffix = 2; ; suffix += 1) {
    const ending = `-${String(suffix)}`;
    const candidate = `${base.slice(0, MAX_SLUG_LENGTH - ending.length).replace(/-+$/g, '')}${ending}`;
    if (!taken.has(candidate)) return candidate;
  }
}
