'use client';

import { useTheme } from 'next-themes';
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
} from 'react';
import { toast } from 'sonner';
import { useStore } from 'zustand';

import { accountThemeSchema, type AccountTheme } from '@/lib/account/theme';
import {
  createThemePreferences,
  type ThemeSyncStatus,
} from '@/lib/account/theme-preferences';

type ThemePreferencesContext = {
  status: ThemeSyncStatus;
  changeTheme: (theme: AccountTheme) => void;
  refresh: () => Promise<void>;
};

const ThemeContext = createContext<ThemePreferencesContext | null>(null);

export function ThemePreferencesProvider({
  accountId,
  sessionReady,
  children,
}: {
  accountId: string | null;
  sessionReady: boolean;
  children: ReactNode;
}) {
  const { theme, setTheme } = useTheme();
  const [store] = useState(() =>
    createThemePreferences({
      applyTheme: setTheme,
      onError: () =>
        toast.error('Не удалось синхронизировать тему. Попробуйте ещё раз.'),
    }),
  );
  const { status, changeTheme, refresh, selectAccount, dispose } = useStore(store);
  useLayoutEffect(() => dispose, [dispose]);

  useLayoutEffect(() => {
    if (!sessionReady) return;
    const current = accountThemeSchema.safeParse(theme);
    void selectAccount(accountId, current.success ? current.data : 'system');
  }, [accountId, sessionReady, theme, selectAccount]);

  useEffect(() => {
    if (!sessionReady || !accountId) return;
    function reload() {
      if (document.visibilityState === 'visible') void refresh();
    }
    document.addEventListener('visibilitychange', reload);
    window.addEventListener('online', reload);
    return () => {
      document.removeEventListener('visibilitychange', reload);
      window.removeEventListener('online', reload);
    };
  }, [accountId, sessionReady, refresh]);

  return (
    <ThemeContext.Provider value={{ status, changeTheme, refresh }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useThemePreference() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const account = useContext(ThemeContext);
  const status = account?.status ?? 'guest';
  return {
    theme,
    resolvedTheme,
    setTheme: account?.changeTheme ?? setTheme,
    status,
    disabled: status === 'pending' || status === 'loading',
    refresh: account?.refresh,
  };
}
