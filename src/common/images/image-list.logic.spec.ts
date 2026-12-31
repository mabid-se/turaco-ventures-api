import { describe, expect, it } from 'vitest';
import {
  cleanImageInput,
  cleanImageList,
  findDuplicateImageUrls,
  isHttpsUrl,
} from './image-list.logic.js';

describe('image list rules', () => {
  it('trims captions and turns empty ones into null', () => {
    expect(
      cleanImageInput({ url: '  https://images.example.com/a.jpg  ', caption: ' sunrise ' }),
    ).toEqual({
      ok: true,
      value: { url: 'https://images.example.com/a.jpg', caption: 'sunrise' },
    });
    expect(cleanImageInput({ url: 'https://images.example.com/a.jpg', caption: '   ' })).toEqual({
      ok: true,
      value: { url: 'https://images.example.com/a.jpg', caption: null },
    });
  });

  it('refuses non-https addresses', () => {
    expect(cleanImageInput({ url: 'http://images.example.com/a.jpg', caption: null })).toEqual({
      ok: false,
      issue: { field: 'url', message: 'Use an https:// image address' },
    });
  });

  it('finds duplicate URLs on the later row', () => {
    expect(
      findDuplicateImageUrls([
        { url: 'https://images.example.com/a.jpg' },
        { url: 'https://images.example.com/b.jpg' },
        { url: 'https://images.example.com/a.jpg' },
      ]),
    ).toEqual([{ field: 'images.2.url', message: 'This image is already in the list' }]);
  });

  it('cleans a whole list, keeps ids and reports bad rows and duplicates by position', () => {
    expect(
      cleanImageList([
        { id: 'b', url: ' https://images.example.com/b.jpg ', caption: '' },
        { url: 'https://images.example.com/c.jpg', caption: ' bazaar ' },
      ]),
    ).toEqual({
      ok: true,
      data: [
        { id: 'b', url: 'https://images.example.com/b.jpg', caption: null },
        { url: 'https://images.example.com/c.jpg', caption: 'bazaar' },
      ],
    });
    expect(
      cleanImageList([
        { url: 'ftp://images.example.com/a.jpg' },
        { url: 'https://images.example.com/b.jpg' },
        { url: 'https://images.example.com/b.jpg' },
      ]),
    ).toEqual({
      ok: false,
      issues: [
        { field: 'images.0.url', message: 'Use an https:// image address' },
        { field: 'images.2.url', message: 'This image is already in the list' },
      ],
    });
  });

  it('refuses a video in a photo list (M9-04 AC-10)', () => {
    for (const url of ['https://i.example.com/a.mp4', 'https://i.example.com/A.MP4?x=1']) {
      expect(cleanImageInput({ url })).toEqual({
        ok: false,
        issue: { field: 'url', message: 'Choose a photo, not a video' },
      });
    }
  });

  it('isHttpsUrl accepts only https addresses with a host', () => {
    expect(isHttpsUrl('https://images.example.com/a.jpg')).toBe(true);
    expect(isHttpsUrl('http://images.example.com/a.jpg')).toBe(false);
    expect(isHttpsUrl('not a url')).toBe(false);
  });
});
