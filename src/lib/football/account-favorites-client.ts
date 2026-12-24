import {
  accountFavoritesSchema,
  favoritesAccountHeader,
  type AccountFavorites,
  type AccountFavoritesMutation,
} from './account-favorites';

export type AccountFavoritesResponse = {
  kind: 'ok' | 'conflict';
  favorites: AccountFavorites;
};

export type AccountFavoritesClient = (
  accountId: string,
  mutation?: AccountFavoritesMutation,
) => Promise<AccountFavoritesResponse>;

export class FavoritesSessionChanged extends Error {}

export const requestAccountFavorites: AccountFavoritesClient = async (
  accountId,
  mutation,
) => {
  const response = await fetch('/api/account/favorites', {
    method: mutation ? 'POST' : 'GET',
    headers: {
      [favoritesAccountHeader]: accountId,
      ...(mutation ? { 'Content-Type': 'application/json' } : {}),
    },
    body: mutation ? JSON.stringify(mutation) : undefined,
    credentials: 'same-origin',
    cache: 'no-store',
    signal: AbortSignal.timeout(20_000),
  });
  const body: { code?: string; favorites?: unknown } | null = await response
    .json()
    .catch(() => null);
  if (response.status === 401 || body?.code === 'FAVORITES_ACCOUNT_CHANGED') {
    throw new FavoritesSessionChanged();
  }

  const conflict = response.status === 409 && body?.code === 'FAVORITES_CONFLICT';
  const parsed = accountFavoritesSchema.safeParse(body?.favorites);
  if ((!response.ok && !conflict) || !parsed.success) {
    throw new Error('Favorites request failed');
  }

  return { kind: conflict ? 'conflict' : 'ok', favorites: parsed.data };
};
