import { Logger } from '@nestjs/common';
import type { AppConfigService } from '../config/app-config.service.js';
import { inviteEmailText, STAFF_INVITE_SUBJECT } from '../staff/staff.logic.js';
import { createGmailClient, type GmailClient, type GmailClientOptions } from './gmail-client.js';
import { buildGmailRaw, describeSendFailure } from './gmail-message.logic.js';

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
 * of calling Gmail, which keeps the HTTP tests off the network while still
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

export type AuthEmailSenderOptions = GmailClientOptions;

const SKIPPED_WARNING =
  'Auth email skipped: GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN or EMAIL_FROM is not configured';

/**
 * Sends auth email from one Gmail account through the Gmail API (spec M2-11).
 * A failed send is logged with a reason and never thrown, so sign-up and
 * "Forgot password" answer the same whether or not the email went out.
 */
export function createAuthEmailSender(
  config: AppConfigService,
  options: AuthEmailSenderOptions = {},
): AuthEmailSender {
  const logger = new Logger('AuthEmail');
  let client: GmailClient | undefined;

  function gmailClient(): GmailClient | undefined {
    const { gmailClientId: clientId, gmailClientSecret: clientSecret } = config;
    const refreshToken = config.gmailRefreshToken;
    if (clientId === undefined || clientSecret === undefined || refreshToken === undefined) {
      return undefined;
    }
    client ??= createGmailClient({ clientId, clientSecret, refreshToken }, options);
    return client;
  }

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

    const from = config.emailFrom;
    const gmail = gmailClient();
    if (gmail === undefined || from === undefined) {
      logger.warn(SKIPPED_WARNING);
      return;
    }

    try {
      const subject = SUBJECTS[input.kind];
      await gmail.send(buildGmailRaw({ from, to: message.to, subject, text: message.text }));
      logger.debug(`Auth email sent (${input.kind})`);
    } catch (error) {
      // The reason names the failure only: never the token, the link or the address.
      logger.error(`Auth email failed to send (${input.kind}): ${describeSendFailure(error)}`);
    }
  }

  return {
    sendVerificationEmail: (message) => send({ kind: 'verification', ...message }),
    sendResetPasswordEmail: (message) => send({ kind: 'reset', ...message }),
    sendStaffInviteEmail: (message) => send({ kind: 'staff-invite', ...message }),
  };
}
