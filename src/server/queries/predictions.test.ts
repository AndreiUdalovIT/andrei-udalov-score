import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { cacheLife, cacheTag } from 'next/cache';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import {
  championsLeagueClubModelVersion,
  championsLeagueDomesticModelVersion,
  domesticLeagueClubModelVersion,
  predictionModelConfig,
} from '@/lib/config/model-predictions';
import { strengthModelOptions } from '@/lib/config/model-strengths';
import { calculateMatchProbabilities } from '@/lib/model/match-probabilities';
import { MATCH_STATUSES } from '@/lib/types/football';

import * as schema from '../db/schema';
import {
  getChampionsLeagueTie,
  getChampionsLeagueTieAdvancements,
  getCompetitionMatchFeed,
  getHeadToHead,
  getMatchFeed,
  getMatchForm,
  getTeamMatchFeed,
} from './matches';
import {
  getMatchPrediction,
  getMatchPredictionAssessment,
  loadMatchPrediction,
  loadMatchPredictionAssessment,
} from './predictions';

const databaseState = vi.hoisted(() => ({
  database: null as PgliteDatabase<typeof schema> | null,
  failReads: false,
  beforeQuery: undefined as (() => void) | undefined,
}));

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock('../db/client', () => ({
  get db() {
    if (databaseState.failReads) {
      throw new Error('postgresql://user:private-token@database.example');
    }
    if (!databaseState.database) throw new Error('test database is unavailable');
    return databaseState.database;
  },
}));

type PredictionInsert = typeof schema.predictions.$inferInsert;

let client: PGlite;
let database: PgliteDatabase<typeof schema>;
let now: Date;
let kickoffAt: Date;

function prediction(overrides: Partial<PredictionInsert> = {}): PredictionInsert {
  const recordedAt = overrides.recordedAt ?? new Date(now.getTime() - 60_000);
  const distribution = { tailTolerance: 1e-10, maxGoals: 64 };
  return {
    matchId: 100,
    source: 'published',
    modelVersion: 'poisson-v1',
    homeTeamId: 57,
    awayTeamId: 61,
    kickoffAt,
    dataCutoff: new Date(recordedAt.getTime() - 60_000),
    calculatedAt: new Date(recordedAt.getTime() - 1000),
    recordedAt,
    publishedAt: recordedAt,
    expectedGoals: { home: 2, away: 1, lowData: false },
    probabilities: calculateMatchProbabilities(2, 1, distribution)!,
    modelOptions: { strengths: { ...strengthModelOptions.PL }, distribution },
    ...overrides,
  };
}

beforeAll(async () => {
  client = new PGlite();
  database = drizzle(client, {
    schema,
    casing: 'snake_case',
    logger: {
      logQuery() {
        // Query parameters are bound before this database execution boundary.
        databaseState.beforeQuery?.();
      },
    },
  });
  databaseState.database = database;
  await migrate(database, { migrationsFolder: 'src/server/db/migrations' });
}, 15_000);

afterAll(async () => {
  databaseState.database = null;
  await client?.close();
});

afterEach(() => vi.useRealTimers());

beforeEach(async () => {
  vi.clearAllMocks();
  databaseState.failReads = false;
  databaseState.beforeQuery = undefined;
  now = new Date();
  kickoffAt = new Date(now.getTime() + 3 * 3_600_000);
  await client.exec(`
    TRUNCATE competitions, teams RESTART IDENTITY CASCADE;
    INSERT INTO competitions (id, code, name) VALUES (2021, 'PL', 'Premier League');
    INSERT INTO teams (id, name, short_name, tla) VALUES
      (57, 'Arsenal', 'Arsenal', 'ARS'),
      (61, 'Chelsea', 'Chelsea', 'CHE'),
      (62, 'Liverpool', 'Liverpool', 'LIV');
  `);
  await database.insert(schema.matches).values(
    [100, 101].map((id) => ({
      id,
      competitionId: 2021,
      season: 2026,
      stage: 'REGULAR_SEASON',
      status: 'TIMED' as const,
      utcDate: kickoffAt,
      lastUpdated: now,
      duration: 'REGULAR' as const,
      homeTeamId: 57,
      awayTeamId: 61,
    })),
  );
});

