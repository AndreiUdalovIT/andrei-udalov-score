import { PGlite } from '@electric-sql/pglite';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';

import * as schema from '../db/schema';
import { getPrematchStandingsSnapshot } from './standings';
import { getCompetitionStandingsHistory } from './standings-history';

const state = vi.hoisted(() => ({
  database: null as PgliteDatabase<typeof schema> | null,
}));

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));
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
type Snapshot = typeof schema.standingsSnapshots.$inferInsert;

let client: PGlite;
let database: PgliteDatabase<typeof schema>;

function october(day: number) {
  return new Date(Date.UTC(season, 9, day, 15));
}

function roundSnapshot(
  matchday: number,
  source: Snapshot['source'],
  captureDay: number,
): Snapshot {
  return {
    competitionId,
    season,
    source,
    matchday,
    capturedAt: october(captureDay),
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
      goalsFor: matchday * 2,
      goalsAgainst: 0,
    })),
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
    [1, 2, 3, 4, 5, 6].flatMap((round) =>
      Array.from(
        { length: teamCount / 2 },
        (_, index): typeof schema.matches.$inferInsert => ({
          id: round * 100 + index,
          competitionId,
          season,
          matchday: round,
          stage,
          utcDate: october(round * 2),
          status: round === 4 && index === 0 ? 'POSTPONED' : 'FINISHED',
          duration: 'REGULAR',
          lastUpdated: october(round * 2),
        }),
      ),
    ),
  );
}, 15_000);

afterAll(async () => {
  state.database = null;
  await client?.close();
});

it('uses a final official table or the newest complete reconstruction and leaves gaps', async () => {
  const official = roundSnapshot(1, 'official', 3);
  official.rows[0]!.points = 1;
  const partial = roundSnapshot(2, 'official', 5);
  partial.rows[0]!.playedGames = 1;
  const duplicate = roundSnapshot(2, 'reconstructed', 7);
  duplicate.rows[0]!.teamId = duplicate.rows[1]!.teamId;

  await database
    .insert(schema.standingsSnapshots)
    .values([
      official,
      roundSnapshot(1, 'official', 5),
      roundSnapshot(1, 'reconstructed', 14),
      partial,
      roundSnapshot(2, 'reconstructed', 6),
      duplicate,
      roundSnapshot(3, 'official', 5),
      roundSnapshot(3, 'reconstructed', 6),
      roundSnapshot(4, 'official', 9),
      roundSnapshot(5, 'reconstructed', 11),
      roundSnapshot(8, 'reconstructed', 17),
    ]);

  const history = await getCompetitionStandingsHistory('PL', season);
  expect(
    history.snapshots.map(({ matchday, source, capturedAt }) => [
      matchday,
      source,
      capturedAt,
    ]),
  ).toEqual([
    [1, 'official', october(3)],
    [2, 'reconstructed', october(6)],
    [3, 'reconstructed', october(6)],
    [5, 'reconstructed', october(11)],
    [8, 'reconstructed', october(17)],
  ]);
  expect(history.snapshots[0]?.rows[0]?.points).toBe(1);
  expect(history.coverage).toEqual({
    seasonMatchdays: 38,
    throughMatchday: 8,
    availableMatchdays: [1, 2, 3, 5, 8],
    gaps: [
      { matchday: 4, expectedMatches: 10, knownMatches: 10, completedMatches: 9 },
      { matchday: 6, expectedMatches: 10, knownMatches: 10, completedMatches: 10 },
      { matchday: 7, expectedMatches: 10, knownMatches: 0, completedMatches: 0 },
    ],
  });
});

it('selects only the latest complete official table strictly before kickoff', async () => {
  const matchSeason = 2025;
  const before = october(12);
  const old = { ...roundSnapshot(3, 'official', 8), season: matchSeason };
  const duplicate = { ...roundSnapshot(4, 'official', 9), season: matchSeason };
  duplicate.rows[2]!.teamId = duplicate.rows[1]!.teamId;
  await database
    .insert(schema.standingsSnapshots)
    .values([
      { ...roundSnapshot(2, 'official', 7), season: matchSeason },
      old,
      duplicate,
      { ...roundSnapshot(4, 'reconstructed', 11), season: matchSeason },
      { ...roundSnapshot(4, 'official', 12), season: matchSeason },
      { ...roundSnapshot(5, 'official', 14), season: matchSeason },
    ]);

  expect(
    await getPrematchStandingsSnapshot('PL', matchSeason, [2, 1], before),
  ).toEqual({
    capturedAt: old.capturedAt,
    rows: old.rows.slice(0, 2),
  });
  expect(
    await getPrematchStandingsSnapshot('PL', matchSeason, [1, 21], before),
  ).toBeNull();
});
