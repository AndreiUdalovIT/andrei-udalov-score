import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { calculateAndStoreSeasonForecast } from './calculate-and-store';
import { calculateChampionsLeagueForecast } from './calculate-champions-league-forecast';
import { calculateSyncedSeasonForecasts } from './calculate-synced-season-forecasts';
import { loadLeagueForecastInput } from './load-league-input';
import { saveSeasonForecastFailure } from './save-season-forecast-failure';

vi.mock('server-only', () => ({}));
vi.mock('./calculate-and-store', () => ({
  calculateAndStoreSeasonForecast: vi.fn(),
}));
vi.mock('./calculate-champions-league-forecast', () => ({
  calculateChampionsLeagueForecast: vi.fn(),
}));
vi.mock('./load-league-input', () => ({ loadLeagueForecastInput: vi.fn() }));
vi.mock('./save-season-forecast-failure', () => ({
  saveSeasonForecastFailure: vi.fn(),
}));

const loadLeague = vi.mocked(loadLeagueForecastInput);
const storeLeague = vi.mocked(calculateAndStoreSeasonForecast);
const runChampionsLeague = vi.mocked(calculateChampionsLeagueForecast);
const saveFailure = vi.mocked(saveSeasonForecastFailure);

beforeEach(() => {
  vi.stubEnv('CL_OFFICIAL_DRAWS', undefined);
  loadLeague.mockReset();
  storeLeague.mockReset();
  runChampionsLeague.mockReset();
  saveFailure.mockReset().mockResolvedValue(undefined);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('calculateSyncedSeasonForecasts', () => {
  it('uses the synced seasons, one cutoff and valid seeds for the supported tournaments', async () => {
    loadLeague.mockImplementationOnce(async (competitionCode, season, options) => ({
      status: 'ready',
      input: {
        competitionCode,
        season,
        modelVersion: 'poisson-v1',
        dataCutoffMs: options.before.getTime(),
        seed: options.seed,
        sampling: { tailTolerance: 1e-10, maxGoals: 64 },
        baseline: [],
        fixtures: [],
      },
    }));
    storeLeague.mockResolvedValueOnce({ status: 'stored', id: 21 });
    runChampionsLeague.mockResolvedValueOnce({ status: 'stored', id: 22 });

    await calculateSyncedSeasonForecasts([
      { competitionCode: 'PL', season: 2026 },
      { competitionCode: 'ELC', season: 2026 },
      { competitionCode: 'CL', season: 2025 },
    ]);

    expect(loadLeague).toHaveBeenCalledExactlyOnceWith(
      'PL',
      2026,
      expect.any(Object),
    );
    expect(runChampionsLeague).toHaveBeenCalledExactlyOnceWith(
      2025,
      expect.any(Object),
    );
    const leagueOptions = loadLeague.mock.calls[0]![2];
    const championsLeagueOptions = runChampionsLeague.mock.calls[0]![1];
    expect(championsLeagueOptions.before).toEqual(leagueOptions.before);
    for (const options of [leagueOptions, championsLeagueOptions]) {
      expect(options.seed).toHaveLength(4);
      expect(
        options.seed.every(
          (word) => Number.isInteger(word) && word >= 0 && word <= 0xffff_ffff,
        ),
      ).toBe(true);
      expect(options.seed.some((word) => word > 0)).toBe(true);
    }
    expect(storeLeague).toHaveBeenCalledExactlyOnceWith({
      kind: 'league-table',
      input: expect.objectContaining({
        competitionCode: 'PL',
        season: 2026,
        dataCutoffMs: leagueOptions.before.getTime(),
        seed: leagueOptions.seed,
      }),
    });
    expect(console.log).toHaveBeenNthCalledWith(
      1,
      'Stored season forecast for PL 2026 (ID 21).',
    );
    expect(console.log).toHaveBeenNthCalledWith(
      2,
      'Stored season forecast for CL 2025 (ID 22).',
    );
    expect(console.warn).not.toHaveBeenCalled();
    expect(saveFailure).not.toHaveBeenCalled();
  });

  it('passes the configured official draw and season-specific home orders to CL', async () => {
    const season = 2026;
    const sourceReference = 'UEFA test draw';
    const sides = ['silver', 'blue'] as const;
    const playOff = {
      sourceReference,
      ties: Array.from({ length: 8 }, (_, index) => ({
        side: sides[index % 2]!,
        seededTeamId: 9 + index,
        unseededTeamId: 24 - index,
        firstLegHomeTeamId: 24 - index,
      })),
    };
    const roundOf16 = {
      sourceReference,
      ties: Array.from({ length: 8 }, (_, index) => ({
        side: sides[index % 2]!,
        seededTeamId: index + 1,
        winnerTeamId: 15 - 2 * Math.floor(index / 2) + (index % 2),
      })),
    };
    const quarterFinals = {
      sourceReference,
      ties: sides.flatMap((side) => [
        { side, seededPairStart: 1, firstLegHomeFrom: 7 },
        { side, seededPairStart: 3, firstLegHomeFrom: 5 },
      ]),
    };
    const semiFinals = {
      sourceReference,
      ties: sides.map((side) => ({ side, firstLegHomeFrom: 3 })),
    };
    vi.stubEnv(
      'CL_OFFICIAL_DRAWS',
      JSON.stringify({ season, playOff, roundOf16, quarterFinals, semiFinals }),
    );
    runChampionsLeague.mockResolvedValueOnce({ status: 'stored', id: 21 });

    await calculateSyncedSeasonForecasts([{ competitionCode: 'CL', season }]);

    expect(runChampionsLeague).toHaveBeenCalledExactlyOnceWith(
      season,
      expect.objectContaining({
        officialDraws: {
          playOff,
          roundOf16,
          quarterFinals: { ...quarterFinals, season },
          semiFinals: { ...semiFinals, season },
        },
      }),
    );
    expect(saveFailure).not.toHaveBeenCalled();
  });

  it('ignores a draw configured for another season', async () => {
    vi.stubEnv('CL_OFFICIAL_DRAWS', JSON.stringify({ season: 2025 }));
    runChampionsLeague.mockResolvedValueOnce({ status: 'stored', id: 21 });

    await calculateSyncedSeasonForecasts([{ competitionCode: 'CL', season: 2026 }]);

    expect(runChampionsLeague).toHaveBeenCalledExactlyOnceWith(
      2026,
      expect.objectContaining({ officialDraws: undefined }),
    );
    expect(saveFailure).not.toHaveBeenCalled();
  });

  it.each(['{', '{"season":2026,"playOff":{"sourceReference":"UEFA","ties":[]}}'])(
    'records an invalid configured CL draw',
    async (value) => {
      vi.stubEnv('CL_OFFICIAL_DRAWS', value);

      await calculateSyncedSeasonForecasts([
        { competitionCode: 'CL', season: 2026 },
      ]);

      expect(runChampionsLeague).not.toHaveBeenCalled();
      expect(saveFailure).toHaveBeenCalledExactlyOnceWith(
        'CL',
        2026,
        expect.any(Date),
        {
          reason: 'official-draw-invalid',
          stage: undefined,
        },
      );
    },
  );

  it('records the reason a forecast is unavailable without publishing a forecast', async () => {
    loadLeague.mockResolvedValueOnce({
      status: 'unavailable',
      reason: 'incomplete-calendar',
    });
    runChampionsLeague.mockResolvedValueOnce({
      status: 'unavailable',
      reason: 'official-draw-required',
      stage: 'PLAYOFFS',
    });

    await calculateSyncedSeasonForecasts([
      { competitionCode: 'SA', season: 2026 },
      { competitionCode: 'CL', season: 2026 },
    ]);

    expect(storeLeague).not.toHaveBeenCalled();
    const cutoff = loadLeague.mock.calls[0]![2].before;
    expect(saveFailure).toHaveBeenNthCalledWith(1, 'SA', 2026, cutoff, {
      reason: 'incomplete-calendar',
      stage: undefined,
    });
    expect(saveFailure).toHaveBeenNthCalledWith(2, 'CL', 2026, cutoff, {
      reason: 'official-draw-required',
      stage: 'PLAYOFFS',
    });
    expect(console.log).toHaveBeenNthCalledWith(
      1,
      'Season forecast skipped for SA 2026: incomplete-calendar.',
    );
    expect(console.log).toHaveBeenNthCalledWith(
      2,
      'Season forecast skipped for CL 2026: official-draw-required (PLAYOFFS).',
    );
  });

  it('continues after a tournament error and suppresses driver details', async () => {
    loadLeague.mockRejectedValueOnce(new Error('private database details'));
    runChampionsLeague.mockResolvedValueOnce({
      status: 'unavailable',
      detail: {
        status: 'unavailable',
        stage: 'league-phase',
        reason: 'unresolved-seeding',
        groups: [],
        run: 1,
        seed: [1, 2, 3, 4],
      },
    });

    await expect(
      calculateSyncedSeasonForecasts([
        { competitionCode: 'PL', season: 2026 },
        { competitionCode: 'CL', season: 2026 },
      ]),
    ).resolves.toBeUndefined();

    expect(console.warn).toHaveBeenCalledExactlyOnceWith(
      'Season forecast failed for PL 2026.',
    );
    expect(saveFailure).toHaveBeenNthCalledWith(1, 'PL', 2026, expect.any(Date), {
      reason: 'calculation-error',
    });
    expect(saveFailure).toHaveBeenNthCalledWith(2, 'CL', 2026, expect.any(Date), {
      reason: 'unresolved-seeding',
      stage: 'league-phase',
    });
    expect(console.log).toHaveBeenCalledExactlyOnceWith(
      'Season forecast skipped for CL 2026: unresolved-seeding (league-phase).',
    );
  });
});
