import { Injectable } from '@nestjs/common';
import { hashPassword } from 'better-auth/crypto';
import { fromNodeHeaders } from 'better-auth/node';
import type { IncomingHttpHeaders } from 'node:http';
import { AppConfigService } from '../config/app-config.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { createAuthEmailSender, type AuthEmailSender } from './auth-email.js';
import { createAuth, type AuthInstance } from './auth.js';

@Injectable()
export class AuthService {
  readonly auth: AuthInstance;
  /** One sender for Better Auth's own mail and the staff invite mail. */
  readonly emailSender: AuthEmailSender;

  constructor(
    prisma: PrismaService,
    config: AppConfigService,
    notifications: NotificationsService,
  ) {
    this.emailSender = createAuthEmailSender(notifications);
    this.auth = createAuth({
      prisma,
      config,
      emailSender: this.emailSender,
    });
  }

  /**
   * Hash a password exactly the way Better Auth does, so an accepted staff
   * invite can sign in through `POST /api/auth/sign-in/email` immediately.
   */
  hashPassword(password: string): Promise<string> {
    return hashPassword(password);
  }

  /**
   * The id of the active customer signed in on this request, else `null`
   * (guests and staff). Public routes use it to link what a customer sends to
   * their account (M5-06 AC-8); it never refuses a request.
   */
  async findSignedInCustomerId(headers: IncomingHttpHeaders): Promise<string | null> {
    const session = await this.auth.api.getSession({ headers: fromNodeHeaders(headers) });
    if (session === null || session.user.isActive === false || session.user.role !== 'customer') {
      return null;
    }
    return session.user.id;
  }
}
