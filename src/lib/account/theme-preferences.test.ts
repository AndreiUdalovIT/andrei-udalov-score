import { describe, expect, it, vi } from 'vitest';
import type { StateStorage } from 'zustand/middleware';

import type { AccountTheme, AccountThemeMutation } from './theme';
import { ThemeSessionChanged } from './theme-client';
import { createThemePreferences, guestThemeStorageKey } from './theme-preferences';

function fixture(guest?: AccountTheme) {
  const values = new Map<string, string>();
  if (guest) values.set(guestThemeStorageKey, guest);
  const storage: StateStorage = {
    getItem: (name) => values.get(name) ?? null,
    setItem: (name, value) => {
      values.set(name, value);
    },
    removeItem: (name) => {
      values.delete(name);
    },
  };
  const accounts = new Map<string, AccountTheme | null>([
    ['alice', 'dark'],
    ['bob', null],
  ]);
  const client = vi.fn(
    async (
      id: string,
      mutation?: AccountThemeMutation,
    ): Promise<AccountTheme | null> => {
      const current = accounts.get(id) ?? null;
      if (!mutation || (mutation.initialize && current !== null)) return current;
      accounts.set(id, mutation.theme);
      return mutation.theme;
    },
  );
  const applyTheme = vi.fn();
  const onError = vi.fn();
  const store = createThemePreferences({ applyTheme, onError, storage, client });
  return {
    store,
    client,
    accounts,
    applyTheme,
    onError,
    guest: () => values.get(guestThemeStorageKey),
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((success, failure) => {
    resolve = success;
    reject = failure;
  });
  return { promise, resolve, reject };
}

describe('account theme preferences', () => {
  it('preserves the original guest theme, applies the saved account theme and restores the guest on logout', async () => {
    const { store, client, applyTheme, guest } = fixture();
    await store.getState().selectAccount(null, 'system');
    expect(store.getState().status).toBe('guest');
    store.getState().changeTheme('light');
    expect(guest()).toBe('light');
    expect(applyTheme).toHaveBeenLastCalledWith('light');
    expect(client).not.toHaveBeenCalled();

    await store.getState().selectAccount('alice', 'light');
    expect(store.getState().status).toBe('ready');
    expect(applyTheme).toHaveBeenLastCalledWith('dark');
    expect(guest()).toBe('light');

    await store.getState().selectAccount(null, 'dark');
    expect(applyTheme).toHaveBeenLastCalledWith('light');
    expect(guest()).toBe('light');
  });

  it('initializes an empty account with the saved guest theme even after reload', async () => {
    const { store, accounts, client, applyTheme, guest } = fixture('light');
    await store.getState().selectAccount('bob', 'dark');
    expect(client).toHaveBeenNthCalledWith(1, 'bob');
    expect(client).toHaveBeenNthCalledWith(2, 'bob', {
      theme: 'light',
      initialize: true,
    });
    expect(accounts.get('bob')).toBe('light');
    expect(applyTheme).toHaveBeenLastCalledWith('light');
    expect(guest()).toBe('light');
    await store.getState().selectAccount('alice', 'light');
    expect(applyTheme).toHaveBeenLastCalledWith('dark');
    expect(guest()).toBe('light');
  });

  it('serializes multiple clicks and saves only the latest pending choice', async () => {
    const { store, client, accounts, applyTheme, guest } = fixture('system');
    await store.getState().selectAccount('alice', 'system');
    const first = deferred<AccountTheme | null>();
    client.mockReturnValueOnce(first.promise);
    store.getState().changeTheme('light');
    store.getState().changeTheme('dark');
    store.getState().changeTheme('system');
    expect(applyTheme).toHaveBeenLastCalledWith('system');
    expect(store.getState().status).toBe('saving');

    accounts.set('alice', 'light');
    first.resolve('light');
    await vi.waitFor(() => expect(store.getState().status).toBe('ready'));
    expect(client.mock.calls).toEqual([
      ['alice'],
      ['alice', { theme: 'light' }],
      ['alice', { theme: 'system' }],
    ]);
    expect(accounts.get('alice')).toBe('system');
    expect(applyTheme).toHaveBeenLastCalledWith('system');
    expect(guest()).toBe('system');
  });

  it('rolls back a failed save and refreshes the theme changed on another device', async () => {
    const { store, client, accounts, applyTheme, onError, guest } = fixture('light');
    await store.getState().selectAccount('alice', 'light');
    client.mockRejectedValueOnce(new Error('offline'));
    store.getState().changeTheme('system');
    expect(applyTheme).toHaveBeenLastCalledWith('system');
    await vi.waitFor(() => expect(store.getState().status).toBe('error'));
    expect(applyTheme).toHaveBeenLastCalledWith('dark');
    expect(onError).toHaveBeenCalledOnce();
    accounts.set('alice', 'light');
    await store.getState().refresh();
    expect(store.getState().status).toBe('ready');
    expect(applyTheme).toHaveBeenLastCalledWith('light');
    expect(guest()).toBe('light');
  });

  it('ignores a previous account response and preserves the guest on an expired session', async () => {
    const { store, client, applyTheme, guest } = fixture('system');
    const old = deferred<AccountTheme | null>();
    client.mockReturnValueOnce(old.promise);
    const loading = store.getState().selectAccount('alice', 'system');
    await vi.waitFor(() => expect(client).toHaveBeenCalledWith('alice'));
    await store.getState().selectAccount('bob', 'system');
    expect(applyTheme).toHaveBeenLastCalledWith('system');
    old.resolve('dark');
    await loading;
    expect(store.getState()).toMatchObject({ accountId: 'bob', status: 'ready' });
    expect(applyTheme).toHaveBeenLastCalledWith('system');

    client.mockRejectedValueOnce(new ThemeSessionChanged());
    store.getState().changeTheme('dark');
    await vi.waitFor(() => expect(store.getState().status).toBe('error'));
    expect(applyTheme).toHaveBeenLastCalledWith('system');
    expect(guest()).toBe('system');
  });
});
