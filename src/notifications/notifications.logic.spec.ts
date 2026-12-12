import {
  chooseDelivery,
  GMAIL_NOT_CONFIGURED,
  notificationLogLine,
  WHATSAPP_NOT_SET_UP,
} from './notifications.logic.js';

describe('chooseDelivery (M7-06)', () => {
  describe('AC-3 test environment and missing settings', () => {
    it('keeps every email in the outbox in the test environment, even with Gmail set up', () => {
      expect(chooseDelivery({ channel: 'email', nodeEnv: 'test', emailReady: true })).toEqual({
        route: 'outbox',
      });
      expect(chooseDelivery({ channel: 'email', nodeEnv: 'test', emailReady: false })).toEqual({
        route: 'outbox',
      });
    });

    it('skips the email with the missing settings named when Gmail is not configured', () => {
      expect(
        chooseDelivery({ channel: 'email', nodeEnv: 'development', emailReady: false }),
      ).toEqual({ route: 'skip', reason: GMAIL_NOT_CONFIGURED });
      expect(GMAIL_NOT_CONFIGURED).toBe(
        'GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN or EMAIL_FROM is not configured',
      );
    });
  });

  describe('AC-1 email goes through Gmail', () => {
    it('sends through Gmail outside the test environment when Gmail is configured', () => {
      for (const nodeEnv of ['development', 'production'] as const) {
        expect(chooseDelivery({ channel: 'email', nodeEnv, emailReady: true })).toEqual({
          route: 'gmail',
        });
      }
    });
  });

  describe('AC-4 WhatsApp is reserved', () => {
    it('never sends a WhatsApp message, in any environment', () => {
      for (const nodeEnv of ['development', 'test', 'production'] as const) {
        expect(chooseDelivery({ channel: 'whatsapp', nodeEnv, emailReady: true })).toEqual({
          route: 'skip',
          reason: WHATSAPP_NOT_SET_UP,
        });
      }
      expect(WHATSAPP_NOT_SET_UP).toBe('WhatsApp notifications are not set up yet');
    });
  });
});

describe('notificationLogLine (M7-06 AC-6)', () => {
  it.each([
    ['sent', undefined, 'Notification sent (email, auth.verification)'],
    ['kept in outbox', undefined, 'Notification kept in outbox (email, auth.verification)'],
    ['failed', 'timeout', 'Notification failed (email, auth.verification): timeout'],
    [
      'skipped',
      GMAIL_NOT_CONFIGURED,
      `Notification skipped (email, auth.verification): ${GMAIL_NOT_CONFIGURED}`,
    ],
  ] as const)('names the channel, the kind and the outcome "%s"', (outcome, reason, line) => {
    expect(
      notificationLogLine({ channel: 'email', kind: 'auth.verification', outcome, reason }),
    ).toBe(line);
  });

  it('names the WhatsApp channel', () => {
    expect(
      notificationLogLine({
        channel: 'whatsapp',
        kind: 'booking.confirmed',
        outcome: 'skipped',
        reason: WHATSAPP_NOT_SET_UP,
      }),
    ).toBe(
      'Notification skipped (whatsapp, booking.confirmed): WhatsApp notifications are not set up yet',
    );
  });
});
