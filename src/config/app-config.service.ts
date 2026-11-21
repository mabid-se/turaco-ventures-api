import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NodeEnv } from './config.types.js';

/**
 * Typed front door to the validated configuration. Feature code depends on this
 * instead of reading `ConfigService` (or `process.env`) directly, so every
 * value is validated once at startup and the accessors stay type safe.
 */
@Injectable()
export class AppConfigService {
  constructor(private readonly config: ConfigService) {}

  get nodeEnv(): NodeEnv {
    return this.config.getOrThrow<NodeEnv>('NODE_ENV');
  }

  get port(): number {
    return this.config.getOrThrow<number>('PORT');
  }

  get databaseUrl(): string | undefined {
    return this.config.get<string>('DATABASE_URL');
  }

  get directUrl(): string | undefined {
    return this.config.get<string>('DIRECT_URL');
  }

  get testDatabaseUrl(): string | undefined {
    return this.config.get<string>('TEST_DATABASE_URL');
  }

  get corsOrigins(): string[] {
    return this.config.get<string[]>('CORS_ORIGINS') ?? [];
  }

  /** The website origin used to build invite links. */
  get webUrl(): string {
    return this.config.get<string>('WEB_URL') ?? 'http://localhost:3000';
  }

  get turnstileSecretKey(): string | undefined {
    return this.config.get<string>('TURNSTILE_SECRET_KEY');
  }

  /** Shared with the website's proxy; proves its client-IP header (M2-12). */
  get webProxySecret(): string | undefined {
    return this.config.get<string>('WEB_PROXY_SECRET');
  }

  get betterAuthSecret(): string | undefined {
    return this.config.get<string>('BETTER_AUTH_SECRET');
  }

  get betterAuthUrl(): string | undefined {
    return this.config.get<string>('BETTER_AUTH_URL');
  }

  get gmailClientId(): string | undefined {
    return this.config.get<string>('GMAIL_CLIENT_ID');
  }

  get gmailClientSecret(): string | undefined {
    return this.config.get<string>('GMAIL_CLIENT_SECRET');
  }

  get gmailRefreshToken(): string | undefined {
    return this.config.get<string>('GMAIL_REFRESH_TOKEN');
  }

  get emailFrom(): string | undefined {
    return this.config.get<string>('EMAIL_FROM');
  }

  get googleClientId(): string | undefined {
    return this.config.get<string>('GOOGLE_CLIENT_ID');
  }

  get googleClientSecret(): string | undefined {
    return this.config.get<string>('GOOGLE_CLIENT_SECRET');
  }

  get facebookClientId(): string | undefined {
    return this.config.get<string>('FACEBOOK_CLIENT_ID');
  }

  get facebookClientSecret(): string | undefined {
    return this.config.get<string>('FACEBOOK_CLIENT_SECRET');
  }

  get isProduction(): boolean {
    return this.nodeEnv === 'production';
  }
}
