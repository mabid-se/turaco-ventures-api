import { describe, expect, it } from 'vitest';
import { isValidSlug, pickFreeSlug, slugify } from './slug.logic.js';

describe('destination slug rules', () => {
  it('slugify lowercases, removes accents and joins words with single hyphens', () => {
    expect(slugify('Naran & Kaghan')).toBe('naran-kaghan');
    expect(slugify('Dēosai Plains')).toBe('deosai-plains');
    expect(slugify('  SWAT---Valley  ')).toBe('swat-valley');
  });

  it('slugify trims to 80 characters without a trailing hyphen', () => {
    expect(slugify(`${'a'.repeat(79)} b`)).toBe('a'.repeat(79));
  });

  it('slugify returns empty text for a name with no letters or digits', () => {
    expect(slugify('!!!')).toBe('');
  });

  it('pickFreeSlug returns the base, else the lowest free number', () => {
    expect(pickFreeSlug('skardu', [])).toBe('skardu');
    expect(pickFreeSlug('skardu', ['skardu', 'skardu-3'])).toBe('skardu-2');
    expect(pickFreeSlug('skardu', ['skardu', 'skardu-2'])).toBe('skardu-3');
  });

  it('isValidSlug accepts lowercase words and refuses everything outside the slug form', () => {
    for (const slug of ['hunza-valley', 'naran2', 'a', 'a'.repeat(80)]) {
      expect(isValidSlug(slug)).toBe(true);
    }
    for (const slug of ['Hunza', '-hunza', 'hunza-', 'two--words', 'space here', 'a'.repeat(81)]) {
      expect(isValidSlug(slug)).toBe(false);
    }
  });
});
