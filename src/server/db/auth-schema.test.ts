import { PGlite } from '@electric-sql/pglite';
import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import { betterAuth } from 'better-auth/minimal';
import { username } from 'better-auth/plugins/username';
import { eq } from 'drizzle-orm';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { authSchema } from './auth-schema';
import * as schema from './schema';

const baseURL = 'http://localhost:3000';

function createTestAuth(database: PgliteDatabase<typeof schema>) {
  return betterAuth({
    baseURL,
    secret: 'auth-schema-test-secret-for-in-memory-database-only',
    database: drizzleAdapter(database, {
      provider: 'pg',
      schema: authSchema,
      transaction: true,
    }),
    emailAndPassword: { enabled: true },
    plugins: [
      username({
        minUsernameLength: 3,
        maxUsernameLength: 20,
        usernameValidator: (value) => /^[a-zA-Z0-9_]+$/.test(value),
      }),
    ],
    advanced: { ipAddress: { ipAddressHeaders: ['x-forwarded-for'] } },
    rateLimit: {
      enabled: true,
      storage: 'database',
      customRules: { '/is-username-available': { window: 60, max: 2 } },
    },
    telemetry: { enabled: false },
  });
}

let client: PGlite;
let database: PgliteDatabase<typeof schema>;
let auth: ReturnType<typeof createTestAuth>;

beforeAll(async () => {
  client = new PGlite();
  database = drizzle(client, { schema, casing: 'snake_case' });
  await migrate(database, { migrationsFolder: 'src/server/db/migrations' });
  auth = createTestAuth(database);
}, 15_000);

afterAll(async () => {
  await client?.close();
});

describe('authentication schema', () => {
  it('supports registration, username sign-in and cascading user deletion', async () => {
    const password = 'a-test-password';
    const { user } = await auth.api.signUpEmail({
      body: {
        name: 'Arsenal_77',
        email: 'account-1@accounts.invalid',
        username: 'Arsenal_77',
        password,
      },
    });

    const [storedUser] = await database
      .select()
      .from(schema.authUsers)
      .where(eq(schema.authUsers.id, user.id));
    expect(storedUser).toMatchObject({
      username: 'arsenal_77',
      displayUsername: 'Arsenal_77',
      emailVerified: false,
    });

    const [account] = await database
      .select()
      .from(schema.authAccounts)
      .where(eq(schema.authAccounts.userId, user.id));
    expect(account?.providerId).toBe('credential');
    expect(account?.password).toEqual(expect.any(String));
    expect(account?.password).not.toBe(password);

    const signedIn = await auth.api.signInUsername({
      body: { username: 'ARSENAL_77', password },
    });
    expect(signedIn.user.id).toBe(user.id);
    expect(
      await database
        .select()
        .from(schema.authSessions)
        .where(eq(schema.authSessions.userId, user.id)),
    ).toHaveLength(2);

    await database.delete(schema.authUsers).where(eq(schema.authUsers.id, user.id));
    expect(
      await database
        .select()
        .from(schema.authSessions)
        .where(eq(schema.authSessions.userId, user.id)),
    ).toHaveLength(0);
    expect(
      await database
        .select()
        .from(schema.authAccounts)
        .where(eq(schema.authAccounts.userId, user.id)),
    ).toHaveLength(0);
  });

  it('rejects duplicate or non-normalized usernames at the database boundary', async () => {
    await database.insert(schema.authUsers).values({
      id: 'existing',
      name: 'club_1',
      username: 'club_1',
      email: 'existing@accounts.invalid',
    });

    await expect(
      database.insert(schema.authUsers).values({
        id: 'duplicate',
        name: 'club_1',
        username: 'club_1',
        email: 'duplicate@accounts.invalid',
      }),
    ).rejects.toThrow();

    await expect(
      database.insert(schema.authUsers).values({
        id: 'uppercase',
        name: 'CLUB_2',
        username: 'CLUB_2',
        email: 'uppercase@accounts.invalid',
      }),
    ).rejects.toThrow();
  });

  it('persists rate-limit counters and enforces the request limit', async () => {
    function checkUsername() {
      return auth.handler(
        new Request(`${baseURL}/api/auth/is-username-available`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: baseURL,
            'X-Forwarded-For': '192.0.2.10',
          },
          body: JSON.stringify({ username: 'available_club' }),
        }),
      );
    }

    expect((await checkUsername()).status).toBe(200);
    expect((await checkUsername()).status).toBe(200);
    expect((await checkUsername()).status).toBe(429);

    const counters = await database.select().from(schema.authRateLimits);
    expect(counters).toHaveLength(1);
    expect(counters[0]?.count).toBe(2);
  });
});
