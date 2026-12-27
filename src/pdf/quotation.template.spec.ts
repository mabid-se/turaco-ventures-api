import { describe, expect, it } from 'vitest';
import { joinedLetters, pdfText } from '../../test/helpers/pdf-text.js';
import { buildQuotationPdfView } from '../quotations/quotation-pdf.logic.js';
import { defaultHeaderPhoto } from './header-photo.js';
import { renderQuotationPdf } from './quotation.template.js';

function render(details: string): Promise<Buffer> {
  const view = buildQuotationPdfView(
    {
      number: 'QT-2026-0001',
      status: 'sent',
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
