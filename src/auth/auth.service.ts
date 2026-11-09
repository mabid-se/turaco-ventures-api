import { Injectable } from '@nestjs/common';
import { AppConfigService } from '../config/app-config.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { createAuth, type AuthInstance } from './auth.js';
import { createAuthEmailSender } from './auth-email.js';

@Injectable()
export class AuthService {
  readonly auth: AuthInstance;

  constructor(prisma: PrismaService, config: AppConfigService) {
    this.auth = createAuth({
      prisma,
      config,
      emailSender: createAuthEmailSender(config),
    });
  }
}
