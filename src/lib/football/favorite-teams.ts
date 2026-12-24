'use client';

import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';

import { safeLocalStorage } from '@/lib/storage/safe-local-storage';

import type { AccountFavorites } from './account-favorites';
import {
  FavoritesSessionChanged,
  requestAccountFavorites,
  type AccountFavoritesClient,
} from './account-favorites-client';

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

type FavoriteEdit = { before: readonly number[]; after: readonly number[] };

function sameOrder(left: readonly number[], right: readonly number[]) {
  return (
    left.length === right.length && left.every((id, index) => id === right[index])
  );
}

/** Reapply local membership and order changes over a newer server list. */
function applyEdit(current: readonly number[], { before, after }: FavoriteEdit) {
  if (sameOrder(current, before)) return [...after];

  const original = new Set(before);
  const desired = new Set(after);
  const next = current.filter((id) => !original.has(id) || desired.has(id));

  for (const [position, id] of after.entries()) {
    if (!original.has(id) && !next.includes(id)) {
      next.splice(favoriteRestorePosition(after, position, next), 0, id);
    }
  }

  // Keep concurrent additions and removals. Only change relative order when
  // the user actually reordered clubs shared by the old and new lists.
  if (
    !sameOrder(
      before.filter((id) => desired.has(id)),
      after.filter((id) => original.has(id)),
    )
  ) {
    const ordered = after.filter((id) => next.includes(id));
    let index = 0;
    return next.map((id) => (desired.has(id) ? ordered[index++]! : id));
  }
  return next;
}

type FavoriteTeamsState = {
  teamIds: number[];
  hydrated: boolean;
  accountId: string | null;
  scopeVersion: number;
  syncStatus: 'guest' | 'loading' | 'ready' | 'saving' | 'error';
  selectAccount: (accountId: string | null) => Promise<void>;
  refreshAccount: () => Promise<void>;
  setTeamIds: (teamIds: readonly number[], originalIds?: readonly number[]) => void;
  addTeam: (teamId: number, position?: number) => void;
  /** Returns the previous position for undo, or null if the team was not present. */
  removeTeam: (teamId: number) => number | null;
};

