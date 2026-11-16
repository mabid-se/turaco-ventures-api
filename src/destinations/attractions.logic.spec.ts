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
});
