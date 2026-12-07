import { afterEach, describe, expect, it, vi } from 'vitest';

import { teams } from './schema';

vi.mock('server-only', () => ({}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('database client initialization', () => {
  it('can load a server module without a connection string', async () => {
    vi.stubEnv('DATABASE_URL', undefined);
    const { db } = await import('./client');

    expect(() => db.select()).toThrow('DATABASE_URL is not set');
  });

  it('uses the configured client when building a query', async () => {
    vi.stubEnv('DATABASE_URL', 'postgresql://test:test@db.example/test');
    const { db } = await import('./client');

    expect(db.select({ id: teams.id }).from(teams).toSQL().sql).toBe(
      'select "id" from "teams"',
    );
  });
});