describe('published match prediction lookup', () => {
  it('returns the complete saved forecast for the current fixture snapshot', async () => {
    const [saved] = await database
      .insert(schema.predictions)
      .values(prediction())
      .returning();
    expect(await loadMatchPrediction(100, 'poisson-v1')).toEqual(saved);
    expect(cacheLife).not.toHaveBeenCalled();
    expect(cacheTag).not.toHaveBeenCalled();
  });

  it('returns null when the fixture or a matching forecast is missing', async () => {
    expect(await loadMatchPrediction(100, 'poisson-v1')).toBeNull();
    expect(await loadMatchPrediction(999, 'poisson-v1')).toBeNull();
    expect(await loadMatchPredictionAssessment(100, 'poisson-v1')).toBeNull();
  });

  it('prefers the latest data cutoff even when older inputs were published later', async () => {
    await database.insert(schema.predictions).values(
      prediction({
        dataCutoff: new Date(now.getTime() - 120_000),
        recordedAt: new Date(now.getTime() - 10_000),
      }),
    );
    const [fresh] = await database
      .insert(schema.predictions)
      .values(
        prediction({
          dataCutoff: new Date(now.getTime() - 60_000),
          recordedAt: new Date(now.getTime() - 20_000),
        }),
      )
      .returning();
    expect(await loadMatchPrediction(100, 'poisson-v1')).toEqual(fresh);
  });

  it('scopes the query to the match, published source and requested model version', async () => {
    const [first] = await database
      .insert(schema.predictions)
      .values(prediction())
      .returning();
    const [second] = await database
      .insert(schema.predictions)
      .values(
        prediction({
          modelVersion: 'poisson-v2',
          recordedAt: new Date(now.getTime() - 5000),
        }),
      )
      .returning();
    await database.insert(schema.predictions).values([
      prediction({
        source: 'backtest',
        publishedAt: null,
        recordedAt: new Date(now.getTime() - 10_000),
      }),
      prediction({
        matchId: 101,
        recordedAt: new Date(now.getTime() - 1000),
      }),
    ]);
    expect(await loadMatchPrediction(100, 'poisson-v1')).toEqual(first);
    expect(await loadMatchPrediction(100, 'poisson-v2')).toEqual(second);
    expect(await loadMatchPrediction(100, 'poisson-v3')).toBeNull();
  });

  it('keeps exact model version identifiers', async () => {
    const [saved] = await database
      .insert(schema.predictions)
      .values(prediction({ modelVersion: ' poisson-v1 ' }))
      .returning();
    expect(await loadMatchPrediction(100, ' poisson-v1 ')).toEqual(saved);
    expect(await loadMatchPrediction(100, 'poisson-v1')).toBeNull();
  });

  it.each(['2020-01-01T00:00:00Z', '2099-01-01T00:00:00Z'])(
    'uses database publication time when the application clock is %s',
    async (clock) => {
      const [visible] = await database
        .insert(schema.predictions)
        .values(prediction())
        .returning();
      await database.insert(schema.predictions).values(
        prediction({
          recordedAt: new Date(now.getTime() + 60_000),
        }),
      );
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(clock));
      databaseState.beforeQuery = () => {
        vi.useRealTimers();
      };
      expect(await loadMatchPrediction(100, 'poisson-v1')).toEqual(visible);
    },
  );

  it.each(MATCH_STATUSES)(
    'applies publication visibility for %s',
    async (status) => {
      const [saved] = await database
        .insert(schema.predictions)
        .values(prediction())
        .returning();
      await database
        .update(schema.matches)
        .set({ status })
        .where(eq(schema.matches.id, 100));
      const result = await loadMatchPrediction(100, 'poisson-v1');
      if (['POSTPONED', 'CANCELLED', 'AWARDED'].includes(status)) {
        expect(result).toBeNull();
      } else {
        expect(result).toEqual(saved);
      }
    },
  );

  it.each([
    { homeTeamId: 62 },
    { awayTeamId: 62 },
    { homeTeamId: 61, awayTeamId: 57 },
    { homeTeamId: null },
    { awayTeamId: null },
    { homeTeamId: 61 },
  ])(
    'requires matching participants for $homeTeamId / $awayTeamId',
    async (teams) => {
      await database.insert(schema.predictions).values(prediction());
      await database
        .update(schema.matches)
        .set(teams)
        .where(eq(schema.matches.id, 100));
      expect(await loadMatchPrediction(100, 'poisson-v1')).toBeNull();
    },
  );

  it.each([-86_400_000, 86_400_000])(
    'requires the current kickoff when it changes by %i ms',
    async (shift) => {
      await database.insert(schema.predictions).values(prediction());
      await database
        .update(schema.matches)
        .set({ utcDate: new Date(kickoffAt.getTime() + shift) })
        .where(eq(schema.matches.id, 100));
      expect(await loadMatchPrediction(100, 'poisson-v1')).toBeNull();
    },
  );

  it('selects the new snapshot after a postponed fixture gets a new kickoff', async () => {
    await database.insert(schema.predictions).values(prediction());
    const rescheduled = new Date(kickoffAt.getTime() + 86_400_000);
    await database
      .update(schema.matches)
      .set({ status: 'POSTPONED', utcDate: rescheduled })
      .where(eq(schema.matches.id, 100));
    expect(await loadMatchPrediction(100, 'poisson-v1')).toBeNull();
    await database
      .update(schema.matches)
      .set({ status: 'TIMED' })
      .where(eq(schema.matches.id, 100));
    expect(await loadMatchPrediction(100, 'poisson-v1')).toBeNull();
    const [saved] = await database
      .insert(schema.predictions)
      .values(prediction({ kickoffAt: rescheduled }))
      .returning();
    expect(await loadMatchPrediction(100, 'poisson-v1')).toEqual(saved);
  });

  it('preserves the prematch forecast when a completed result is corrected', async () => {
    const pastKickoff = new Date(now.getTime() - 3_600_000);
    await database
      .update(schema.matches)
      .set({
        status: 'FINISHED',
        utcDate: pastKickoff,
        homeGoals90: 2,
        awayGoals90: 0,
      })
      .where(eq(schema.matches.id, 100));
    const [saved] = await database
      .insert(schema.predictions)
      .values(
        prediction({
          kickoffAt: pastKickoff,
          recordedAt: new Date(pastKickoff.getTime() - 60_000),
        }),
      )
      .returning();
    expect(await loadMatchPrediction(100, 'poisson-v1')).toEqual(saved);
    expect(await loadMatchPredictionAssessment(100, 'poisson-v1')).toEqual({
      prediction: saved,
      assessment: { outcome: 'home', correct: true },
    });
    await database
      .update(schema.matches)
      .set({ homeGoals90: 0, awayGoals90: 2, lastUpdated: now })
      .where(eq(schema.matches.id, 100));
    expect(await loadMatchPrediction(100, 'poisson-v1')).toEqual(saved);
    expect(await loadMatchPredictionAssessment(100, 'poisson-v1')).toEqual({
      prediction: saved,
      assessment: { outcome: 'away', correct: false },
    });
  });

  it.each([
    { matchId: NaN, modelVersion: 'poisson-v1' },
    { matchId: Infinity, modelVersion: 'poisson-v1' },
    { matchId: 1.5, modelVersion: 'poisson-v1' },
    { matchId: 2 ** 31, modelVersion: 'poisson-v1' },
    { matchId: -(2 ** 31) - 1, modelVersion: 'poisson-v1' },
    { matchId: 100, modelVersion: '' },
    { matchId: 100, modelVersion: ' ' },
    { matchId: 100, modelVersion: '\t' },
  ])(
    'rejects invalid input before SQL for $matchId / $modelVersion',
    async (input) => {
      databaseState.failReads = true;
      await expect(
        loadMatchPrediction(input.matchId, input.modelVersion),
      ).rejects.toThrow('invalid prediction lookup');
    },
  );

  it('registers the match cache tag on the cached entry point', async () => {
    const [saved] = await database
      .insert(schema.predictions)
      .values(prediction())
      .returning();
    expect(await getMatchPrediction(100, 'poisson-v1')).toEqual(saved);
    expect(cacheLife).toHaveBeenCalledExactlyOnceWith('minutes');
    expect(cacheTag).toHaveBeenCalledExactlyOnceWith('football:matches');
  });

  it('sanitizes database failures without retaining a driver cause', async () => {
    databaseState.failReads = true;
    const result = loadMatchPrediction(100, 'poisson-v1');
    await expect(result).rejects.toThrow('match prediction could not be loaded');
    await expect(result).rejects.not.toHaveProperty('cause');
  });

  it('returns a pending assessment while the match is timed', async () => {
    await database
      .update(schema.matches)
      .set({ homeGoals90: 2, awayGoals90: 1 })
      .where(eq(schema.matches.id, 100));
    const [saved] = await database
      .insert(schema.predictions)
      .values(prediction())
      .returning();
    expect(await loadMatchPredictionAssessment(100, 'poisson-v1')).toEqual({
      prediction: saved,
      assessment: null,
    });
  });

  it.each([
    {
      duration: 'EXTRA_TIME',
      homeGoals: 3,
      awayGoals: 1,
      homePenalties: null,
      awayPenalties: null,
    },
    {
      duration: 'PENALTY_SHOOTOUT',
      homeGoals: 5,
      awayGoals: 6,
      homePenalties: 4,
      awayPenalties: 5,
    },
  ] as const)('assesses the 90-minute draw after $duration', async (score) => {
    const pastKickoff = new Date(now.getTime() - 3_600_000);
    await database
      .update(schema.matches)
      .set({
        ...score,
        status: 'FINISHED',
        utcDate: pastKickoff,
        homeGoals90: 1,
        awayGoals90: 1,
      })
      .where(eq(schema.matches.id, 100));
    const [saved] = await database
      .insert(schema.predictions)
      .values(
        prediction({
          kickoffAt: pastKickoff,
          recordedAt: new Date(pastKickoff.getTime() - 60_000),
        }),
      )
      .returning();
    expect(await loadMatchPredictionAssessment(100, 'poisson-v1')).toEqual({
      prediction: saved,
      assessment: { outcome: 'draw', correct: false },
    });
  });

  it.each([
    { homeGoals90: null, awayGoals90: 1 },
    { homeGoals90: 1, awayGoals90: null },
  ])(
    'waits for both 90-minute scores $homeGoals90 / $awayGoals90',
    async (score) => {
      const pastKickoff = new Date(now.getTime() - 3_600_000);
      await database
        .update(schema.matches)
        .set({
          ...score,
          status: 'FINISHED',
          utcDate: pastKickoff,
          homeGoals: 3,
          awayGoals: 1,
        })
        .where(eq(schema.matches.id, 100));
      const [saved] = await database
        .insert(schema.predictions)
        .values(
          prediction({
            kickoffAt: pastKickoff,
            recordedAt: new Date(pastKickoff.getTime() - 60_000),
          }),
        )
        .returning();
      expect(await loadMatchPredictionAssessment(100, 'poisson-v1')).toEqual({
        prediction: saved,
        assessment: null,
      });
    },
  );

  it('assesses the stored raw favorite when displayed probabilities tie', async () => {
    const probabilities = calculateMatchProbabilities(1.5, 1.501, {
      tailTolerance: 1e-10,
      maxGoals: 64,
    })!;
    const pastKickoff = new Date(now.getTime() - 3_600_000);
    await database
      .update(schema.matches)
      .set({
        status: 'FINISHED',
        utcDate: pastKickoff,
        homeGoals90: 0,
        awayGoals90: 1,
      })
      .where(eq(schema.matches.id, 100));
    const [saved] = await database
      .insert(schema.predictions)
      .values(
        prediction({
          kickoffAt: pastKickoff,
          recordedAt: new Date(pastKickoff.getTime() - 60_000),
          expectedGoals: { home: 1.5, away: 1.501, lowData: false },
          probabilities,
        }),
      )
      .returning();
    expect(probabilities.percentages.home).toBe(probabilities.percentages.away);
    expect(await loadMatchPredictionAssessment(100, 'poisson-v1')).toEqual({
      prediction: saved,
      assessment: { outcome: 'away', correct: true },
    });
  });

  it('registers cache lifetime and tag for the assessment entry point', async () => {
    const [saved] = await database
      .insert(schema.predictions)
      .values(prediction())
      .returning();
    expect(await getMatchPredictionAssessment(100, 'poisson-v1')).toEqual({
      prediction: saved,
      assessment: null,
    });
    expect(cacheLife).toHaveBeenCalledExactlyOnceWith('minutes');
    expect(cacheTag).toHaveBeenCalledExactlyOnceWith('football:matches');
  });
});

