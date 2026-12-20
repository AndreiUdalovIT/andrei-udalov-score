import { PGlite } from '@electric-sql/pglite';
import { sql } from 'drizzle-orm';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { cacheLife, cacheTag } from 'next/cache';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { strengthModelOptions } from '@/lib/config/model-strengths';
import { domesticLeagueClubModelVersion } from '@/lib/config/model-predictions';
import { summarizeMatchAccuracy } from '@/lib/model/accuracy-metrics';
import { calculateMatchProbabilities } from '@/lib/model/match-probabilities';

import * as schema from '../db/schema';
import {
  getSiteAccuracyReport,
  getSiteWeeklyAccuracy,
  getTeamSeasonAccuracy,
  loadMatchAccuracyReport,
  loadMatchAccuracyRows,
  type MatchAccuracyScope,
} from './accuracy-metrics';

const state = vi.hoisted(() => ({
  database: null as PgliteDatabase<typeof schema> | null,
  queryCount: 0,
  failReads: false,
}));

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock('../db/client', () => ({
  get db() {
    if (state.failReads)
      throw new Error('postgresql://user:private-token@database.example');
    if (!state.database) throw new Error('test database is unavailable');
    return state.database;
  },
}));

const day = 86_400_000;
const kickoff = new Date('2020-10-03T12:00:00Z');
const before = new Date(kickoff.getTime() + day);
const observedAt = new Date(kickoff.getTime() + 3_600_000);
const scope: Readonly<MatchAccuracyScope> = {
  competitionCode: 'PL',
  modelVersion: 'poisson-v1',
  source: 'published',
  from: kickoff,
  until: before,
  resultsBefore: before,
};
const distribution = { tailTolerance: 1e-10, maxGoals: 64 };

type PredictionInsert = typeof schema.predictions.$inferInsert;
type ObservationInsert = typeof schema.matchObservations.$inferInsert;
let client: PGlite;
let database: PgliteDatabase<typeof schema>;

function prediction(
  matchId: number,
  overrides: Partial<PredictionInsert> = {},
): PredictionInsert {
  const kickoffAt = overrides.kickoffAt ?? kickoff;
  const recordedAt = overrides.recordedAt ?? new Date(kickoffAt.getTime() - 60_000);
  return {
    matchId,
    source: 'published',
    modelVersion: scope.modelVersion,
    homeTeamId: 57,
    awayTeamId: 61,
    kickoffAt,
    dataCutoff: new Date(kickoffAt.getTime() - day),
    calculatedAt: recordedAt,
    recordedAt,
    publishedAt: recordedAt,
    expectedGoals: { home: 2, away: 1, lowData: false },
    probabilities: calculateMatchProbabilities(2, 1, distribution)!,
    modelOptions: { strengths: strengthModelOptions.PL, distribution },
    ...overrides,
  };
}

function observation(
  matchId: number,
  overrides: Partial<ObservationInsert> = {},
): ObservationInsert {
  return {
    matchId,
    competitionId: 2021,
    season: 2020,
    stage: 'REGULAR_SEASON',
    utcDate: kickoff,
    status: 'FINISHED',
    homeTeamId: 57,
    awayTeamId: 61,
    homeGoals: 3,
    awayGoals: 2,
    homeGoals90: 1,
    awayGoals90: 1,
    duration: 'EXTRA_TIME',
    lastUpdated: observedAt,
    observedAt,
    source: 'change',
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
        state.queryCount++;
      },
    },
  });
  state.database = database;
  await migrate(database, { migrationsFolder: 'src/server/db/migrations' });
}, 15_000);

afterAll(async () => {
  state.database = null;
  await client?.close();
});

beforeEach(async () => {
  state.failReads = false;
  await client.exec(`
    TRUNCATE competitions, teams RESTART IDENTITY CASCADE;
    INSERT INTO competitions (id, code, name) VALUES
      (2021, 'PL', 'Premier League'), (2001, 'CL', 'Champions League');
    INSERT INTO teams (id, name, short_name, tla) VALUES
      (57, 'Arsenal', 'Arsenal', 'ARS'), (61, 'Chelsea', 'Chelsea', 'CHE'),
      (62, 'Liverpool', 'Liverpool', 'LIV');
  `);
  await database.insert(schema.matches).values(
    [100, 101, 102, 103, 104, 105, 106].map((id) => ({
      id,
      competitionId: 2021,
      season: 2020,
      stage: 'REGULAR_SEASON',
      status: 'TIMED' as const,
      utcDate: kickoff,
      lastUpdated: kickoff,
      duration: 'REGULAR' as const,
      homeTeamId: 57,
      awayTeamId: 61,
    })),
  );
  state.queryCount = 0;
});

