/**
 * Rules for sending a notification (spec M7-06). Pure: no Nest, no I/O.
 *
 * A notification has a channel (how it travels) and a kind (which message it
 * is, for example `auth.verification`), so later slices add kinds, not channels.
 */

export type NotificationChannel = 'email' | 'whatsapp';

type NotificationBase = {
  kind: string;
  to: string;
  text: string;
  /**
   * Values kept with the message in the test outbox, so HTTP tests can follow
   * a link. Never logged and never sent.
   */
  data?: Readonly<Record<string, string>>;
};

export type EmailNotification = NotificationBase & { channel: 'email'; subject: string };

/** Reserved: WhatsApp needs Meta business verification and a number first. */
export type WhatsAppNotification = NotificationBase & { channel: 'whatsapp' };

export type Notification = EmailNotification | WhatsAppNotification;

export type NotificationOutcome = 'sent' | 'kept in outbox' | 'skipped' | 'failed';

export type Delivery = { route: 'outbox' } | { route: 'gmail' } | { route: 'skip'; reason: string };

export const WHATSAPP_NOT_SET_UP = 'WhatsApp notifications are not set up yet';

export const GMAIL_NOT_CONFIGURED =
  'GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN or EMAIL_FROM is not configured';

/**
 * Where a notification goes: WhatsApp is never sent yet (AC-4); in the test
 * environment email stays in the in-memory outbox (AC-3); otherwise Gmail,
 * when its settings are all present (AC-1).
 */
export function chooseDelivery(input: {
  channel: NotificationChannel;
  nodeEnv: string;
  emailReady: boolean;
}): Delivery {
  if (input.channel === 'whatsapp') {
    return { route: 'skip', reason: WHATSAPP_NOT_SET_UP };
  }
  if (input.nodeEnv === 'test') {
    return { route: 'outbox' };
  }
  return input.emailReady ? { route: 'gmail' } : { route: 'skip', reason: GMAIL_NOT_CONFIGURED };
}

/**
 * One log line per send (AC-6). It takes only the channel, kind, outcome and a
 * short reason, so the address, the text and any link cannot reach the log.
 */
export function notificationLogLine(input: {
  channel: NotificationChannel;
  kind: string;
  outcome: NotificationOutcome;
  reason?: string;
}): string {
  const line = `Notification ${input.outcome} (${input.channel}, ${input.kind})`;
  return input.reason === undefined ? line : `${line}: ${input.reason}`;
}
