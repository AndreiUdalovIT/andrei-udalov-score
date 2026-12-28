import { PGlite, types } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import type { LeagueSimulationResult } from '../../src/lib/model/league-simulation';

const database = await PGlite.create();
await migrate(drizzle(database), { migrationsFolder: 'src/server/db/migrations' });
await database.exec(`
  INSERT INTO sync_runs (mode, competition_codes, status, started_at, finished_at)
  VALUES
    ('full', ARRAY['SA', 'BL1'], 'ok', '2026-09-11 00:00+00', '2026-09-11 01:00+00'),
    ('light', ARRAY['BL1'], 'ok', '2026-09-11 09:00+00', '2026-09-11 10:00+00'),
    ('light', ARRAY['SA'], 'error', '2026-09-11 10:00+00', '2026-09-11 11:00+00'),
    ('light', ARRAY['SA'], 'ok', '2026-09-20 00:00+00', '2026-09-20 01:00+00');

  INSERT INTO competitions (id, code, name, current_matchday)
  VALUES
    (2021, 'PL', 'Premier League', 4),
    (2001, 'CL', 'Champions League', 4),
    (2015, 'FL1', 'Ligue 1', 4);

  INSERT INTO teams (id, name, short_name, tla) VALUES
    (901, 'Northbridge Athletic Football Club', 'Northbridge', 'NOR'),
    (902, 'Westfield United Football Club', 'Westfield', 'WES'),
    (903, 'Eastlake City Football Club', 'Eastlake', 'EAS'),
    (904, 'Hillcrest Town Football Club', 'Hillcrest', 'HIL');

  INSERT INTO team_competitions (competition_id, season, team_id) VALUES
    (2021, 2026, 901), (2021, 2026, 902),
    (2001, 2026, 901), (2001, 2026, 902), (2001, 2026, 903),
    (2015, 2025, 901), (2015, 2025, 904), (2015, 2026, 902);

  INSERT INTO standings (
    competition_id, season, team_id, position, played_games, won, draw, lost,
    points, goals_for, goals_against, stage
  ) VALUES (2021, 2026, 901, 3, 4, 3, 0, 1, 9, 8, 4, 'REGULAR_SEASON');

  INSERT INTO standings_snapshots (
    competition_id, season, source, matchday, captured_at, rows
  )
  SELECT 2021, 2026, 'reconstructed', snapshot.matchday, snapshot.captured_at, (
    SELECT jsonb_agg(jsonb_build_object(
      'teamId', CASE WHEN position = snapshot.club_position THEN 901 ELSE 1000 + position END,
      'stage', 'REGULAR_SEASON',
      'group', null,
      'position', position,
      'playedGames', snapshot.matchday,
      'won', score.points / 3,
      'draw', score.points % 3,
      'lost', snapshot.matchday - score.points / 3 - score.points % 3,
      'points', score.points,
      'goalsFor', snapshot.matchday * 2,
      'goalsAgainst', snapshot.matchday
    ) ORDER BY position)
    FROM generate_series(1, 20) AS members(position)
    CROSS JOIN LATERAL (
      SELECT CASE
        WHEN position = snapshot.club_position THEN snapshot.points
        WHEN position < snapshot.club_position THEN snapshot.matchday * 3
        ELSE snapshot.matchday
      END AS points
    ) AS score
  )
  FROM (VALUES
    (1, 8, 3, '2026-08-25 20:00+00'::timestamptz),
    (3, 4, 7, '2026-09-06 20:00+00'::timestamptz)
  ) AS snapshot(matchday, club_position, points, captured_at);

  INSERT INTO squad_players (id, team_id, name, position, date_of_birth) VALUES
    (90101, 901, 'Robin Carter', 'Goalkeeper', '2000-01-01'),
    (90102, 901, 'Sam Morgan', null, null);

  INSERT INTO matches (
    id, competition_id, season, matchday, stage, utc_date, status, home_team_id,
    away_team_id, home_goals, away_goals, home_goals90, away_goals90, duration,
    last_updated
  ) VALUES (
    900001, 2021, 2026, 4, 'REGULAR_SEASON', '2026-09-10 18:30+00', 'FINISHED',
    901, 902, 2, 1, 2, 1, 'REGULAR', '2026-09-10 20:30+00'
  ), (
    900002, 2001, 2026, 5, 'LEAGUE_STAGE', now() + interval '2 days', 'TIMED',
    902, 901, null, null, null, null, 'REGULAR', '2026-09-10 20:30+00'
  ), (
    900003, 2015, 2025, 3, 'REGULAR_SEASON', '2025-09-03 12:00+00', 'FINISHED',
    901, 902, 1, 1, 1, 1, 'REGULAR', '2025-09-03 14:00+00'
  ), (
    900004, 2001, 2026, 5, 'LEAGUE_STAGE', now() + interval '2 hours', 'TIMED',
    903, 902, null, null, null, null, 'REGULAR', '2026-09-10 20:30+00'
  );

  INSERT INTO matches (
    id, competition_id, season, matchday, stage, utc_date, status, home_team_id, away_team_id,
    home_goals, away_goals, home_goals90, away_goals90, duration, last_updated
  )
  SELECT
    900100 + game, 2021, 2026, CASE WHEN game = 10 THEN 3 END, 'REGULAR_SEASON',
    '2026-08-20 18:30+00'::timestamptz + game * interval '1 day', 'FINISHED',
    CASE WHEN game % 2 = 0 THEN 901 ELSE 902 END,
    CASE WHEN game % 2 = 0 THEN 902 ELSE 901 END,
    2, 0, 2, 0, 'REGULAR',
    '2026-08-20 20:30+00'::timestamptz + game * interval '1 day'
  FROM generate_series(1, 10) AS form_games(game);

  INSERT INTO predictions (
    match_id, source, model_version, home_team_id, away_team_id, kickoff_at,
    data_cutoff, calculated_at, recorded_at, published_at,
    expected_goals, probabilities, model_options
  )
  SELECT id, 'published', 'poisson-v1', home_team_id, away_team_id, utc_date,
    utc_date - interval '1 day',
    least(utc_date - interval '1 hour', now() - interval '1 minute'),
    least(utc_date - interval '1 hour', now() - interval '1 minute'),
    least(utc_date - interval '1 hour', now() - interval '1 minute'),
    '{"home":0.65,"away":0.35,"lowData":false}',
    '{"outcomes":{"home":0.5,"draw":0.3,"away":0.2},
      "percentages":{"home":50,"draw":30,"away":20},"favorite":"home",
      "probabilities":[[0.15,0.2],[0.5,0.15]],"tailUpperBound":0,
      "topScores":[{"homeGoals":1,"awayGoals":0,"probability":0.5}],
      "over25":0,"bothTeamsToScore":0.15}',
    '{}'
  FROM matches WHERE id IN (900110, 900004);

  INSERT INTO matches (
    id, competition_id, season, stage, utc_date, status, home_team_id, away_team_id,
    duration, last_updated
  )
  VALUES
    (900005, 2021, 2026, 'REGULAR_SEASON', now() + interval '1 day', 'SCHEDULED', 901, 902, 'REGULAR', now()),
    (900006, 2021, 2026, 'REGULAR_SEASON', now() + interval '3 days', 'TIMED', 901, 902, 'REGULAR', now()),
    (900007, 2021, 2026, 'REGULAR_SEASON', now() + interval '4 days', 'TIMED', 901, 902, 'REGULAR', now()),
    (900008, 2021, 2026, 'REGULAR_SEASON', now() - interval '1 day', 'TIMED', 901, 902, 'REGULAR', now()),
    (900009, 2021, 2026, 'REGULAR_SEASON', now() + interval '4 hours', 'POSTPONED', 901, 902, 'REGULAR', now()),
    (900010, 2001, 2026, 'LEAGUE_STAGE', now() + interval '9 days', 'TIMED', 903, 902, 'REGULAR', now());
`);

