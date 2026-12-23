import { describe, expect, it, vi } from 'vitest';

import { readAuthConfig } from './config';

vi.mock('server-only', () => ({}));

const secret = 'test-secret-with-sufficient-length-for-auth-configuration-only';

describe('auth configuration', () => {
  it('uses the configured local origin and rejects untrusted IP headers', () => {
    expect(
      readAuthConfig({
        BETTER_AUTH_SECRET: secret,
        BETTER_AUTH_URL: 'http://127.0.0.1:3100',
      }),
    ).toEqual({
      secret,
      baseURL: { allowedHosts: ['127.0.0.1:3100'], protocol: 'http' },
      ipAddressHeaders: [],
    });
  });

  it('allows only the current preview deployment and branch domains', () => {
    expect(
      readAuthConfig({
        BETTER_AUTH_SECRET: secret,
        VERCEL: '1',
        VERCEL_ENV: 'preview',
        VERCEL_URL: 'score-preview.vercel.app',
        VERCEL_BRANCH_URL: 'score-branch.vercel.app',
        VERCEL_PROJECT_PRODUCTION_URL: 'score.vercel.app',
        BETTER_AUTH_URL: 'https://other.example.com',
      }),
    ).toEqual({
      secret,
      baseURL: {
        allowedHosts: ['score-preview.vercel.app', 'score-branch.vercel.app'],
        protocol: 'https',
      },
      ipAddressHeaders: ['x-vercel-forwarded-for'],
    });
  });

  it('includes the production domain on the production deployment', () => {
    expect(
      readAuthConfig({
        BETTER_AUTH_SECRET: secret,
        VERCEL: '1',
        VERCEL_ENV: 'production',
        VERCEL_URL: 'score-deployment.vercel.app',
        VERCEL_BRANCH_URL: 'score-deployment.vercel.app',
        VERCEL_PROJECT_PRODUCTION_URL: 'score.vercel.app',
      }).baseURL,
    ).toEqual({
      allowedHosts: ['score-deployment.vercel.app', 'score.vercel.app'],
      protocol: 'https',
    });
  });

  it('requires a secret and an explicit valid deployment host', () => {
    expect(() => readAuthConfig({})).toThrow('BETTER_AUTH_SECRET');
    expect(() => readAuthConfig({ BETTER_AUTH_SECRET: 'short' })).toThrow(
      'BETTER_AUTH_SECRET',
    );
    expect(() =>
      readAuthConfig({
        BETTER_AUTH_SECRET: secret,
        BETTER_AUTH_URL: 'https://example.com/path',
      }),
    ).toThrow('BETTER_AUTH_URL');
    expect(() =>
      readAuthConfig({ BETTER_AUTH_SECRET: secret, VERCEL: '1' }),
    ).toThrow('Vercel deployment URLs');
  });
});
