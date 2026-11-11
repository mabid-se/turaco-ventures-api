import { Logger } from '@nestjs/common';
import { Resend } from 'resend';
import type { AppConfigService } from '../config/app-config.service.js';
import { inviteEmailText, STAFF_INVITE_SUBJECT } from '../staff/staff.logic.js';

export type AuthEmailKind = 'verification' | 'reset' | 'staff-invite';

export type AuthEmailMessage = {
  kind: AuthEmailKind;
  to: string;
  url: string;
  token: string;
  /** The rendered body, kept in the test outbox so tests can read the words. */
  text: string;
};

export type LinkEmailInput = {
  to: string;
  url: string;
  token: string;
};

export type StaffInviteEmailInput = LinkEmailInput & {
  expiresAt: Date;
};

export type AuthEmailSender = {
  sendVerificationEmail: (message: LinkEmailInput) => Promise<void>;
  sendResetPasswordEmail: (message: LinkEmailInput) => Promise<void>;
  sendStaffInviteEmail: (message: StaffInviteEmailInput) => Promise<void>;
};

type SendInput =
  | ({ kind: 'verification' | 'reset' } & LinkEmailInput)
  | ({ kind: 'staff-invite' } & StaffInviteEmailInput);

/**
 * Test-only outbox. In `NODE_ENV=test` the sender records messages here instead
 * of calling Resend, which keeps the HTTP tests off the network while still
 * exercising Better Auth's real verification and reset flows.
 */
const outbox: AuthEmailMessage[] = [];

export function clearAuthEmails(): void {
  outbox.length = 0;
}

export function getAuthEmails(kind?: AuthEmailKind): AuthEmailMessage[] {
  return kind === undefined ? [...outbox] : outbox.filter((mail) => mail.kind === kind);
}

const SUBJECTS: Record<AuthEmailKind, string> = {
  verification: 'Verify your email address',
  reset: 'Reset your password',
  'staff-invite': STAFF_INVITE_SUBJECT,
};

function textFor(kind: 'verification' | 'reset', url: string): string {
  return kind === 'verification'
    ? `Click the link to verify your email address: ${url}`
    : `Click the link to reset your password: ${url}`;
}

function renderText(input: SendInput): string {
  return input.kind === 'staff-invite'
    ? inviteEmailText({ inviteUrl: input.url, expiresAt: input.expiresAt })
    : textFor(input.kind, input.url);
}

export function createAuthEmailSender(config: AppConfigService): AuthEmailSender {
  const logger = new Logger('AuthEmail');

  async function send(input: SendInput): Promise<void> {
    const message: AuthEmailMessage = {
      kind: input.kind,
      to: input.to,
      url: input.url,
      token: input.token,
      text: renderText(input),
    };

    if (config.nodeEnv === 'test') {
      outbox.push(message);
      return;
    }

    const apiKey = config.resendApiKey;
    const from = config.emailFrom;
    if (apiKey === undefined || from === undefined) {
      logger.warn('Auth email skipped: RESEND_API_KEY or EMAIL_FROM is not configured');
      return;
    }

    try {
      await new Resend(apiKey).emails.send({
        from,
        to: message.to,
        subject: SUBJECTS[input.kind],
        text: message.text,
      });
    } catch {
      // Never log the token or the full URL: both are single-use credentials.
      logger.error(`Auth email failed to send (${input.kind})`);
    }
  }

  return {
    sendVerificationEmail: (message) => send({ kind: 'verification', ...message }),
    sendResetPasswordEmail: (message) => send({ kind: 'reset', ...message }),
    sendStaffInviteEmail: (message) => send({ kind: 'staff-invite', ...message }),
  };
}