describe('match accuracy sample lookup', () => {
  it('scores the newest valid prediction per match with one query and isolates model versions and sources', async () => {
    await database
      .insert(schema.matchObservations)
      .values([
        observation(100),
        observation(101, { homeGoals90: 2, awayGoals90: 1 }),
      ]);
    const [older, latest, otherVersion, backtest, otherMatch] = await database
      .insert(schema.predictions)
      .values([
        prediction(100),
        prediction(100, {
          dataCutoff: new Date(kickoff.getTime() - 7_200_000),
          recordedAt: new Date(kickoff.getTime() - 3_600_000),
        }),
        prediction(100, { modelVersion: 'poisson-v2' }),
        prediction(100, {
          source: 'backtest',
          publishedAt: null,
          recordedAt: new Date(before.getTime() + day),
        }),
        prediction(101),
      ])
      .returning();
    state.queryCount = 0;

    const rows = await loadMatchAccuracyRows(scope);
    expect(state.queryCount).toBe(1);
    expect(rows.map((row) => row.predictionId)).toEqual([
      latest!.id,
      otherMatch!.id,
    ]);
    expect(rows[0]).toEqual({
      matchId: 100,
      predictionId: latest!.id,
      kickoffAt: kickoff,
      competitionCode: 'PL',
      matchday: null,
      stage: 'REGULAR_SEASON',
      match: {
        status: 'FINISHED',
        homeTeamId: 57,
        awayTeamId: 61,
        homeGoals90: 1,
        awayGoals90: 1,
      },
      prediction: {
        outcomes: older!.probabilities.outcomes,
        favorite: older!.probabilities.favorite,
        tailUpperBound: older!.probabilities.tailUpperBound,
        topScores: latest!.probabilities.topScores,
      },
    });
    expect(summarizeMatchAccuracy(rows)).toMatchObject({
      sampleSize: 2,
      correctCount: 1,
      metrics: { topThreeScore: { sampleSize: 2, correctCount: 1, accuracy: 0.5 } },
    });

    const versionRows = await loadMatchAccuracyRows({
      ...scope,
      modelVersion: 'poisson-v2',
    });
    expect(versionRows.map((row) => row.predictionId)).toEqual([otherVersion!.id]);
    const backtestRows = await loadMatchAccuracyRows({
      ...scope,
      source: 'backtest',
    });
    expect(backtestRows.map((row) => row.predictionId)).toEqual([backtest!.id]);
  });

  it('reports the chosen scope and scores both home and away matches for the selected team', async () => {
    const asAway = { homeTeamId: 62, awayTeamId: 57 };
    const otherTeams = { homeTeamId: 62, awayTeamId: 61 };
    await database
      .insert(schema.predictions)
      .values([
        prediction(100),
        prediction(101, asAway),
        prediction(102, otherTeams),
      ]);
    await database
      .insert(schema.matchObservations)
      .values([
        observation(100, { homeGoals90: 2, awayGoals90: 0 }),
        observation(101, { ...asAway, homeGoals90: 0, awayGoals90: 1 }),
        observation(102, otherTeams),
      ]);
    const teamScope = { ...scope, teamId: 57 };
    state.queryCount = 0;

    const report = await loadMatchAccuracyReport(teamScope);
    expect(state.queryCount).toBe(1);
    expect(report.scope).toEqual(teamScope);
    expect(report.scope.from).not.toBe(teamScope.from);
    expect(report.summary).toMatchObject({
      sampleSize: 2,
      correctCount: 1,
      metrics: { accuracy: 0.5 },
    });
    expect(
      (await loadMatchAccuracyRows(teamScope)).map(({ matchId }) => matchId),
    ).toEqual([100, 101]);
    expect((await loadMatchAccuracyReport(scope)).summary.sampleSize).toBe(3);
  });

  it('retains the report scope when no match can be scored', async () => {
    const teamScope = {
      ...scope,
      source: 'backtest' as const,
      modelVersion: 'poisson-v2',
      teamId: 62,
    };
    await expect(loadMatchAccuracyReport(teamScope)).resolves.toEqual({
      scope: teamScope,
      summary: { sampleSize: 0, correctCount: 0, metrics: null },
    });
  });

  it('keeps outcome metrics available for a stored forecast without exact-score candidates', async () => {
    const saved = prediction(100);
    await database.insert(schema.predictions).values({
      ...saved,
      probabilities: sql`${JSON.stringify(saved.probabilities)}::jsonb - 'topScores'`,
    });
    await database.insert(schema.matchObservations).values(observation(100));

    const rows = await loadMatchAccuracyRows(scope);
    expect(rows[0]?.prediction?.topScores).toBeNull();
    expect(summarizeMatchAccuracy(rows)).toMatchObject({
      sampleSize: 1,
      metrics: { topThreeScore: { sampleSize: 0, correctCount: 0, accuracy: null } },
    });
  });

  it('uses the latest recorded result strictly before the cutoff, including observation ID ties', async () => {
    await database.insert(schema.predictions).values(prediction(100));
    await database
      .insert(schema.matchObservations)
      .values([
        observation(100, { homeGoals90: 3, awayGoals90: 1 }),
        observation(100, { homeGoals90: 1, awayGoals90: 2 }),
        observation(100, { status: 'CANCELLED', observedAt: before }),
      ]);
    const [row] = await loadMatchAccuracyRows(scope);
    expect(row?.match).toMatchObject({
      status: 'FINISHED',
      homeGoals90: 1,
      awayGoals90: 2,
    });
    await expect(
      loadMatchAccuracyRows({
        ...scope,
        resultsBefore: new Date(before.getTime() + 1),
      }),
    ).resolves.toEqual([]);
  });

  it('enforces competition, exclusive period end, and exact fixture identity', async () => {
    const shifted = new Date(kickoff.getTime() + 60_000);
    await database
      .insert(schema.predictions)
      .values([
        prediction(100),
        prediction(101, { kickoffAt: before }),
        prediction(102),
        prediction(103),
        prediction(104),
        prediction(105),
        prediction(106),
      ]);
    await database.insert(schema.matchObservations).values([
      observation(100),
      observation(101, {
        utcDate: before,
        observedAt: new Date(before.getTime() + 3_600_000),
      }),
      observation(102, { competitionId: 2001 }),
      observation(103, { utcDate: shifted }),
      observation(104, { awayTeamId: 62 }),
      observation(105, { homeGoals90: null }),
      observation(106, { awayGoals90: -1 }),
    ]);
    const lateCutoff = new Date(before.getTime() + day);
    const rows = await loadMatchAccuracyRows({
      ...scope,
      resultsBefore: lateCutoff,
    });
    expect(rows.map((row) => row.matchId)).toEqual([100]);
    const other = await loadMatchAccuracyRows({
      ...scope,
      competitionCode: 'CL',
      resultsBefore: lateCutoff,
    });
    expect(other.map((row) => row.matchId)).toEqual([102]);
  });

  it('rejects invalid inputs before database access', async () => {
    state.failReads = true;
    await expect(loadMatchAccuracyRows({ ...scope, from: before })).rejects.toThrow(
      RangeError,
    );
    await expect(
      loadMatchAccuracyRows({ ...scope, modelVersion: ' ' }),
    ).rejects.toThrow(RangeError);
    await expect(
      loadMatchAccuracyRows({ ...scope, resultsBefore: new Date(NaN) }),
    ).rejects.toThrow(RangeError);
    await expect(loadMatchAccuracyReport({ ...scope, teamId: 1.5 })).rejects.toThrow(
      RangeError,
    );
    expect(state.queryCount).toBe(0);
  });

  it('returns an empty sample without a matching forecast and sanitizes database errors', async () => {
    await expect(loadMatchAccuracyRows(scope)).resolves.toEqual([]);
    state.failReads = true;
    await expect(loadMatchAccuracyRows(scope)).rejects.toThrow(
      'match accuracy rows could not be loaded',
    );
  });
});

