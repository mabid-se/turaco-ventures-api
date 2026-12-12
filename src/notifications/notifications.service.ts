import { Injectable, Logger } from '@nestjs/common';
import { AppConfigService } from '../config/app-config.service.js';
import { createGmailClient, type GmailClient, type GmailClientOptions } from './gmail-client.js';
import { buildGmailRaw, describeSendFailure } from './gmail-message.logic.js';
import {
  chooseDelivery,
  notificationLogLine,
  type EmailNotification,
  type Notification,
  type NotificationOutcome,
} from './notifications.logic.js';

/**
 * The one place the API sends a message from (spec M7-06). Email goes through
 * the Gmail API (M2-11); WhatsApp is reserved. A send never throws: a failure
 * is logged and the caller's request carries on.
 */
export type Notifier = {
  send: (notification: Notification) => Promise<void>;
};

export type NotifierOptions = GmailClientOptions;

/**
 * Test-only outbox. In `NODE_ENV=test` messages are kept here instead of being
 * sent, which keeps the HTTP tests off the network.
 */
const outbox: Notification[] = [];

export function getNotificationOutbox(): Notification[] {
  return [...outbox];
}

export function clearNotificationOutbox(): void {
  outbox.length = 0;
}

export function createNotifier(config: AppConfigService, options: NotifierOptions = {}): Notifier {
  const logger = new Logger('Notifications');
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

  function log(notification: Notification, outcome: NotificationOutcome, reason?: string): void {
    const line = notificationLogLine({ ...notification, outcome, reason });
    if (outcome === 'sent' || outcome === 'kept in outbox') {
      logger.debug(line);
    } else {
      logger.warn(line);
    }
  }

  async function sendEmail(gmail: GmailClient, from: string, email: EmailNotification) {
    try {
      const { to, subject, text } = email;
      await gmail.send(buildGmailRaw({ from, to, subject, text }));
      log(email, 'sent');
    } catch (error) {
      // The reason names the failure only: never the address, the text or a link.
      log(email, 'failed', describeSendFailure(error));
    }
  }

  async function send(notification: Notification): Promise<void> {
    const gmail = gmailClient();
    const from = config.emailFrom;
    const emailReady = gmail !== undefined && from !== undefined;
    const delivery = chooseDelivery({
      channel: notification.channel,
      nodeEnv: config.nodeEnv,
      emailReady,
    });

    if (delivery.route === 'skip') {
      log(notification, 'skipped', delivery.reason);
    } else if (delivery.route === 'outbox') {
      outbox.push(notification);
      log(notification, 'kept in outbox');
    } else if (notification.channel === 'email' && emailReady) {
      await sendEmail(gmail, from, notification);
    }
  }

  return { send };
}

@Injectable()
export class NotificationsService implements Notifier {
  private readonly notifier: Notifier;

  constructor(config: AppConfigService) {
    this.notifier = createNotifier(config);
  }

  send(notification: Notification): Promise<void> {
    return this.notifier.send(notification);
  }
}
