import { Logger } from '@nestjs/common';
import { Resend } from 'resend';
import type { AppConfigService } from '../config/app-config.service.js';

export type AuthEmailKind = 'verification' | 'reset';

export type AuthEmailMessage = {
  kind: AuthEmailKind;
  to: string;
  url: string;
  token: string;
};

export type AuthEmailSender = {
  sendVerificationEmail: (message: Omit<AuthEmailMessage, 'kind'>) => Promise<void>;
  sendResetPasswordEmail: (message: Omit<AuthEmailMessage, 'kind'>) => Promise<void>;
};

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

function record(kind: AuthEmailKind, message: Omit<AuthEmailMessage, 'kind'>): void {
  outbox.push({ kind, ...message });
}

const SUBJECTS: Record<AuthEmailKind, string> = {
  verification: 'Verify your email address',
  reset: 'Reset your password',
};

function textFor(kind: AuthEmailKind, url: string): string {
  return kind === 'verification'
    ? `Click the link to verify your email address: ${url}`
    : `Click the link to reset your password: ${url}`;
}

export function createAuthEmailSender(config: AppConfigService): AuthEmailSender {
  const logger = new Logger('AuthEmail');

  async function send(kind: AuthEmailKind, message: Omit<AuthEmailMessage, 'kind'>): Promise<void> {
    if (config.nodeEnv === 'test') {
      record(kind, message);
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
        subject: SUBJECTS[kind],
        text: textFor(kind, message.url),
      });
    } catch {
      // Never log the token or the full URL: both are single-use credentials.
      logger.error(`Auth email failed to send (${kind})`);
    }
  }

  return {
    sendVerificationEmail: (message) => send('verification', message),
    sendResetPasswordEmail: (message) => send('reset', message),
  };
}
