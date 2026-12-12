import type { EmailNotification } from '../notifications/notifications.logic.js';
import {
  clearNotificationOutbox,
  getNotificationOutbox,
  type Notifier,
} from '../notifications/notifications.service.js';
import { inviteEmailText, STAFF_INVITE_SUBJECT } from '../staff/staff.logic.js';

/**
 * The three auth emails (spec M2-11). Their subjects and texts live here; the
 * notifications module sends them (spec M7-06 Q1 B). A failed send is logged
 * there and never thrown, so sign-up and "Forgot password" answer the same
 * whether or not the email went out.
 */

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

const KIND_PREFIX = 'auth.';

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

function toNotification(input: SendInput): EmailNotification {
  return {
    channel: 'email',
    kind: `${KIND_PREFIX}${input.kind}`,
    to: input.to,
    subject: SUBJECTS[input.kind],
    text: renderText(input),
    data: { url: input.url, token: input.token },
  };
}

export function createAuthEmailSender(notifier: Notifier): AuthEmailSender {
  const send = (input: SendInput) => notifier.send(toNotification(input));
  return {
    sendVerificationEmail: (message) => send({ kind: 'verification', ...message }),
    sendResetPasswordEmail: (message) => send({ kind: 'reset', ...message }),
    sendStaffInviteEmail: (message) => send({ kind: 'staff-invite', ...message }),
  };
}

/** Clears the test outbox (HTTP tests call it before each case). */
export function clearAuthEmails(): void {
  clearNotificationOutbox();
}

/** The auth emails in the test outbox, in the M2-11 shape the HTTP tests read. */
export function getAuthEmails(kind?: AuthEmailKind): AuthEmailMessage[] {
  return getNotificationOutbox()
    .filter((mail) => mail.channel === 'email' && mail.kind.startsWith(KIND_PREFIX))
    .map((mail) => ({
      kind: mail.kind.slice(KIND_PREFIX.length) as AuthEmailKind,
      to: mail.to,
      url: mail.data?.url ?? '',
      token: mail.data?.token ?? '',
      text: mail.text,
    }))
    .filter((mail) => kind === undefined || mail.kind === kind);
}
