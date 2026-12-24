import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { themeAccountHeader } from '@/lib/account/theme';
import { createAuth, readAuthConfig } from '@/server/auth/config';
import { handleAuthRequest } from '@/server/auth/handler';
import { withAuth } from '@/server/auth/server';
import * as schema from '@/server/db/schema';

import { GET, POST } from './route';

vi.mock('server-only', () => ({}));
vi.mock('next/server', () => ({ connection: vi.fn() }));
vi.mock('@/server/auth/server', () => ({
  withAuth: vi.fn((action) => action(auth, database)),
}));

const baseURL = 'https://score-branch.vercel.app';
type Account = { id: string; cookie: string };
let client: PGlite;
let database: PgliteDatabase<typeof schema>;
let auth: ReturnType<typeof createAuth>;
let alice: Account;
let bob: Account;

async function register(username: string, ip: string): Promise<Account> {
  const response = await handleAuthRequest(
    new Request(`${baseURL}/api/auth/sign-up/username`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: baseURL,
        'X-Vercel-Forwarded-For': ip,
      },
      body: JSON.stringify({ username, password: 'a-test-password' }),
    }),
    auth,
  );
  expect(response.status).toBe(200);
  const cookie = response.headers
    .getSetCookie()
    .find((value) => value.startsWith('__Secure-better-auth.session_token='));
  expect(cookie).toBeDefined();
  const body = await response.json();
  return { id: body.user.id, cookie: cookie?.split(';')[0] ?? '' };
}

beforeAll(async () => {
  client = new PGlite();
  database = drizzle(client, { schema, casing: 'snake_case' });
  await migrate(database, { migrationsFolder: 'src/server/db/migrations' });
  auth = createAuth(
    database,
    readAuthConfig({
      BETTER_AUTH_SECRET: 'test-secret-with-sufficient-length-for-theme-only',
      VERCEL: '1',
      VERCEL_ENV: 'preview',
      VERCEL_URL: 'score-preview.vercel.app',
      VERCEL_BRANCH_URL: 'score-branch.vercel.app',
    }),
  );
  await database
    .insert(schema.teams)
    .values({ id: 901, name: 'Club', shortName: 'Club', tla: 'CLU' });
  alice = await register('alice77', '192.0.2.1');
  bob = await register('bob77', '192.0.2.2');
}, 15_000);

beforeEach(async () => {
  await database.delete(schema.userPreferences);
});
afterAll(async () => {
  await client?.close();
});

function request(
  account?: Account,
  body?: unknown,
  overrides: Record<string, string> = {},
) {
  const init: RequestInit = {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      Cookie: account?.cookie ?? '',
      [themeAccountHeader]: account?.id ?? '',
      Origin: baseURL,
      'Content-Type': 'application/json',
      ...overrides,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  };
  const handle = body === undefined ? GET : POST;
  return handle(new Request(`${baseURL}/api/account/theme`, init));
}

describe('account theme API', () => {
  it('requires the current account and accepts only valid private JSON requests', async () => {
    expect((await request()).status).toBe(401);
    expect((await request(undefined, { theme: 'dark' })).status).toBe(401);
    expect(
      (await request(alice, { theme: 'dark' }, { Origin: 'https://example.com' }))
        .status,
    ).toBe(403);
    expect(
      (await request(alice, { theme: 'dark' }, { 'Sec-Fetch-Site': 'cross-site' }))
        .status,
    ).toBe(403);
    expect(
      (await request(bob, { theme: 'dark' }, { [themeAccountHeader]: alice.id }))
        .status,
    ).toBe(409);
    expect(
      (await request(bob, undefined, { [themeAccountHeader]: alice.id })).status,
    ).toBe(409);
    expect((await request(alice, { theme: 'pink' })).status).toBe(400);
    expect((await request(alice, { theme: 'dark', userId: bob.id })).status).toBe(
      400,
    );
    expect(
      (await request(alice, { theme: 'dark' }, { 'Content-Type': 'text/plain' }))
        .status,
    ).toBe(415);
    expect(await database.select().from(schema.userPreferences)).toHaveLength(0);
  });

  it('initializes the account once, preserves the existing theme and isolates accounts', async () => {
    const initial = await request(alice);
    expect(initial.headers.get('Cache-Control')).toBe('no-store');
    expect(await initial.json()).toEqual({ theme: null });
    expect(await database.select().from(schema.userPreferences)).toHaveLength(0);
    const responses = await Promise.all([
      request(alice, { theme: 'dark', initialize: true }),
      request(alice, { theme: 'light', initialize: true }),
    ]);
    const results = await Promise.all(responses.map((response) => response.json()));
    expect(results[0]).toEqual(results[1]);
    expect(['dark', 'light']).toContain(results[0].theme);
    expect(await (await request(alice, { theme: 'system' })).json()).toEqual({
      theme: 'system',
    });
    expect(
      await (await request(alice, { theme: 'light', initialize: true })).json(),
    ).toEqual({ theme: 'system' });
    expect(await (await request(bob)).json()).toEqual({ theme: null });
    expect(await (await request(bob, { theme: 'light' })).json()).toEqual({
      theme: 'light',
    });
    expect(await (await request(alice)).json()).toEqual({ theme: 'system' });
  });

  it('updates only the theme and leaves the favorite ordering and revision intact', async () => {
    await database
      .insert(schema.userPreferences)
      .values({ userId: alice.id, favoritesRevision: 7 });
    await database
      .insert(schema.favoriteTeams)
      .values({ userId: alice.id, teamId: 901, position: 0 });
    expect(
      await (await request(alice, { theme: 'dark', initialize: true })).json(),
    ).toEqual({ theme: 'dark' });
    expect(await (await request(alice, { theme: 'light' })).json()).toEqual({
      theme: 'light',
    });
    expect(
      await database
        .select()
        .from(schema.userPreferences)
        .where(eq(schema.userPreferences.userId, alice.id)),
    ).toEqual([{ userId: alice.id, theme: 'light', favoritesRevision: 7 }]);
    expect(await database.select().from(schema.favoriteTeams)).toEqual([
      { userId: alice.id, teamId: 901, position: 0 },
    ]);
  });

  it('masks database failures', async () => {
    vi.mocked(withAuth).mockRejectedValueOnce(new Error('private database details'));
    const response = await request(alice);
    expect(response.status).toBe(503);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({ code: 'THEME_UNAVAILABLE' });
  });
});
