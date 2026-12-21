import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { GET } from './route';

const mocks = vi.hoisted(() => ({
  getSearchIndex: vi.fn(),
  connection: vi.fn(),
}));

vi.mock('next/server', () => ({ connection: mocks.connection }));
vi.mock('@/server/queries/search', () => ({ getSearchIndex: mocks.getSearchIndex }));

beforeEach(() => {
  vi.stubEnv('DATABASE_URL', 'fixture');
  mocks.getSearchIndex.mockReset();
  mocks.connection.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

it('serves the cached index with no client HTTP cache', async () => {
  const index = {
    teams: [],
    competitions: [{ code: 'PL', name: 'Premier League', emblem: null }],
  };
  mocks.getSearchIndex.mockResolvedValue(index);
  const response = await GET();

  expect(response.status).toBe(200);
  expect(response.headers.get('Cache-Control')).toBe('no-store');
  expect(await response.json()).toEqual(index);
  expect(mocks.connection).toHaveBeenCalledOnce();
});

it('returns unavailable without accessing the database when it is not configured', async () => {
  vi.stubEnv('DATABASE_URL', '');
  const response = await GET();

  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ error: 'search data unavailable' });
  expect(mocks.getSearchIndex).not.toHaveBeenCalled();
});

it('returns a sanitized error when the index cannot be loaded', async () => {
  mocks.getSearchIndex.mockRejectedValue(new Error('private database details'));
  const response = await GET();

  expect(response.status).toBe(503);
  expect(response.headers.get('Cache-Control')).toBe('no-store');
  expect(await response.json()).toEqual({ error: 'search data unavailable' });
});
