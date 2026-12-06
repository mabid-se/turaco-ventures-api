import {
  canCustomerChange,
  checkReviewText,
  duplicateReviewMessage,
  reviewDisplayName,
  TEXT_MAX,
  TEXT_MIN,
} from './reviews.logic.js';

describe('M5-07 review rules', () => {
  it('AC-1 text is 20 to 1,000 characters after trimming', () => {
    expect(TEXT_MIN).toBe(20);
    expect(TEXT_MAX).toBe(1000);
    expect(checkReviewText('  ' + 'a'.repeat(20) + '  ')).toEqual({
      ok: true,
      text: 'a'.repeat(20),
    });
    expect(checkReviewText('a'.repeat(19))).toEqual({
      ok: false,
      issue: { field: 'text', message: 'Write 20 to 1,000 characters' },
    });
    expect(checkReviewText('a'.repeat(1001)).ok).toBe(false);
  });

  it('AC-5 AC-7 pending and rejected reviews can change; published cannot', () => {
    expect(canCustomerChange('pending')).toBe(true);
    expect(canCustomerChange('rejected')).toBe(true);
    expect(canCustomerChange('published')).toBe(false);
  });
});

describe('M5-08 public display name', () => {
  it('AC-3 a second review of a trip, or a second general one, gets its own message', () => {
    expect(duplicateReviewMessage('trip-1')).toBe('You have already reviewed this trip');
    expect(duplicateReviewMessage(null)).toBe('You have already posted a general review');
  });

  it('AC-7 display name is first name and initial', () => {
    expect(reviewDisplayName('Ayesha Khan')).toBe('Ayesha K.');
    expect(reviewDisplayName('  muhammad  ali raza ')).toBe('muhammad R.');
    expect(reviewDisplayName('Ayesha')).toBe('Ayesha');
    expect(reviewDisplayName('')).toBe('Guest');
  });
});
