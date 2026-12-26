import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { profileAccountHeader } from '@/lib/auth/credentials';

import * as schema from '../db/schema';
import { createAuth, readAuthConfig } from './config';
import { handleAuthRequest } from './handler';

vi.mock('server-only', () => ({}));

const baseURL = 'https://score-branch.vercel.app';
const password = 'a-test-password';
let client: PGlite;
let database: PgliteDatabase<typeof schema>;
let auth: ReturnType<typeof createAuth>;

beforeAll(async () => {
  client = new PGlite();
  database = drizzle(client, { schema, casing: 'snake_case' });
  await migrate(database, { migrationsFolder: 'src/server/db/migrations' });
  auth = createAuth(
    database,
    readAuthConfig({
      BETTER_AUTH_SECRET:
        'test-secret-with-sufficient-length-for-handler-tests-only',
      VERCEL: '1',
      VERCEL_ENV: 'preview',
      VERCEL_URL: 'score-preview.vercel.app',
      VERCEL_BRANCH_URL: 'score-branch.vercel.app',
    }),
  );
}, 15_000);

afterAll(async () => {
  await client?.close();
});

type RequestOptions = {
  body?: unknown;
  cookie?: string;
  accountId?: string;
  ip?: string;
  origin?: string;
  forwardedFor?: string;
  contentType?: string;
};

