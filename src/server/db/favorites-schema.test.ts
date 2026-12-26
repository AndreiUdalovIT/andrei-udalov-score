import { PGlite } from '@electric-sql/pglite';
import { asc, eq } from 'drizzle-orm';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import * as schema from './schema';

let client: PGlite;
let database: PgliteDatabase<typeof schema>;

beforeAll(async () => {
  client = new PGlite();
  database = drizzle(client, { schema, casing: 'snake_case' });
  await migrate(database, { migrationsFolder: 'src/server/db/migrations' });

  await database.insert(schema.teams).values([
    { id: 901, name: 'Northbridge', shortName: 'Northbridge', tla: 'NOR' },
    { id: 902, name: 'Westfield', shortName: 'Westfield', tla: 'WES' },
    { id: 903, name: 'Eastlake', shortName: 'Eastlake', tla: 'EAS' },
  ]);
}, 15_000);

afterAll(async () => {
  await client?.close();
});

beforeEach(async () => {
  await database.delete(schema.authUsers);
  await database.insert(schema.authUsers).values([
    {
      id: 'alice',
      name: 'alice',
      username: 'alice',
      email: 'alice@accounts.invalid',
    },
    { id: 'bob', name: 'bob', username: 'bob', email: 'bob@accounts.invalid' },
  ]);
  await database
    .insert(schema.userPreferences)
    .values([{ userId: 'alice' }, { userId: 'bob' }]);
});

describe('favorite teams schema', () => {
  it('creates preferences with an empty list revision and no account theme', async () => {
    const [preferences] = await database
      .select()
      .from(schema.userPreferences)
      .where(eq(schema.userPreferences.userId, 'alice'));

    expect(preferences).toEqual({
      userId: 'alice',
      theme: null,
      favoritesRevision: 0,
    });

    await database
      .update(schema.userPreferences)
      .set({ theme: 'dark', favoritesRevision: 1 })
      .where(eq(schema.userPreferences.userId, 'alice'));

    const saved = await database
      .select()
      .from(schema.userPreferences)
      .orderBy(asc(schema.userPreferences.userId));
    expect(saved).toEqual([
      { userId: 'alice', theme: 'dark', favoritesRevision: 1 },
      { userId: 'bob', theme: null, favoritesRevision: 0 },
    ]);
  });

  it('stores the order independently for each account', async () => {
    await database.insert(schema.favoriteTeams).values([
      { userId: 'alice', teamId: 901, position: 1 },
      { userId: 'alice', teamId: 902, position: 0 },
      { userId: 'bob', teamId: 901, position: 0 },
    ]);

    const rows = await database
      .select()
      .from(schema.favoriteTeams)
      .where(eq(schema.favoriteTeams.userId, 'alice'))
      .orderBy(asc(schema.favoriteTeams.position));
    expect(rows.map(({ teamId }) => teamId)).toEqual([902, 901]);
    expect(
      await database
        .select()
        .from(schema.favoriteTeams)
        .where(eq(schema.favoriteTeams.userId, 'bob')),
    ).toEqual([{ userId: 'bob', teamId: 901, position: 0 }]);
  });

  it('rejects duplicate clubs, duplicate positions and negative positions', async () => {
    await database.insert(schema.favoriteTeams).values({
      userId: 'alice',
      teamId: 901,
      position: 0,
    });
    await expect(
      database.insert(schema.favoriteTeams).values({
        userId: 'alice',
        teamId: 901,
        position: 1,
      }),
    ).rejects.toThrow();
    await expect(
      database.insert(schema.favoriteTeams).values({
        userId: 'alice',
        teamId: 902,
        position: 0,
      }),
    ).rejects.toThrow();
    await expect(
      database.insert(schema.favoriteTeams).values({
        userId: 'alice',
        teamId: 903,
        position: -1,
      }),
    ).rejects.toThrow();
  });

  it('requires an existing account and team, and validates saved preferences', async () => {
    await expect(
      database.insert(schema.userPreferences).values({
        userId: 'unknown',
      }),
    ).rejects.toThrow();
    await expect(
      database.insert(schema.favoriteTeams).values({
        userId: 'unknown',
        teamId: 901,
        position: 0,
      }),
    ).rejects.toThrow();
    await expect(
      database.insert(schema.favoriteTeams).values({
        userId: 'alice',
        teamId: 999,
        position: 0,
      }),
    ).rejects.toThrow();
    await expect(
      database
        .update(schema.userPreferences)
        .set({ favoritesRevision: -1 })
        .where(eq(schema.userPreferences.userId, 'alice')),
    ).rejects.toThrow();
    await expect(
      client.query('UPDATE user_preferences SET theme = $1 WHERE user_id = $2', [
        'blue',
        'alice',
      ]),
    ).rejects.toThrow();
  });

  it('deletes an account and its preferences and clubs without affecting other accounts', async () => {
    await database.insert(schema.favoriteTeams).values([
      { userId: 'alice', teamId: 901, position: 0 },
      { userId: 'alice', teamId: 902, position: 1 },
      { userId: 'bob', teamId: 901, position: 0 },
    ]);

    // Football data keeps historical team identities; deleting a referenced
    // team must not silently change a favorite list without its revision.
    await expect(
      database.delete(schema.teams).where(eq(schema.teams.id, 901)),
    ).rejects.toThrow();

    await database.delete(schema.authUsers).where(eq(schema.authUsers.id, 'alice'));

    expect(await database.select().from(schema.favoriteTeams)).toEqual([
      { userId: 'bob', teamId: 901, position: 0 },
    ]);
    expect(await database.select().from(schema.userPreferences)).toEqual([
      { userId: 'bob', theme: null, favoritesRevision: 0 },
    ]);
  });
});
