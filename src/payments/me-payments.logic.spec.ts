import { toMyPayment, type MyPaymentSource } from './me-payments.logic.js';

const AYESHA = '11111111-1111-4111-8111-111111111111';
const BILAL = '22222222-2222-4222-8222-222222222222';
const QUOTATION_ID = '33333333-3333-4333-8333-333333333333';

function source(quotation: MyPaymentSource['tripRun']['quotation']): MyPaymentSource {
  return {
    id: 'payment-1',
    receiptNumber: 'RC-2026-0047',
    amount: 31_500,
    method: 'mobile_wallet',
    paidAt: new Date('2026-12-09T10:15:00.000Z'),
    reference: 'JC-552190',
    tripRun: { title: 'Hunza Valley', quotation },
  };
}

describe('M5-03 toMyPayment', () => {
  it('AC-2 maps the customer-facing fields, paidAt as a UTC ISO string', () => {
    expect(toMyPayment(source(null), AYESHA)).toEqual({
      id: 'payment-1',
      receiptNumber: 'RC-2026-0047',
      amount: 31_500,
      method: 'mobile_wallet',
      paidAt: '2026-12-09T10:15:00.000Z',
      reference: 'JC-552190',
      quotationId: null,
      quotationNumber: null,
      tripTitle: 'Hunza Valley',
    });
  });

  it('AC-3 shows her live quotation so the web can link it', () => {
    const row = toMyPayment(
      source({ id: QUOTATION_ID, number: 'QT-2026-0012', userId: AYESHA, deletedAt: null }),
      AYESHA,
    );
    expect(row.quotationId).toBe(QUOTATION_ID);
    expect(row.quotationNumber).toBe('QT-2026-0012');
  });

  it('AC-3 hides an archived quotation', () => {
    const row = toMyPayment(
      source({ id: QUOTATION_ID, number: 'QT-2026-0012', userId: AYESHA, deletedAt: new Date() }),
      AYESHA,
    );
    expect([row.quotationId, row.quotationNumber]).toEqual([null, null]);
  });

  it("AC-3 hides a quotation on someone else's account, or on none", () => {
    for (const userId of [BILAL, null]) {
      const row = toMyPayment(
        source({ id: QUOTATION_ID, number: 'QT-2026-0012', userId, deletedAt: null }),
        AYESHA,
      );
      expect([row.quotationId, row.quotationNumber]).toEqual([null, null]);
    }
  });
});
