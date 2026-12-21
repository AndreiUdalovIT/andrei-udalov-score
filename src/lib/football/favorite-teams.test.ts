import { afterEach, describe, expect, it, vi } from 'vitest';
import type { StateStorage } from 'zustand/middleware';

import {
  createFavoriteTeamsStore,
  favoriteRestorePosition,
  favoriteTeamsStorageKey,
  parseFavoriteTeamIds,
} from './favorite-teams';

function memoryStorage(initialValue?: string) {
  const items = new Map<string, string>();
  if (initialValue !== undefined) items.set(favoriteTeamsStorageKey, initialValue);
  return {
    getItem: (name) => items.get(name) ?? null,
    setItem: (name, value) => {
      items.set(name, value);
    },
    removeItem: (name) => {
      items.delete(name);
    },
  } satisfies StateStorage;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('guest favorite teams', () => {
  it('accepts only distinct positive database IDs in their original order', () => {
    expect(
      parseFavoriteTeamIds([
        3,
        '4',
        null,
        0,
        -1,
        2,
        3,
        1.5,
        2_147_483_648,
        2_147_483_647,
      ]),
    ).toEqual([3, 2, 2_147_483_647]);
    expect(parseFavoriteTeamIds({ teamIds: [1] })).toEqual([]);
  });

  it('waits for hydration and never overwrites stored IDs before they are read', async () => {
    const saved = JSON.stringify({
      state: { teamIds: [904, 901, 904, null, 902] },
      version: 1,
    });
    const storage = memoryStorage(saved);
    const store = createFavoriteTeamsStore(storage);

    expect(store.getState()).toMatchObject({ hydrated: false, teamIds: [] });
    store.getState().setTeamIds([1]);
    store.getState().addTeam(2);
    expect(store.getState().removeTeam(904)).toBeNull();
    expect(storage.getItem(favoriteTeamsStorageKey)).toBe(saved);

    await store.persist.rehydrate();

    expect(store.getState()).toMatchObject({
      hydrated: true,
      teamIds: [904, 901, 902],
    });
    expect(store.getInitialState()).toMatchObject({ hydrated: false, teamIds: [] });
  });

  it('updates, persists and restores the ordered list without duplicates', async () => {
    const storage = memoryStorage();
    const store = createFavoriteTeamsStore(storage);
    await store.persist.rehydrate();

    store.getState().setTeamIds([902, 901, 903, 902]);
    store.getState().addTeam(901);
    store.getState().addTeam(904);
    store.getState().addTeam(0);
    expect(store.getState().teamIds).toEqual([902, 901, 903, 904]);

    const position = store.getState().removeTeam(901);
    expect(position).toBe(1);
    expect(store.getState().removeTeam(901)).toBeNull();
    expect(store.getState().teamIds).toEqual([902, 903, 904]);
    store.getState().addTeam(905);
    store.getState().addTeam(901, position!);
    store.getState().addTeam(901, 0);

    const expected = [902, 901, 903, 904, 905];
    expect(store.getState().teamIds).toEqual(expected);
    expect(JSON.parse(storage.getItem(favoriteTeamsStorageKey)!)).toEqual({
      state: { teamIds: expected },
      version: 1,
    });

    const reopened = createFavoriteTeamsStore(storage);
    await reopened.persist.rehydrate();
    expect(reopened.getState()).toMatchObject({ hydrated: true, teamIds: expected });
  });

  it('clamps a restored position to the current list', async () => {
    const store = createFavoriteTeamsStore(memoryStorage());
    await store.persist.rehydrate();
    store.getState().setTeamIds([1, 2, 3]);
    const position = store.getState().removeTeam(3);
    store.getState().removeTeam(2);
    store.getState().addTeam(3, position!);
    expect(store.getState().teamIds).toEqual([1, 3]);
  });

  it('recovers from invalid JSON and can save new favorites', async () => {
    const storage = memoryStorage('{broken');
    const store = createFavoriteTeamsStore(storage);
    await store.persist.rehydrate();
    expect(store.getState()).toMatchObject({ hydrated: true, teamIds: [] });

    store.getState().addTeam(901);
    expect(JSON.parse(storage.getItem(favoriteTeamsStorageKey)!)).toEqual({
      state: { teamIds: [901] },
      version: 1,
    });
  });

  it('ignores an unknown storage version while leaving the stored value intact', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const saved = JSON.stringify({ state: { teamIds: [901] }, version: 2 });
    const storage = memoryStorage(saved);
    const store = createFavoriteTeamsStore(storage);
    await store.persist.rehydrate();
    expect(store.getState()).toMatchObject({ hydrated: true, teamIds: [] });
    expect(storage.getItem(favoriteTeamsStorageKey)).toBe(saved);
  });

  it('keeps working in memory if the browser blocks storage access', async () => {
    vi.stubGlobal('window', {
      get localStorage() {
        throw new Error('Storage blocked');
      },
    });
    const store = createFavoriteTeamsStore();
    await store.persist.rehydrate();

    store.getState().addTeam(901);
    expect(store.getState()).toMatchObject({ hydrated: true, teamIds: [901] });
    expect(store.getState().removeTeam(901)).toBe(0);
    expect(store.getState().teamIds).toEqual([]);
  });
});

describe('favorite removal undo position', () => {
  it('restores a team before the nearest surviving following team', () => {
    expect(favoriteRestorePosition([1, 2, 3, 4], 1, [1, 4, 5])).toBe(1);
    expect(favoriteRestorePosition([1, 2, 3, 4], 1, [4, 5])).toBe(0);
  });

  it('restores after a preceding team or clamps the position if no neighbors remain', () => {
    expect(favoriteRestorePosition([1, 2, 3], 2, [1, 4])).toBe(1);
    expect(favoriteRestorePosition([1, 2, 3], 2, [4])).toBe(1);
    expect(favoriteRestorePosition([1], 0, [])).toBe(0);
  });

  it('keeps the original order when nearby removals are undone in either order', async () => {
    for (const undoOrder of [
      [1, 2],
      [2, 1],
    ]) {
      const store = createFavoriteTeamsStore(memoryStorage());
      await store.persist.rehydrate();
      store.getState().setTeamIds([1, 2, 3]);
      const firstOrder = store.getState().teamIds;
      const firstPosition = store.getState().removeTeam(1)!;
      const secondOrder = store.getState().teamIds;
      const secondPosition = store.getState().removeTeam(2)!;
      for (const id of undoOrder) {
        const original = id === 1 ? firstOrder : secondOrder;
        const position = id === 1 ? firstPosition : secondPosition;
        store
          .getState()
          .addTeam(
            id,
            favoriteRestorePosition(original, position, store.getState().teamIds),
          );
      }
      expect(store.getState().teamIds).toEqual([1, 2, 3]);
    }
  });
});
