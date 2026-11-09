import {
  addDaysToDateOnly,
  buildPlaceholderImageUrl,
  buildPlaceholderImages,
  buildRateWindow,
  buildSeasonMonths,
  isValidStarterImageCount,
} from './starter-content.logic.js';

describe('starter content logic', () => {
  describe('addDaysToDateOnly', () => {
    it('moves across a month and year boundary', () => {
      expect(addDaysToDateOnly('2026-12-31', 1)).toBe('2027-01-01');
    });

    it('handles a leap day', () => {
      expect(addDaysToDateOnly('2028-02-28', 1)).toBe('2028-02-29');
    });

    it('moves backwards', () => {
      expect(addDaysToDateOnly('2026-03-01', -1)).toBe('2026-02-28');
    });
  });

  describe('buildRateWindow', () => {
    it('starts before today and ends after it', () => {
      const window = buildRateWindow('2026-11-08');

      expect(window.validFrom).toBe('2026-10-09');
      expect(window.validTo).toBe('2027-11-08');
      expect(window.validFrom < '2026-11-08').toBe(true);
      expect(window.validTo > '2026-11-08').toBe(true);
    });
  });

  describe('buildPlaceholderImages', () => {
    it('returns ordered, unique, temporary urls', () => {
      const images = buildPlaceholderImages('hotel-serena-hunza', 4);

      expect(images).toHaveLength(4);
      expect(images.map((image) => image.sortOrder)).toEqual([1, 2, 3, 4]);
      expect(new Set(images.map((image) => image.url)).size).toBe(4);
      expect(images.every((image) => image.url.startsWith('https://'))).toBe(true);
    });

    it('adds a caption from the label when one is given', () => {
      const images = buildPlaceholderImages('hotel-serena-hunza', 2, 'Serena Hotel');

      expect(images.map((image) => image.caption)).toEqual([
        'Serena Hotel photo 1',
        'Serena Hotel photo 2',
      ]);
    });
  });

  describe('buildSeasonMonths', () => {
    it('returns twelve values with the best months marked', () => {
      const months = buildSeasonMonths([4, 5, 6]);

      expect(months).toHaveLength(12);
      expect(months[3]).toBe('best');
      expect(months[4]).toBe('best');
      expect(months[5]).toBe('best');
      expect(months[0]).toBe('possible');
      expect(months[11]).toBe('possible');
    });

    it('returns all possible when no month is given', () => {
      expect(buildSeasonMonths([])).toEqual(Array(12).fill('possible'));
    });
  });

  describe('isValidStarterImageCount', () => {
    it('accepts the 3-6 carousel range', () => {
      expect(isValidStarterImageCount(3)).toBe(true);
      expect(isValidStarterImageCount(6)).toBe(true);
    });

    it('rejects counts outside the range', () => {
      expect(isValidStarterImageCount(2)).toBe(false);
      expect(isValidStarterImageCount(7)).toBe(false);
    });
  });

  it('builds one stable placeholder url', () => {
    expect(buildPlaceholderImageUrl('attraction-hunza-baltit-fort')).toBe(
      'https://picsum.photos/seed/attraction-hunza-baltit-fort-1/1200/800',
    );
  });
});