function request(path: string, options: RequestOptions = {}) {
  const body = options.body === undefined ? undefined : JSON.stringify(options.body);
  return handleAuthRequest(
    new Request(`${baseURL}/api/auth${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        'Content-Type': options.contentType ?? 'application/json',
        Origin: options.origin ?? baseURL,
        'X-Vercel-Forwarded-For': options.ip ?? '192.0.2.1',
        ...(options.forwardedFor ? { 'X-Forwarded-For': options.forwardedFor } : {}),
        ...(options.cookie ? { Cookie: options.cookie } : {}),
        ...(options.accountId ? { [profileAccountHeader]: options.accountId } : {}),
      },
      body,
    }),
    auth,
  );
}

function sessionCookie(response: Response) {
  const cookie = response.headers
    .getSetCookie()
    .find((value) => value.startsWith('__Secure-better-auth.session_token='));
  expect(cookie).toContain('HttpOnly');
  expect(cookie).toContain('Secure');
  expect(cookie).toContain('SameSite=Lax');
  return cookie?.split(';')[0] ?? '';
}

describe('authentication HTTP handler', () => {
  it('registers with a nickname, stores a technical email and revokes sessions on sign-out', async () => {
    const response = await request('/sign-up/username', {
      body: { username: 'Arsenal_77', password },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const cookie = sessionCookie(response);
    expect(await response.json()).toMatchObject({
      user: { username: 'arsenal_77', displayUsername: 'Arsenal_77' },
    });

    const [storedUser] = await database
      .select()
      .from(schema.authUsers)
      .where(eq(schema.authUsers.username, 'arsenal_77'));
    expect(storedUser?.email).toMatch(/^[a-f0-9-]+@accounts\.invalid$/);
    expect(storedUser?.emailVerified).toBe(false);

    const session = await request('/get-session', { cookie });
    expect(session.status).toBe(200);
    expect(await session.json()).toMatchObject({
      user: { id: storedUser?.id, username: 'arsenal_77' },
    });

    expect((await request('/sign-out', { body: {}, cookie })).status).toBe(200);
    expect(await (await request('/get-session', { cookie })).json()).toBeNull();

    const signIn = await request('/sign-in/username', {
      body: { username: 'ARSENAL_77', password },
    });
    expect(signIn.status).toBe(200);
    const newCookie = sessionCookie(signIn);
    expect(newCookie).not.toBe(cookie);
    expect(
      await (await request('/get-session', { cookie: newCookie })).json(),
    ).toMatchObject({
      user: { id: storedUser?.id },
    });
    expect(await database.select().from(schema.authSessions)).toHaveLength(1);
  });

  it('rejects duplicate nicknames without regard to case and reports availability', async () => {
    const first = await request('/sign-up/username', {
      body: { username: 'City_10', password },
      ip: '192.0.2.2',
    });
    expect(first.status).toBe(200);

    expect(
      await (
        await request('/is-username-available', {
          body: { username: 'CITY_10' },
        })
      ).json(),
    ).toEqual({ available: false });

    const duplicate = await request('/sign-up/username', {
      body: { username: 'CITY_10', password },
      ip: '192.0.2.2',
    });
    expect(duplicate.status).toBe(400);
    expect(await duplicate.json()).toMatchObject({
      code: 'USERNAME_IS_ALREADY_TAKEN',
    });
  });

  it('validates input on the server and blocks email-based and cross-origin registration', async () => {
    const email = 'real@example.com';
    const body = { username: 'blocked_club', password, email, name: 'Blocked' };
    expect((await request('/sign-up/email', { body })).status).toBe(404);
    expect(
      (await request('/sign-in/email', { body: { email, password } })).status,
    ).toBe(404);
    expect(
      (await request('/change-email', { body: { newEmail: email } })).status,
    ).toBe(404);
    expect((await request('/sign-up/username', { body })).status).toBe(400);
    expect(
      (
        await request('/sign-up/username', {
          body: { username: 'bad.name', password },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await request('/sign-up/username', {
          body: { username: 'short_pass', password: 'short' },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await request('/sign-up/username', {
          body: { username: 'blocked_club', password },
          contentType: 'text/plain',
        })
      ).status,
    ).toBe(415);
    expect(
      (
        await request('/sign-up/username', {
          body: { username: 'blocked_club', password },
          origin: 'https://untrusted.example',
          ip: '192.0.2.3',
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await request('/sign-in/username', {
          body: { username: 'arsenal_77', password },
          origin: 'https://untrusted.example',
        })
      ).status,
    ).toBe(403);
    expect(
      await database
        .select()
        .from(schema.authUsers)
        .where(eq(schema.authUsers.username, 'blocked_club')),
    ).toHaveLength(0);
  });

  it('rejects concurrent registrations of the same nickname without duplicating accounts', async () => {
    const responses = await Promise.all([
      request('/sign-up/username', {
        body: { username: 'Race_Club', password },
        ip: '192.0.2.5',
      }),
      request('/sign-up/username', {
        body: { username: 'RACE_CLUB', password },
        ip: '192.0.2.6',
      }),
    ]);
    expect(responses.filter((response) => response.ok)).toHaveLength(1);

    const users = await database
      .select()
      .from(schema.authUsers)
      .where(eq(schema.authUsers.username, 'race_club'));
    expect(users).toHaveLength(1);
    const user = users[0]!;
    expect(
      await database
        .select()
        .from(schema.authAccounts)
        .where(eq(schema.authAccounts.userId, user.id)),
    ).toHaveLength(1);
    expect(
      await database
        .select()
        .from(schema.authSessions)
        .where(eq(schema.authSessions.userId, user.id)),
    ).toHaveLength(1);
  });

  it('changes the signed-in user nickname and keeps the account and session', async () => {
    const ip = '192.0.2.7';
    const original = await request('/sign-up/username', {
      body: { username: 'Before_Rename', password },
      ip,
    });
    expect(original.status).toBe(200);
    const cookie = sessionCookie(original);
    const { user } = await original.json();

    const update = await request('/update-user', {
      body: { username: 'After_Rename' },
      cookie,
      accountId: user.id,
      ip,
    });
    expect(update.status).toBe(200);
    expect(update.headers.get('Cache-Control')).toBe('no-store');

    const updatedSession = await request('/get-session', { cookie, ip });
    expect(await updatedSession.json()).toMatchObject({
      user: {
        id: user.id,
        username: 'after_rename',
        displayUsername: 'After_Rename',
        name: 'After_Rename',
        email: user.email,
      },
    });

    expect(
      (
        await request('/sign-in/username', {
          body: { username: 'Before_Rename', password },
          ip,
        })
      ).status,
    ).toBe(401);
    expect(
      (
        await request('/sign-in/username', {
          body: { username: 'AFTER_RENAME', password },
          ip,
        })
      ).status,
    ).toBe(200);
  });

  it('rejects invalid nickname changes and protects the account selected by the session', async () => {
    const ip = '192.0.2.8';
    const registerUser = async (username: string) => {
      const response = await request('/sign-up/username', {
        body: { username, password },
        ip,
      });
      expect(response.status).toBe(200);
      const cookie = sessionCookie(response);
      const { user } = await response.json();
      return { cookie, accountId: user.id as string };
    };
    const first = await registerUser('Rename_Owner');
    const second = await registerUser('Rename_Taken');
    const update = (options: RequestOptions) =>
      request('/update-user', { ip, ...options });

    expect((await update({ body: { username: 'New_Username' } })).status).toBe(401);
    expect(
      (
        await update({
          ...first,
          body: { username: 'New_Username' },
          origin: 'https://untrusted.example',
        })
      ).status,
    ).toBe(403);

    const mismatch = await update({
      ...first,
      accountId: second.accountId,
      body: { username: 'New_Username' },
    });
    expect(mismatch.status).toBe(409);
    expect(await mismatch.json()).toEqual({ code: 'PROFILE_ACCOUNT_CHANGED' });

    expect(
      (
        await update({
          ...first,
          body: { username: 'New_Username', email: 'new@example.com' },
        })
      ).status,
    ).toBe(400);
    expect(
      (await update({ ...first, body: { username: 'bad.nickname' } })).status,
    ).toBe(400);
    const duplicate = await update({ ...first, body: { username: 'RENAME_TAKEN' } });
    expect(duplicate.status).toBe(400);
    expect(await duplicate.json()).toMatchObject({
      code: 'USERNAME_IS_ALREADY_TAKEN',
    });

    const current = await request('/get-session', { cookie: first.cookie, ip });
    expect(await current.json()).toMatchObject({
      user: { username: 'rename_owner' },
    });
  });

  it('changes the password after verification and revokes previous sessions', async () => {
    const ip = '192.0.2.9';
    const username = 'password_owner';
    const newPassword = 'a-new-test-password';
    const signedUp = await request('/sign-up/username', {
      body: { username, password },
      ip,
    });
    expect(signedUp.status).toBe(200);
    const cookie = sessionCookie(signedUp);
    const { user } = await signedUp.json();
    const accountId: string = user.id;
    const secondSignIn = await request('/sign-in/username', {
      body: { username, password },
      ip,
    });
    expect(secondSignIn.status).toBe(200);
    const otherCookie = sessionCookie(secondSignIn);
    const change = (currentPassword: string) =>
      request('/change-password', {
        ip,
        cookie,
        accountId,
        body: { currentPassword, newPassword },
      });

    const rejected = await change('wrong-test-password');
    expect(rejected.status).toBe(400);
    expect(await rejected.json()).toMatchObject({ code: 'INVALID_PASSWORD' });
    expect(
      await (await request('/get-session', { cookie: otherCookie, ip })).json(),
    ).toMatchObject({
      user: { id: accountId },
    });

    const changed = await change(password);
    expect(changed.status).toBe(200);
    expect(changed.headers.get('Cache-Control')).toBe('no-store');
    expect(await changed.json()).toEqual({ status: true });
    const newCookie = sessionCookie(changed);
    expect(newCookie).not.toBe(cookie);
    expect(await (await request('/get-session', { cookie, ip })).json()).toBeNull();
    expect(
      await (await request('/get-session', { cookie: otherCookie, ip })).json(),
    ).toBeNull();
    expect(
      await (await request('/get-session', { cookie: newCookie, ip })).json(),
    ).toMatchObject({
      user: { id: accountId },
    });

    expect(
      (await request('/sign-in/username', { body: { username, password }, ip }))
        .status,
    ).toBe(401);
    expect(
      (
        await request('/sign-in/username', {
          body: { username, password: newPassword },
          ip,
        })
      ).status,
    ).toBe(200);
  });

  it('checks the session, account and input before changing a password', async () => {
    const ip = '192.0.2.10';
    const body = { currentPassword: password, newPassword: 'a-new-test-password' };
    const signedUp = await request('/sign-up/username', {
      body: { username: 'protected_password', password },
      ip,
    });
    expect(signedUp.status).toBe(200);
    const cookie = sessionCookie(signedUp);
    const { user } = await signedUp.json();
    const accountId: string = user.id;
    const change = (options: RequestOptions = {}) =>
      request('/change-password', { ip, cookie, accountId, body, ...options });

    expect((await change({ cookie: undefined })).status).toBe(401);
    expect((await change({ origin: 'https://untrusted.example' })).status).toBe(403);
    const stale = await change({ accountId: 'stale-account' });
    expect(stale.status).toBe(409);
    expect(await stale.json()).toEqual({ code: 'PROFILE_ACCOUNT_CHANGED' });
    expect((await change({ body: { ...body, newPassword: 'short' } })).status).toBe(
      400,
    );
    expect(
      (await change({ body: { ...body, revokeOtherSessions: false } })).status,
    ).toBe(400);
    expect(
      (
        await request('/sign-in/username', {
          body: { username: 'protected_password', password },
          ip,
        })
      ).status,
    ).toBe(200);
  });

  it('uses one credential error and enforces the limit by trusted client IP', async () => {
    const ip = '192.0.2.4';
    const response = await request('/sign-in/username', {
      body: { username: 'arsenal_77', password: 'incorrect-password' },
      ip,
    });
    expect(response.status).toBe(401);
    const error = await response.json();

    for (let count = 0; count < 4; count++) {
      const wrong = await request('/sign-in/username', {
        body: { username: 'unknown_club', password },
        ip,
        forwardedFor: `198.51.100.${count + 1}`,
      });
      expect(wrong.status).toBe(401);
      expect(await wrong.json()).toEqual(error);
    }

    const limited = await request('/sign-in/username', {
      body: { username: 'arsenal_77', password },
      ip,
      forwardedFor: '198.51.100.99',
    });
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get('X-Retry-After'))).toBeGreaterThan(0);
  });
});
