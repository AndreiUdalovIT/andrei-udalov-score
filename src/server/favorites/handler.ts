import 'server-only';

import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';

import {
  accountFavoritesMutationSchema,
  favoritesAccountHeader,
} from '@/lib/football/account-favorites';

import { isAllowedAuthOrigin, type createAuth } from '../auth/config';
import { getAccountFavorites, mutateAccountFavorites } from './account-favorites';

const headers = { 'Cache-Control': 'no-store' };

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers });
}

export async function handleAccountFavoritesRequest<
  TResult extends PgQueryResultHKT,
  TSchema extends Record<string, unknown>,
>(
  request: Request,
  auth: ReturnType<typeof createAuth>,
  database: PgDatabase<TResult, TSchema>,
) {
  if (
    request.method === 'POST' &&
    !isAllowedAuthOrigin(request, auth.options.baseURL)
  ) {
    return json({ code: 'INVALID_ORIGIN' }, 403);
  }

  const session = await auth.api.getSession({
    request,
    headers: request.headers,
    asResponse: false,
    query: { disableCookieCache: true, disableRefresh: true },
  });
  if (!session) return json({ code: 'UNAUTHORIZED' }, 401);

  // The account comes exclusively from the verified server-side session.
  const userId = session.user.id;
  const expectedAccount = request.headers.get(favoritesAccountHeader);
  if (expectedAccount !== null && expectedAccount !== userId) {
    return json({ code: 'FAVORITES_ACCOUNT_CHANGED' }, 409);
  }
  if (request.method === 'GET') {
    return json({ favorites: await getAccountFavorites(database, userId) });
  }

  const contentType = request.headers.get('content-type')?.split(';')[0]?.trim();
  if (contentType?.toLowerCase() !== 'application/json') {
    return json({ code: 'UNSUPPORTED_MEDIA_TYPE' }, 415);
  }

  const parsed = accountFavoritesMutationSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) return json({ code: 'INVALID_FAVORITES_MUTATION' }, 400);

  const result = await mutateAccountFavorites(database, userId, parsed.data);
  if (result.kind === 'ok') {
    return json({
      favorites: result.favorites,
      ignoredTeamIds: result.ignoredTeamIds,
    });
  }

  const errors = {
    conflict: { code: 'FAVORITES_CONFLICT', status: 409 },
    'invalid-order': { code: 'INVALID_FAVORITES_ORDER', status: 400 },
    'team-not-found': { code: 'TEAM_NOT_FOUND', status: 404 },
  } as const;
  const { code, status } = errors[result.kind];
  return json({ code, favorites: result.favorites }, status);
}
