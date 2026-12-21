'use client';

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import {
  siteCompetitionCodes,
  type SiteCompetitionCode,
} from '@/lib/config/competitions';

import type { SearchIndex, SearchResult } from './search-index';

export type RecentSearch =
  { kind: 'team'; id: number } | { kind: 'competition'; code: SiteCompetitionCode };

const historyLimit = 6;

export function searchResultKey(result: RecentSearch): string {
  return result.kind === 'team' ? `team-${result.id}` : `competition-${result.code}`;
}

export function parseRecentSearches(value: unknown): RecentSearch[] {
  if (!Array.isArray(value)) return [];
  const recent: RecentSearch[] = [];
  const seen = new Set<string>();

  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    let entry: RecentSearch;
    if (
      item.kind === 'team' &&
      Number.isInteger(item.id) &&
      item.id > 0 &&
      item.id <= 2_147_483_647
    ) {
      entry = { kind: 'team', id: item.id };
    } else if (
      item.kind === 'competition' &&
      siteCompetitionCodes.includes(item.code)
    ) {
      entry = { kind: 'competition', code: item.code };
    } else {
      continue;
    }

    const key = searchResultKey(entry);
    if (seen.has(key)) continue;
    seen.add(key);
    recent.push(entry);
    if (recent.length === historyLimit) break;
  }

  return recent;
}

export function resolveRecentSearches(
  index: SearchIndex,
  recent: readonly RecentSearch[],
): SearchResult[] {
  return recent.flatMap<SearchResult>((entry) => {
    if (entry.kind === 'team') {
      const team = index.teams.find(({ id }) => id === entry.id);
      return team ? [{ ...team, kind: 'team' }] : [];
    }
    const competition = index.competitions.find(({ code }) => code === entry.code);
    return competition ? [{ ...competition, kind: 'competition' }] : [];
  });
}

type SearchHistoryState = {
  recent: RecentSearch[];
  remember: (result: SearchResult) => void;
  clear: () => void;
};

export const useSearchHistory = create<SearchHistoryState>()(
  persist(
    (set) => ({
      recent: [],
      remember: (result) => {
        const entry: RecentSearch =
          result.kind === 'team'
            ? { kind: 'team', id: result.id }
            : { kind: 'competition', code: result.code };
        set(({ recent }) => ({
          recent: [
            entry,
            ...recent.filter(
              (item) => searchResultKey(item) !== searchResultKey(entry),
            ),
          ].slice(0, historyLimit),
        }));
      },
      clear: () => set({ recent: [] }),
    }),
    {
      name: 'football-search-history',
      version: 1,
      skipHydration: true,
      partialize: ({ recent }) => ({ recent }),
      merge: (saved, current) => ({
        ...current,
        recent:
          typeof saved === 'object' && saved !== null && 'recent' in saved
            ? parseRecentSearches(saved.recent)
            : current.recent,
      }),
      // Search should still work when private browsing or storage quotas block local storage.
      storage: createJSONStorage(() => ({
        getItem(name) {
          try {
            return window.localStorage.getItem(name);
          } catch {
            return null;
          }
        },
        setItem(name, value) {
          try {
            window.localStorage.setItem(name, value);
          } catch {
            // Keep the in-memory history.
          }
        },
        removeItem(name) {
          try {
            window.localStorage.removeItem(name);
          } catch {
            // The in-memory history can still be cleared.
          }
        },
      })),
    },
  ),
);
