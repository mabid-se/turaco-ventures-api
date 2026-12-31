import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NodeEnv } from './config.types.js';

/** One storage bucket and the key that opens it. */
export type BucketSettings = {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
};

/** The private bucket (M9-11); it has no public address. */
export type PrivateStorageSettings = BucketSettings;

/** The keys of the company's Google Contacts (M9-03). */
export type GoogleContactsSettings = {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
};

/** Where uploaded images are stored (spec M3-07). */
export type StorageSettings = BucketSettings & {
  /** The bucket's public address, without a trailing slash. */
  publicUrl: string;
};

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

  /** Where error reports go (M7-04). Unset means reporting is off. */
  get sentryDsn(): string | undefined {
    return this.config.get<string>('SENTRY_DSN');
  }

  /** The deployed git commit, set by Render; tags error reports (M7-04). */
  get release(): string | undefined {
    return this.config.get<string>('RENDER_GIT_COMMIT');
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

  /** The six storage settings, or `undefined` when they are not set (dev and test only). */
  get storage(): StorageSettings | undefined {
    const settings = {
      endpoint: this.config.get<string>('STORAGE_ENDPOINT'),
      region: this.config.get<string>('STORAGE_REGION'),
      bucket: this.config.get<string>('STORAGE_BUCKET'),
      accessKeyId: this.config.get<string>('STORAGE_ACCESS_KEY_ID'),
      secretAccessKey: this.config.get<string>('STORAGE_SECRET_ACCESS_KEY'),
      publicUrl: this.config.get<string>('STORAGE_PUBLIC_URL'),
    };
    // The startup check allows all six or none, so one missing means none.
    if (Object.values(settings).some((value) => value === undefined)) {
      return undefined;
    }
    return settings as StorageSettings;
  }

  /** M9-11: the private bucket, or `undefined` when it is not set up. */
  get privateStorage(): PrivateStorageSettings | undefined {
    return this.extraBucket('PRIVATE_STORAGE');
  }

  /** M9-09: the private bucket for expense receipts, or `undefined` when it is not set up. */
  get receiptsStorage(): BucketSettings | undefined {
    return this.extraBucket('RECEIPTS_STORAGE');
  }

  /** Another bucket in the photo storage's account, with its own key. */
  private extraBucket(prefix: string): BucketSettings | undefined {
    const bucket = this.config.get<string>(`${prefix}_BUCKET`);
    const accessKeyId = this.config.get<string>(`${prefix}_ACCESS_KEY_ID`);
    const secretAccessKey = this.config.get<string>(`${prefix}_SECRET_ACCESS_KEY`);
    const { endpoint, region } = this.storage ?? {};
    // An empty value reaches here from `process.env` and also means "not set".
    if (!bucket || !accessKeyId || !secretAccessKey || !endpoint || !region) return undefined;
    return { endpoint, region, bucket, accessKeyId, secretAccessKey };
  }

  /** M9-03: the Google Contacts keys, or `undefined` when it is not set up. */
  get googleContacts(): GoogleContactsSettings | undefined {
    const clientId = this.config.get<string>('GOOGLE_CONTACTS_CLIENT_ID');
    const clientSecret = this.config.get<string>('GOOGLE_CONTACTS_CLIENT_SECRET');
    const refreshToken = this.config.get<string>('GOOGLE_CONTACTS_REFRESH_TOKEN');
    // An empty value reaches here from `process.env` and also means "not set".
    if (!clientId || !clientSecret || !refreshToken) return undefined;
    return { clientId, clientSecret, refreshToken };
  }

  get isProduction(): boolean {
    return this.nodeEnv === 'production';
  }
}
