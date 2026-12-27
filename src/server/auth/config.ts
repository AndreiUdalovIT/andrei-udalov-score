import 'server-only';

import { drizzleAdapter, type DB } from '@better-auth/drizzle-adapter';
import { betterAuth } from 'better-auth/minimal';
import { username } from 'better-auth/plugins/username';

import {
  maxPasswordLength,
  maxUsernameLength,
  minPasswordLength,
  minUsernameLength,
  usernameCharacters,
} from '@/lib/auth/credentials';

import { authSchema } from '../db/auth-schema';

export function readAuthConfig(env: Readonly<Record<string, string | undefined>>) {
  const secret = env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('BETTER_AUTH_SECRET must be at least 32 characters');
  }

  if (env.VERCEL === '1') {
    const allowedHosts = [
      env.VERCEL_URL,
      env.VERCEL_BRANCH_URL,
      env.VERCEL_ENV === 'production'
        ? env.VERCEL_PROJECT_PRODUCTION_URL
        : undefined,
    ].filter((host): host is string => Boolean(host));

    if (allowedHosts.length === 0) {
      throw new Error('Vercel deployment URLs are missing');
    }

    return {
      secret,
      baseURL: {
        allowedHosts: [...new Set(allowedHosts)],
        protocol: 'https' as const,
      },
      ipAddressHeaders: ['x-vercel-forwarded-for'],
    };
  }

  const url = new URL(env.BETTER_AUTH_URL || 'http://localhost:3000');
  if (
    (url.protocol !== 'http:' && url.protocol !== 'https:') ||
    url.href !== `${url.origin}/`
  ) {
    throw new Error('BETTER_AUTH_URL must be an HTTP(S) origin');
  }

  return {
    secret,
    baseURL: {
      allowedHosts: [url.host],
      protocol: url.protocol === 'https:' ? ('https' as const) : ('http' as const),
    },
    // Without a trusted forwarding proxy, use the library's shared local bucket.
    ipAddressHeaders: [],
  };
}

export function isAllowedAuthOrigin(
  request: Request,
  { allowedHosts, protocol }: ReturnType<typeof readAuthConfig>['baseURL'],
) {
  const origin = request.headers.get('origin');
  return (
    request.headers.get('sec-fetch-site') !== 'cross-site' &&
    (origin === null ||
      allowedHosts.some((host) => origin === `${protocol}://${host}`))
  );
}

export function createAuth(database: DB, config: ReturnType<typeof readAuthConfig>) {
  return betterAuth({
    appName: 'Udalov Score',
    secret: config.secret,
    baseURL: config.baseURL,
    database: drizzleAdapter(database, {
      provider: 'pg',
      schema: authSchema,
      transaction: true,
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength,
      maxPasswordLength,
      requireEmailVerification: false,
      autoSignIn: true,
    },
    user: { deleteUser: { enabled: true } },
    plugins: [
      username({
        minUsernameLength,
        maxUsernameLength,
        usernameValidator: (value) => usernameCharacters.test(value),
      }),
    ],
    advanced: {
      disableOriginCheck: false,
      disableCSRFCheck: false,
      ipAddress: { ipAddressHeaders: config.ipAddressHeaders },
    },
    session: { cookieCache: { enabled: false }, deferSessionRefresh: true },
    rateLimit: {
      enabled: true,
      storage: 'database',
      customRules: {
        '/sign-up/email': { window: 60, max: 5 },
        '/sign-in/username': { window: 60, max: 5 },
        '/is-username-available': { window: 60, max: 30 },
        '/update-user': { window: 60, max: 10 },
        '/delete-user': { window: 60, max: 5 },
      },
    },
    telemetry: { enabled: false },
  });
}
