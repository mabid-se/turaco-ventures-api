import { planModeration } from './review-moderation.logic.js';

const NOW = new Date('2026-12-03T10:00:00Z');

describe('M5-08 moderation rules', () => {
  it('AC-2 publish from pending or rejected', () => {
    expect(
      planModeration({ status: 'pending', isFeatured: false }, { status: 'published' }, NOW),
    ).toEqual({
      ok: true,
      data: { status: 'published', publishedAt: NOW, rejectionReason: null },
    });
    expect(
      planModeration({ status: 'rejected', isFeatured: false }, { status: 'published' }, NOW).ok,
    ).toBe(true);
    expect(
      planModeration({ status: 'published', isFeatured: false }, { status: 'published' }, NOW),
    ).toEqual({
      ok: false,
      status: 409,
      message: 'This review is already published',
    });
  });

  it('AC-3 reject needs a reason and unfeatures', () => {
    expect(
      planModeration(
        { status: 'published', isFeatured: true },
        { status: 'rejected', rejectionReason: '  Contains a phone number ' },
        NOW,
      ),
    ).toEqual({
      ok: true,
      data: {
        status: 'rejected',
        rejectionReason: 'Contains a phone number',
        isFeatured: false,
        publishedAt: null,
      },
    });
    expect(
      planModeration({ status: 'pending', isFeatured: false }, { status: 'rejected' }, NOW),
    ).toMatchObject({
      ok: false,
      status: 400,
    });
  });

  it('AC-4 featuring needs a published review', () => {
    expect(
      planModeration({ status: 'published', isFeatured: false }, { isFeatured: true }, NOW),
    ).toEqual({
      ok: true,
      data: { isFeatured: true },
    });
    expect(
      planModeration({ status: 'pending', isFeatured: false }, { isFeatured: true }, NOW),
    ).toEqual({
      ok: false,
      status: 409,
      message: 'Only published reviews can be featured',
    });
    expect(
      planModeration(
        { status: 'pending', isFeatured: false },
        { status: 'published', isFeatured: true },
        NOW,
      ).ok,
    ).toBe(true);
    expect(planModeration({ status: 'pending', isFeatured: false }, {}, NOW)).toMatchObject({
      ok: false,
      status: 400,
    });
  });
});
