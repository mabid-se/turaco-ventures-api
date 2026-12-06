import { describe, expect, it } from 'vitest';
import { cleanAttractionInputs } from './attractions.logic.js';

describe('destination attraction input rules', () => {
  it('trims text and keeps an absent image as null', () => {
    expect(cleanAttractionInputs([{ name: ' Altit Fort ', description: ' Old fort ' }])).toEqual({
      ok: true,
      data: [{ name: 'Altit Fort', description: 'Old fort', imageUrl: null }],
    });
  });

  it('reports an empty name and a non-HTTPS image on their rows', () => {
    const result = cleanAttractionInputs([
      { name: ' ', description: 'Description', imageUrl: 'http://example.com/image.jpg' },
    ]);
    expect(result.ok).toBe(false);
    expect(result.ok ? [] : result.issues.map((issue) => issue.field)).toEqual([
      'attractions.0.name',
      'attractions.0.imageUrl',
    ]);
  });

  it('reports a too-long description and a too-long image address', () => {
    const result = cleanAttractionInputs([
      { name: 'Altit Fort', description: 'Old fort' },
      {
        name: 'Baltit Fort',
        description: 'd'.repeat(1001),
        imageUrl: `https://example.com/${'a'.repeat(2048)}.jpg`,
      },
    ]);

    expect(result).toEqual({
      ok: false,
      issues: [
        {
          field: 'attractions.1.description',
          message: 'description must be 1 to 1000 characters',
        },
        { field: 'attractions.1.imageUrl', message: 'imageUrl must be at most 2048 characters' },
      ],
    });
  });

  it('keeps a valid https image address', () => {
    expect(
      cleanAttractionInputs([
        { name: 'Altit Fort', description: 'Old fort', imageUrl: ' https://example.com/a.jpg ' },
      ]),
    ).toEqual({
      ok: true,
      data: [
        { name: 'Altit Fort', description: 'Old fort', imageUrl: 'https://example.com/a.jpg' },
      ],
    });
  });
});
