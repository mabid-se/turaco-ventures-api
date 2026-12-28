import { describe, expect, it } from 'vitest';
import { toPrintable } from './printable.logic.js';

describe('M9-10 text the PDF fonts can print', () => {
  it('keeps ordinary text, punctuation and accents', () => {
    const text = 'Café “Naran” – 10% off… ©';
    expect(toPrintable(text)).toBe(text);
  });

  it('replaces arrows and drops emoji, so no empty box is printed', () => {
    expect(toPrintable('Islamabad → Naran')).toBe('Islamabad - Naran');
    expect(toPrintable('Lake day 🏔️ and BBQ 🔥')).toBe('Lake day  and BBQ ');
  });

  it('takes the marks off letters outside the fonts', () => {
    expect(toPrintable('Gökçe Şahin, Dvořák')).toBe('Gökçe Sahin, Dvorák');
  });
});
