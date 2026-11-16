/** Pure helpers for generating, validating and reserving URL slugs. */

const MAX_SLUG_LENGTH = 80;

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

export function pickFreeSlug(base: string, takenSlugs: readonly string[]): string {
  const taken = new Set(takenSlugs);
  if (!taken.has(base)) return base;

  for (let suffix = 2; ; suffix += 1) {
    const ending = `-${String(suffix)}`;
    const candidate = `${base.slice(0, MAX_SLUG_LENGTH - ending.length).replace(/-+$/g, '')}${ending}`;
    if (!taken.has(candidate)) return candidate;
  }
}
