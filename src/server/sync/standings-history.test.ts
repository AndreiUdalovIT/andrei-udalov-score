import { PGlite } from '@electric-sql/pglite';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';

import type { MatchStatus } from '@/lib/types/football';

import * as schema from '../db/schema';

import type { syncCompetitionStandings } from './standings';
import { syncMissingCompetitionStandingsHistory } from './standings-history';

const state = vi.hoisted(() => ({
  database: null as PgliteDatabase<typeof schema> | null,
  capture: vi.fn<typeof syncCompetitionStandings>(),
}));

vi.mock('server-only', () => ({}));
vi.mock('./standings', () => ({ syncCompetitionStandings: state.capture }));
vi.mock('../db/client', () => ({
  get db() {
    if (!state.database) throw new Error('test database is unavailable');
    return state.database;
  },
}));

const competitionId = 2021;
const season = 2026;
const stage = 'REGULAR_SEASON';
const teamCount = 20;
const roundStatuses = new Map<number, MatchStatus>([
  [5, 'TIMED'],
  [7, 'POSTPONED'],
  [8, 'AWARDED'],
]);
type Snapshot = typeof schema.standingsSnapshots.$inferInsert;

let client: PGlite;
let database: PgliteDatabase<typeof schema>;

function snapshot(matchday: number, overrides: Partial<Snapshot> = {}): Snapshot {
  return {
    competitionId,
    season,
    source: 'reconstructed',
    matchday,
    capturedAt: new Date('2026-10-25T18:00:00Z'),
    rows: Array.from({ length: teamCount }, (_, index) => ({
      teamId: index + 1,
      stage,
      group: null,
      position: index + 1,
      playedGames: matchday,
      won: matchday,
      draw: 0,
      lost: 0,
      points: matchday * 3,
      goalsFor: matchday,
      goalsAgainst: 0,
    })),
    ...overrides,
  };
}

beforeAll(async () => {
  client = new PGlite();
  database = drizzle(client, { schema, casing: 'snake_case' });
  state.database = database;
  await migrate(database, {
    migrationsFolder: fileURLToPath(new URL('../db/migrations', import.meta.url)),
  });
  await database.insert(schema.competitions).values({
    id: competitionId,
    code: 'PL',
    name: 'Premier League',
  });
  await database.insert(schema.matches).values(
    [1, 2, 3, 4, 5, 6, 7, 8].flatMap((matchday) =>
      Array.from(
        { length: matchday === 6 ? teamCount / 2 - 1 : teamCount / 2 },
        (_, index): typeof schema.matches.$inferInsert => ({
          id: matchday * 100 + index,
          competitionId,
          season,
          matchday,
          stage,
          status:
            (index === 0 ? roundStatuses.get(matchday) : undefined) ?? 'FINISHED',
          utcDate: new Date(Date.UTC(season, 9, matchday)),
          duration: 'REGULAR',
          lastUpdated: new Date(Date.UTC(season, 9, matchday)),
        }),
      ),
    ),
  );
}, 15_000);

afterAll(async () => {
  state.database = null;
  await client?.close();
});

it('fills only completed missing rounds, retries failures, and skips saved rounds on reruns', async () => {
  await database
    .insert(schema.standingsSnapshots)
    .values([
      snapshot(1),
      snapshot(2, { rows: [] }),
      snapshot(3, { source: 'official' }),
      snapshot(3, { capturedAt: new Date('2026-10-02T18:00:00Z') }),
      snapshot(4, { season: season - 1 }),
    ]);

  state.capture.mockImplementation(async (code, options) => {
    if (options?.matchday === undefined) throw new Error('Missing matchday');
    await database
      .insert(schema.standingsSnapshots)
      .values(snapshot(options.matchday));
    return { competitionCode: code, season, rowCount: teamCount };
  });
  state.capture.mockRejectedValueOnce(new Error('Upstream error'));
  const signal = new AbortController().signal;
  const requestCounter = { count: 0 };
  const sync = () =>
    syncMissingCompetitionStandingsHistory('PL', { season, signal, requestCounter });

  await expect(sync()).resolves.toEqual({
    savedMatchdays: [3, 4, 8],
    failedMatchdays: [2],
  });
  expect(state.capture).toHaveBeenNthCalledWith(1, 'PL', {
    season,
    matchday: 2,
    expectedTable: { teamCount, stage },
    signal,
    requestCounter,
  });
  expect(state.capture.mock.calls.map(([, options]) => options?.matchday)).toEqual([
    2, 3, 4, 8,
  ]);

  await expect(sync()).resolves.toEqual({
    savedMatchdays: [2],
    failedMatchdays: [],
  });
  await expect(sync()).resolves.toEqual({ savedMatchdays: [], failedMatchdays: [] });
  expect(state.capture.mock.calls.map(([, options]) => options?.matchday)).toEqual([
    2, 3, 4, 8, 2,
  ]);
  await expect(
    syncMissingCompetitionStandingsHistory('CL', { season }),
  ).resolves.toBeNull();
});
