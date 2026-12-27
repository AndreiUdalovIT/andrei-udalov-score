import { PGlite } from '@electric-sql/pglite';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';

import * as schema from '../db/schema';
import { getCurrentSeasonForecast } from '../queries/season-forecasts';
import { saveSeasonForecastFailure } from './save-season-forecast-failure';

const state = vi.hoisted(() => ({
  database: null as PgliteDatabase<typeof schema> | null,
}));

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock('../db/client', () => ({
  get db() {
    if (!state.database) throw new Error('test database unavailable');
    return state.database;
  },
}));
vi.mock('../queries/competitions', () => ({
  getCompetitionSeasons: vi.fn().mockResolvedValue([2026, 2025]),
}));

let client: PGlite;

beforeAll(async () => {
  client = new PGlite();
  const database = drizzle(client, { schema, casing: 'snake_case' });
  state.database = database;
  await migrate(database, {
    migrationsFolder: fileURLToPath(new URL('../db/migrations', import.meta.url)),
  });
  await database.insert(schema.competitions).values([
    { id: 2014, code: 'PD', name: 'La Liga' },
    { id: 2001, code: 'CL', name: 'Champions League' },
  ]);
}, 15_000);

afterAll(async () => {
  state.database = null;
  await client?.close();
});

beforeEach(async () => {
  await client.exec(
    'TRUNCATE season_forecast_failures, season_forecasts RESTART IDENTITY',
  );
});

it('shows only the latest diagnostic for the current competition season', async () => {
  const cutoff = new Date('2026-12-01T04:37:00Z');
  const earlier = new Date(cutoff.getTime() - 10_000);
  await saveSeasonForecastFailure('PD', 2026, cutoff, {
    reason: 'ranking-unresolved',
  });
  await saveSeasonForecastFailure('PD', 2026, earlier, { reason: 'official-table' });
  await saveSeasonForecastFailure('PD', 2025, cutoff, { reason: 'fixture-rates' });
  await saveSeasonForecastFailure('CL', 2026, cutoff, {
    reason: 'official-draw-required',
    stage: 'PLAYOFFS',
  });
  expect(await getCurrentSeasonForecast('PD')).toEqual({
    status: 'unpublished',
    failure: { reason: 'ranking-unresolved', stage: null, dataCutoff: cutoff },
  });
  expect(await getCurrentSeasonForecast('CL')).toEqual({
    status: 'unpublished',
    failure: {
      reason: 'official-draw-required',
      stage: 'PLAYOFFS',
      dataCutoff: cutoff,
    },
  });
  expect(await getCurrentSeasonForecast('PL')).toEqual({
    status: 'unpublished',
    failure: null,
  });
});

it('shows a newer failure with the saved forecast and hides it after a successful retry', async () => {
  const cutoff = new Date('2026-12-01T04:37:00Z');
  const nextCutoff = new Date('2026-12-02T04:37:00Z');

  async function saveForecast(dataCutoff: Date) {
    const { rows } = await client.query<{ id: number }>(
      `INSERT INTO season_forecasts
        (competition_id, season, kind, model_version, data_cutoff, calculated_at, seed, runs, forecast)
        VALUES (2014, 2026, 'league-table', 'model-test', $1, $1, '{1,2,3,4}', 10000, '{}')
        RETURNING id`,
      [dataCutoff.toISOString()],
    );
    return rows[0]!.id;
  }

  const previousId = await saveForecast(cutoff);
  await saveSeasonForecastFailure('PD', 2026, cutoff, { reason: 'fixture-rates' });
  expect(await getCurrentSeasonForecast('PD')).toMatchObject({
    status: 'published',
    id: previousId,
    failure: null,
    teamsById: {},
  });

  await saveSeasonForecastFailure('PD', 2026, nextCutoff, {
    reason: 'table-result-mismatch',
  });
  expect(await getCurrentSeasonForecast('PD')).toMatchObject({
    status: 'published',
    id: previousId,
    failure: {
      reason: 'table-result-mismatch',
      stage: null,
      dataCutoff: nextCutoff,
    },
  });

  const latestId = await saveForecast(nextCutoff);
  expect(await getCurrentSeasonForecast('PD')).toMatchObject({
    status: 'published',
    id: latestId,
    dataCutoff: nextCutoff,
    failure: null,
  });
});