describe('match form', () => {
  it('uses the last five prior results per venue from the same tournament', async () => {
    const [opening] = await database
      .select()
      .from(schema.matches)
      .where(eq(schema.matches.id, 100));
    if (!opening) throw new Error('missing opening match fixture');
    await database
      .insert(schema.competitions)
      .values({ id: 2014, code: 'PD', name: 'La Liga' });
    const crest = 'https://crests.football-data.org/64.png';
    await database
      .update(schema.teams)
      .set({ crest })
      .where(eq(schema.teams.id, 62));

    const finished = {
      ...opening,
      status: 'FINISHED' as const,
      homeTeamId: 57,
      awayTeamId: 62,
      homeGoals: 2,
      awayGoals: 3,
      homeGoals90: 1,
      awayGoals90: 0,
    };
    const recent = new Date(kickoffAt.getTime() - 3_600_000);
    await database.insert(schema.matches).values([
      ...Array.from({ length: 6 }, (_, index) => ({
        ...finished,
        id: 200 + index,
        utcDate: new Date(kickoffAt.getTime() - (index + 2) * 86_400_000),
        season: index === 0 ? 2026 : 2025,
      })),
      { ...finished, id: 206, utcDate: recent, homeTeamId: 62, awayTeamId: 57 },
      { ...finished, id: 207, utcDate: recent, competitionId: 2014 },
      { ...finished, id: 208, utcDate: kickoffAt },
      { ...finished, id: 209, utcDate: recent, season: 2024 },
      { ...finished, id: 210, utcDate: recent, homeGoals90: null },
      { ...finished, id: 211, utcDate: recent, status: 'POSTPONED' },
    ]);

    const result = await getMatchForm(2021, 2026, kickoffAt, 57, 61);
    expect(result.home.all.map(({ id }) => id)).toEqual([206, 200, 201, 202, 203]);
    expect(result.home.home.map(({ id }) => id)).toEqual([200, 201, 202, 203, 204]);
    expect(result.home.away).toEqual([
      {
        id: 206,
        kickoff: recent.toISOString(),
        opponent: { id: 62, name: 'Liverpool', crest },
        venue: 'away',
        goalsFor: 0,
        goalsAgainst: 1,
        result: 'L',
      },
    ]);
    expect(result.away).toEqual({ all: [], home: [], away: [] });
  });
});

