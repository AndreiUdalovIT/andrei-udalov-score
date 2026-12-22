import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { favoriteCardBatchSize } from '@/lib/football/favorite-team-card';

import { GET } from './route';

const mocks = vi.hoisted(() => ({
  getFavoriteTeamCard: vi.fn(),
  connection: vi.fn(),
}));

vi.mock('next/server', () => ({ connection: mocks.connection }));
vi.mock('@/server/queries/favorite-teams', () => ({
  getFavoriteTeamCard: mocks.getFavoriteTeamCard,
}));

beforeEach(() => {
  vi.stubEnv('DATABASE_URL', 'fixture');
  mocks.getFavoriteTeamCard.mockReset();
  mocks.connection.mockReset();
});

afterEach(() => vi.unstubAllEnvs());

function request(query = '') {
  return new Request(`http://localhost/api/favorite-teams${query}`);
}

it('serves distinct requested cards in order and identifies a missing club', async () => {
  const card = {
    team: { id: 901, name: 'Northbridge' },
    form: [],
    lastMatch: null,
    nextMatch: null,
  };
  mocks.getFavoriteTeamCard.mockImplementation((id) => (id === 901 ? card : null));
  const response = await GET(request('?ids=901,999,901'));
  expect(response.status).toBe(200);
  expect(response.headers.get('Cache-Control')).toBe('no-store');
  expect(await response.json()).toEqual({
    cards: [
      { teamId: 901, card },
      { teamId: 999, card: null },
    ],
  });
  expect(mocks.getFavoriteTeamCard.mock.calls).toEqual([[901], [999]]);
});

it.each([
  '',
  '?ids=',
  '?ids=1&ids=2',
  '?ids=0',
  '?ids=-1',
  '?ids=1.5',
  '?ids=1,',
  '?ids=2147483648',
  `?ids=${Array.from({ length: favoriteCardBatchSize + 1 }, (_, index) => index + 1).join(',')}`,
])('rejects invalid batches without database queries: %s', async (query) => {
  const response = await GET(request(query));
  expect(response.status).toBe(400);
  expect(mocks.getFavoriteTeamCard).not.toHaveBeenCalled();
});

it('returns unavailable without configured database access', async () => {
  vi.stubEnv('DATABASE_URL', '');
  expect((await GET(request('?ids=901'))).status).toBe(503);
  expect(mocks.getFavoriteTeamCard).not.toHaveBeenCalled();
});

it('sanitizes database failures', async () => {
  mocks.getFavoriteTeamCard.mockRejectedValue(new Error('private database details'));
  const response = await GET(request('?ids=901'));
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ error: 'favorite team data unavailable' });
});

it('keeps successfully loaded cards when one club query fails', async () => {
  mocks.getFavoriteTeamCard
    .mockResolvedValueOnce(null)
    .mockRejectedValueOnce(new Error('private database details'));
  const response = await GET(request('?ids=901,902'));
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    cards: [
      { teamId: 901, card: null },
      { teamId: 902, card: null, error: 'unavailable' },
    ],
  });
});
