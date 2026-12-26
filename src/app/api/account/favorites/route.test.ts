import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { favoritesAccountHeader } from '@/lib/football/account-favorites';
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
let client: PGlite;
let database: PgliteDatabase<typeof schema>;
let auth: ReturnType<typeof createAuth>;
let alice: string;
let bob: string;

async function authRequest(path: string, body: unknown, ip: string, cookie = '') {
  return handleAuthRequest(
    new Request(`${baseURL}/api/auth${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: baseURL,
        'X-Vercel-Forwarded-For': ip,
        Cookie: cookie,
      },
      body: JSON.stringify(body),
    }),
    auth,
  );
}

async function register(username: string, ip: string) {
  const response = await authRequest(
    '/sign-up/username',
    { username, password: 'a-test-password' },
    ip,
  );
  expect(response.status).toBe(200);
  const cookie = response.headers
    .getSetCookie()
    .find((value) => value.startsWith('__Secure-better-auth.session_token='));
  expect(cookie).toBeDefined();
  return cookie?.split(';')[0] ?? '';
}

beforeAll(async () => {
  client = new PGlite();
  database = drizzle(client, { schema, casing: 'snake_case' });
  await migrate(database, { migrationsFolder: 'src/server/db/migrations' });
  await database.insert(schema.teams).values(
    [901, 902, 903].map((id) => ({
      id,
      name: `Club ${id}`,
      shortName: `Club ${id}`,
      tla: String(id),
    })),
  );
  auth = createAuth(
    database,
    readAuthConfig({
      BETTER_AUTH_SECRET: 'test-secret-with-sufficient-length-for-favorites-only',
      VERCEL: '1',
      VERCEL_ENV: 'preview',
      VERCEL_URL: 'score-preview.vercel.app',
      VERCEL_BRANCH_URL: 'score-branch.vercel.app',
    }),
  );
  alice = await register('alice77', '192.0.2.1');
  bob = await register('bob77', '192.0.2.2');
}, 15_000);

beforeEach(async () => {
  await database.delete(schema.userPreferences);
});

afterAll(async () => {
  await client?.close();
});

function read(cookie = '') {
  return GET(
    new Request(`${baseURL}/api/account/favorites`, { headers: { Cookie: cookie } }),
  );
}

function post(cookie: string, body: unknown, headers: Record<string, string> = {}) {
  return POST(
    new Request(`${baseURL}/api/account/favorites`, {
      method: 'POST',
      headers: {
        Cookie: cookie,
        Origin: baseURL,
        'Content-Type': 'application/json',
        ...headers,
      },
      body: JSON.stringify(body),
    }),
  );
}

describe('account favorites API', () => {
  it('requires a valid session and returns private, uncached responses', async () => {
    const unauthenticated = await read();
    expect(unauthenticated.status).toBe(401);
    expect(unauthenticated.headers.get('Cache-Control')).toBe('no-store');
    expect((await post('', { action: 'merge', teamIds: [901] })).status).toBe(401);

    const response = await read(alice);
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({
      favorites: { teamIds: [], revision: 0 },
    });
    expect(await database.select().from(schema.userPreferences)).toHaveLength(0);
  });

  it('rejects cross-origin writes, forged account IDs and invalid JSON inputs', async () => {
    const mutation = { action: 'merge', teamIds: [901] };
    expect(
      (await post(alice, mutation, { Origin: 'https://example.com' })).status,
    ).toBe(403);
    expect(
      (await post(alice, mutation, { 'Sec-Fetch-Site': 'cross-site' })).status,
    ).toBe(403);
    expect(
      (await post(alice, { ...mutation, userId: 'another-account' })).status,
    ).toBe(400);
    expect((await post(alice, { action: 'merge', teamIds: [-1] })).status).toBe(400);
    expect(
      (await post(alice, mutation, { 'Content-Type': 'text/plain' })).status,
    ).toBe(415);
    const malformed = new Request(`${baseURL}/api/account/favorites`, {
      method: 'POST',
      headers: {
        Cookie: alice,
        Origin: baseURL,
        'Content-Type': 'application/json',
      },
      body: '{',
    });
    expect((await POST(malformed)).status).toBe(400);
    expect(await database.select().from(schema.userPreferences)).toHaveLength(0);
  });

  it('merges known clubs in order, ignores duplicates and isolates accounts', async () => {
    const mutation = { action: 'merge', teamIds: [902, 901, 902, 999] };
    const merged = await post(alice, mutation);
    expect(merged.status).toBe(200);
    expect(await merged.json()).toEqual({
      favorites: { teamIds: [902, 901], revision: 1 },
      ignoredTeamIds: [999],
    });
    expect(await (await post(alice, mutation)).json()).toMatchObject({
      favorites: { teamIds: [902, 901], revision: 1 },
    });
    expect(await (await read(bob)).json()).toEqual({
      favorites: { teamIds: [], revision: 0 },
    });
    expect(
      await (await post(bob, { action: 'merge', teamIds: [903] })).json(),
    ).toMatchObject({
      favorites: { teamIds: [903], revision: 1 },
    });
    expect(
      await (await post(alice, { action: 'merge', teamIds: [903, 901] })).json(),
    ).toMatchObject({
      favorites: { teamIds: [902, 901, 903], revision: 2 },
    });
    expect(await (await read(bob)).json()).toEqual({
      favorites: { teamIds: [903], revision: 1 },
    });
  });

  it('adds and removes clubs with position, revision and retry checks', async () => {
    await post(alice, { action: 'merge', teamIds: [902, 903] });
    const add = { action: 'add', teamId: 901, position: 1, revision: 1 };
    expect(await (await post(alice, add)).json()).toMatchObject({
      favorites: { teamIds: [902, 901, 903], revision: 2 },
    });
    expect(await (await post(alice, add)).json()).toMatchObject({
      favorites: { teamIds: [902, 901, 903], revision: 2 },
    });
    const stale = await post(alice, { action: 'remove', teamId: 902, revision: 1 });
    expect(stale.status).toBe(409);
    expect(await stale.json()).toEqual({
      code: 'FAVORITES_CONFLICT',
      favorites: { teamIds: [902, 901, 903], revision: 2 },
    });
    const remove = { action: 'remove', teamId: 902, revision: 2 };
    expect(await (await post(alice, remove)).json()).toMatchObject({
      favorites: { teamIds: [901, 903], revision: 3 },
    });
    expect(await (await post(alice, remove)).json()).toMatchObject({
      favorites: { teamIds: [901, 903], revision: 3 },
    });
    const unknown = await post(alice, { action: 'add', teamId: 999, revision: 3 });
    expect(unknown.status).toBe(404);
    expect(await (await read(alice)).json()).toEqual({
      favorites: { teamIds: [901, 903], revision: 3 },
    });
  });

  it('reorders only the current unique membership', async () => {
    await post(alice, { action: 'merge', teamIds: [901, 902, 903] });
    const reordered = await post(alice, {
      action: 'reorder',
      teamIds: [903, 901, 902],
      revision: 1,
    });
    expect(reordered.status).toBe(200);
    expect(await reordered.json()).toMatchObject({
      favorites: { teamIds: [903, 901, 902], revision: 2 },
    });
    expect(
      (
        await post(alice, {
          action: 'reorder',
          teamIds: [901, 902, 903],
          revision: 1,
        })
      ).status,
    ).toBe(409);
    expect(
      (await post(alice, { action: 'reorder', teamIds: [901, 903], revision: 2 }))
        .status,
    ).toBe(400);
    expect(
      (
        await post(alice, {
          action: 'reorder',
          teamIds: [901, 901, 903],
          revision: 2,
        })
      ).status,
    ).toBe(400);
    expect(await (await read(alice)).json()).toEqual({
      favorites: { teamIds: [903, 901, 902], revision: 2 },
    });
  });

  it('returns a conflict for a concurrent change and preserves both additions on retry', async () => {
    const mutations = [
      { action: 'add', teamId: 901, revision: 0 },
      { action: 'add', teamId: 902, revision: 0 },
    ];
    const responses = await Promise.all(
      mutations.map((mutation) => post(alice, mutation)),
    );
    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    const conflictIndex = responses.findIndex((response) => response.status === 409);
    const conflict = await responses[conflictIndex]!.json();
    expect(conflict.favorites.revision).toBe(1);
    expect(conflict.favorites.teamIds).toHaveLength(1);
    const retried = await post(alice, {
      ...mutations[conflictIndex],
      revision: conflict.favorites.revision,
    });
    expect(retried.status).toBe(200);
    expect(await retried.json()).toMatchObject({
      favorites: {
        teamIds: [...conflict.favorites.teamIds, mutations[conflictIndex]!.teamId],
        revision: 2,
      },
    });
  });

  it('replaces membership atomically and refuses a request for a previous account', async () => {
    await post(alice, { action: 'merge', teamIds: [901, 902] });
    const replaced = await post(alice, {
      action: 'replace',
      teamIds: [903, 902],
      revision: 1,
    });
    expect(replaced.status).toBe(200);
    expect(await replaced.json()).toMatchObject({
      favorites: { teamIds: [903, 902], revision: 2 },
    });
    const invalid = await post(alice, {
      action: 'replace',
      teamIds: [901, 999],
      revision: 2,
    });
    expect(invalid.status).toBe(404);
    expect(await (await read(alice)).json()).toEqual({
      favorites: { teamIds: [903, 902], revision: 2 },
    });

    const [original] = await database.select().from(schema.authUsers).where(
      // Direct session lookup is used only to obtain the previous account ID.
      eq(schema.authUsers.username, 'alice77'),
    );
    const stale = await post(
      bob,
      { action: 'merge', teamIds: [901] },
      {
        [favoritesAccountHeader]: original!.id,
      },
    );
    expect(stale.status).toBe(409);
    expect(await stale.json()).toEqual({ code: 'FAVORITES_ACCOUNT_CHANGED' });
    expect(await (await read(bob)).json()).toEqual({
      favorites: { teamIds: [], revision: 0 },
    });
  });

  it('rejects revoked sessions and masks database errors', async () => {
    const cookie = await register('charlie77', '192.0.2.3');
    expect((await authRequest('/sign-out', {}, '192.0.2.3', cookie)).status).toBe(
      200,
    );
    expect((await read(cookie)).status).toBe(401);

    vi.mocked(withAuth).mockRejectedValueOnce(new Error('private database details'));
    const response = await read(alice);
    expect(response.status).toBe(503);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({ code: 'FAVORITES_UNAVAILABLE' });
  });
});
