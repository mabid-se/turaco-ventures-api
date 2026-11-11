import { Injectable } from '@nestjs/common';
import { hashPassword } from 'better-auth/crypto';
import { AppConfigService } from '../config/app-config.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { createAuthEmailSender, type AuthEmailSender } from './auth-email.js';
import { createAuth, type AuthInstance } from './auth.js';

@Injectable()
export class AuthService {
  readonly auth: AuthInstance;
  /** One sender for Better Auth's own mail and the staff invite mail. */
  readonly emailSender: AuthEmailSender;

  constructor(prisma: PrismaService, config: AppConfigService) {
    this.emailSender = createAuthEmailSender(config);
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
}
