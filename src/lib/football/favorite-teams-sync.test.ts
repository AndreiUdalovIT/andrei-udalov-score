import { describe, expect, it, vi } from 'vitest';
import type { StateStorage } from 'zustand/middleware';

import type {
  AccountFavorites,
  AccountFavoritesMutation,
} from './account-favorites';
import {
  FavoritesSessionChanged,
  type AccountFavoritesResponse,
} from './account-favorites-client';
import { createFavoriteTeamsStore, favoriteTeamsStorageKey } from './favorite-teams';

function fixture(initialGuest: number[] = [902, 901]) {
  const saved = new Map([
    [
      favoriteTeamsStorageKey,
      JSON.stringify({ state: { teamIds: initialGuest }, version: 1 }),
    ],
  ]);
  const storage: StateStorage = {
    getItem: (name) => saved.get(name) ?? null,
    setItem: (name, value) => {
      saved.set(name, value);
    },
    removeItem: (name) => {
      saved.delete(name);
    },
  };
  const accounts = new Map<string, AccountFavorites>([
    ['alice', { teamIds: [903, 901], revision: 1 }],
    ['bob', { teamIds: [904], revision: 1 }],
  ]);
  const client = vi.fn(
    async (
      id: string,
      mutation?: AccountFavoritesMutation,
    ): Promise<AccountFavoritesResponse> => {
      const current = accounts.get(id)!;
      if (!mutation) return { kind: 'ok', favorites: current };
      if (mutation.action !== 'merge' && mutation.revision !== current.revision) {
        return { kind: 'conflict', favorites: current };
      }
      const teamIds =
        mutation.action === 'merge'
          ? [
              ...new Set([
                ...current.teamIds,
                ...mutation.teamIds.filter((teamId) => teamId < 1000),
              ]),
            ]
          : mutation.action === 'replace'
            ? mutation.teamIds
            : [];
      const favorites = { teamIds, revision: current.revision + 1 };
      accounts.set(id, favorites);
      return { kind: 'ok', favorites };
    },
  );
  const store = createFavoriteTeamsStore(storage, client);
  const localIds = () =>
    JSON.parse(saved.get(favoriteTeamsStorageKey)!).state.teamIds;
  return { store, client, accounts, localIds };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((success, failure) => {
    resolve = success;
    reject = failure;
  });
  return { promise, resolve, reject };
}

describe('account favorite teams synchronization', () => {
  it('merges the guest list only after confirmation and keeps account data out of storage', async () => {
    const { store, client, localIds } = fixture();
    await store.persist.rehydrate();
    const request = deferred<AccountFavoritesResponse>();
    client.mockReturnValueOnce(request.promise);
    const loading = store.getState().selectAccount('alice');
    expect(store.getState()).toMatchObject({
      hydrated: false,
      teamIds: [],
      syncStatus: 'loading',
    });
    expect(localIds()).toEqual([902, 901]);
    expect(client).toHaveBeenCalledWith('alice', {
      action: 'merge',
      teamIds: [902, 901],
    });

    request.resolve({
      kind: 'ok',
      favorites: { teamIds: [903, 901, 902], revision: 2 },
    });
    await loading;
    expect(store.getState()).toMatchObject({
      hydrated: true,
      teamIds: [903, 901, 902],
      syncStatus: 'ready',
    });
    expect(localIds()).toEqual([]);
    await store.getState().selectAccount(null);
    expect(store.getState()).toMatchObject({
      hydrated: true,
      teamIds: [],
      syncStatus: 'guest',
    });
    await store.getState().selectAccount('bob');
    expect(store.getState().teamIds).toEqual([904]);
    expect(localIds()).toEqual([]);
  });

  it('preserves the guest list on failure and merges it on retry', async () => {
    const { store, client, localIds } = fixture([902, 9999]);
    client.mockRejectedValueOnce(new Error('offline'));
    await store.getState().selectAccount('alice');
    expect(store.getState()).toMatchObject({ hydrated: false, syncStatus: 'error' });
    expect(localIds()).toEqual([902, 9999]);
    await store.getState().refreshAccount();
    expect(store.getState().teamIds).toEqual([903, 901, 902]);
    expect(localIds()).toEqual([9999]);
  });

  it('discards late responses when the account has changed', async () => {
    const { store, client, localIds } = fixture();
    await store.persist.rehydrate();
    const request = deferred<AccountFavoritesResponse>();
    client.mockReturnValueOnce(request.promise);
    const loading = store.getState().selectAccount('alice');
    await store.getState().selectAccount('bob');
    expect(store.getState().teamIds).toEqual([904, 902, 901]);
    request.resolve({
      kind: 'ok',
      favorites: { teamIds: [903, 901, 902], revision: 2 },
    });
    await loading;
    expect(store.getState()).toMatchObject({
      accountId: 'bob',
      teamIds: [904, 902, 901],
    });
    expect(localIds()).toEqual([]);
  });

  it('applies queued edits optimistically in order and rolls back a failed save', async () => {
    const { store, client, accounts, localIds } = fixture([]);
    await store.getState().selectAccount('alice');
    const request = deferred<AccountFavoritesResponse>();
    client.mockReturnValueOnce(request.promise);
    store.getState().addTeam(902);
    store.getState().removeTeam(903);
    expect(store.getState()).toMatchObject({
      teamIds: [901, 902],
      syncStatus: 'saving',
    });
    expect(localIds()).toEqual([]);

    const first = { teamIds: [903, 901, 902], revision: 2 };
    accounts.set('alice', first);
    request.resolve({ kind: 'ok', favorites: first });
    await vi.waitFor(() => expect(store.getState().syncStatus).toBe('ready'));
    expect(accounts.get('alice')?.teamIds).toEqual([901, 902]);

    client.mockRejectedValueOnce(new Error('offline'));
    store.getState().removeTeam(901);
    expect(store.getState().teamIds).toEqual([902]);
    await vi.waitFor(() => expect(store.getState().syncStatus).toBe('error'));
    expect(store.getState().teamIds).toEqual([901, 902]);
    expect(localIds()).toEqual([]);
  });

  it('rebases additions and removals over concurrent changes without reviving removed clubs', async () => {
    const { store, accounts } = fixture([]);
    await store.getState().selectAccount('alice');
    accounts.set('alice', { teamIds: [903, 904], revision: 2 });
    store.getState().addTeam(902);
    await vi.waitFor(() => expect(store.getState().syncStatus).toBe('ready'));
    expect(store.getState().teamIds).toEqual([903, 902, 904]);
    expect(accounts.get('alice')?.teamIds).toEqual([903, 902, 904]);
    accounts.set('alice', { teamIds: [903, 902, 904, 905], revision: 4 });
    store.getState().setTeamIds([902, 903], [903, 902, 904]);
    await vi.waitFor(() => expect(store.getState().syncStatus).toBe('ready'));
    expect(store.getState().teamIds).toEqual([902, 903, 905]);
  });

  it('does not retain an old account list when the session is revoked', async () => {
    const { store, client, localIds } = fixture([]);
    await store.getState().selectAccount('alice');
    client.mockRejectedValueOnce(new FavoritesSessionChanged());
    store.getState().addTeam(902);
    await vi.waitFor(() => expect(store.getState().syncStatus).toBe('error'));
    expect(store.getState()).toMatchObject({ hydrated: false, teamIds: [] });
    expect(localIds()).toEqual([]);
  });
});