const seasonCutoff = '2026-09-10T20:30:00.000Z';
const seasonForecast: LeagueSimulationResult = {
  algorithm: 'seeded-fixed-rate-league-simulation-v4',
  inputSnapshot: {
    competitionCode: 'PL',
    season: 2026,
    dataCutoffMs: Date.parse(seasonCutoff),
    modelVersion: 'poisson-v1',
    runs: 10_000,
    seed: [1, 2, 3, 4],
    baseline: [],
    fixtures: [],
    sampling: { maxGoals: 64, tailTolerance: 1e-10 },
    fixedContext: {
      championsLeagueTieBreaks: [],
      laLigaFairPlay: [],
      ligue1Discipline: [],
      serieAUefaFinalistTeamIds: null,
      serieAPlayOffScenarios: [],
    },
  },
  versions: {
    random: 'xoshiro128ss-1.1-u53-v1',
    calendar: 'calendar',
    score: 'score',
    ranking: 'ranking',
    lots: 'position-ordered-fisher-yates-u53-rejection128-v1',
    knockout: null,
  },
  lotPolicy: 'simulate-eligible-uniform-lots',
  samplingBounds: { perRun: 0, allRuns: 0 },
  forecast: {
    algorithm: 'complete-league-empirical-summary-v2',
    pointsIntervalMethod: 'inverse-empirical-cdf-10-90-v1',
    competitionCode: 'PL',
    season: 2026,
    runs: 10_000,
    qualificationNote: null,
    teams: [
      {
        teamId: 901,
        expectedPoints: 71.8,
        pointsInterval80: { lower: 67, upper: 76 },
        positionDistribution: [],
        sharedPositionDistribution: [],
        zones: [],
      },
      {
        teamId: 902,
        expectedPoints: 63.2,
        pointsInterval80: { lower: 58, upper: 68 },
        positionDistribution: [],
        sharedPositionDistribution: [],
        zones: [],
      },
    ],
  },
};

