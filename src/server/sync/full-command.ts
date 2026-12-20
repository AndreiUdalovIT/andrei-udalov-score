import 'server-only';

import { parseArgs } from 'node:util';

import { loadEnvConfig } from '@next/env';

import type { ClientOptions } from '@/lib/football-data/client';

import { parseCompetitionOptions } from './command-options';
import { describeSyncError } from './errors';

const HISTORY_DEADLINE_MS = 36 * 60_000;
const HISTORY_DEFERRED = 'Standings history will continue on the next full sync.';

const USAGE =
  'Usage: pnpm sync:full --competition CODE [--competition CODE ...]\n' +
  '       [--season-forecasts] [--standings-history]\n' +
  '       pnpm sync:full --help\n\n' +
  'Syncs the current season and unique team squads for selected competitions.\n' +
  'Use --standings-history to fill missing reconstructed tables for completed league rounds.\n' +
  'Completed datasets remain saved if a later operation fails.';

function parseOptions(args: string[]) {
  const { values } = parseArgs({
    args,
    options: {
      competition: { type: 'string', multiple: true },
      'season-forecasts': { type: 'boolean', default: false },
      'standings-history': { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h' },
    },
    allowPositionals: false,
  });

  if (values.help) return null;
  if (!values.competition?.length) {
    throw new Error('At least one competition is required');
  }

  return {
    competitionCodes: values.competition.map(
      (competition) => parseCompetitionOptions({ competition }).competitionCode,
    ),
    seasonForecasts: values['season-forecasts'],
    standingsHistory: values['standings-history'],
  };
}

async function fillStandingsHistory(
  competitions: readonly { competitionCode: string; season: number }[],
  requestCounter: NonNullable<ClientOptions['requestCounter']>,
  deadline: number,
) {
  const remainingMs = Math.floor(deadline - performance.now());
  if (remainingMs <= 0) {
    console.warn(HISTORY_DEFERRED);
    return;
  }

  const signal = AbortSignal.timeout(remainingMs);
  const { syncMissingCompetitionStandingsHistory } =
    await import('./standings-history');
  for (const { competitionCode, season } of competitions) {
    if (signal.aborted) break;
    const label = `${competitionCode} ${season}`;
    try {
      const result = await syncMissingCompetitionStandingsHistory(competitionCode, {
        season,
        signal,
        requestCounter,
      });
      if (result?.savedMatchdays.length) {
        console.log(
          `Captured reconstructed standings for ${label}, rounds ${result.savedMatchdays.join(', ')}.`,
        );
      }
      if (result?.failedMatchdays.length) {
        console.warn(
          `Standings history failed for ${label}, rounds ${result.failedMatchdays.join(', ')}. Those rounds will be retried.`,
        );
      }
    } catch {
      console.warn(`Standings history could not be loaded for ${label}.`);
    }
  }
  if (signal.aborted) console.warn(HISTORY_DEFERRED);
}

export async function runFullCommand(args: string[]) {
  let options: ReturnType<typeof parseOptions>;
  try {
    options = parseOptions(args);
  } catch {
    console.error(`Invalid arguments.\n${USAGE}`);
    return 2;
  }

  if (!options) {
    console.log(USAGE);
    return 0;
  }

  const { competitionCodes, seasonForecasts, standingsHistory } = options;
  // Leave time for forecasts and cache revalidation within the 45-minute workflow.
  const historyDeadline = performance.now() + HISTORY_DEADLINE_MS;
  try {
    // Load environment variables before importing the database client.
    loadEnvConfig(process.cwd(), process.env.NODE_ENV !== 'production', {
      info: () => undefined,
      error: () => undefined,
    });
    const { runSync } = await import('./run');
    const { syncFullCompetitions } = await import('./full');
    const { competitions, squadCount } = await runSync(
      'full',
      competitionCodes,
      async (requestCounter) => {
        const result = await syncFullCompetitions(competitionCodes, {
          requestCounter,
        });
        if (standingsHistory) {
          try {
            await fillStandingsHistory(
              result.competitions,
              requestCounter,
              historyDeadline,
            );
          } catch {
            console.warn('Standings history sync could not be started.');
          }
        }
        return result;
      },
    );
    for (const competition of competitions) {
      console.log(
        `Synced ${competition.competitionCode} ${competition.season}. ` +
          `${competition.teamCount} teams, ${competition.matchCount} matches, ` +
          `${competition.standingsCount} standings rows, ${competition.scorerCount} scorers.`,
      );
    }
    console.log(`Synced ${squadCount} unique team squads.`);
    if (seasonForecasts) {
      try {
        const { calculateSyncedSeasonForecasts } =
          await import('../forecasts/calculate-synced-season-forecasts');
        await calculateSyncedSeasonForecasts(competitions);
      } catch {
        console.warn('Season forecast calculation could not be started.');
      }
    }
    return 0;
  } catch (error) {
    // Import and environment errors can also contain connection details.
    const description = describeSyncError(error);
    console.error(
      error instanceof Error && error.name === 'SyncAlreadyRunningError'
        ? 'Another sync run is already running. Check the sync run journal.'
        : description
          ? `Full sync failed: ${description}`
          : 'Full sync failed. Check DATABASE_URL, FOOTBALL_DATA_TOKEN and API access.',
    );
    return 1;
  }
}
