'use client';

import { create } from 'zustand';

export type MatchTeamIds = {
  homeTeamId: number | null;
  awayTeamId: number | null;
};

/** The filter follows navigation in this tab; only the selected club IDs are persisted. */
export const useFavoriteMatchFilter = create<{
  onlyFavorites: boolean;
  setOnlyFavorites: (value: boolean) => void;
}>((set) => ({
  onlyFavorites: false,
  setOnlyFavorites: (onlyFavorites) => set({ onlyFavorites }),
}));

export function isFavoriteMatch(
  { homeTeamId, awayTeamId }: MatchTeamIds,
  teamIds: readonly number[],
): boolean {
  return (
    (homeTeamId !== null && teamIds.includes(homeTeamId)) ||
    (awayTeamId !== null && teamIds.includes(awayTeamId))
  );
}

export function filterFavoriteMatches<T extends MatchTeamIds>(
  matches: readonly T[],
  teamIds: readonly number[],
  onlyFavorites: boolean,
): readonly T[] {
  return onlyFavorites
    ? matches.filter((match) => isFavoriteMatch(match, teamIds))
    : matches;
}
