import 'server-only';

import { eq, sql } from 'drizzle-orm';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';

import { accountThemeMutationSchema, themeAccountHeader } from '@/lib/account/theme';

import { isAllowedAuthOrigin, type createAuth } from '../auth/config';
import { userPreferences } from '../db/schema';

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function handleAccountThemeRequest<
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

  const userId = session.user.id;
  const expectedAccount = request.headers.get(themeAccountHeader);
  if (expectedAccount !== userId) {
    return json({ code: 'THEME_ACCOUNT_CHANGED' }, 409);
  }

  if (request.method === 'GET') {
    const [preferences] = await database
      .select({ theme: userPreferences.theme })
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId));
    return json({ theme: preferences?.theme ?? null });
  }

  const contentType = request.headers.get('content-type')?.split(';')[0]?.trim();
  if (contentType?.toLowerCase() !== 'application/json') {
    return json({ code: 'UNSUPPORTED_MEDIA_TYPE' }, 415);
  }

  const parsed = accountThemeMutationSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) return json({ code: 'INVALID_THEME' }, 400);

  const { theme, initialize } = parsed.data;
  // Concurrent first sign-ins preserve whichever preference was already saved.
  // Updating the theme never changes the list of favorites or its revision.
  const [preferences] = await database
    .insert(userPreferences)
    .values({ userId, theme })
    .onConflictDoUpdate({
      target: userPreferences.userId,
      set: {
        theme: initialize
          ? sql`coalesce(${userPreferences.theme}, ${theme})`
          : theme,
      },
    })
    .returning({ theme: userPreferences.theme });
  return json({ theme: preferences?.theme ?? null });
}
