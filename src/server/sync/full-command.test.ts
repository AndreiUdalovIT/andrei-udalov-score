import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { calculateSyncedSeasonForecasts } from '../forecasts/calculate-synced-season-forecasts';

import type { syncFullCompetitions } from './full';
import { runFullCommand } from './full-command';
import type { runSync } from './run';
import type { syncMissingCompetitionStandingsHistory } from './standings-history';

const mocks = vi.hoisted(() => ({
  loadEnvConfig: vi.fn(),
  calculateSyncedSeasonForecasts: vi.fn<typeof calculateSyncedSeasonForecasts>(),
  runSync: vi.fn<typeof runSync>(),
  syncFullCompetitions: vi.fn<typeof syncFullCompetitions>(),
  syncMissingCompetitionStandingsHistory:
    vi.fn<typeof syncMissingCompetitionStandingsHistory>(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@next/env', () => ({ loadEnvConfig: mocks.loadEnvConfig }));
vi.mock('./run', () => ({ runSync: mocks.runSync }));
vi.mock('../forecasts/calculate-synced-season-forecasts', () => ({
  calculateSyncedSeasonForecasts: mocks.calculateSyncedSeasonForecasts,
}));
vi.mock('./full', () => ({
  syncFullCompetitions: mocks.syncFullCompetitions,
}));

vi.mock('./standings-history', () => ({
  syncMissingCompetitionStandingsHistory:
    mocks.syncMissingCompetitionStandingsHistory,
}));

beforeEach(() => {
  mocks.syncMissingCompetitionStandingsHistory.mockReset().mockResolvedValue(null);
  mocks.loadEnvConfig.mockReset();
  mocks.calculateSyncedSeasonForecasts.mockReset().mockResolvedValue(undefined);
  mocks.runSync
    .mockReset()
    .mockImplementation(async (_mode, _codes, task) => task({ count: 0 }));
  mocks.syncFullCompetitions.mockReset().mockResolvedValue({
    competitions: [
      {
        competitionCode: 'PL',
        season: 2026,
        teamCount: 2,
        matchCount: 4,
        standingsCount: 2,
        scorerCount: 2,
      },
      {
        competitionCode: 'CL',
        season: 2025,
        teamCount: 2,
        matchCount: 4,
        standingsCount: 2,
        scorerCount: 2,
      },
    ],
    squadCount: 3,
  });
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('full sync command', () => {
  it('loads the environment before syncing all requested competitions', async () => {
    const exitCode = await runFullCommand([
      '--competition',
      ' pl ',
      '--competition',
      'CL',
    ]);

    expect(exitCode).toBe(0);
    expect(mocks.loadEnvConfig).toHaveBeenCalledOnce();
    expect(mocks.runSync).toHaveBeenCalledExactlyOnceWith(
      'full',
      ['PL', 'CL'],
      expect.any(Function),
    );
    expect(mocks.syncFullCompetitions).toHaveBeenCalledExactlyOnceWith(
      ['PL', 'CL'],
      { requestCounter: { count: 0 } },
    );
    expect(mocks.loadEnvConfig.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.runSync.mock.invocationCallOrder[0]!,
    );
    expect(console.log).toHaveBeenCalledTimes(3);
    expect(console.log).toHaveBeenNthCalledWith(
      1,
      'Synced PL 2026. 2 teams, 4 matches, 2 standings rows, 2 scorers.',
    );
    expect(console.log).toHaveBeenNthCalledWith(
      2,
      'Synced CL 2025. 2 teams, 4 matches, 2 standings rows, 2 scorers.',
    );
    expect(console.log).toHaveBeenNthCalledWith(3, 'Synced 3 unique team squads.');
    expect(console.error).not.toHaveBeenCalled();
    expect(mocks.calculateSyncedSeasonForecasts).not.toHaveBeenCalled();
    expect(mocks.syncMissingCompetitionStandingsHistory).not.toHaveBeenCalled();
  });

  it('fills missing rounds inside the full sync and keeps forecasts running after a history failure', async () => {
    const requestCounter = { count: 7 };
    mocks.runSync.mockImplementationOnce(async (_mode, _codes, task) =>
      task(requestCounter),
    );
    mocks.syncMissingCompetitionStandingsHistory.mockResolvedValueOnce({
      savedMatchdays: [5, 8],
      failedMatchdays: [7],
    });

    expect(
      await runFullCommand([
        '--competition',
        'PL',
        '--season-forecasts',
        '--standings-history',
      ]),
    ).toBe(0);
    expect(mocks.syncMissingCompetitionStandingsHistory).toHaveBeenNthCalledWith(
      1,
      'PL',
      {
        season: 2026,
        requestCounter,
        signal: expect.any(AbortSignal),
      },
    );
    expect(console.log).toHaveBeenCalledWith(
      'Captured reconstructed standings for PL 2026, rounds 5, 8.',
    );
    expect(console.warn).toHaveBeenCalledWith(
      'Standings history failed for PL 2026, rounds 7. Those rounds will be retried.',
    );
    expect(mocks.calculateSyncedSeasonForecasts).toHaveBeenCalledOnce();
  });

  it('uses the completed full sync result for forecasts when requested', async () => {
    const journalFinished = vi.fn();
    mocks.runSync.mockImplementationOnce(async (_mode, _codes, task) => {
      const result = await task({ count: 0 });
      journalFinished();
      return result;
    });

    expect(
      await runFullCommand([
        '--competition',
        'PL',
        '--competition',
        'CL',
        '--season-forecasts',
      ]),
    ).toBe(0);

    expect(mocks.calculateSyncedSeasonForecasts).toHaveBeenCalledExactlyOnceWith([
      expect.objectContaining({ competitionCode: 'PL', season: 2026 }),
      expect.objectContaining({ competitionCode: 'CL', season: 2025 }),
    ]);
    expect(
      mocks.calculateSyncedSeasonForecasts.mock.invocationCallOrder[0],
    ).toBeGreaterThan(journalFinished.mock.invocationCallOrder[0]!);
    expect(console.warn).not.toHaveBeenCalled();
  });

  it('reports a forecast startup failure while preserving the successful sync exit code', async () => {
    mocks.calculateSyncedSeasonForecasts.mockRejectedValueOnce(
      new Error('Sensitive connection details'),
    );

    expect(await runFullCommand(['--competition', 'PL', '--season-forecasts'])).toBe(
      0,
    );
    expect(console.warn).toHaveBeenCalledExactlyOnceWith(
      'Season forecast calculation could not be started.',
    );
    expect(console.error).not.toHaveBeenCalled();
  });

  it('rejects an invalid later competition before loading the environment', async () => {
    const exitCode = await runFullCommand([
      '--competition',
      'PL',
      '--competition',
      '../CL',
    ]);

    expect(exitCode).toBe(2);
    expect(mocks.loadEnvConfig).not.toHaveBeenCalled();
    expect(mocks.runSync).not.toHaveBeenCalled();
    expect(mocks.syncFullCompetitions).not.toHaveBeenCalled();
    expect(console.log).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining('Invalid arguments.'),
    );
  });

  it('explains an active run without starting the full sync', async () => {
    mocks.runSync.mockRejectedValueOnce(
      Object.assign(new Error('Sensitive error details'), {
        name: 'SyncAlreadyRunningError',
      }),
    );

    expect(await runFullCommand(['--competition', 'PL'])).toBe(1);

    expect(console.error).toHaveBeenCalledExactlyOnceWith(
      'Another sync run is already running. Check the sync run journal.',
    );
    expect(mocks.syncFullCompetitions).not.toHaveBeenCalled();
    expect(console.log).not.toHaveBeenCalled();
  });

  it('reports a failed full sync without printing success or error details', async () => {
    mocks.syncFullCompetitions.mockRejectedValueOnce(
      new Error('Sensitive connection details'),
    );

    expect(await runFullCommand(['--competition', 'PL', '--season-forecasts'])).toBe(
      1,
    );
    expect(mocks.calculateSyncedSeasonForecasts).not.toHaveBeenCalled();
    expect(mocks.syncMissingCompetitionStandingsHistory).not.toHaveBeenCalled();

    expect(console.error).toHaveBeenCalledExactlyOnceWith(
      'Full sync failed. Check DATABASE_URL, FOOTBALL_DATA_TOKEN and API access.',
    );
    expect(console.log).not.toHaveBeenCalled();
  });
});
