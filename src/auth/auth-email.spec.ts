import { Logger } from '@nestjs/common';
import type { AppConfigService } from '../config/app-config.service.js';
import type { Notification } from '../notifications/notifications.logic.js';
import { createNotifier, type Notifier } from '../notifications/notifications.service.js';
import { inviteEmailText, STAFF_INVITE_SUBJECT } from '../staff/staff.logic.js';
import { clearAuthEmails, createAuthEmailSender, getAuthEmails } from './auth-email.js';

/**
 * The three auth emails keep their subjects and texts (M2-11) and now go out
 * through the notifications module (M7-06 AC-5, Q1 B). Gmail itself is tested
 * in `src/notifications/notifications.service.spec.ts`.
 */

const link = {
  to: 'amna.siddiqui@example.com',
  url: 'https://turacoventures.vercel.app/api/auth/verify-email?token=single-use-token-abc',
  token: 'single-use-token-abc',
};

function recordingNotifier(): { notifier: Notifier; sent: Notification[] } {
  const sent: Notification[] = [];
  return {
    sent,
    notifier: {
      send: (notification) => {
        sent.push(notification);
        return Promise.resolve();
      },
    },
  };
}

describe('createAuthEmailSender (M7-06 AC-5)', () => {
  it('sends the verification email through the notifications module', async () => {
    const { notifier, sent } = recordingNotifier();

    await createAuthEmailSender(notifier).sendVerificationEmail(link);

    expect(sent).toEqual([
      {
        channel: 'email',
        kind: 'auth.verification',
        to: link.to,
        subject: 'Verify your email address',
        text: `Click the link to verify your email address: ${link.url}`,
        data: { url: link.url, token: link.token },
      },
    ]);
  });

  it('sends the reset email with the same subject and text as before', async () => {
    const { notifier, sent } = recordingNotifier();

    await createAuthEmailSender(notifier).sendResetPasswordEmail(link);

    expect(sent).toEqual([
      expect.objectContaining({
        channel: 'email',
        kind: 'auth.reset',
        subject: 'Reset your password',
        text: `Click the link to reset your password: ${link.url}`,
      }),
    ]);
  });

  it('sends the staff invite with the invite subject and text', async () => {
    const { notifier, sent } = recordingNotifier();
    const expiresAt = new Date('2026-11-27T10:00:00Z');

    await createAuthEmailSender(notifier).sendStaffInviteEmail({ ...link, expiresAt });

    expect(sent).toEqual([
      expect.objectContaining({
        channel: 'email',
        kind: 'auth.staff-invite',
        subject: STAFF_INVITE_SUBJECT,
        text: inviteEmailText({ inviteUrl: link.url, expiresAt }),
      }),
    ]);
  });
});

describe('getAuthEmails (test outbox, unchanged for the HTTP tests)', () => {
  const testConfig = { nodeEnv: 'test' } as unknown as AppConfigService;

  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'debug').mockImplementation(() => undefined);
    clearAuthEmails();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reads auth emails from the notifications outbox in the M2-11 shape', async () => {
    const sender = createAuthEmailSender(createNotifier(testConfig));

    await sender.sendVerificationEmail(link);
    await sender.sendResetPasswordEmail({ ...link, to: 'bilal.ahmed@example.com' });

    expect(getAuthEmails('verification')).toEqual([
      {
        kind: 'verification',
        to: link.to,
        url: link.url,
        token: link.token,
        text: `Click the link to verify your email address: ${link.url}`,
      },
    ]);
    expect(getAuthEmails().map((mail) => mail.kind)).toEqual(['verification', 'reset']);
  });

  it('is empty after clearAuthEmails', async () => {
    await createAuthEmailSender(createNotifier(testConfig)).sendVerificationEmail(link);

    clearAuthEmails();

    expect(getAuthEmails()).toEqual([]);
  });
});