await database.query(
  `INSERT INTO season_forecasts
    (competition_id, season, kind, model_version, data_cutoff, calculated_at, seed, runs, forecast)
    VALUES (2021, 2026, 'league-table', 'poisson-v1', $1, $1, '{1,2,3,4}', 10000, $2::jsonb)`,
  [seasonCutoff, JSON.stringify(seasonForecast)],
);
await database.exec(`
  INSERT INTO season_forecast_failures (competition_id, season, data_cutoff, reason)
  VALUES (2021, 2026, '2026-09-11 20:30+00', 'fixture-rates');
`);

// Route the app's Neon HTTP queries to a real, in-memory PostgreSQL database.
// Only this test process uses the fixture connection.
process.env.DATABASE_URL = 'postgresql://test:test@ep-e2e.fixture.invalid/test';
const fetchOutsideFixture = globalThis.fetch;
const rawTextParsers = Object.fromEntries(
  Object.keys(types.parsers).map((oid) => [oid, (value: string) => value]),
);

type FixtureQuery = { query: string; params: unknown[] };
const queryOptions = { rowMode: 'array', parsers: rawTextParsers } as const;

globalThis.fetch = async (input, init) => {
  const url = input instanceof Request ? input.url : String(input);
  if (url !== 'https://api.fixture.invalid/sql')
    return fetchOutsideFixture(input, init);

  const body: FixtureQuery | { queries: FixtureQuery[] } = await new Request(
    input,
    init,
  ).json();
  try {
    if ('queries' in body) {
      const results = await database.transaction(async (transaction) => {
        const responses = [];
        for (const { query, params } of body.queries) {
          responses.push(await transaction.query(query, params, queryOptions));
        }
        return responses;
      });
      return Response.json({ results });
    }

    return Response.json(
      await database.query(body.query, body.params, queryOptions),
    );
  } catch (error) {
    console.error('E2E database query failed', error);
    return Response.json({ message: 'E2E database query failed' }, { status: 400 });
  }
};
