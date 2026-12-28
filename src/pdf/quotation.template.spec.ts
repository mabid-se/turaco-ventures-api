import { describe, expect, it, vi } from 'vitest';
import { joinedLetters, pdfText } from '../../test/helpers/pdf-text.js';
import { buildQuotationPdfView } from '../quotations/quotation-pdf.logic.js';
import { defaultHeaderPhoto } from './header-photo.js';
import { mm, PdfText } from './pdf-text.js';
import { renderQuotationPdf } from './quotation.template.js';

function render(details: string, status: 'sent' | 'draft' = 'sent'): Promise<Buffer> {
  const view = buildQuotationPdfView(
    {
      number: 'QT-2026-0001',
      status,
      issuedAt: new Date('2026-12-28T06:00:00.000Z'),
      validUntil: '2027-01-04',
      travelStartDate: null,
      customerName: 'Ayesha Khan',
      title: null,
      departureCity: null,
      adults: null,
      children: null,
      days: [
        {
          dayNumber: 1,
          title: 'Naran',
          details,
          meals: [],
          overnightPlace: null,
          travelTime: null,
        },
      ],
      inclusions: [],
      items: [{ description: 'Guide' }],
      total: 10_000,
      notes: null,
    },
    'https://turaco.example',
  );
  return renderQuotationPdf(view, defaultHeaderPhoto());
}

describe('M9-10 quotation PDF text', () => {
  it('has no joined letters, so "bonfire" and "traffic" can be searched and copied', async () => {
    const pdf = await render('- bonfire, traffic, flat, coffee');
    expect(pdfText(pdf)).toContain('bonfire, traffic, flat, coffee');
    // A joined letter stands for two or more characters: `<0066 0069>`.
    expect(joinedLetters(pdf)).toEqual([]);
  });

  it('prints an emoji-only or empty day without failing', async () => {
    expect(pdfText(await render('🏔️\n-\n- '))).toContain('Naran');
  });
});

describe('M9-10 AC-12 quotation PDF header', () => {
  it.each([
    ['sent', 3],
    ['draft', 4],
  ] as const)(
    'a %s quotation shows its details level with the logo card',
    async (status, count) => {
      const draw = vi.spyOn(PdfText.prototype, 'draw');
      await render('Drive', status);
      const details = draw.mock.calls.slice(0, count).map(([line, x, y]) => ({ line, x, y }));
      draw.mockRestore();

      const texts = details.map(({ line }) => line.pieces.map((piece) => piece.text).join(' '));
      expect(texts.slice(0, 3)).toEqual([
        'Quotation',
        'QT-2026-0001',
        'Issued December 28th, 2026',
      ]);
      for (const { line, x } of details) {
        // Every line ends at the same place, just left of the amber line.
        expect(x + line.width).toBeCloseTo(mm(210 - 16 - 5), 1);
        expect(line.pieces[0].run.style.font).not.toBe('regular');
      }
      // The amber line runs from 4 to 27 mm, where the logo card ends.
      const last = details[count - 1];
      const above = details[0].y - mm(4);
      const below = mm(27) - (last.y + last.line.height);
      expect(above).toBeGreaterThanOrEqual(0);
      expect(above).toBeCloseTo(below, 1);
    },
  );
});