describe('head-to-head meetings', () => {
  it('orders and counts the last five prior meetings across venues and tournaments', async () => {
    const [opening] = await database
      .select()
      .from(schema.matches)
      .where(eq(schema.matches.id, 100));
    if (!opening) throw new Error('missing opening match fixture');
    await database
      .insert(schema.competitions)
      .values({ id: 2001, code: 'CL', name: 'Champions League' });
    const earlier = (days: number) =>
      new Date(kickoffAt.getTime() - days * 86_400_000);
    const played = {
      ...opening,
      status: 'FINISHED' as const,
      homeGoals: 1,
      awayGoals: 3,
      homeGoals90: 1,
      awayGoals90: 0,
    };
    await database.insert(schema.matches).values([
      { ...played, id: 301, utcDate: earlier(1) },
      { ...played, id: 302, utcDate: earlier(2), homeTeamId: 61, awayTeamId: 57 },
      {
        ...played,
        id: 303,
        utcDate: earlier(3),
        competitionId: 2001,
        stage: 'LEAGUE_STAGE',
        awayGoals90: 1,
      },
      {
        ...played,
        id: 304,
        utcDate: earlier(4),
        homeTeamId: 61,
        awayTeamId: 57,
        homeGoals90: 0,
        awayGoals90: 2,
      },
      { ...played, id: 305, utcDate: earlier(5), season: 2025, homeGoals90: 0 },
      { ...played, id: 306, utcDate: earlier(6), season: 2024 },
      { ...played, id: 307, utcDate: kickoffAt },
      { ...played, id: 308, utcDate: earlier(1), status: 'POSTPONED' },
      { ...played, id: 309, utcDate: earlier(1), homeGoals90: null },
      { ...played, id: 310, utcDate: earlier(1), awayTeamId: 62 },
    ]);

    const result = await getHeadToHead(57, 61, kickoffAt);
    expect(result.summary).toEqual({ home: 2, draw: 2, away: 1 });
    expect(result.goals).toEqual({ home: 4, away: 2 });
    expect(result.games.map(({ id }) => id)).toEqual([301, 302, 303, 304, 305]);
    expect(result.games[0]).toMatchObject({
      homeTeamId: 57,
      awayTeamId: 61,
      home: 'Arsenal',
      away: 'Chelsea',
      homeGoals: 1,
      awayGoals: 0,
    });
    expect(result.games[1]).toMatchObject({
      homeTeamId: 61,
      awayTeamId: 57,
      home: 'Chelsea',
      away: 'Arsenal',
    });
    expect(result.games[2]?.competition).toBe('Champions League');

    const reversed = await getHeadToHead(61, 57, kickoffAt);
    expect(reversed.summary).toEqual({ home: 1, draw: 2, away: 2 });
    expect(reversed.goals).toEqual({ home: 2, away: 4 });
    expect(reversed.games).toEqual(result.games);
  });
});

