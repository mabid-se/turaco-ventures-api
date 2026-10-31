import { buildPaginationMeta, pickCoverImageUrl } from './public-destinations.logic.js';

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
});
