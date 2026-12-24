import type { StateStorage } from 'zustand/middleware';
import { createStore } from 'zustand/vanilla';

import { safeLocalStorage } from '@/lib/storage/safe-local-storage';

import { accountThemeSchema, type AccountTheme } from './theme';
import {
  requestAccountTheme,
  ThemeSessionChanged,
  type AccountThemeClient,
} from './theme-client';

export const guestThemeStorageKey = 'football-guest-theme';

export type ThemeSyncStatus =
  'pending' | 'guest' | 'loading' | 'ready' | 'saving' | 'error';

type ThemePreferencesState = {
  accountId: string | null | undefined;
  status: ThemeSyncStatus;
  selectAccount: (
    accountId: string | null,
    currentTheme: AccountTheme,
  ) => Promise<void>;
  changeTheme: (theme: AccountTheme) => void;
  refresh: () => Promise<void>;
  dispose: () => void;
};

type ThemePreferencesOptions = {
  applyTheme: (theme: AccountTheme) => void;
  onError: () => void;
  storage?: StateStorage;
  client?: AccountThemeClient;
};

export function createThemePreferences({
  applyTheme,
  onError,
  storage = safeLocalStorage,
  client = requestAccountTheme,
}: ThemePreferencesOptions) {
  let scope = 0;
  let guestTheme: AccountTheme | null = null;
  let applied: AccountTheme = 'system';
  let confirmed: AccountTheme | null = null;
  let desired: AccountTheme | null = null;
  let loading = false;
  let saving = false;

  function apply(theme: AccountTheme) {
    applied = theme;
    applyTheme(theme);
  }

  async function getGuestTheme() {
    try {
      const parsed = accountThemeSchema.safeParse(
        await storage.getItem(guestThemeStorageKey),
      );
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  }

  async function writeGuestTheme(theme: AccountTheme) {
    try {
      await storage.setItem(guestThemeStorageKey, theme);
    } catch {
      // The local theme can still be used in memory.
    }
  }

  function fail(error: unknown, fallback: AccountTheme) {
    desired = null;
    const sessionChanged = error instanceof ThemeSessionChanged;
    if (sessionChanged) confirmed = null;
    apply(sessionChanged ? (guestTheme ?? fallback) : (confirmed ?? fallback));
    store.setState({ status: 'error' });
    onError();
  }

  async function load(accountId: string, version: number) {
    if (loading || saving) return;
    loading = true;
    store.setState({ status: 'loading' });
    try {
      let theme = await client(accountId);
      if (scope !== version) return;
      if (theme === null) {
        theme = await client(accountId, {
          theme: guestTheme ?? 'system',
          initialize: true,
        });
        if (scope !== version) return;
      }
      if (theme === null) throw new Error('Account theme was not initialized');
      confirmed = theme;
      apply(theme);
      store.setState({ status: 'ready' });
    } catch (error) {
      if (scope === version) fail(error, applied);
    } finally {
      if (scope === version) loading = false;
    }
  }

  async function save(accountId: string, version: number, fallback: AccountTheme) {
    if (saving || loading) return;
    saving = true;
    try {
      // Serialize local choices so a slow previous request cannot win over a
      // more recent click on this device.
      while (scope === version && desired !== null) {
        const requested = desired;
        desired = null;
        if (requested === confirmed) continue;
        const theme = await client(accountId, { theme: requested });
        if (scope !== version) return;
        if (theme === null) throw new Error('Account theme was not saved');
        confirmed = theme;
        if (desired === null) apply(theme);
      }
      if (scope === version) store.setState({ status: 'ready' });
    } catch (error) {
      if (scope === version) fail(error, fallback);
    } finally {
      if (scope === version) saving = false;
    }
  }

  const store = createStore<ThemePreferencesState>()((set, get) => ({
    accountId: undefined,
    status: 'pending',
    selectAccount: async (accountId, currentTheme) => {
      const previous = get().accountId;
      if (previous === accountId) return;

      const version = ++scope;
      confirmed = null;
      desired = null;
      loading = false;
      saving = false;
      applied = currentTheme;
      set({ accountId, status: 'loading' });

      const stored = await getGuestTheme();
      if (scope !== version) return;
      const local = stored ?? guestTheme ?? currentTheme;
      guestTheme = local;
      // Preserve the guest setting before next-themes caches the account theme.
      if (stored === null) await writeGuestTheme(local);
      if (scope !== version) return;

      if (accountId === null) {
        apply(local);
        set({ status: 'guest' });
      } else {
        if (previous !== undefined && previous !== null) apply(local);
        await load(accountId, version);
      }
    },
    changeTheme: (theme) => {
      const { accountId, status } = get();
      if (status === 'pending' || status === 'loading') return;
      const fallback = applied;
      apply(theme);
      if (!accountId) {
        guestTheme = theme;
        void writeGuestTheme(theme);
        return;
      }
      desired = theme;
      set({ status: 'saving' });
      void save(accountId, scope, fallback);
    },
    dispose: () => {
      scope++;
      desired = null;
      loading = false;
      saving = false;
      set({ accountId: undefined, status: 'pending' });
    },
    refresh: async () => {
      const { accountId, status } = get();
      if (!accountId || status === 'loading' || saving) return;
      await load(accountId, scope);
    },
  }));

  return store;
}
