import {
  accountThemeSchema,
  themeAccountHeader,
  type AccountTheme,
  type AccountThemeMutation,
} from './theme';

export type AccountThemeClient = (
  accountId: string,
  mutation?: AccountThemeMutation,
) => Promise<AccountTheme | null>;

export class ThemeSessionChanged extends Error {}

export const requestAccountTheme: AccountThemeClient = async (
  accountId,
  mutation,
) => {
  const response = await fetch('/api/account/theme', {
    method: mutation ? 'POST' : 'GET',
    headers: {
      [themeAccountHeader]: accountId,
      ...(mutation ? { 'Content-Type': 'application/json' } : {}),
    },
    body: mutation ? JSON.stringify(mutation) : undefined,
    credentials: 'same-origin',
    cache: 'no-store',
    signal: AbortSignal.timeout(20_000),
  });
  const body: { code?: string; theme?: unknown } | null = await response
    .json()
    .catch(() => null);
  if (response.status === 401 || body?.code === 'THEME_ACCOUNT_CHANGED') {
    throw new ThemeSessionChanged();
  }
  const parsed = accountThemeSchema.nullable().safeParse(body?.theme);
  if (!response.ok || !parsed.success || (mutation && parsed.data === null)) {
    throw new Error('Theme request failed');
  }
  return parsed.data;
};