describe('Champions League tie', () => {
  it('pairs reverse fixtures, excludes shootout goals and keeps the first-leg team order', async () => {
    const [opening] = await database
      .select()
      .from(schema.matches)
      .where(eq(schema.matches.id, 100));
    if (!opening) throw new Error('missing opening match fixture');
    const competitionId = 2001;
    await database
      .insert(schema.competitions)
      .values({ id: competitionId, code: 'CL', name: 'Champions League' });
    const first = {
      ...opening,
      id: 401,
      competitionId,
      stage: 'LAST_16',
      status: 'FINISHED' as const,
      utcDate: new Date(kickoffAt.getTime() - 7 * 86_400_000),
      homeGoals: 2,
      awayGoals: 1,
    };
    const second = {
      ...first,
      id: 402,
      utcDate: kickoffAt,
      homeTeamId: 61,
      awayTeamId: 57,
      duration: 'PENALTY_SHOOTOUT' as const,
      homeGoals: 7,
      awayGoals: 5,
      homePenalties: 5,
      awayPenalties: 4,
    };
    await database
      .insert(schema.matches)
      .values([second, first, { ...first, id: 403, stage: 'QUARTER_FINALS' }]);

    const pair = await getChampionsLeagueTie(2026, 'LAST_16', 402, 61, 57);
    expect(pair?.legs.map(({ id }) => id)).toEqual([401, 402]);
    expect(pair?.legs[1]?.score).toEqual({
      home: 2,
      away: 1,
      penalties: { home: 5, away: 4 },
    });
    expect(pair?.aggregate).toEqual({ firstTeam: 3, secondTeam: 3, complete: true });
    expect(pair?.advancement).toBeNull();

    await database
      .update(schema.matches)
      .set({ status: 'TIMED' })
      .where(eq(schema.matches.id, 402));
    expect(
      (await getChampionsLeagueTie(2026, 'LAST_16', 401, 57, 61))?.aggregate,
    ).toEqual({
      firstTeam: 2,
      secondTeam: 1,
      complete: false,
    });
    expect(await getChampionsLeagueTie(2026, 'LAST_16', 100, 57, 61)).toBeNull();

    await database.insert(schema.matches).values({ ...first, id: 404 });
    expect(await getChampionsLeagueTie(2026, 'LAST_16', 401, 57, 61)).toBeNull();
  });

  it('loads published rates in one query and rejects rates for a changed fixture', async () => {
    const [opening] = await database
      .select()
      .from(schema.matches)
      .where(eq(schema.matches.id, 100));
    if (!opening) throw new Error('missing opening match fixture');
    const competitionId = 2001;
    await database
      .insert(schema.competitions)
      .values({ id: competitionId, code: 'CL', name: 'Champions League' });
    const first = { ...opening, id: 401, competitionId, stage: 'LAST_16' };
    const second = {
      ...first,
      id: 402,
      homeTeamId: 61,
      awayTeamId: 57,
      utcDate: new Date(kickoffAt.getTime() + 7 * 86_400_000),
    };
    const quarterFirst = { ...first, id: 403, stage: 'QUARTER_FINALS' };
    const quarterSecond = { ...second, id: 404, stage: quarterFirst.stage };
    const pairs = [
      [first, second],
      [quarterFirst, quarterSecond],
    ] as const;
    await database.insert(schema.matches).values(pairs.flat());
    const forFixture = ({ id, utcDate, homeTeamId, awayTeamId }: typeof first) =>
      prediction({
        matchId: id,
        kickoffAt: utcDate,
        homeTeamId: homeTeamId!,
        awayTeamId: awayTeamId!,
      });
    await database
      .insert(schema.predictions)
      .values([
        forFixture(first),
        forFixture(second),
        forFixture(quarterFirst),
        { ...forFixture(quarterSecond), source: 'backtest', publishedAt: null },
      ]);

    const countQuery = vi.fn();
    databaseState.beforeQuery = countQuery;
    const chances = await getChampionsLeagueTieAdvancements(pairs);
    databaseState.beforeQuery = undefined;

    expect(countQuery).toHaveBeenCalledOnce();
    expect(chances[401]?.probabilities?.secondTeam).toBeGreaterThan(0.5);
    expect(chances[403]).toEqual({ firstLegPlayed: false, probabilities: null });
    expect(
      (await getChampionsLeagueTie(2026, 'LAST_16', 402, 61, 57))?.advancement,
    ).toEqual(chances[401]);

    const moved = {
      ...second,
      utcDate: new Date(second.utcDate.getTime() + 86_400_000),
    };
    await database
      .update(schema.matches)
      .set({ utcDate: moved.utcDate })
      .where(eq(schema.matches.id, second.id));
    await database.insert(schema.predictions).values(forFixture(moved));
    expect(
      (await getChampionsLeagueTieAdvancements(pairs))[401]?.probabilities,
    ).toBeNull();
    expect(
      (await getChampionsLeagueTieAdvancements([[first, moved]]))[401]
        ?.probabilities,
    ).toEqual(chances[401]?.probabilities);
  });

  it('estimates advancement with the return venue and then uses the actual first-leg result', async () => {
    await database
      .insert(schema.competitions)
      .values({ id: 2001, code: 'CL', name: 'Champions League' });
    await database
      .update(schema.matches)
      .set({ competitionId: 2001, stage: 'LAST_16' })
      .where(eq(schema.matches.id, 100));
    const returnKickoff = new Date(kickoffAt.getTime() + 7 * 86_400_000);
    await database
      .update(schema.matches)
      .set({
        competitionId: 2001,
        stage: 'LAST_16',
        homeTeamId: 61,
        awayTeamId: 57,
        utcDate: returnKickoff,
      })
      .where(eq(schema.matches.id, 101));
    const returnForecast = {
      matchId: 101,
      homeTeamId: 61,
      awayTeamId: 57,
      kickoffAt: returnKickoff,
    };
    await database.insert(schema.predictions).values([
      prediction(),
      prediction({
        ...returnForecast,
        source: 'backtest',
        publishedAt: null,
      }),
    ]);
    const pair = () => getChampionsLeagueTie(2026, 'LAST_16', 100, 57, 61);
    expect((await pair())?.advancement).toEqual({
      firstLegPlayed: false,
      probabilities: null,
    });

    await database.insert(schema.predictions).values(prediction(returnForecast));
    const before = (await pair())?.advancement;
    expect(before?.firstLegPlayed).toBe(false);
    // Regulation rates cancel across both venues. Extra time favors the return-leg host.
    expect(before?.probabilities?.secondTeam).toBeGreaterThan(0.5);
    expect(
      (await getChampionsLeagueTie(2026, 'LAST_16', 101, 61, 57))?.advancement,
    ).toEqual(before);

    await database
      .update(schema.matches)
      .set({ status: 'FINISHED', homeGoals: 2, awayGoals: 0 })
      .where(eq(schema.matches.id, 100));
    const after = (await pair())?.advancement;
    expect(after?.firstLegPlayed).toBe(true);
    expect(after?.probabilities?.firstTeam).toBeGreaterThan(0.65);

    await database
      .update(schema.matches)
      .set({ status: 'IN_PLAY' })
      .where(eq(schema.matches.id, 101));
    expect((await pair())?.advancement).toBeNull();
  });
});