export function createFavoriteTeamsStore(
  storage: StateStorage = safeLocalStorage,
  client: AccountFavoritesClient = requestAccountFavorites,
) {
  let scope = 0;
  let guestIds: number[] = [];
  let confirmed: AccountFavorites | null = null;
  let pending: FavoriteEdit[] = [];
  let loading = false;
  let saving = false;
  let refreshing = false;
  let needsMerge = true;

  // Persist exclusively the guest list, even as the account list changes.
  const guestStorage: StateStorage = {
    getItem: (name) => storage.getItem(name),
    setItem: (name, value) => {
      if (store.getState().accountId === null && store.getState().hydrated) {
        return storage.setItem(name, value);
      }
    },
    removeItem: (name) => storage.removeItem(name),
  };

  async function readGuestIds(): Promise<number[] | null> {
    try {
      const raw = await storage.getItem(favoriteTeamsStorageKey);
      if (raw === null) return null;
      const saved = JSON.parse(raw);
      return saved.version === 1 || saved.version === undefined
        ? parseFavoriteTeamIds(saved.state?.teamIds)
        : null;
    } catch {
      return null;
    }
  }

  function projectEdits() {
    return pending.reduce(
      (ids, edit) => applyEdit(ids, edit),
      confirmed?.teamIds ?? [],
    );
  }

  function fail(error: unknown) {
    pending = [];
    const sessionChanged = error instanceof FavoritesSessionChanged;
    if (sessionChanged) confirmed = null;
    store.setState({
      teamIds: confirmed?.teamIds ?? [],
      hydrated: confirmed !== null,
      syncStatus: 'error',
    });
  }

  async function saveEdits(accountId: string, version: number) {
    if (saving || loading || !confirmed) return;
    saving = true;
    try {
      while (pending.length > 0 && scope === version) {
        const edit = pending[0]!;
        let accepted = false;
        for (let attempt = 0; attempt < 3; attempt++) {
          const teamIds = applyEdit(confirmed.teamIds, edit);
          if (sameOrder(teamIds, confirmed.teamIds)) {
            accepted = true;
            break;
          }
          const result = await client(accountId, {
            action: 'replace',
            revision: confirmed.revision,
            teamIds,
          });
          if (scope !== version) return;
          confirmed = result.favorites;
          if (result.kind === 'ok') {
            accepted = true;
            break;
          }
        }
        if (!accepted) throw new Error('Favorites changed repeatedly');
        pending.shift();
        store.setState({
          teamIds: projectEdits(),
          syncStatus: pending.length ? 'saving' : 'ready',
        });
      }
    } catch (error) {
      if (scope === version) fail(error);
    } finally {
      if (scope === version) saving = false;
    }
  }

  async function loadAccount(accountId: string, version: number) {
    if (loading || saving) return;
    loading = true;
    store.setState({ syncStatus: 'loading' });
    try {
      const requested = needsMerge ? guestIds : [];
      const result = await client(
        accountId,
        requested.length ? { action: 'merge', teamIds: requested } : undefined,
      );
      if (scope !== version) return;
      if (result.kind !== 'ok') throw new Error('Favorites loading failed');

      if (requested.length) {
        const merged = new Set(result.favorites.teamIds);
        const latest = (await readGuestIds()) ?? guestIds;
        if (scope !== version) return;
        // Acknowledge only IDs from this merge. Preserve guest edits made in
        // another tab while the request was in flight, as well as unknown IDs.
        const acknowledged = new Set(requested.filter((id) => merged.has(id)));
        guestIds = latest.filter((id) => !acknowledged.has(id));
        try {
          await storage.setItem(
            favoriteTeamsStorageKey,
            JSON.stringify({ state: { teamIds: guestIds }, version: 1 }),
          );
        } catch {
          // A saved account remains usable if local storage is unavailable.
        }
        if (scope !== version) return;
      }
      needsMerge = false;
      confirmed = result.favorites;
      store.setState({
        teamIds: projectEdits(),
        hydrated: true,
        syncStatus: pending.length ? 'saving' : 'ready',
      });
    } catch (error) {
      if (scope === version) fail(error);
    } finally {
      if (scope === version) {
        loading = false;
        if (pending.length) void saveEdits(accountId, version);
      }
    }
  }

  const store = create<FavoriteTeamsState>()(
    persist(
      (set, get) => ({
        teamIds: [],
        hydrated: false,
        accountId: null,
        scopeVersion: 0,
        syncStatus: 'guest',
        selectAccount: async (accountId) => {
          const previous = get();
          if (previous.accountId === accountId) {
            if (accountId === null && !previous.hydrated)
              await store.persist.rehydrate();
            return;
          }

          if (previous.accountId === null && previous.hydrated)
            guestIds = previous.teamIds;
          const version = ++scope;
          confirmed = null;
          pending = [];
          loading = false;
          saving = false;
          refreshing = false;
          needsMerge = true;
          set({
            accountId,
            scopeVersion: version,
            syncStatus: accountId === null ? 'guest' : 'loading',
            teamIds: [],
            hydrated: false,
          });
          if (previous.accountId !== null || !previous.hydrated) {
            const saved = await readGuestIds();
            if (scope !== version) return;
            if (saved !== null) guestIds = saved;
          }
          if (accountId === null) {
            set({ teamIds: guestIds, hydrated: true });
          } else {
            await loadAccount(accountId, version);
          }
        },
        refreshAccount: async () => {
          const { accountId, syncStatus } = get();
          if (
            accountId === null ||
            syncStatus === 'loading' ||
            saving ||
            loading ||
            refreshing
          )
            return;
          const version = scope;
          if (syncStatus === 'error') {
            await loadAccount(accountId, version);
            return;
          }
          refreshing = true;
          try {
            const result = await client(accountId);
            if (scope !== version || saving || loading || pending.length > 0) return;
            if (
              result.kind === 'ok' &&
              confirmed &&
              result.favorites.revision >= confirmed.revision
            ) {
              confirmed = result.favorites;
              set({ teamIds: confirmed.teamIds });
            }
          } catch (error) {
            if (scope === version && !saving && !loading) fail(error);
          } finally {
            if (scope === version) refreshing = false;
          }
        },
        setTeamIds: (teamIds, originalIds) => {
          const current = get();
          if (!current.hydrated) return;
          const edit = {
            before: originalIds ?? current.teamIds,
            after: parseFavoriteTeamIds(teamIds),
          };
          const next = applyEdit(current.teamIds, edit);
          if (sameOrder(next, current.teamIds)) return;

          if (current.accountId === null) {
            set({ teamIds: next });
          } else {
            pending.push(edit);
            set({ teamIds: next, syncStatus: 'saving' });
            void saveEdits(current.accountId, scope);
          }
        },
        addTeam: (teamId, position) => {
          const { teamIds, hydrated, setTeamIds } = get();
          if (!hydrated || !isTeamId(teamId) || teamIds.includes(teamId)) return;
          const index =
            position === undefined || !Number.isInteger(position)
              ? teamIds.length
              : Math.min(Math.max(position, 0), teamIds.length);
          setTeamIds([...teamIds.slice(0, index), teamId, ...teamIds.slice(index)]);
        },
        removeTeam: (teamId) => {
          const { teamIds, hydrated, setTeamIds } = get();
          const index = teamIds.indexOf(teamId);
          if (!hydrated || index < 0) return null;
          setTeamIds(teamIds.filter((id) => id !== teamId));
          return index;
        },
      }),
      {
        name: favoriteTeamsStorageKey,
        version: 1,
        skipHydration: true,
        storage: createJSONStorage(() => guestStorage),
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
