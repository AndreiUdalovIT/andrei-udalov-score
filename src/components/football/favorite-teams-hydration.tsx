'use client';

import { useEffect } from 'react';

import { useFavoriteTeams } from '@/lib/football/favorite-teams';

/** Read guest preferences only after the browser has hydrated the server HTML. */
export function FavoriteTeamsHydration() {
  useEffect(() => {
    if (!useFavoriteTeams.getState().hydrated) {
      void useFavoriteTeams.persist.rehydrate();
    }
  }, []);

  return null;
}