describe('team season accuracy', () => {
  it('uses the latest public forecasts in the selected season and compares with the tournament sample', async () => {
    const earlierKickoff = new Date(kickoff.getTime() - day);
    const teamAway = { homeTeamId: 62, awayTeamId: 57 };
    const otherMatch = { homeTeamId: 62, awayTeamId: 61 };
    await database.insert(schema.matchObservations).values([
      observation(100, { homeGoals90: 0, awayGoals90: 2 }),
      observation(101, {
        ...teamAway,
        utcDate: earlierKickoff,
        homeGoals90: 0,
        awayGoals90: 1,
      }),
      observation(102, otherMatch),
      observation(103, { season: 2019 }),
      observation(104, { competitionId: 2001 }),
      observation(105),
      observation(106, { status: 'TIMED' }),
    ]);
    const awayProbabilities = calculateMatchProbabilities(1, 2, distribution)!;
    await database.insert(schema.predictions).values([
      prediction(100),
      prediction(100, {
        modelVersion: domesticLeagueClubModelVersion,
        dataCutoff: new Date(kickoff.getTime() - 3_600_000),
        probabilities: awayProbabilities,
      }),
      prediction(101, { ...teamAway, kickoffAt: earlierKickoff }),
      prediction(102, otherMatch),
      prediction(103),
      prediction(104),
      prediction(105, { source: 'backtest', publishedAt: null }),
      prediction(105, { modelVersion: 'unreleased' }),
      prediction(106),
    ]);
    state.queryCount = 0;
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(before);
    try {
      const team = await getTeamSeasonAccuracy(57, 'PL', 2020);
      expect(state.queryCount).toBe(1);
      expect(team).toMatchObject({
        sampleSize: 2,
        correctCount: 1,
        accuracy: 0.5,
        outcomes: [
          { matchId: 101, kickoffAt: earlierKickoff, correct: false },
          { matchId: 100, kickoffAt: kickoff, correct: true },
        ],
      });
      const { home, draw, away } = prediction(100).probabilities.outcomes;
      const miss = home ** 2 + draw ** 2 + (away - 1) ** 2;
      const hit =
        awayProbabilities.outcomes.home ** 2 +
        awayProbabilities.outcomes.draw ** 2 +
        (awayProbabilities.outcomes.away - 1) ** 2;
      expect(team.brierScore).toBeCloseTo((hit + miss) / 2);
      expect(team.tournamentBrierScore).toBeCloseTo(
        (hit + miss + home ** 2 + (draw - 1) ** 2 + away ** 2) / 3,
      );
      expect(cacheTag).toHaveBeenCalledWith(
        'football:matches',
        'football:competition:PL:season:2020',
      );
      expect(await getTeamSeasonAccuracy(57, 'PL', 2021)).toEqual({
        sampleSize: 0,
        correctCount: 0,
        accuracy: null,
        brierScore: null,
        tournamentBrierScore: null,
        outcomes: [],
      });
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('site weekly accuracy', () => {
  it('combines site competitions in one read and uses the rolling cutoff', async () => {
    const start = new Date(before.getTime() - 7 * day);
    const tooEarly = new Date(start.getTime() - 1);
    await database.insert(schema.competitions).values({
      id: 2016,
      code: 'ELC',
      name: 'Championship',
    });
    await database
      .insert(schema.matchObservations)
      .values([
        observation(100, { homeGoals90: 2, awayGoals90: 1 }),
        observation(101, { competitionId: 2001 }),
        observation(102, { competitionId: 2016 }),
        observation(103, { utcDate: start, homeGoals90: 2, awayGoals90: 1 }),
        observation(104, { utcDate: tooEarly }),
        observation(105, { observedAt: before }),
        observation(106),
      ]);
    await database
      .insert(schema.predictions)
      .values([
        prediction(100),
        prediction(101),
        prediction(102),
        prediction(103, { kickoffAt: start }),
        prediction(104, { kickoffAt: tooEarly }),
        prediction(105),
        prediction(106, { source: 'backtest', publishedAt: null }),
        prediction(106, { modelVersion: 'poisson-v2' }),
      ]);
    state.queryCount = 0;
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(before);
    try {
      const result = await getSiteWeeklyAccuracy();
      expect(state.queryCount).toBe(1);
      expect(result).toMatchObject({
        sampleSize: 3,
        correctCount: 2,
        metrics: { accuracy: 2 / 3, uniformBrierScore: 2 / 3 },
      });
      const { home, draw, away } = prediction(100).probabilities.outcomes;
      const homeError = (home - 1) ** 2 + draw ** 2 + away ** 2;
      const drawError = home ** 2 + (draw - 1) ** 2 + away ** 2;
      expect(result.metrics?.brierScore).toBeCloseTo(
        (2 * homeError + drawError) / 3,
      );
      expect(cacheLife).toHaveBeenCalledWith('minutes');
      expect(cacheTag).toHaveBeenCalledWith('football:matches');

      const weekly = await getSiteAccuracyReport('d7', null);
      expect(weekly.asOf).toEqual(before);
      expect(weekly.summary).toMatchObject({
        sampleSize: 3,
        correctCount: 2,
        metrics: { accuracy: 2 / 3, brierScore: result.metrics?.brierScore },
      });
      expect(weekly.tournamentAccuracy.competitions).toMatchObject([
        { code: 'PL', sampleSize: 2, correctCount: 2, accuracy: 1 },
        {
          code: 'PD',
          sampleSize: 0,
          correctCount: 0,
          accuracy: null,
          brierScore: null,
        },
        { code: 'BL1', sampleSize: 0, accuracy: null },
        { code: 'SA', sampleSize: 0, accuracy: null },
        { code: 'FL1', sampleSize: 0, accuracy: null },
        { code: 'CL', sampleSize: 1, correctCount: 0, accuracy: 0 },
      ]);
      expect(weekly.tournamentAccuracy.competitions[0]?.brierScore).toBeCloseTo(
        homeError,
      );
      expect(weekly.tournamentAccuracy.competitions[5]?.brierScore).toBeCloseTo(
        drawError,
      );
      expect(weekly.tournamentAccuracy.total).toMatchObject({
        sampleSize: 3,
        correctCount: 2,
        accuracy: 2 / 3,
      });
      expect(weekly.tournamentAccuracy.total.brierScore).toBeCloseTo(
        (2 * homeError + drawError) / 3,
      );
      const leagueWeekly = await getSiteAccuracyReport('d7', 'PL');
      expect(leagueWeekly.summary).toMatchObject({ sampleSize: 2, correctCount: 2 });
      expect(leagueWeekly.tournamentAccuracy).toEqual(weekly.tournamentAccuracy);
      const leagueMonthly = await getSiteAccuracyReport('d30', 'PL');
      expect(leagueMonthly.summary).toMatchObject({
        sampleSize: 3,
        correctCount: 2,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('returns unexpected matches in probability order with the evaluated 90-minute score and club details', async () => {
    await database
      .insert(schema.matchObservations)
      .values([
        observation(100, { homeGoals90: 0, awayGoals90: 1 }),
        observation(101, { competitionId: 2001 }),
        observation(102, { homeGoals90: 0, awayGoals90: 1 }),
      ]);
    const probabilities = prediction(100).probabilities;
    await database.insert(schema.predictions).values([
      prediction(100, {
        probabilities: {
          ...probabilities,
          outcomes: { home: 0.6, draw: 0.25, away: 0.15 },
          favorite: 'home',
          tailUpperBound: 0,
        },
      }),
      prediction(101, {
        probabilities: {
          ...probabilities,
          outcomes: { home: 0.7, draw: 0.09, away: 0.21 },
          favorite: 'home',
          tailUpperBound: 0,
        },
      }),
      prediction(102, {
        probabilities: {
          ...probabilities,
          outcomes: { home: 0.5, draw: 0.3, away: 0.2 },
          favorite: 'home',
          tailUpperBound: 0,
        },
      }),
    ]);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(before);
    try {
      state.queryCount = 0;
      const report = await getSiteAccuracyReport('d7', null);
      expect(state.queryCount).toBe(3);
      expect(report.summary.metrics?.unexpectedResults).toMatchObject({
        count: 2,
        rate: 2 / 3,
      });
      expect(report.unexpectedMatches).toMatchObject([
        {
          matchId: 101,
          competitionCode: 'CL',
          kickoffAt: kickoff,
          outcome: 'draw',
          homeGoals: 1,
          awayGoals: 1,
          homeTeam: { id: 57, shortName: 'Arsenal', crest: null },
          awayTeam: { id: 61, shortName: 'Chelsea', crest: null },
        },
        {
          matchId: 100,
          competitionCode: 'PL',
          outcome: 'away',
          homeGoals: 0,
          awayGoals: 1,
        },
      ]);
      expect(report.unexpectedMatches[0]?.probability).toBeCloseTo(0.09);
      expect(report.unexpectedMatches[1]?.probability).toBeCloseTo(0.15);
      expect(
        (await getSiteAccuracyReport('d7', 'PL')).unexpectedMatches.map(
          ({ matchId }) => matchId,
        ),
      ).toEqual([100]);
      state.queryCount = 0;
      const emptyLeague = await getSiteAccuracyReport('d7', 'PD');
      expect(emptyLeague.unexpectedMatches).toEqual([]);
      expect(emptyLeague.summary).toEqual({
        sampleSize: 0,
        correctCount: 0,
        metrics: null,
      });
      expect(emptyLeague.tournamentAccuracy).toEqual(report.tournamentAccuracy);
      // The uncached test reads the full comparison and its batched metadata even for an empty selection.
      expect(state.queryCount).toBe(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it('groups the evaluated observations by numbered league rounds and preserves gaps and tournament filters', async () => {
    await database.insert(schema.matchObservations).values([
      observation(100, { matchday: 2, homeGoals90: 2, awayGoals90: 1 }),
      observation(101, { matchday: 2, homeGoals90: 0, awayGoals90: 1 }),
      observation(102, {
        competitionId: 2001,
        stage: 'LEAGUE_STAGE',
        matchday: 2,
      }),
      observation(103, { matchday: 4 }),
      observation(104, { competitionId: 2001, stage: 'LAST_16', matchday: 1 }),
      observation(105, { matchday: null }),
      observation(106, { matchday: 5, status: 'TIMED' }),
    ]);
    await database
      .insert(schema.predictions)
      .values([100, 101, 102, 103, 104, 105, 106].map((id) => prediction(id)));
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(before);
    try {
      const report = await getSiteAccuracyReport('d7', null);
      expect(report.summary.sampleSize).toBe(6);
      expect(report.roundAccuracy).toEqual([
        {
          matchday: 2,
          sampleSize: 3,
          correctCount: 1,
          accuracy: 1 / 3,
          alwaysHomeAccuracy: 1 / 3,
        },
        {
          matchday: 4,
          sampleSize: 1,
          correctCount: 0,
          accuracy: 0,
          alwaysHomeAccuracy: 0,
        },
      ]);
      const pl = await getSiteAccuracyReport('d7', 'PL');
      expect(pl.roundAccuracy).toEqual([
        {
          matchday: 2,
          sampleSize: 2,
          correctCount: 1,
          accuracy: 0.5,
          alwaysHomeAccuracy: 0.5,
        },
        report.roundAccuracy[1],
      ]);
      const cl = await getSiteAccuracyReport('d7', 'CL');
      expect(cl.summary.sampleSize).toBe(2);
      expect(cl.roundAccuracy).toEqual([
        {
          matchday: 2,
          sampleSize: 1,
          correctCount: 0,
          accuracy: 0,
          alwaysHomeAccuracy: 0,
        },
      ]);
      expect((await getSiteAccuracyReport('d7', 'PD')).roundAccuracy).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('uses the latest season of each competition independently for season reports', async () => {
    await database.insert(schema.teamCompetitions).values([
      { competitionId: 2021, season: 2019, teamId: 57 },
      { competitionId: 2021, season: 2020, teamId: 57 },
      { competitionId: 2001, season: 2019, teamId: 57 },
    ]);
    await database
      .insert(schema.matchObservations)
      .values([
        observation(100, { season: 2020, homeGoals90: 2, awayGoals90: 1 }),
        observation(101, { season: 2019 }),
        observation(102, { competitionId: 2001, season: 2019 }),
        observation(103, { competitionId: 2001, season: 2020 }),
        observation(104, { season: 2020 }),
      ]);
    await database
      .insert(schema.predictions)
      .values([
        prediction(100),
        prediction(101),
        prediction(102),
        prediction(103),
        prediction(104, { source: 'backtest', publishedAt: null }),
      ]);

    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(before);
    try {
      const season = await getSiteAccuracyReport('season', null);
      expect(season.summary).toMatchObject({
        sampleSize: 2,
        correctCount: 1,
      });
      expect(
        season.tournamentAccuracy.competitions.filter(
          ({ sampleSize }) => sampleSize > 0,
        ),
      ).toMatchObject([
        { code: 'PL', sampleSize: 1, correctCount: 1 },
        { code: 'CL', sampleSize: 1, correctCount: 0 },
      ]);
      expect((await getSiteAccuracyReport('season', 'CL')).summary).toMatchObject({
        sampleSize: 1,
        correctCount: 0,
      });
      expect((await getSiteAccuracyReport('season', 'PD')).summary).toEqual({
        sampleSize: 0,
        correctCount: 0,
        metrics: null,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('returns an empty sample without numeric metrics', async () => {
    await expect(getSiteWeeklyAccuracy()).resolves.toEqual({
      sampleSize: 0,
      correctCount: 0,
      metrics: null,
    });
  });
});
