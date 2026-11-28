import { prismaAdapter } from '@better-auth/prisma-adapter';
import { betterAuth, type DBFieldAttribute } from 'better-auth';
import { APIError } from 'better-auth/api';
import { openAPI } from 'better-auth/plugins';
import { randomUUID } from 'node:crypto';
import { CLIENT_IP_HEADER } from '../common/http/client-ip.logic.js';
import type { AppConfigService } from '../config/app-config.service.js';
import type { PrismaClient } from '../generated/prisma/client.js';
import type { AuthEmailSender } from './auth-email.js';
import { shouldExposeAuthDocs } from './auth.logic.js';
import { ROLES } from './permissions.js';

export type CreateAuthOptions = {
  prisma: PrismaClient;
  config: AppConfigService;
  emailSender: AuthEmailSender;
};

const DEVELOPMENT_SECRET = 'development-only-better-auth-secret-change-me';

type SocialProviders = {
  google?: { clientId: string; clientSecret: string };
  facebook?: { clientId: string; clientSecret: string };
};

function buildSocialProviders(config: AppConfigService): SocialProviders {
  const providers: SocialProviders = {};
  if (config.googleClientId !== undefined && config.googleClientSecret !== undefined) {
    providers.google = {
      clientId: config.googleClientId,
      clientSecret: config.googleClientSecret,
    };
  }
  if (config.facebookClientId !== undefined && config.facebookClientSecret !== undefined) {
    providers.facebook = {
      clientId: config.facebookClientId,
      clientSecret: config.facebookClientSecret,
    };
  }
  return providers;
}

/**
 * App-owned user columns. `input: false` means a sign-up request can never set
 * its own role or active flag; only the database default and staff invites can.
 */
const USER_FIELDS: Record<string, DBFieldAttribute> = {
  role: {
    type: [...ROLES],
    required: false,
    defaultValue: 'customer',
    input: false,
  },
  isActive: {
    type: 'boolean',
    required: false,
    defaultValue: true,
    input: false,
  },
  phone: {
    type: 'string',
    required: false,
    // /me is the only way to set a phone: Better Auth would store it unnormalized.
    input: false,
  },
};

/**
 * Refuse to create a session for a user an admin has deactivated, and record
 * every new session as the user's last sign-in (M2-14; Better Auth deletes the
 * session row on sign-out, so sessions alone cannot answer "when").
 */
function createSessionGuard(prisma: PrismaClient) {
  return {
    create: {
      after: async (session: { userId: string; createdAt: Date }) => {
        await prisma.user.update({
          where: { id: session.userId },
          data: { lastSignInAt: session.createdAt },
        });
      },
      before: async (session: { userId: string }) => {
        const user = await prisma.user.findUnique({
          where: { id: session.userId },
          select: { isActive: true },
        });
        if (user !== null && !user.isActive) {
          throw new APIError('FORBIDDEN', { message: 'Account is deactivated' });
        }
        return { data: session };
      },
    },
  };
}

/**
 * One Better Auth instance owns sessions, OAuth callbacks, email verification
 * and password reset. The app only mounts its handler under `/api/auth`; every
 * route stays managed by the library so upgrades do not need custom glue.
 */
export function createAuth({ prisma, config, emailSender }: CreateAuthOptions) {
  const baseURL = config.betterAuthUrl ?? 'http://localhost:4000';

  return betterAuth({
    baseURL,
    basePath: '/api/auth',
    secret: config.betterAuthSecret ?? DEVELOPMENT_SECRET,
    trustedOrigins: config.corsOrigins.length > 0 ? config.corsOrigins : [baseURL],
    database: prismaAdapter(prisma, { provider: 'postgresql' }),
    advanced: {
      database: {
        generateId: () => randomUUID(),
      },
      // The client-IP middleware writes the visitor's address into this header
      // on every request, so sessions and the rate limiter count each visitor
      // (spec M2-12). A forged value never reaches Better Auth.
      ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] },
    },
    // Better Auth has its own limiter; the app's global throttler does not see
    // these middleware routes. Keep it off in tests so a suite cannot throttle
    // itself.
    rateLimit: { enabled: config.nodeEnv !== 'test' },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url, token }) => {
        await emailSender.sendResetPasswordEmail({ to: user.email, url, token });
      },
    },
    emailVerification: {
      sendVerificationEmail: async ({ user, url, token }) => {
        await emailSender.sendVerificationEmail({ to: user.email, url, token });
      },
    },
    socialProviders: buildSocialProviders(config),
    user: { additionalFields: USER_FIELDS },
    databaseHooks: { session: createSessionGuard(prisma) },
    // The schema endpoint feeds the existing Swagger UI in dev/test. The
    // plugin's own Scalar page stays off because Helmet's CSP blocks its CDN
    // assets; `/api/docs` serves the same schema from local assets instead.
    plugins: shouldExposeAuthDocs(config.nodeEnv)
      ? [openAPI({ disableDefaultReference: true })]
      : [],
  });
}

export type AuthInstance = ReturnType<typeof createAuth>;
