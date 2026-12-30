import { describe, expect, it } from 'vitest';
import {
  isReservedSlug,
  isValidSlug,
  pickFreeSlug,
  slugify,
  slugOrWord,
  slugSearchPrefix,
} from './slug.logic.js';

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

  it('M9-02 AC-9 a reserved word always gets a number', () => {
    expect(isReservedSlug('new')).toBe(true);
    expect(isReservedSlug('creators')).toBe(true);
    expect(isReservedSlug('new-valley')).toBe(false);
    expect(pickFreeSlug('new', [])).toBe('new-2');
    expect(pickFreeSlug('creators', ['creators-2'])).toBe('creators-3');
  });

  it('M9-02 a name without English letters or numbers falls back to a word', () => {
    expect(slugOrWord('Pine Park Shogran', 'hotel')).toBe('pine-park-shogran');
    expect(slugOrWord('ہوٹل', 'hotel')).toBe('hotel');
  });

  it('M9-02 the search prefix also finds numbered slugs of a full-length name', () => {
    const base = 'a'.repeat(80);
    const second = pickFreeSlug(base, [base]);
    expect(second).toBe(`${'a'.repeat(78)}-2`);
    expect(second.startsWith(slugSearchPrefix(base))).toBe(true);
    expect(slugSearchPrefix('hunza')).toBe('hunza');
  });
});
