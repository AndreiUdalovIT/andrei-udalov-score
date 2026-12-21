'use client';

import { useEffect, useState } from 'react';

import {
  favoriteCardBatchSize,
  type FavoriteTeamCardData,
  type FavoriteTeamCardsResponse,
} from '@/lib/football/favorite-team-card';

type CardLoad =
  { status: 'ready'; card: FavoriteTeamCardData } | { status: 'missing' | 'error' };

export function useFavoriteTeamCards(teamIds: readonly number[], hydrated: boolean) {
  const [loaded, setLoaded] = useState<Partial<Record<number, CardLoad>>>({});
  const batch = hydrated
    ? teamIds
        .filter((id) => !loaded[id])
        .sort((a, b) => a - b)
        .slice(0, favoriteCardBatchSize)
        .join(',')
    : '';

  useEffect(() => {
    if (!batch) return;
    const controller = new AbortController();
    const requestedIds = batch.split(',').map(Number);

    async function loadCards() {
      const entries: Record<number, CardLoad> = {};
      try {
        const response = await fetch(`/api/favorite-teams?ids=${batch}`, {
          signal: controller.signal,
          cache: 'no-store',
        });
        if (!response.ok) throw new Error('favorite cards unavailable');
        const result: FavoriteTeamCardsResponse = await response.json();
        if (!Array.isArray(result.cards)) throw new Error('invalid favorite cards');

        for (const id of requestedIds) {
          const entry = result.cards.find((item) => item.teamId === id);
          entries[id] = entry?.error
            ? { status: 'error' }
            : entry?.card === null
              ? { status: 'missing' }
              : entry?.card?.team.id === id
                ? { status: 'ready', card: entry.card }
                : { status: 'error' };
        }
      } catch {
        for (const id of requestedIds) entries[id] = { status: 'error' };
      }
      if (!controller.signal.aborted) {
        setLoaded((previous) => ({ ...previous, ...entries }));
      }
    }

    void loadCards();
    return () => controller.abort();
  }, [batch]);

  function retry(teamId: number) {
    setLoaded((previous) => {
      const updated = { ...previous };
      delete updated[teamId];
      return updated;
    });
  }

  return { loaded, retry };
}
