'use client';

import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';

import { safeLocalStorage } from '@/lib/storage/safe-local-storage';

export const favoriteTeamsStorageKey = 'football-favorite-teams';

function isTeamId(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value > 0 &&
    value <= 2_147_483_647
  );
}

export function parseFavoriteTeamIds(value: unknown): number[] {
  return Array.isArray(value) ? [...new Set(value.filter(isTeamId))] : [];
}

/** Restore a removed team near its surviving neighbors if the list has changed. */
export function favoriteRestorePosition(
  originalIds: readonly number[],
  position: number,
  currentIds: readonly number[],
): number {
  const next = originalIds.slice(position + 1).find((id) => currentIds.includes(id));
  if (next !== undefined) return currentIds.indexOf(next);

  const previous = originalIds
    .slice(0, position)
    .reverse()
    .find((id) => currentIds.includes(id));
  return previous !== undefined
    ? currentIds.indexOf(previous) + 1
    : Math.min(position, currentIds.length);
}

type FavoriteTeamsState = {
  teamIds: number[];
  hydrated: boolean;
  setTeamIds: (teamIds: readonly number[]) => void;
  addTeam: (teamId: number, position?: number) => void;
  /** Returns the previous position for undo, or null if the team was not present. */
  removeTeam: (teamId: number) => number | null;
};

export function createFavoriteTeamsStore(storage: StateStorage = safeLocalStorage) {
  const store = create<FavoriteTeamsState>()(
    persist(
      (set, get) => ({
        teamIds: [],
        hydrated: false,
        setTeamIds: (teamIds) => {
          if (!get().hydrated) return;
          set({ teamIds: parseFavoriteTeamIds(teamIds) });
        },
        addTeam: (teamId, position) => {
          const { teamIds, hydrated } = get();
          if (!hydrated || !isTeamId(teamId) || teamIds.includes(teamId)) return;
          const index =
            position === undefined || !Number.isInteger(position)
              ? teamIds.length
              : Math.min(Math.max(position, 0), teamIds.length);
          set({
            teamIds: [...teamIds.slice(0, index), teamId, ...teamIds.slice(index)],
          });
        },
        removeTeam: (teamId) => {
          const { teamIds, hydrated } = get();
          const index = teamIds.indexOf(teamId);
          if (!hydrated || index < 0) return null;
          set({
            teamIds: [...teamIds.slice(0, index), ...teamIds.slice(index + 1)],
          });
          return index;
        },
      }),
      {
        name: favoriteTeamsStorageKey,
        version: 1,
        skipHydration: true,
        storage: createJSONStorage(() => storage),
        partialize: ({ teamIds }) => ({ teamIds }),
        merge: (saved, current) => ({
          ...current,
          hydrated: true,
          teamIds:
            typeof saved === 'object' && saved !== null && 'teamIds' in saved
              ? parseFavoriteTeamIds(saved.teamIds)
              : current.teamIds,
        }),
        // Invalid JSON must not leave the interface permanently waiting for hydration.
        onRehydrateStorage: () => (_state, error) => {
          if (error) store.setState({ hydrated: true });
        },
      },
    ),
  );

  return store;
}

export const useFavoriteTeams = createFavoriteTeamsStore();
