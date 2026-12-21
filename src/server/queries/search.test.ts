import { PGlite } from '@electric-sql/pglite';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { cacheLife, cacheTag } from 'next/cache';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';

import { siteCompetitionCodes } from '@/lib/config/competitions';

import { footballCacheTags } from '../cache-tags';
import * as schema from '../db/schema';
import { getSearchIndex } from './search';

const state = vi.hoisted(() => ({
  database: null as PgliteDatabase<typeof schema> | null,
  failReads: false,
}));

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock('../db/client', () => ({
  get db() {
    if (state.failReads)
      throw new Error('postgresql://test:private-token@db.example');
    if (!state.database) throw new Error('test database is unavailable');
    return state.database;
  },
}));

let client: PGlite;

beforeAll(async () => {
  client = new PGlite();
  const database = drizzle(client, { schema, casing: 'snake_case' });
  await migrate(database, { migrationsFolder: 'src/server/db/migrations' });
  state.database = database;
  await database.insert(schema.competitions).values([
    {
      id: 2021,
      code: 'PL',
      name: 'Premier League',
      emblem: 'https://crests.football-data.org/PL.png',
    },
    { id: 2001, code: 'CL', name: 'UEFA Champions League' },
    { id: 2016, code: 'ELC', name: 'Championship' },
  ]);
  await database.insert(schema.teams).values([
    {
      id: 901,
      name: 'Northbridge Athletic Football Club',
      shortName: 'Northbridge',
      tla: 'NOR',
      crest: 'https://crests.football-data.org/901.png',
    },
    {
      id: 902,
      name: 'Westfield United Football Club',
      shortName: 'Westfield',
      tla: 'WES',
    },
    {
      id: 903,
      name: 'Hillcrest Town Football Club',
      shortName: 'Hillcrest',
      tla: 'HIL',
    },
    { id: 904, name: 'Internal Club', shortName: 'Internal', tla: 'INT' },
  ]);
  await database.insert(schema.teamCompetitions).values([
    { competitionId: 2021, season: 2025, teamId: 901 },
    { competitionId: 2021, season: 2026, teamId: 901 },
    { competitionId: 2021, season: 2025, teamId: 903 },
    { competitionId: 2001, season: 2026, teamId: 901 },
    { competitionId: 2001, season: 2026, teamId: 902 },
    { competitionId: 2016, season: 2026, teamId: 904 },
  ]);
});

afterAll(async () => {
  await client?.close();
  state.database = null;
});

it('indexes public teams once with current competitions and stored league metadata', async () => {
  const index = await getSearchIndex();

  expect(index.teams).toEqual([
    {
      id: 903,
      name: 'Hillcrest Town Football Club',
      shortName: 'Hillcrest',
      tla: 'HIL',
      crest: null,
      competitions: [],
    },
    {
      id: 901,
      name: 'Northbridge Athletic Football Club',
      shortName: 'Northbridge',
      tla: 'NOR',
      crest: 'https://crests.football-data.org/901.png',
      competitions: ['PL', 'CL'],
    },
    {
      id: 902,
      name: 'Westfield United Football Club',
      shortName: 'Westfield',
      tla: 'WES',
      crest: null,
      competitions: ['CL'],
    },
  ]);
  expect(index.competitions.map(({ code }) => code)).toEqual(siteCompetitionCodes);
  expect(index.competitions[0]).toEqual({
    code: 'PL',
    name: 'Premier League',
    emblem: 'https://crests.football-data.org/PL.png',
  });
  expect(index.competitions[1]).toEqual({
    code: 'PD',
    name: 'Ла Лига',
    emblem: null,
  });
  expect(cacheLife).toHaveBeenCalledWith('hours');
  expect(cacheTag).toHaveBeenCalledWith(
    footballCacheTags.teams,
    ...siteCompetitionCodes.map(footballCacheTags.competition),
  );
});

it('does not disclose database errors', async () => {
  state.failReads = true;
  try {
    await expect(getSearchIndex()).rejects.toThrow(
      'search index could not be loaded',
    );
  } finally {
    state.failReads = false;
  }
});
