import {
  buildPaginationMeta,
  deriveBestSeason,
  normalizeSeasonMonths,
  pickCoverImageUrl,
} from './public-destinations.logic.js';

describe('public destinations logic', () => {
  describe('pickCoverImageUrl', () => {
    it('returns the url of the image with the lowest sort order', () => {
      const url = pickCoverImageUrl([
        { url: 'https://cdn.example.com/second.jpg', sortOrder: 2 },
        { url: 'https://cdn.example.com/first.jpg', sortOrder: 1 },
      ]);

      expect(url).toBe('https://cdn.example.com/first.jpg');
    });

    it('returns null when the destination has no images', () => {
      expect(pickCoverImageUrl([])).toBeNull();
    });

    it('keeps the first image when two images share the lowest sort order', () => {
      const url = pickCoverImageUrl([
        { url: 'https://cdn.example.com/a.jpg', sortOrder: 0 },
        { url: 'https://cdn.example.com/b.jpg', sortOrder: 0 },
      ]);

      expect(url).toBe('https://cdn.example.com/a.jpg');
    });

    it('does not mutate the input array', () => {
      const images = [
        { url: 'https://cdn.example.com/second.jpg', sortOrder: 2 },
        { url: 'https://cdn.example.com/first.jpg', sortOrder: 1 },
      ];

      pickCoverImageUrl(images);

      expect(images.map((image) => image.sortOrder)).toEqual([2, 1]);
    });
  });

  describe('buildPaginationMeta', () => {
    it('returns the page, page size and total from the request', () => {
      expect(buildPaginationMeta({ page: 2, pageSize: 10, total: 25 })).toEqual({
        page: 2,
        pageSize: 10,
        total: 25,
      });
    });

    it('returns zero total for an empty result', () => {
      expect(buildPaginationMeta({ page: 1, pageSize: 20, total: 0 })).toEqual({
        page: 1,
        pageSize: 20,
        total: 0,
      });
    });
  });

  describe('normalizeSeasonMonths', () => {
    it('keeps twelve values as they are', () => {
      const months = normalizeSeasonMonths(Array.from({ length: 12 }, () => 'best' as const));

      expect(months).toHaveLength(12);
      expect(months.every((month) => month === 'best')).toBe(true);
    });

    it('falls back to all possible when the stored list has the wrong length', () => {
      expect(normalizeSeasonMonths(['best', 'best'])).toEqual(Array(12).fill('possible'));
    });
  });

  describe('deriveBestSeason', () => {
    function monthsWith(best: readonly number[]): Array<'best' | 'possible' | 'closed'> {
      return Array.from({ length: 12 }, (_, index) =>
        best.includes(index + 1) ? ('best' as const) : ('possible' as const),
      );
    }

    it('builds a short range from consecutive best months', () => {
      expect(deriveBestSeason(monthsWith([4, 5, 6, 7, 8, 9]))).toBe('Apr–Sep');
    });

    it('returns null when no month is best', () => {
      expect(deriveBestSeason(monthsWith([]))).toBeNull();
    });

    it('returns the full year when every month is best', () => {
      expect(deriveBestSeason(monthsWith([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]))).toBe('Jan–Dec');
    });

    it('wraps a season that crosses the new year', () => {
      expect(deriveBestSeason(monthsWith([11, 12, 1, 2]))).toBe('Nov–Feb');
    });

    it('joins separate ranges and single months', () => {
      expect(deriveBestSeason(monthsWith([3, 4, 7]))).toBe('Mar–Apr, Jul');
    });
  });
});
