'use client';

import { useEffect, useLayoutEffect } from 'react';
import { toast } from 'sonner';

import { useAuth } from '@/components/auth/auth-provider';
import { useFavoriteTeams } from '@/lib/football/favorite-teams';

/** Connect the browser list to the current authenticated account. */
export function FavoriteTeamsHydration() {
  const { accountId, sessionReady } = useAuth();
  const syncStatus = useFavoriteTeams((state) => state.syncStatus);

  useLayoutEffect(() => {
    if (sessionReady) void useFavoriteTeams.getState().selectAccount(accountId);
  }, [accountId, sessionReady]);

  useEffect(() => {
    if (!sessionReady || !accountId) return;
    function refresh() {
      if (document.visibilityState === 'visible') {
        void useFavoriteTeams.getState().refreshAccount();
      }
    }
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('online', refresh);
    return () => {
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('online', refresh);
    };
  }, [accountId, sessionReady]);

  useEffect(() => {
    if (syncStatus === 'error') {
      toast.error('Не удалось синхронизировать избранное. Попробуйте ещё раз.');
    }
  }, [syncStatus]);

  return null;
}
