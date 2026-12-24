import { render, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { favoritesAccountHeader } from '@/lib/football/account-favorites';
import {
  favoriteTeamsStorageKey,
  useFavoriteTeams,
} from '@/lib/football/favorite-teams';

import { FavoriteTeamsHydration } from './favorite-teams-hydration';

const session = vi.hoisted(() => ({
  accountId: null as string | null,
  sessionReady: false,
}));
vi.mock('@/components/auth/auth-provider', () => ({ useAuth: () => session }));
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

it('waits for the session, synchronizes through the account API and restores guest mode on logout', async () => {
  localStorage.setItem(
    favoriteTeamsStorageKey,
    JSON.stringify({ state: { teamIds: [901] }, version: 1 }),
  );
  const fetch = vi.fn(async (_url: string, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    if (headers.get(favoritesAccountHeader) === 'alice') {
      expect(init?.method).toBe('POST');
      expect(JSON.parse(String(init?.body))).toEqual({
        action: 'merge',
        teamIds: [901],
      });
      return Response.json({ favorites: { teamIds: [903, 901], revision: 1 } });
    }
    expect(headers.get(favoritesAccountHeader)).toBe('bob');
    expect(init?.method).toBe('GET');
    return Response.json({ favorites: { teamIds: [902], revision: 1 } });
  });
  vi.stubGlobal('fetch', fetch);

  const { rerender } = render(<FavoriteTeamsHydration />);
  expect(useFavoriteTeams.getState().hydrated).toBe(false);
  expect(fetch).not.toHaveBeenCalled();

  session.sessionReady = true;
  rerender(<FavoriteTeamsHydration />);
  await waitFor(() => expect(useFavoriteTeams.getState().teamIds).toEqual([901]));

  session.accountId = 'alice';
  rerender(<FavoriteTeamsHydration />);
  await waitFor(() =>
    expect(useFavoriteTeams.getState().teamIds).toEqual([903, 901]),
  );
  expect(fetch).toHaveBeenCalledWith(
    '/api/account/favorites',
    expect.objectContaining({
      credentials: 'same-origin',
      cache: 'no-store',
    }),
  );
  expect(
    JSON.parse(localStorage.getItem(favoriteTeamsStorageKey)!).state.teamIds,
  ).toEqual([]);

  session.accountId = 'bob';
  rerender(<FavoriteTeamsHydration />);
  expect(useFavoriteTeams.getState().teamIds).toEqual([]);
  await waitFor(() => expect(useFavoriteTeams.getState().teamIds).toEqual([902]));

  session.accountId = null;
  rerender(<FavoriteTeamsHydration />);
  await waitFor(() =>
    expect(useFavoriteTeams.getState()).toMatchObject({
      hydrated: true,
      teamIds: [],
      syncStatus: 'guest',
    }),
  );
});