describe('match feed', () => {
  it('excludes past kickoffs and preserves published predictions in the upcoming team feed', async () => {
    await database
      .update(schema.matches)
      .set({ utcDate: new Date(now.getTime() - 3_600_000) })
      .where(eq(schema.matches.id, 101));
    await database.insert(schema.predictions).values(prediction());

    const season = [{ code: 'PL', season: 2026 }] as const;
    const fixtures = await getTeamMatchFeed(57, season, { upcomingLimit: 3 });
    expect(fixtures.map(({ id }) => id)).toEqual([100]);
    expect(fixtures[0]?.prediction).toMatchObject({
      favorite: 'home',
      percentages: {
        home: expect.any(Number),
        draw: expect.any(Number),
        away: expect.any(Number),
      },
    });
  });

  it.each([championsLeagueDomesticModelVersion, championsLeagueClubModelVersion])(
    'shows the latest CL prediction for %s and still reads legacy forecasts',
    async (modelVersion) => {
      await database
        .insert(schema.competitions)
        .values({ id: 2001, code: 'CL', name: 'Champions League' });
      await database
        .update(schema.matches)
        .set({ competitionId: 2001, stage: 'LEAGUE_STAGE' })
        .where(eq(schema.matches.id, 100));
      const newer = calculateMatchProbabilities(
        1,
        2,
        predictionModelConfig.distribution,
      )!;
      const cutoff = new Date(now.getTime() - 70_000);
      await database.insert(schema.predictions).values([
        prediction(),
        prediction({
          modelVersion,
          dataCutoff: cutoff,
          probabilities: newer,
        }),
        prediction({ matchId: 101 }),
        prediction({
          matchId: 101,
          modelVersion,
          dataCutoff: cutoff,
          probabilities: newer,
        }),
      ]);
      const rows = await getMatchFeed(
        kickoffAt,
        new Date(kickoffAt.getTime() + 60_000),
      );
      expect(rows.map((row) => [row.id, row.prediction?.favorite])).toEqual([
        [100, 'away'],
        [101, 'home'],
      ]);
      expect(await getCompetitionMatchFeed('CL', 2026)).toEqual([rows[0]]);
      expect(
        (await loadMatchPredictionAssessment(100))?.prediction.modelVersion,
      ).toBe(modelVersion);
      expect(
        (await loadMatchPredictionAssessment(101))?.prediction.modelVersion,
      ).toBe(predictionModelConfig.version);
      expect(
        (await loadMatchPrediction(100, predictionModelConfig.version))
          ?.probabilities.favorite,
      ).toBe('home');
    },
  );

  it('shows the latest domestic club publication only for enabled leagues', async () => {
    await database
      .insert(schema.competitions)
      .values({ id: 2002, code: 'BL1', name: 'Bundesliga' });
    await database
      .update(schema.matches)
      .set({ competitionId: 2002 })
      .where(eq(schema.matches.id, 101));
    const newer = calculateMatchProbabilities(
      1,
      2,
      predictionModelConfig.distribution,
    )!;
    const dataCutoff = new Date(now.getTime() - 70_000);
    await database.insert(schema.predictions).values([
      prediction(),
      prediction({ matchId: 101 }),
      ...[100, 101].map((matchId) =>
        prediction({
          matchId,
          modelVersion: domesticLeagueClubModelVersion,
          dataCutoff,
          probabilities: newer,
        }),
      ),
    ]);

    const rows = await getMatchFeed(
      kickoffAt,
      new Date(kickoffAt.getTime() + 60_000),
    );
    expect(rows.map((row) => [row.id, row.prediction?.favorite])).toEqual([
      [100, 'away'],
      [101, 'home'],
    ]);
    expect(await getCompetitionMatchFeed('PL', 2026)).toEqual([rows[0]]);
    expect(await getCompetitionMatchFeed('BL1', 2026)).toEqual([rows[1]]);
    expect((await loadMatchPredictionAssessment(100))?.prediction.modelVersion).toBe(
      domesticLeagueClubModelVersion,
    );
    expect((await loadMatchPredictionAssessment(101))?.prediction.modelVersion).toBe(
      predictionModelConfig.version,
    );
  });

  it('includes the opening instant, excludes the end and keeps unknown opponents', async () => {
    const until = new Date(kickoffAt.getTime() + 60_000);
    await database
      .update(schema.matches)
      .set({ utcDate: until })
      .where(eq(schema.matches.id, 101));
    await database.insert(schema.competitions).values({
      id: 2016,
      code: 'ELC',
      name: 'Championship',
    });
    const [opening] = await database
      .select()
      .from(schema.matches)
      .where(eq(schema.matches.id, 100));
    if (!opening) throw new Error('missing opening match fixture');
    await database.insert(schema.matches).values([
      { ...opening, id: 99, awayTeamId: null },
      { ...opening, id: 102, competitionId: 2016 },
      { ...opening, id: 103, season: 2025, utcDate: until },
    ]);

    const result = await getMatchFeed(kickoffAt, until);
    expect(result.map(({ id }) => id)).toEqual([99, 100]);
    expect(result[0]).toMatchObject({
      awayTeam: null,
      homeTeam: { name: 'Arsenal' },
      competition: { code: 'PL' },
      prediction: null,
    });
    expect(cacheLife).toHaveBeenCalledWith('minutes');
    expect(cacheTag).toHaveBeenCalledWith('football:matches', 'football:teams');

    const competitionFeed = await getCompetitionMatchFeed('PL', 2026);
    expect(competitionFeed.map(({ id }) => id)).toEqual([99, 100, 101]);
    expect(cacheTag).toHaveBeenCalledWith(
      'football:matches',
      'football:teams',
      'football:competition:PL',
      'football:competition:PL:season:2026',
    );
  });

  it('attaches only the newest eligible publication and assesses regulation-time goals', async () => {
    const selected = calculateMatchProbabilities(
      2,
      1,
      predictionModelConfig.distribution,
    )!;
    const stale = calculateMatchProbabilities(
      1,
      2,
      predictionModelConfig.distribution,
    )!;
    await database.insert(schema.predictions).values([
      prediction({
        probabilities: stale,
        dataCutoff: new Date(now.getTime() - 180_000),
      }),
      prediction({
        probabilities: selected,
        dataCutoff: new Date(now.getTime() - 140_000),
      }),
      prediction({
        source: 'backtest',
        probabilities: stale,
        dataCutoff: new Date(now.getTime() - 125_000),
        publishedAt: null,
      }),
      prediction({
        kickoffAt: new Date(kickoffAt.getTime() + 60_000),
        probabilities: stale,
      }),
      prediction({ matchId: 101 }),
    ]);
    await database
      .update(schema.matches)
      .set({
        status: 'FINISHED',
        homeGoals: 2,
        awayGoals: 1,
        homeGoals90: 1,
        awayGoals90: 1,
      })
      .where(eq(schema.matches.id, 100));
    await database
      .update(schema.matches)
      .set({ status: 'CANCELLED' })
      .where(eq(schema.matches.id, 101));

    const rows = await getMatchFeed(
      kickoffAt,
      new Date(kickoffAt.getTime() + 60_000),
    );
    expect(rows.map(({ id, prediction }) => ({ id, prediction }))).toEqual([
      {
        id: 100,
        prediction: {
          percentages: selected.percentages,
          favorite: selected.favorite,
          outcome: 'draw',
        },
      },
      { id: 101, prediction: null },
    ]);
    expect(await getCompetitionMatchFeed('PL', 2026)).toEqual(rows);
  });
});
